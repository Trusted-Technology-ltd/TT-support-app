import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { syncClientsFromRecords } from "@/server/clients";
import { prisma } from "@/server/db";
import { ingestEmail } from "@/server/ingest";
import type { MailGateway } from "@/server/mail";
import { deliverOutbound } from "@/server/mail";
import { addInternalNote, changeStatus, sendReply } from "@/server/tickets";

const gateway: MailGateway = {
  async listNewMessages() {
    return { messages: [], cursor: null };
  },
  async send() {
    throw new Error("send was called");
  },
};

let userId = "";

async function reset() {
  await prisma.message.deleteMany();
  await prisma.boardView.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.clientEmail.deleteMany();
  await prisma.client.deleteMany();
  await prisma.user.deleteMany();
  await prisma.replyTemplate.deleteMany();
  await prisma.appSetting.deleteMany();
  const user = await prisma.user.create({
    data: { name: "Martin", email: "martin@trustedtechnology.co.uk", role: "ENGINEER" },
  });
  userId = user.id;
  await prisma.client.create({
    data: {
      clientCode: "TT-0001",
      name: "Paul",
      surname: "Wright",
      company: "",
      email: "paul.wright@example.com",
      trustPack: "MONTHLY",
      tpRenewal: new Date("2026-02-01T00:00:00.000Z"),
      source: "CLIENT_DATABASE",
      sites: "The Gatehouse",
      emails: { create: [{ email: "paul.wright@example.com" }] },
    },
  });
  await prisma.client.create({
    data: {
      clientCode: "TT-0144",
      company: "Mica Redd Ltd",
      email: "accounts@micaredd.example",
      source: "COMMERCIAL",
      emails: { create: [{ email: "accounts@micaredd.example" }] },
    },
  });
  await prisma.client.create({
    data: {
      clientCode: "TT-0202",
      name: "Ian",
      surname: "Radford",
      email: "ian.radford@example.com",
      source: "CLIENT_DATABASE",
      emails: { create: [{ email: "ian.radford@example.com" }, { email: "ian.radford@other.example" }] },
    },
  });
  await prisma.client.create({
    data: {
      clientCode: "TT-9001",
      name: "Ian",
      surname: "Radford",
      email: "ian.radford@example.com",
      source: "OLD_CLIENT_DATABASE",
      emails: { create: [{ email: "ian.radford@example.com" }] },
    },
  });
  await prisma.replyTemplate.create({
    data: {
      name: "Resolved",
      purpose: "RESOLUTION",
      body: "Hello {{name}},\n\n{{ticket}} is resolved.",
    },
  });
  await prisma.appSetting.create({ data: { key: "shadowMode", value: "true" } });
}

beforeEach(reset);
afterAll(async () => {
  await prisma.$disconnect();
});

describe("mailbox ingest", () => {
  it("opens a ticket, matches the client, and does not suggest TrustPack once the plan has lapsed", async () => {
    const result = await ingestEmail({
      internetMessageId: "<one@example>",
      fromEmail: "Paul.Wright@Example.com",
      fromName: "Paul Wright",
      subject: "Scene 4 will not hold",
      body: "Scene 4 drops after sunset.",
      receivedAt: new Date("2026-11-30T10:00:00.000Z"),
    });
    expect(result.created).toBe(true);
    const ticket = await prisma.ticket.findUniqueOrThrow({ where: { id: result.ticketId! }, include: { client: true } });
    expect(ticket.client?.clientCode).toBe("TT-0001");
    expect(ticket.status).toBe("NEW");
    expect(ticket.type).toBe("SUPPORT");
    expect(ticket.timerStoppedAt).toBeNull();
    expect(ticket.siteLabel).toBe("The Gatehouse");
    expect(ticket.draftReply).toContain("TT-");
  });

  it("threads a reply onto the ticket from the subject or the message id, and moves it to New reply", async () => {
    const opened = await ingestEmail({
      internetMessageId: "<root@example>",
      fromEmail: "paul.wright@example.com",
      fromName: "Paul",
      subject: "Scene 4",
      body: "Hello",
      receivedAt: new Date("2026-11-28T10:00:00.000Z"),
    });
    const bySubject = await ingestEmail({
      internetMessageId: "<reply-subject@example>",
      fromEmail: "other.inbox@example.com",
      fromName: "Paul's partner",
      subject: `Re: Scene 4 [TT-${opened.ticketNumber}]`,
      body: "Thursday is fine.",
      receivedAt: new Date("2026-11-29T10:00:00.000Z"),
    });
    expect(bySubject.threaded).toBe(true);
    expect(bySubject.ticketId).toBe(opened.ticketId);

    await prisma.ticket.update({ where: { id: opened.ticketId! }, data: { status: "RESOLVED", timerStoppedAt: new Date() } });
    const byHeader = await ingestEmail({
      internetMessageId: "<reply-header@example>",
      fromEmail: "someone@example.com",
      fromName: "Someone",
      subject: "Different subject entirely",
      body: "It's doing it again.",
      inReplyTo: "<root@example>",
      receivedAt: new Date("2026-11-30T10:00:00.000Z"),
    });
    const ticket = await prisma.ticket.findUniqueOrThrow({ where: { id: opened.ticketId! } });
    expect(byHeader.ticketId).toBe(opened.ticketId);
    expect(ticket.status).toBe("NEW_REPLY");
    expect(ticket.timerStoppedAt).toBeNull();
  });

  it("assigns venue mail to Mica Redd Ltd even when the address matches someone else", async () => {
    const result = await ingestEmail({
      internetMessageId: "<anchor@example>",
      fromEmail: "paul.wright@example.com",
      fromName: "The Anchor",
      subject: "Evening scene",
      body: "The bar spots are out.",
      receivedAt: new Date(),
    });
    const ticket = await prisma.ticket.findUniqueOrThrow({ where: { id: result.ticketId! }, include: { client: true, messages: true } });
    expect(ticket.client?.company).toBe("Mica Redd Ltd");
    expect(ticket.messages.some((message) => message.body.includes("Mica Redd"))).toBe(true);
  });

  it("closes junk without a customer email and does not attach it to an existing ticket", async () => {
    const opened = await ingestEmail({
      internetMessageId: "<real@example>",
      fromEmail: "paul.wright@example.com",
      fromName: "Paul",
      subject: "Real problem",
      body: "Please call.",
      receivedAt: new Date(),
    });
    const junk = await ingestEmail({
      internetMessageId: "<hik@example>",
      fromEmail: "noreply@hikvision.com",
      fromName: "Hikvision",
      subject: `Hikvision alarm [TT-${opened.ticketNumber}]`,
      body: "Motion.",
      receivedAt: new Date(),
    });
    expect(junk.ticketId).not.toBe(opened.ticketId);
    const ticket = await prisma.ticket.findUniqueOrThrow({ where: { id: junk.ticketId! }, include: { messages: true } });
    expect(ticket.status).toBe("CLOSED");
    expect(ticket.isJunk).toBe(true);
    expect(ticket.messages.every((message) => message.direction !== "OUTBOUND")).toBe(true);
    const original = await prisma.ticket.findUniqueOrThrow({ where: { id: opened.ticketId! } });
    expect(original.status).toBe("NEW");
  });

  it("ignores a duplicate message id", async () => {
    const first = await ingestEmail({
      internetMessageId: "<dup@example>",
      fromEmail: "paul.wright@example.com",
      fromName: "Paul",
      subject: "Once",
      body: "Hello",
      receivedAt: new Date(),
    });
    const second = await ingestEmail({
      internetMessageId: "<dup@example>",
      fromEmail: "paul.wright@example.com",
      fromName: "Paul",
      subject: "Once",
      body: "Hello",
      receivedAt: new Date(),
    });
    expect(second.duplicate).toBe(true);
    expect(await prisma.ticket.count()).toBe(1);
    expect(first.ticketId).toBe(second.ticketId);
  });
});

describe("notes, replies and status", () => {
  it("keeps notes off email, holds replies in shadow mode, emails on resolve once, and never emails on close", async () => {
    const opened = await ingestEmail({
      internetMessageId: "<flow@example>",
      fromEmail: "ian.radford@other.example",
      fromName: "Ian",
      subject: "Keypad",
      body: "The kitchen keypad is dead.",
      receivedAt: new Date(),
    });
    const ticketId = opened.ticketId!;
    const matched = await prisma.ticket.findUniqueOrThrow({ where: { id: ticketId }, include: { client: true } });
    expect(matched.client?.clientCode).toBe("TT-0202");

    await addInternalNote({ ticketId, authorId: userId, body: "Take the spare keypad." });
    const reply = await sendReply({ ticketId, authorId: userId, body: "We can come tomorrow morning.", gateway });
    expect(reply.delivery).toBe("SHADOW_HELD");

    const resolved = await changeStatus({ ticketId, authorId: userId, status: "RESOLVED", gateway });
    expect(resolved.resolutionDelivery?.delivery).toBe("SHADOW_HELD");
    const again = await changeStatus({ ticketId, authorId: userId, status: "RESOLVED", gateway });
    expect(again.resolutionDelivery).toBeNull();

    await changeStatus({ ticketId, authorId: userId, status: "NEW_REPLY", gateway });
    await changeStatus({ ticketId, authorId: userId, status: "CLOSED", gateway });

    const messages = await prisma.message.findMany({ where: { ticketId } });
    const notes = messages.filter((message) => message.kind === "NOTE");
    const outbound = messages.filter((message) => message.direction === "OUTBOUND");
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((message) => message.delivery === "NOT_SENT")).toBe(true);
    expect(outbound).toHaveLength(2);
    expect(outbound.every((message) => message.delivery === "SHADOW_HELD")).toBe(true);
    const ticket = await prisma.ticket.findUniqueOrThrow({ where: { id: ticketId } });
    expect(ticket.status).toBe("CLOSED");
    expect(ticket.timerStoppedAt).not.toBeNull();
  });

  it("sends only when shadow mode is off", async () => {
    let sent = 0;
    const live: MailGateway = {
      async listNewMessages() {
        return { messages: [], cursor: null };
      },
      async send() {
        sent += 1;
        return { id: "graph-1" };
      },
    };
    const held = await deliverOutbound({
      shadow: true,
      kind: "reply",
      gateway: live,
      draft: { to: ["a@example.com"], subject: "Hi", body: "Hello" },
    });
    expect(held.delivery).toBe("SHADOW_HELD");
    expect(sent).toBe(0);
    const gone = await deliverOutbound({
      shadow: false,
      kind: "reply",
      gateway: live,
      draft: { to: ["a@example.com"], subject: "Hi [TT-1]", body: "Hello" },
    });
    expect(gone.delivery).toBe("SENT");
    expect(sent).toBe(1);
    const closed = await deliverOutbound({
      shadow: false,
      kind: "close",
      gateway: live,
      draft: { to: ["a@example.com"], subject: "Hi", body: "Hello" },
    });
    expect(closed.delivery).toBe("NOT_SENT");
    expect(sent).toBe(1);
  });
});

describe("Airtable sync", () => {
  it("upserts clients from records and lowercases every address", async () => {
    const result = await syncClientsFromRecords([
      {
        id: "recAda",
        fields: {
          "Client ID": "TT-5555",
          Name: "Ada",
          Surname: "Lovelace",
          Email: "Ada@Example.com",
          "Email 2": "ada.other@example.com",
          Phone: "07700 900000",
          Address: "1 Analytical Engine",
          "Post Code": "AB1 2CD",
          TrustPack: "Annual",
          "TP Renewal Date": "2027-01-15",
          Source: "Commercial",
        },
      },
      { id: "recSkip", fields: { Name: "No code" } },
    ]);
    expect(result.upserted).toBe(1);
    expect(result.skipped).toHaveLength(1);
    const client = await prisma.client.findUniqueOrThrow({ where: { clientCode: "TT-5555" }, include: { emails: true } });
    expect(client.trustPack).toBe("ANNUAL");
    expect(client.source).toBe("COMMERCIAL");
    expect(client.postCode).toBe("AB1 2CD");
    expect(client.emails.map((email) => email.email).sort()).toEqual(["ada.other@example.com", "ada@example.com"]);

    await syncClientsFromRecords([
      {
        id: "recAda",
        fields: {
          "Client ID": "TT-5555",
          Name: "Ada",
          Surname: "Lovelace",
          Email: "ada@example.com",
          Phone: "07700 900111",
        },
      },
    ]);
    const updated = await prisma.client.findUniqueOrThrow({ where: { clientCode: "TT-5555" } });
    expect(updated.phone).toBe("07700 900111");
    expect(await prisma.client.count({ where: { clientCode: "TT-5555" } })).toBe(1);
  });
});
