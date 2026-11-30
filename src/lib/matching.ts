import { SOURCE_RANK } from "./constants";
import { normaliseEmail, normaliseName } from "./format";

export type MatchableClient = {
  id: string;
  clientCode: string;
  name: string;
  surname: string;
  company: string;
  source: string;
  emails: string[];
};

/**
 * The Anchor and Waterside Brasserie are venues of Mica Redd Ltd.
 * Match the sender name, address, or subject — not the whole body — so a
 * client mentioning the venue in passing is not reassigned.
 */
export function isAnchorOrWaterside(input: {
  fromEmail: string;
  fromName: string;
  subject: string;
}): boolean {
  const ident = `${input.fromName} ${input.fromEmail} ${input.subject}`.toLowerCase();
  if (ident.includes("waterside brasserie")) return true;
  if (/\bthe anchor\b/.test(ident)) return true;
  return false;
}

export function isMicaRedd(client: { company: string; name: string; surname: string }): boolean {
  const blob = normaliseName(`${client.company} ${client.name} ${client.surname}`);
  return blob.includes("mica redd");
}

export function matchClientByEmail(clients: MatchableClient[], email: string): MatchableClient | null {
  const needle = normaliseEmail(email);
  if (!needle || !needle.includes("@")) return null;
  const hits = clients.filter((client) =>
    client.emails.some((candidate) => normaliseEmail(candidate) === needle),
  );
  hits.sort((a, b) => (SOURCE_RANK[a.source] ?? 9) - (SOURCE_RANK[b.source] ?? 9));
  return hits[0] ?? null;
}

export function chooseClient(
  clients: MatchableClient[],
  input: { fromEmail: string; fromName: string; subject: string },
): { client: MatchableClient | null; reason: "venue" | "email" | "none" } {
  if (isAnchorOrWaterside(input)) {
    const mica = clients.find((client) => isMicaRedd(client)) ?? null;
    if (mica) return { client: mica, reason: "venue" };
  }
  const byEmail = matchClientByEmail(clients, input.fromEmail);
  if (byEmail) return { client: byEmail, reason: "email" };
  return { client: null, reason: "none" };
}
