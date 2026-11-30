import { junkDigest, newTicketsDigest, visitNeededDigest, type DigestTicket } from "@/lib/digest";
import { prisma } from "./db";
import { deliverOutbound, getMailGateway, type MailGateway } from "./mail";
import { isShadowMode } from "./settings";

function recipients(): string[] {
  return (process.env.DIGEST_TO || "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.includes("@"));
}

async function loadDigestTickets(where: Record<string, unknown>): Promise<DigestTicket[]> {
  const rows = await prisma.ticket.findMany({
    where,
    include: { client: true, assignee: true },
    orderBy: { lastActivityAt: "desc" },
    take: 100,
  });
  return rows.map((row) => ({
    number: row.number,
    subject: row.subject,
    status: row.status,
    siteLabel: row.siteLabel,
    urgency: row.urgency,
    priority: row.priority,
    assigneeName: row.assignee?.name ?? null,
    client: row.client
      ? {
          company: row.client.company,
          name: row.client.name,
          surname: row.client.surname,
          postCode: row.client.postCode,
        }
      : null,
  }));
}

export async function runDigest(
  kind: "visit" | "new" | "junk",
  gateway?: MailGateway,
): Promise<{ body: string; delivered: boolean; detail: string }> {
  const now = new Date();
  let tickets: DigestTicket[] = [];
  let subject = "";
  if (kind === "visit") {
    tickets = await loadDigestTickets({ status: "VISIT_NEEDED" });
    subject = "Visit needed";
  } else if (kind === "new") {
    tickets = await loadDigestTickets({ status: { in: ["NEW", "NEW_REPLY"] } });
    subject = "New tickets";
  } else {
    const since = new Date(now.getTime() - 24 * 3600 * 1000);
    tickets = await loadDigestTickets({ isJunk: true, createdAt: { gte: since } });
    subject = "Junk closed";
  }
  const body =
    kind === "visit"
      ? visitNeededDigest(tickets, now)
      : kind === "new"
        ? newTicketsDigest(tickets, now)
        : junkDigest(tickets, now);

  const shadow = await isShadowMode();
  const to = recipients();
  const result = await deliverOutbound({
    shadow,
    kind: "digest",
    gateway: gateway ?? getMailGateway(),
    draft: { to, subject: `[TT Support] ${subject}`, body },
  });
  const delivered = result.delivery === "SENT";
  await prisma.digestLog.create({
    data: { kind, body, delivered },
  });
  return { body, delivered, detail: to.length === 0 && result.delivery !== "SHADOW_HELD" ? "No DIGEST_TO addresses." : result.detail };
}
