export type JunkInput = { fromEmail: string; fromName: string; subject: string };

/**
 * Automated noise only. A person writing about a UniFi access point is not junk.
 * Matched mail is closed without emailing anyone.
 */
export function classifyJunk(input: JunkInput): string | null {
  const from = `${input.fromEmail} ${input.fromName}`.toLowerCase();
  const subject = input.subject.toLowerCase();

  if (
    from.includes("hikvision") ||
    from.includes("hik-connect") ||
    from.includes("@hikvision.com") ||
    subject.startsWith("hikvision") ||
    subject.includes("hik-connect")
  ) {
    return "Hikvision portal";
  }

  const unifiSender =
    from.includes("@ui.com") ||
    from.includes("alerts@unifi") ||
    /unifi.*(alert|noreply|no-reply)/.test(from) ||
    /(alert|noreply|no-reply).*unifi/.test(from);
  if (unifiSender || subject.includes("unifi alert") || subject.includes("unifi network alert")) {
    return "UniFi alert";
  }

  if (/\bemcs\b/i.test(input.subject) || from.includes("emcs")) {
    return "EMCS report";
  }

  return null;
}
