import { ticketNumberFromSubject } from "./format";

export function threadLookup(input: {
  subject: string;
  inReplyTo?: string | null;
  references?: string[] | null;
}): { ticketNumber: number | null; messageIds: string[] } {
  const ids = new Set<string>();
  const reply = input.inReplyTo?.trim();
  if (reply) ids.add(reply);
  for (const ref of input.references ?? []) {
    const trimmed = ref.trim();
    if (trimmed) ids.add(trimmed);
  }
  return { ticketNumber: ticketNumberFromSubject(input.subject), messageIds: [...ids] };
}

export function replySubject(original: string, ticketNumber: number): string {
  const token = `[TT-${ticketNumber}]`;
  let subject = original.trim() || "Your support request";
  if (!/\[TT-\d+\]/i.test(subject)) subject = `${subject} ${token}`;
  if (!/^re:/i.test(subject)) subject = `Re: ${subject}`;
  return subject;
}

export function splitReferences(header: string | null | undefined): string[] {
  if (!header) return [];
  return header.split(/\s+/).map((part) => part.trim()).filter(Boolean);
}
