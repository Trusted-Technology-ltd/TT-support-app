export function stripQuotedReply(body: string): string {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const kept: string[] = [];
  for (const line of lines) {
    if (/^>/.test(line.trim())) break;
    if (/^on .+ wrote:$/i.test(line.trim())) break;
    if (/^from:\s/i.test(line.trim()) && kept.length > 2) break;
    kept.push(line);
  }
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function summariseEmail(subject: string, body: string): string {
  const cleaned = stripQuotedReply(body).replace(/\s+/g, " ").trim();
  const sentence = cleaned.split(/(?<=[.!?])\s+/)[0] ?? "";
  const text = (sentence || subject).trim();
  if (!text) return "No summary";
  return text.length > 180 ? `${text.slice(0, 177)}…` : text;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function draftHoldingReply(firstName: string | null, ticketNumber: string): string {
  const hello = firstName ? `Hello ${firstName}` : "Hello";
  return `${hello},\n\nThank you for emailing Trusted Technology. We've logged this as ${ticketNumber} and will come back to you shortly.\n`;
}
