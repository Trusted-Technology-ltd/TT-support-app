import { isPriority, isStatus, isTicketType, isUrgency, type Status } from "./constants";

const STATUS_FROM_LABEL: Record<string, Status> = {
  NEW: "NEW",
  "NEW REPLY": "NEW_REPLY",
  "IN PROGRESS": "IN_PROGRESS",
  "TT ACTION NEEDED": "TT_ACTION_NEEDED",
  "AWAITING CUSTOMER": "AWAITING_CUSTOMER",
  "VISIT NEEDED": "VISIT_NEEDED",
  "VISIT BOOKED": "VISIT_BOOKED",
  RESOLVED: "RESOLVED",
  CLOSED: "CLOSED",
};

const TYPE_FROM_LABEL: Record<string, string> = {
  TRUSTPACK: "TRUSTPACK",
  SUPPORT: "SUPPORT",
  "UNDER WARRANTY": "UNDER_WARRANTY",
  QUOTE: "QUOTE",
  NONE: "NONE",
};

export type MondayUpdate = {
  body: string;
  createdAt?: string;
  kind?: "note" | "reply" | "email";
  direction?: "INBOUND" | "OUTBOUND" | "INTERNAL";
  fromEmail?: string;
};

export type MondayTicket = {
  mondayId?: string;
  ticketNumber?: string | number;
  name?: string;
  subject?: string;
  status?: string;
  type?: string;
  priority?: string;
  urgency?: string;
  clientCode?: string;
  assigneeEmail?: string;
  createdAt?: string;
  resolvedAt?: string;
  historical?: boolean;
  site?: string;
  summary?: string;
  cases?: string;
  faultyEquipmentRef?: string;
  updates?: MondayUpdate[];
};

export function mapMondayStatus(raw: string | undefined): Status {
  if (!raw) return "NEW";
  const key = raw.trim().toUpperCase();
  if (STATUS_FROM_LABEL[key]) return STATUS_FROM_LABEL[key];
  const underscored = key.replace(/\s+/g, "_");
  if (isStatus(underscored)) return underscored;
  return "NEW";
}

export function mapMondayType(raw: string | undefined): string {
  if (!raw) return "SUPPORT";
  const key = raw.trim().toUpperCase();
  if (TYPE_FROM_LABEL[key]) return TYPE_FROM_LABEL[key];
  const underscored = key.replace(/\s+/g, "_");
  if (isTicketType(underscored)) return underscored;
  return "SUPPORT";
}

export function parseMondayNumber(raw: string | number | undefined): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (!raw) return null;
  const match = String(raw).match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

export function mapMondayTicket(row: MondayTicket): {
  number: number;
  subject: string;
  status: Status;
  type: string;
  priority: string;
  urgency: string;
  readOnly: boolean;
  timerStoppedAt: Date | null;
} | { error: string } {
  const number = parseMondayNumber(row.ticketNumber);
  if (!number) return { error: "Ticket number is missing" };
  const status = mapMondayStatus(row.status);
  const historical = row.historical === true || status === "CLOSED";
  const resolvedAt = row.resolvedAt ? new Date(row.resolvedAt) : null;
  const priority = row.priority && isPriority(row.priority.toUpperCase()) ? row.priority.toUpperCase() : "NORMAL";
  const urgency = row.urgency && isUrgency(row.urgency.toUpperCase()) ? row.urgency.toUpperCase() : "STANDARD";
  return {
    number,
    subject: (row.subject || row.name || `Imported ${number}`).trim(),
    status,
    type: mapMondayType(row.type),
    priority,
    urgency,
    readOnly: historical,
    timerStoppedAt: status === "RESOLVED" || status === "CLOSED" ? resolvedAt ?? new Date(row.createdAt || Date.now()) : null,
  };
}
