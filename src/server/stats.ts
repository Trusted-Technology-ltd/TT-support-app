import { groupAverages } from "@/lib/timer";
import { isStale, isUrgentTicket } from "@/lib/stale";
import { prisma } from "./db";

export async function buildStats() {
  const [stopped, open] = await Promise.all([
    prisma.ticket.findMany({
      where: { timerStoppedAt: { not: null }, isJunk: false },
      include: { assignee: true },
    }),
    prisma.ticket.findMany({
      where: { status: { notIn: ["RESOLVED", "CLOSED"] } },
      include: { client: true, assignee: true },
      orderBy: { lastActivityAt: "asc" },
      take: 300,
    }),
  ]);
  const samples = stopped.map((ticket) => ({
    engineer: ticket.assignee?.name ?? "Unassigned",
    type: ticket.type,
    ms: ticket.timerStoppedAt!.getTime() - ticket.timerStartedAt.getTime(),
  }));
  const now = new Date();
  const stale = open.filter((ticket) => isStale({ lastActivityAt: ticket.lastActivityAt, status: ticket.status, now }));
  const urgent = open.filter((ticket) =>
    isUrgentTicket({ urgency: ticket.urgency, priority: ticket.priority, status: ticket.status }),
  );
  return {
    byEngineer: groupAverages(samples.map((sample) => ({ key: sample.engineer, ms: sample.ms }))),
    byType: groupAverages(samples.map((sample) => ({ key: sample.type, ms: sample.ms }))),
    resolvedCount: stopped.length,
    openCount: open.length,
    stale,
    urgent,
  };
}
