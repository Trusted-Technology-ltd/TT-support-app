import { suggestTicketType, trustPackBadge } from "@/lib/trustpack";
import { chooseClient, type MatchableClient } from "@/lib/matching";
import { classifyJunk } from "@/lib/junk";
import { draftHoldingReply, summariseEmail } from "@/lib/summary";
import { mentionsUrgent } from "@/lib/email";
import { personFirstName, formatTicketNumber } from "@/lib/format";
import { threadLookup } from "@/lib/threading";
import { timerStopsForStatus } from "@/lib/timer";
import { prisma } from "./db";
import { getMailGateway } from "./mail";
import { setSetting } from "./settings";
import type { InboundEmail } from "./types";

export type IngestResult = {
  duplicate: boolean;
  created: boolean;
  ticketId: string | null;
  ticketNumber: number | null;
  junk: boolean;
  threaded: boolean;
};

function asDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

async function loadClients(): Promise<MatchableClient[]> {
  const rows = await prisma.client.findMany({ include: { emails: true } });
  return rows.map((row) => ({
    id: row.id,
    clientCode: row.clientCode,
    name: row.name,
    surname: row.surname,
    company: row.company,
    source: row.source,
    emails: row.emails.map((email) => email.email),
  }));
}

export async function allocateTicketNumber(): Promise<number> {
  const agg = await prisma.ticket.aggregate({ _max: { number: true } });
  return (agg._max.number ?? 1000) + 1;
}

export async function ingestEmail(raw: InboundEmail): Promise<IngestResult> {
  const email: InboundEmail = { ...raw, receivedAt: asDate(raw.receivedAt) };
  const receivedAt = email.receivedAt as Date;
  const existingMessage = await prisma.message.findUnique({
    where: { internetMessageId: email.internetMessageId },
  });
  if (existingMessage) {
    return {
      duplicate: true,
      created: false,
      ticketId: existingMessage.ticketId,
      ticketNumber: null,
      junk: false,
      threaded: true,
    };
  }

  const junkReason = classifyJunk({
    fromEmail: email.fromEmail,
    fromName: email.fromName ?? "",
    subject: email.subject,
  });

  const lookup = threadLookup({
    subject: email.subject,
    inReplyTo: email.inReplyTo,
    references: email.references,
  });

  let threadedTicket: { id: string; number: number; readOnly: boolean; status: string } | null = null;
  if (!junkReason && lookup.ticketNumber) {
    threadedTicket = await prisma.ticket.findUnique({
      where: { number: lookup.ticketNumber },
      select: { id: true, number: true, readOnly: true, status: true },
    });
  }
  if (!junkReason && !threadedTicket && lookup.messageIds.length > 0) {
    const prior = await prisma.message.findFirst({
      where: { internetMessageId: { in: lookup.messageIds } },
      include: { ticket: { select: { id: true, number: true, readOnly: true, status: true } } },
    });
    if (prior) threadedTicket = prior.ticket;
  }

  if (threadedTicket) {
    await prisma.message.create({
      data: {
        ticketId: threadedTicket.id,
        kind: "EMAIL",
        direction: "INBOUND",
        body: email.body,
        subject: email.subject,
        fromEmail: email.fromEmail,
        fromName: email.fromName ?? "",
        toEmail: email.toEmail ?? "",
        internetMessageId: email.internetMessageId,
        inReplyTo: email.inReplyTo ?? "",
        referencesHeader: (email.references ?? []).join(" "),
        graphMessageId: email.graphMessageId ?? null,
        delivery: "RECEIVED",
        createdAt: receivedAt,
      },
    });
    if (!threadedTicket.readOnly) {
      const reopening = timerStopsForStatus(threadedTicket.status);
      await prisma.ticket.update({
        where: { id: threadedTicket.id },
        data: {
          status: "NEW_REPLY",
          lastActivityAt: receivedAt,
          ...(reopening ? { timerStoppedAt: null } : {}),
        },
      });
    }
    return {
      duplicate: false,
      created: false,
      ticketId: threadedTicket.id,
      ticketNumber: threadedTicket.number,
      junk: false,
      threaded: true,
    };
  }

  const clients = await loadClients();
  const choice = junkReason
    ? { client: null as MatchableClient | null, reason: "none" as const }
    : chooseClient(clients, {
        fromEmail: email.fromEmail,
        fromName: email.fromName ?? "",
        subject: email.subject,
      });
  const client = choice.client
    ? await prisma.client.findUnique({ where: { id: choice.client.id } })
    : null;
  const badge = trustPackBadge({ trustPack: client?.trustPack, renewal: client?.tpRenewal, now: receivedAt });
  const number = await allocateTicketNumber();
  const label = formatTicketNumber(number);
  const first = client?.company ? null : personFirstName(client?.name || "");
  const status = junkReason ? "CLOSED" : "NEW";
  const summary = junkReason ? `${junkReason} closed automatically.` : summariseEmail(email.subject, email.body);
  const siteLabel = client?.sites.split("\n").map((line) => line.trim()).find(Boolean) ?? "";

  const ticket = await prisma.ticket.create({
    data: {
      number,
      subject: email.subject || "(no subject)",
      siteLabel,
      summary,
      draftReply: junkReason ? "" : draftHoldingReply(first || null, label),
      status,
      type: junkReason ? "NONE" : suggestTicketType(badge),
      priority: "NORMAL",
      urgency: !junkReason && mentionsUrgent(email.subject) ? "URGENT" : "STANDARD",
      clientId: client?.id,
      timerStartedAt: receivedAt,
      timerStoppedAt: junkReason ? receivedAt : null,
      readOnly: false,
      isJunk: Boolean(junkReason),
      junkReason: junkReason ?? "",
      source: "EMAIL",
      lastActivityAt: receivedAt,
      createdAt: receivedAt,
      messages: {
        create: {
          kind: "EMAIL",
          direction: "INBOUND",
          body: email.body,
          subject: email.subject,
          fromEmail: email.fromEmail,
          fromName: email.fromName ?? "",
          toEmail: email.toEmail ?? "",
          internetMessageId: email.internetMessageId,
          inReplyTo: email.inReplyTo ?? "",
          referencesHeader: (email.references ?? []).join(" "),
          graphMessageId: email.graphMessageId ?? null,
          delivery: "RECEIVED",
          createdAt: receivedAt,
        },
      },
    },
  });

  if (choice.reason === "venue" && client) {
    await prisma.message.create({
      data: {
        ticketId: ticket.id,
        kind: "NOTE",
        direction: "INTERNAL",
        body: `Matched to ${client.company || client.name} because the sender is The Anchor or Waterside Brasserie.`,
        delivery: "NOT_SENT",
        fromName: "System",
      },
    });
  }

  return {
    duplicate: false,
    created: true,
    ticketId: ticket.id,
    ticketNumber: ticket.number,
    junk: Boolean(junkReason),
    threaded: false,
  };
}

export async function ingestMailbox(): Promise<{ imported: number; duplicates: number }> {
  const gateway = getMailGateway();
  const { getSetting } = await import("./settings");
  const cursor = await getSetting("mailCursor");
  const batch = await gateway.listNewMessages(cursor);
  let imported = 0;
  let duplicates = 0;
  for (const message of batch.messages) {
    const result = await ingestEmail(message);
    if (result.duplicate) duplicates += 1;
    else imported += 1;
  }
  if (batch.cursor) await setSetting("mailCursor", batch.cursor);
  await setSetting("lastIngestAt", new Date().toISOString());
  await prisma.syncLog.create({
    data: {
      source: "mailbox",
      summary: `Ingested ${imported} message${imported === 1 ? "" : "s"} (${duplicates} already seen).`,
    },
  });
  return { imported, duplicates };
}
