import { isPriority, isStatus, isTicketType, isUrgency } from "@/lib/constants";
import type { MailGateway } from "./mail";
import { prisma } from "./db";
import { changeStatus } from "./tickets";
import { clientNameOf, type BoardRow } from "@/lib/board";

export async function loadBoardRows(): Promise<BoardRow[]> {
  const tickets = await prisma.ticket.findMany({
    include: { client: true, assignee: true },
    orderBy: { updatedAt: "desc" },
  });
  return tickets.map((ticket) => ({
    id: ticket.id,
    number: ticket.number,
    subject: ticket.subject,
    status: ticket.status,
    type: ticket.type,
    priority: ticket.priority,
    urgency: ticket.urgency,
    assigneeId: ticket.assigneeId,
    assigneeName: ticket.assignee?.name ?? null,
    clientId: ticket.clientId,
    clientName: clientNameOf(ticket.client),
    postCode: ticket.client?.postCode ?? "",
    trustPack: ticket.client?.trustPack ?? null,
    tpRenewal: ticket.client?.tpRenewal?.toISOString() ?? null,
    readOnly: ticket.readOnly,
    raisedAt: ticket.timerStartedAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    timerStartedAt: ticket.timerStartedAt.toISOString(),
    timerStoppedAt: ticket.timerStoppedAt?.toISOString() ?? null,
  }));
}

export async function inlineUpdateTicket(input: {
  ticketId: string;
  authorId: string;
  field: "status" | "assignee" | "type" | "priority" | "urgency";
  value: string;
  confirm?: boolean;
  gateway?: MailGateway;
}) {
  const ticket = await prisma.ticket.findUnique({ where: { id: input.ticketId } });
  if (!ticket) throw new Error("Ticket not found.");
  if (ticket.readOnly) throw new Error("This ticket is read-only history.");

  if (input.field === "status") {
    if (!isStatus(input.value)) throw new Error("Unknown status.");
    if ((input.value === "RESOLVED" || input.value === "CLOSED") && !input.confirm) {
      throw new Error("Confirm that change before it is saved.");
    }
    return changeStatus({
      ticketId: ticket.id,
      authorId: input.authorId,
      status: input.value,
      gateway: input.gateway,
    });
  }

  if (input.field === "assignee") {
    const assigneeId = input.value || null;
    if (assigneeId) {
      const person = await prisma.user.findUnique({ where: { id: assigneeId } });
      if (!person || !person.active) throw new Error("That person is not on the staff list.");
    }
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { assigneeId, lastActivityAt: new Date() },
    });
    return { resolutionDelivery: null as { delivery: string; detail: string } | null };
  }

  if (input.field === "type") {
    if (!isTicketType(input.value)) throw new Error("Unknown type.");
    await prisma.ticket.update({ where: { id: ticket.id }, data: { type: input.value } });
  } else if (input.field === "priority") {
    if (!isPriority(input.value)) throw new Error("Unknown priority.");
    await prisma.ticket.update({ where: { id: ticket.id }, data: { priority: input.value } });
  } else if (input.field === "urgency") {
    if (!isUrgency(input.value)) throw new Error("Unknown urgency.");
    await prisma.ticket.update({ where: { id: ticket.id }, data: { urgency: input.value } });
  }
  return { resolutionDelivery: null as { delivery: string; detail: string } | null };
}

export async function bulkUpdateTickets(input: {
  ticketIds: string[];
  authorId: string;
  status?: string;
  assigneeId?: string;
  confirm?: boolean;
  gateway?: MailGateway;
}) {
  const ids = [...new Set(input.ticketIds.filter(Boolean))];
  if (ids.length === 0) throw new Error("Select at least one ticket.");
  if (!input.status && input.assigneeId === undefined) throw new Error("Choose a status or an assignee.");
  if (input.status && (input.status === "RESOLVED" || input.status === "CLOSED") && !input.confirm) {
    throw new Error("Confirm that change before it is saved.");
  }

  let updated = 0;
  let held = 0;
  let emailed = 0;
  const skipped: string[] = [];
  for (const ticketId of ids) {
    try {
      if (input.status) {
        const result = await inlineUpdateTicket({
          ticketId,
          authorId: input.authorId,
          field: "status",
          value: input.status,
          confirm: true,
          gateway: input.gateway,
        });
        if (result.resolutionDelivery?.delivery === "SHADOW_HELD") held += 1;
        if (result.resolutionDelivery?.delivery === "SENT") emailed += 1;
      }
      if (input.assigneeId !== undefined) {
        await inlineUpdateTicket({
          ticketId,
          authorId: input.authorId,
          field: "assignee",
          value: input.assigneeId,
        });
      }
      updated += 1;
    } catch (error) {
      skipped.push(error instanceof Error ? error.message : "Skipped");
    }
  }
  return { updated, held, emailed, skipped };
}

export async function saveBoardView(input: { userId: string; name: string; query: string }) {
  const name = input.name.trim();
  if (!name) throw new Error("Name the view.");
  return prisma.boardView.create({
    data: { userId: input.userId, name, query: input.query },
  });
}

export async function deleteBoardView(input: { userId: string; id: string }) {
  const view = await prisma.boardView.findUnique({ where: { id: input.id } });
  if (!view || view.userId !== input.userId) throw new Error("That view is not yours.");
  await prisma.boardView.delete({ where: { id: view.id } });
}
