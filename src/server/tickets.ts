import { STATUS_LABEL, SUPPORT_MAILBOX, type Status } from "@/lib/constants";
import { applyTemplate, composeOutbound, quoteEmail, signatureFor } from "@/lib/email";
import { clientDisplayName, formatTicketNumber, personFirstName } from "@/lib/format";
import { replySubject } from "@/lib/threading";
import { statusEmailKind } from "@/lib/delivery";
import { timerStopsForStatus } from "@/lib/timer";
import { prisma } from "./db";
import { deliverOutbound, getMailGateway, type MailGateway } from "./mail";
import { isShadowMode } from "./settings";

async function latestInbound(ticketId: string) {
  return prisma.message.findFirst({
    where: { ticketId, kind: "EMAIL", direction: "INBOUND" },
    orderBy: { createdAt: "desc" },
  });
}

function signatureMode() {
  return process.env.REPLY_SIGNATURE_MODE || "engineer";
}

export async function addInternalNote(input: { ticketId: string; authorId: string; body: string }) {
  const body = input.body.trim();
  if (!body) throw new Error("Write a note first.");
  const ticket = await prisma.ticket.findUnique({ where: { id: input.ticketId } });
  if (!ticket) throw new Error("Ticket not found.");
  if (ticket.readOnly) throw new Error("This ticket is read-only history.");
  const author = await prisma.user.findUnique({ where: { id: input.authorId } });
  await prisma.message.create({
    data: {
      ticketId: ticket.id,
      kind: "NOTE",
      direction: "INTERNAL",
      body,
      authorId: author?.id,
      fromName: author?.name ?? "Staff",
      delivery: "NOT_SENT",
      deliveryDetail: "Internal note. Never emailed.",
    },
  });
  await prisma.ticket.update({
    where: { id: ticket.id },
    data: { lastActivityAt: new Date() },
  });
}

export async function sendReply(input: {
  ticketId: string;
  authorId: string;
  body: string;
  gateway?: MailGateway;
}) {
  const typed = input.body.trim();
  if (!typed) throw new Error("Write a reply first.");
  const ticket = await prisma.ticket.findUnique({
    where: { id: input.ticketId },
    include: { client: true },
  });
  if (!ticket) throw new Error("Ticket not found.");
  if (ticket.readOnly) throw new Error("This ticket is read-only history.");
  const to = ticket.client?.email?.trim();
  if (!to) throw new Error("This client has no email address, so a reply can't be sent.");
  const author = await prisma.user.findUnique({ where: { id: input.authorId } });
  const prior = await latestInbound(ticket.id);
  const quote = prior
    ? quoteEmail({
        fromName: prior.fromName,
        fromEmail: prior.fromEmail,
        sentAt: prior.createdAt,
        body: prior.body,
      })
    : null;
  const full = composeOutbound({
    typed: applyTemplate(typed, {
      ticket: formatTicketNumber(ticket.number),
      name: ticket.client ? personFirstName(clientDisplayName(ticket.client)) : "",
    }),
    signature: signatureFor(author?.name ?? "Trusted Technology", signatureMode()),
    quote,
  });
  const shadow = await isShadowMode();
  const gateway = input.gateway ?? getMailGateway();
  const result = await deliverOutbound({
    shadow,
    kind: "reply",
    gateway,
    draft: {
      to: [to],
      subject: replySubject(prior?.subject || ticket.subject, ticket.number),
      body: full,
      inReplyToGraphId: prior?.graphMessageId,
      ticketNumber: ticket.number,
    },
  });
  await prisma.message.create({
    data: {
      ticketId: ticket.id,
      kind: "EMAIL",
      direction: "OUTBOUND",
      body: full,
      subject: replySubject(prior?.subject || ticket.subject, ticket.number),
      fromEmail: process.env.GRAPH_MAILBOX || SUPPORT_MAILBOX,
      fromName: author?.name ?? "Trusted Technology",
      toEmail: to,
      authorId: author?.id,
      inReplyTo: prior?.internetMessageId ?? "",
      graphMessageId: result.graphMessageId,
      delivery: result.delivery,
      deliveryDetail: result.detail,
    },
  });
  await prisma.ticket.update({
    where: { id: ticket.id },
    data: { lastActivityAt: new Date(), draftReply: "" },
  });
  return result;
}

export async function changeStatus(input: {
  ticketId: string;
  authorId: string;
  status: string;
  visitAt?: Date | null;
  visitEngineerId?: string | null;
  gateway?: MailGateway;
}) {
  const ticket = await prisma.ticket.findUnique({
    where: { id: input.ticketId },
    include: { client: true },
  });
  if (!ticket) throw new Error("Ticket not found.");
  if (ticket.readOnly) throw new Error("This ticket is read-only history.");
  const author = await prisma.user.findUnique({ where: { id: input.authorId } });
  const now = new Date();
  const stopping = timerStopsForStatus(input.status);
  const wasStopped = timerStopsForStatus(ticket.status);

  let resolutionDelivery: { delivery: string; detail: string } | null = null;
  const emailKind = statusEmailKind(input.status);
  const alreadyTold = Boolean(ticket.resolutionNotifiedAt);

  if (emailKind === "resolution" && !alreadyTold) {
    const templates = await prisma.replyTemplate.findFirst({ where: { purpose: "RESOLUTION" } });
    const first = ticket.client ? personFirstName(ticket.client.name || clientDisplayName(ticket.client)) : "";
    const typed = applyTemplate(
      templates?.body ||
        "Hello {{name}},\n\nWe've marked {{ticket}} as resolved. Reply to this email if anything still needs attention.\n",
      { ticket: formatTicketNumber(ticket.number), name: first },
    );
    const prior = await latestInbound(ticket.id);
    const to = ticket.client?.email?.trim() ?? "";
    const full = composeOutbound({
      typed,
      signature: signatureFor(author?.name ?? "Trusted Technology", signatureMode()),
      quote: null,
    });
    const shadow = await isShadowMode();
    const gateway = input.gateway ?? getMailGateway();
    const result = await deliverOutbound({
      shadow,
      kind: to ? "resolution" : "close",
      gateway,
      draft: {
        to: to ? [to] : [],
        subject: replySubject(ticket.subject, ticket.number),
        body: full,
        inReplyToGraphId: prior?.graphMessageId,
        ticketNumber: ticket.number,
      },
    });
    if (!to) {
      resolutionDelivery = { delivery: "NOT_SENT", detail: "No client email address, so nobody was emailed." };
    } else {
      resolutionDelivery = result;
      await prisma.message.create({
        data: {
          ticketId: ticket.id,
          kind: "EMAIL",
          direction: "OUTBOUND",
          body: full,
          subject: replySubject(ticket.subject, ticket.number),
          fromEmail: process.env.GRAPH_MAILBOX || SUPPORT_MAILBOX,
          fromName: author?.name ?? "Trusted Technology",
          toEmail: to,
          authorId: author?.id,
          delivery: result.delivery,
          deliveryDetail: result.detail,
          graphMessageId: result.graphMessageId,
        },
      });
    }
  }

  await prisma.ticket.update({
    where: { id: ticket.id },
    data: {
      status: input.status,
      lastActivityAt: now,
      visitAt: input.visitAt === undefined ? ticket.visitAt : input.visitAt,
      visitEngineerId: input.visitEngineerId === undefined ? ticket.visitEngineerId : input.visitEngineerId,
      timerStoppedAt: stopping ? ticket.timerStoppedAt ?? now : wasStopped ? null : ticket.timerStoppedAt,
      resolutionNotifiedAt:
        emailKind === "resolution" && resolutionDelivery && resolutionDelivery.delivery !== "FAILED"
          ? ticket.resolutionNotifiedAt ?? now
          : ticket.resolutionNotifiedAt,
    },
  });

  if (ticket.status !== input.status && author) {
    const label = STATUS_LABEL[input.status as Status] ?? input.status;
    await prisma.message.create({
      data: {
        ticketId: ticket.id,
        kind: "NOTE",
        direction: "INTERNAL",
        body: `${author.name} set the status to ${label}.`,
        fromName: author.name,
        authorId: author.id,
        delivery: "NOT_SENT",
        deliveryDetail: "Status change. Not emailed.",
      },
    });
  }

  return { resolutionDelivery };
}
