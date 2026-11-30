import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { containsFilter, clientSearchWhere } from "@/lib/search";
import { prisma } from "@/server/db";
import { listTickets } from "@/server/queries";

describe("containsFilter", () => {
  it("asks Postgres for a case-insensitive match and leaves SQLite on plain contains", () => {
    expect(containsFilter("Paul", "file:./dev.db")).toEqual({ contains: "Paul" });
    expect(containsFilter("Paul", "postgresql://user:pass@db.supabase.co:5432/postgres")).toEqual({
      contains: "Paul",
      mode: "insensitive",
    });
    expect(containsFilter("Paul", "postgres://user:pass@localhost/tt").mode).toBe("insensitive");
  });
});

describe("ticket and client search", () => {
  let userId = "";

  beforeEach(async () => {
    await prisma.message.deleteMany();
    await prisma.boardView.deleteMany();
    await prisma.ticket.deleteMany();
    await prisma.clientEmail.deleteMany();
    await prisma.client.deleteMany();
    await prisma.user.deleteMany();
    const user = await prisma.user.create({
      data: { name: "Lindsey Stevenson", email: "lindsey@example.com", role: "ADMIN" },
    });
    userId = user.id;
    const client = await prisma.client.create({
      data: {
        clientCode: "TT-0001",
        name: "Paul",
        surname: "Wright",
        company: "",
        email: "Paul.Wright@Example.com",
        postCode: "SO23 9AA",
        source: "CLIENT_DATABASE",
        emails: { create: [{ email: "paul.wright@example.com" }] },
      },
    });
    await prisma.ticket.create({
      data: {
        number: 1797,
        subject: "Scene 4 will not hold",
        summary: "Lighting scene drops out",
        status: "NEW",
        clientId: client.id,
        timerStartedAt: new Date(),
        lastActivityAt: new Date(),
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("matches a different case on SQLite, using the same filter shape Postgres makes insensitive", async () => {
    const byClient = await listTickets("all", "PAUL", userId);
    const bySubject = await listTickets("all", "scene", userId);
    expect(byClient.map((ticket) => ticket.number)).toEqual([1797]);
    expect(bySubject.map((ticket) => ticket.number)).toEqual([1797]);

    const clients = await prisma.client.findMany({ where: clientSearchWhere("wright") });
    expect(clients.map((client) => client.clientCode)).toEqual(["TT-0001"]);
    const byEmail = await prisma.client.findMany({ where: clientSearchWhere("PAUL.WRIGHT@example.com") });
    expect(byEmail).toHaveLength(1);
  });
});
