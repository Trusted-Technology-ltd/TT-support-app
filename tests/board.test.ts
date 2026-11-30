import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { boardSummary, filterBoardRows, groupBoardRows, isTimerOverdue, sortBoardRows, type BoardRow } from "@/lib/board";
import { prisma } from "@/server/db";
import { bulkUpdateTickets, inlineUpdateTicket, saveBoardView } from "@/server/board";
import type { MailGateway } from "@/server/mail";
import { ingestEmail } from "@/server/ingest";

const gateway: MailGateway = {
  async listNewMessages() {
    return { messages: [], cursor: null };
  },
  async send() {
    throw new Error("send was called");
  },
};

let authorId = "";
let otherId = "";

async function reset() {
  await prisma.replyTemplate.deleteMany();
  await prisma.message.deleteMany();
  await prisma.boardView.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.clientEmail.deleteMany();
  await prisma.client.deleteMany();
  await prisma.user.deleteMany();
  const author = await prisma.user.create({ data: { name: "Lindsey Stevenson", email: "lindsey@example.com", role: "ADMIN" } });
  const other = await prisma.user.create({ data: { name: "Martin", email: "martin@example.com", role: "ENGINEER" } });
  authorId = author.id;
  otherId = other.id;
  await prisma.client.create({
    data: {
      clientCode: "TT-0001",
      name: "Paul",
      surname: "Wright",
      email: "paul.wright@example.com",
      trustPack: "MONTHLY",
      tpRenewal: new Date("2026-02-01T00:00:00.000Z"),
      source: "CLIENT_DATABASE",
      emails: { create: [{ email: "paul.wright@example.com" }] },
    },
  });
  await prisma.replyTemplate.create({
    data: { name: "Resolved", purpose: "RESOLUTION", body: "Hello {{name}}, {{ticket}} is resolved." },
  });
}

beforeEach(reset);
afterAll(async () => {
  await prisma.$disconnect();
});

async function openTicket(subject = "Scene will not hold") {
  const result = await ingestEmail({
    internetMessageId: `<${crypto.randomUUID()}@example>`,
    fromEmail: "paul.wright@example.com",
    fromName: "Paul Wright",
    subject,
    body: "Please take a look.",
    receivedAt: new Date(),
  });
  return result.ticketId!;
}

describe("board grouping", () => {
  it("puts new replies in New tickets and counts open work", () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const rows = [
      row({ status: "NEW", number: 1 }),
      row({ status: "NEW_REPLY", number: 2 }),
      row({ status: "VISIT_NEEDED", number: 3, urgency: "URGENT" }),
      row({ status: "RESOLVED", number: 4 }),
    ];
    const groups = groupBoardRows(rows);
    expect(groups.find((group) => group.id === "new")?.rows.map((item) => item.number)).toEqual([1, 2]);
    expect(groups.find((group) => group.id === "visit")?.rows).toHaveLength(1);
    const summary = boardSummary(rows, now);
    expect(summary.open).toBe(3);
    expect(summary.groups.find((group) => group.id === "new")?.count).toBe(2);
    const urgent = filterBoardRows(rows, { urgent: true }, now);
    expect(urgent.map((item) => item.number)).toEqual([3]);
    const byNumber = sortBoardRows(rows, "number", "desc", now).map((item) => item.number);
    expect(byNumber).toEqual([4, 3, 2, 1]);
  });

  it("marks a running timer overdue after three working days", () => {
    const now = new Date("2026-11-26T15:00:00.000Z");
    const overdue = row({
      status: "IN_PROGRESS",
      timerStartedAt: "2026-11-23T15:00:00.000Z",
    });
    expect(isTimerOverdue(overdue, now)).toBe(true);
    expect(isTimerOverdue({ ...overdue, status: "RESOLVED", timerStoppedAt: now.toISOString() }, now)).toBe(false);
  });
});

describe("inline edits and bulk actions", () => {
  it("changes type, priority, urgency and assignee without emailing", async () => {
    const ticketId = await openTicket();
    await inlineUpdateTicket({ ticketId, authorId, field: "type", value: "QUOTE" });
    await inlineUpdateTicket({ ticketId, authorId, field: "priority", value: "HIGH" });
    await inlineUpdateTicket({ ticketId, authorId, field: "urgency", value: "URGENT" });
    await inlineUpdateTicket({ ticketId, authorId, field: "assignee", value: otherId });
    const ticket = await prisma.ticket.findUniqueOrThrow({ where: { id: ticketId } });
    expect(ticket.type).toBe("QUOTE");
    expect(ticket.priority).toBe("HIGH");
    expect(ticket.urgency).toBe("URGENT");
    expect(ticket.assigneeId).toBe(otherId);
    expect(ticket.status).toBe("NEW");
    expect(await prisma.message.count({ where: { ticketId, direction: "OUTBOUND" } })).toBe(0);
  });

  it("refuses resolved and closed until they are confirmed, then follows the email rules", async () => {
    const ticketId = await openTicket();
    await expect(inlineUpdateTicket({ ticketId, authorId, field: "status", value: "RESOLVED" })).rejects.toThrow(/Confirm/);
    await expect(inlineUpdateTicket({ ticketId, authorId, field: "status", value: "CLOSED" })).rejects.toThrow(/Confirm/);

    const resolved = await inlineUpdateTicket({
      ticketId,
      authorId,
      field: "status",
      value: "RESOLVED",
      confirm: true,
      gateway,
    });
    expect(resolved.resolutionDelivery?.delivery).toBe("SHADOW_HELD");
    await inlineUpdateTicket({ ticketId, authorId, field: "status", value: "RESOLVED", confirm: true, gateway });
    expect(await prisma.message.count({ where: { ticketId, direction: "OUTBOUND" } })).toBe(1);

    await inlineUpdateTicket({ ticketId, authorId, field: "status", value: "CLOSED", confirm: true, gateway });
    const ticket = await prisma.ticket.findUniqueOrThrow({ where: { id: ticketId } });
    expect(ticket.status).toBe("CLOSED");
    expect(await prisma.message.count({ where: { ticketId, direction: "OUTBOUND" } })).toBe(1);
  });

  it("bulk-assigns, and bulk-close never emails", async () => {
    const first = await openTicket("First");
    const second = await openTicket("Second");
    const assigned = await bulkUpdateTickets({
      ticketIds: [first, second],
      authorId,
      assigneeId: otherId,
      gateway,
    });
    expect(assigned.updated).toBe(2);
    expect(assigned.held).toBe(0);
    const owners = await prisma.ticket.findMany({ where: { id: { in: [first, second] } } });
    expect(owners.every((ticket) => ticket.assigneeId === otherId)).toBe(true);

    await expect(
      bulkUpdateTickets({ ticketIds: [first, second], authorId, status: "CLOSED", gateway }),
    ).rejects.toThrow(/Confirm/);

    const closed = await bulkUpdateTickets({
      ticketIds: [first, second],
      authorId,
      status: "CLOSED",
      confirm: true,
      gateway,
    });
    expect(closed.updated).toBe(2);
    expect(closed.held).toBe(0);
    expect(closed.emailed).toBe(0);
    const outbound = await prisma.message.count({ where: { ticketId: { in: [first, second] }, direction: "OUTBOUND" } });
    expect(outbound).toBe(0);
    const statuses = await prisma.ticket.findMany({ where: { id: { in: [first, second] } } });
    expect(statuses.every((ticket) => ticket.status === "CLOSED")).toBe(true);
  });

  it("bulk resolve records one held email per ticket and does not send a second", async () => {
    const first = await openTicket("One");
    const second = await openTicket("Two");
    const once = await bulkUpdateTickets({
      ticketIds: [first, second],
      authorId,
      status: "RESOLVED",
      confirm: true,
      gateway,
    });
    expect(once.held).toBe(2);
    expect(once.emailed).toBe(0);
    const again = await bulkUpdateTickets({
      ticketIds: [first, second],
      authorId,
      status: "RESOLVED",
      confirm: true,
      gateway,
    });
    expect(again.held).toBe(0);
    expect(await prisma.message.count({ where: { direction: "OUTBOUND" } })).toBe(2);
  });

  it("saves a named view for that person only", async () => {
    const view = await saveBoardView({ userId: authorId, name: "Visits", query: "group=visit" });
    expect(view.query).toBe("group=visit");
    const stored = await prisma.boardView.findMany({ where: { userId: authorId } });
    expect(stored).toHaveLength(1);
  });
});

function row(overrides: Partial<BoardRow> = {}): BoardRow {
  return {
    id: overrides.id || crypto.randomUUID(),
    number: overrides.number ?? 1,
    subject: overrides.subject || "Subject",
    status: overrides.status || "NEW",
    type: overrides.type || "SUPPORT",
    priority: overrides.priority || "NORMAL",
    urgency: overrides.urgency || "STANDARD",
    assigneeId: overrides.assigneeId ?? null,
    assigneeName: overrides.assigneeName ?? "Martin",
    clientId: overrides.clientId ?? null,
    clientName: overrides.clientName || "Paul Wright",
    postCode: overrides.postCode || "SO23 9AA",
    trustPack: overrides.trustPack ?? null,
    tpRenewal: overrides.tpRenewal ?? null,
    readOnly: overrides.readOnly ?? false,
    raisedAt: overrides.raisedAt || "2026-11-30T10:00:00.000Z",
    updatedAt: overrides.updatedAt || "2026-11-30T10:00:00.000Z",
    timerStartedAt: overrides.timerStartedAt || "2026-11-30T10:00:00.000Z",
    timerStoppedAt: overrides.timerStoppedAt ?? null,
  };
}
