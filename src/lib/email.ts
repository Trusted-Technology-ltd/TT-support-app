import { formatWhen } from "./format";

export function applyTemplate(body: string, vars: { ticket: string; name: string }): string {
  return body.replaceAll("{{ticket}}", vars.ticket).replaceAll("{{name}}", vars.name);
}

export function signatureFor(name: string, mode: string | undefined): string {
  if (mode === "generic") return "Trusted Technology\nsupport@trustedtechnology.co.uk";
  const who = name.trim() || "Trusted Technology";
  return `${who}\nTrusted Technology`;
}

export function quoteEmail(input: {
  fromName: string;
  fromEmail: string;
  sentAt: Date;
  body: string;
}): string {
  const who = input.fromName || input.fromEmail || "the client";
  const quoted = input.body
    .trim()
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  return `On ${formatWhen(input.sentAt)}, ${who} wrote:\n${quoted}`;
}

export function composeOutbound(input: {
  typed: string;
  signature: string;
  quote?: string | null;
}): string {
  const parts = [input.typed.trim(), input.signature.trim()];
  if (input.quote?.trim()) parts.push(input.quote.trim());
  return parts.filter(Boolean).join("\n\n");
}

export function mentionsUrgent(subject: string): boolean {
  return /\burgent\b/i.test(subject);
}
