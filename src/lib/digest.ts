import { STATUS_LABEL, type Status } from "./constants";
import { clientDisplayName, formatTicketNumber } from "./format";

export type DigestTicket = {
  number: number;
  subject: string;
  status: string;
  siteLabel: string;
  urgency: string;
  priority: string;
  client: { company: string; name: string; surname: string; postCode: string } | null;
  assigneeName: string | null;
};

function line(ticket: DigestTicket): string {
  const who = ticket.client ? clientDisplayName(ticket.client) : "No client match";
  const post = ticket.client?.postCode ? ` · ${ticket.client.postCode}` : "";
  const status = STATUS_LABEL[ticket.status as Status] ?? ticket.status;
  const owner = ticket.assigneeName ? ` · ${ticket.assigneeName}` : "";
  const place = ticket.siteLabel ? ` · ${ticket.siteLabel}` : "";
  return `• ${formatTicketNumber(ticket.number)}${place} — ${who}${post} — ${ticket.subject} (${status}${owner})`;
}

export function visitNeededDigest(tickets: DigestTicket[], generatedAt: Date): string {
  const header = `Visit needed — ${generatedAt.toISOString()}`;
  if (tickets.length === 0) return `${header}\n\nNo tickets are waiting on a visit.`;
  return `${header}\n\n${tickets.length} ticket${tickets.length === 1 ? "" : "s"} need a visit:\n\n${tickets.map(line).join("\n")}`;
}

export function newTicketsDigest(tickets: DigestTicket[], generatedAt: Date): string {
  const header = `New tickets — ${generatedAt.toISOString()}`;
  if (tickets.length === 0) return `${header}\n\nNo new tickets.`;
  return `${header}\n\n${tickets.length} new or newly replied:\n\n${tickets.map(line).join("\n")}`;
}

export function junkDigest(tickets: DigestTicket[], generatedAt: Date): string {
  const header = `Closed as junk — ${generatedAt.toISOString()}`;
  if (tickets.length === 0) return `${header}\n\nNo junk was closed in this period.`;
  return `${header}\n\nThese were closed automatically and nobody was emailed:\n\n${tickets.map(line).join("\n")}`;
}
