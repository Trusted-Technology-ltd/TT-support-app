import { STATUSES } from "./constants";
import { clientDisplayName } from "./format";
import { isUrgentTicket } from "./stale";
import { trustPackBadge } from "./trustpack";
import { weekdayMidnightsCrossed } from "./london";

export const BOARD_GROUPS = [
  { id: "new", label: "New tickets", statuses: ["NEW", "NEW_REPLY"] },
  { id: "progress", label: "In progress", statuses: ["IN_PROGRESS"] },
  { id: "action", label: "TT action needed", statuses: ["TT_ACTION_NEEDED"] },
  { id: "visit", label: "Visit needed", statuses: ["VISIT_NEEDED"] },
  { id: "booked", label: "Visit booked", statuses: ["VISIT_BOOKED"] },
  { id: "awaiting", label: "Awaiting customer", statuses: ["AWAITING_CUSTOMER"] },
  { id: "resolved", label: "Resolved", statuses: ["RESOLVED"] },
  { id: "closed", label: "Closed", statuses: ["CLOSED"] },
] as const;

export type BoardGroupId = (typeof BOARD_GROUPS)[number]["id"];

export type BoardRow = {
  id: string;
  number: number;
  subject: string;
  status: string;
  type: string;
  priority: string;
  urgency: string;
  assigneeId: string | null;
  assigneeName: string | null;
  clientId: string | null;
  clientName: string;
  postCode: string;
  trustPack: string | null;
  tpRenewal: string | null;
  readOnly: boolean;
  raisedAt: string;
  updatedAt: string;
  timerStartedAt: string;
  timerStoppedAt: string | null;
};

export type BoardFilters = {
  q?: string;
  assigneeId?: string;
  status?: string;
  group?: string;
  type?: string;
  trustpack?: string;
  urgent?: boolean;
  mine?: boolean;
  mineId?: string;
  overdue?: boolean;
};

export type BoardSortKey =
  | "number"
  | "name"
  | "client"
  | "status"
  | "assignee"
  | "type"
  | "priority"
  | "urgency"
  | "raised"
  | "timer"
  | "updated";

const FINISHED = new Set(["RESOLVED", "CLOSED"]);

export function groupForStatus(status: string) {
  return BOARD_GROUPS.find((group) => (group.statuses as readonly string[]).includes(status)) ?? null;
}

export function isTimerOverdue(row: Pick<BoardRow, "status" | "timerStartedAt" | "timerStoppedAt">, now = new Date()): boolean {
  if (FINISHED.has(row.status) || row.timerStoppedAt) return false;
  return weekdayMidnightsCrossed(new Date(row.timerStartedAt), now) >= 3;
}

function trustPackKind(row: BoardRow, now: Date) {
  return trustPackBadge({
    trustPack: row.trustPack,
    renewal: row.tpRenewal ? new Date(row.tpRenewal) : null,
    now,
  });
}

export function rowMatches(row: BoardRow, filters: BoardFilters, now = new Date()): boolean {
  if (filters.assigneeId === "unassigned" && row.assigneeId) return false;
  if (filters.assigneeId && filters.assigneeId !== "unassigned" && row.assigneeId !== filters.assigneeId) return false;
  if (filters.mine && filters.mineId && row.assigneeId !== filters.mineId) return false;
  if (filters.status && row.status !== filters.status) return false;
  if (filters.group) {
    const group = BOARD_GROUPS.find((item) => item.id === filters.group);
    if (group && !(group.statuses as readonly string[]).includes(row.status)) return false;
  }
  if (filters.type && row.type !== filters.type) return false;
  if (filters.urgent && !isUrgentTicket(row)) return false;
  if (filters.overdue && !isTimerOverdue(row, now)) return false;
  if (filters.trustpack) {
    const badge = trustPackKind(row, now);
    if (filters.trustpack === "active" && badge.kind !== "monthly" && badge.kind !== "annual") return false;
    if (filters.trustpack === "monthly" && badge.kind !== "monthly") return false;
    if (filters.trustpack === "annual" && badge.kind !== "annual") return false;
    if (filters.trustpack === "expired" && !badge.expired) return false;
    if (filters.trustpack === "none" && badge.kind !== "none") return false;
  }
  const q = filters.q?.trim().toLowerCase();
  if (q) {
    const hay = `${row.number} tt-${row.number} ${row.subject} ${row.clientName} ${row.postCode}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function filterBoardRows(rows: BoardRow[], filters: BoardFilters, now = new Date()): BoardRow[] {
  return rows.filter((row) => rowMatches(row, filters, now));
}

function timerMs(row: BoardRow, now: Date): number {
  const end = row.timerStoppedAt ? new Date(row.timerStoppedAt) : now;
  return Math.max(0, end.getTime() - new Date(row.timerStartedAt).getTime());
}

export function sortBoardRows(rows: BoardRow[], key: BoardSortKey, direction: "asc" | "desc", now = new Date()): BoardRow[] {
  const sign = direction === "asc" ? 1 : -1;
  const statusRank = (status: string) => {
    const index = (STATUSES as readonly string[]).indexOf(status);
    return index === -1 ? 99 : index;
  };
  const value = (row: BoardRow): string | number => {
    switch (key) {
      case "number":
        return row.number;
      case "name":
        return row.subject.toLowerCase();
      case "client":
        return row.clientName.toLowerCase();
      case "status":
        return statusRank(row.status);
      case "assignee":
        return (row.assigneeName || "").toLowerCase();
      case "type":
        return row.type;
      case "priority":
        return row.priority;
      case "urgency":
        return row.urgency;
      case "raised":
        return new Date(row.raisedAt).getTime();
      case "timer":
        return timerMs(row, now);
      case "updated":
        return new Date(row.updatedAt).getTime();
      default:
        return 0;
    }
  };
  return [...rows].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (left < right) return -1 * sign;
    if (left > right) return 1 * sign;
    return a.number - b.number;
  });
}

export function groupBoardRows(rows: BoardRow[]) {
  return BOARD_GROUPS.map((group) => ({
    ...group,
    rows: rows.filter((row) => (group.statuses as readonly string[]).includes(row.status)),
  }));
}

export function boardSummary(rows: BoardRow[], now = new Date()) {
  const open = rows.filter((row) => !FINISHED.has(row.status));
  const groups = BOARD_GROUPS.filter((group) => group.id !== "resolved" && group.id !== "closed").map((group) => ({
    id: group.id,
    label: group.label,
    count: open.filter((row) => (group.statuses as readonly string[]).includes(row.status)).length,
  }));
  const byEngineer = new Map<string, number>();
  for (const row of open) {
    const name = row.assigneeName || "Unassigned";
    byEngineer.set(name, (byEngineer.get(name) ?? 0) + 1);
  }
  return {
    open: open.length,
    groups,
    overdue: open.filter((row) => isTimerOverdue(row, now)).length,
    engineers: [...byEngineer.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}

export function clientNameOf(client: { company?: string | null; name?: string | null; surname?: string | null } | null): string {
  if (!client) return "No client match";
  return clientDisplayName(client);
}
