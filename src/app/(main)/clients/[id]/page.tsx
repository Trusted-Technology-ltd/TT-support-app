import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusPill, TrustPackPill } from "@/components/pills";
import { clientDisplayName, formatDay, formatTicketNumber } from "@/lib/format";
import { prisma } from "@/server/db";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      emails: true,
      tickets: { orderBy: { lastActivityAt: "desc" }, take: 50 },
    },
  });
  if (!client) notFound();
  const sites = client.sites.split("\n").map((site) => site.trim()).filter(Boolean);

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/clients" className="text-sm font-semibold text-teal-dark">
        Clients
      </Link>
      <p className="mt-3 text-sm font-semibold text-mute">{client.clientCode}</p>
      <h1 className="mt-1 font-display text-3xl">{clientDisplayName(client)}</h1>
      <div className="mt-3">
        <TrustPackPill trustPack={client.trustPack} renewal={client.tpRenewal} />
      </div>
      <dl className="mt-4 space-y-3 rounded-3xl border border-line bg-card p-4 text-sm">
        <Row label="Plan renewal" value={client.tpRenewal ? formatDay(client.tpRenewal) : "No renewal date"} />
        <Row label="Phone" value={client.phone || "—"} href={client.phone ? `tel:${client.phone.replace(/\s+/g, "")}` : undefined} />
        <Row label="Email" value={client.emails.map((email) => email.email).join(", ") || client.email || "—"} />
        <Row label="Address" value={[client.address, client.postCode].filter(Boolean).join(", ") || "—"} />
        <Row label="Sites" value={sites.length ? sites.join(", ") : "—"} />
        <Row label="Source" value={client.source.replaceAll("_", " ").toLowerCase()} />
      </dl>
      <h2 className="mt-6 text-sm font-semibold uppercase tracking-wide text-mute">Tickets</h2>
      <ul className="mt-3 space-y-2">
        {client.tickets.length === 0 ? <li className="text-sm text-mute">No tickets yet.</li> : null}
        {client.tickets.map((ticket) => (
          <li key={ticket.id}>
            <Link href={`/tickets/${ticket.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3">
              <span>
                <span className="block font-semibold">
                  {formatTicketNumber(ticket.number)} · {ticket.subject}
                </span>
                <span className="text-sm text-mute">{ticket.siteLabel}</span>
              </span>
              <StatusPill status={ticket.status} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Row({ label, value, href }: { label: string; value: string; href?: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-mute">{label}</dt>
      <dd className="mt-0.5">
        {href ? (
          <a href={href} className="font-semibold text-teal-dark">
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}
