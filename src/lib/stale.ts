import { weekdayMidnightsCrossed } from "./london";

const QUIET = new Set(["RESOLVED", "CLOSED"]);

export function isStale(input: { lastActivityAt: Date; status: string; now?: Date }): boolean {
  if (QUIET.has(input.status)) return false;
  const now = input.now ?? new Date();
  return weekdayMidnightsCrossed(input.lastActivityAt, now) >= 3;
}

export function isUrgentTicket(input: { urgency: string; priority: string; status: string }): boolean {
  if (QUIET.has(input.status)) return false;
  return input.urgency === "URGENT" || input.priority === "URGENT" || input.priority === "HIGH";
}
