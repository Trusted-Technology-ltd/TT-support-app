import Link from "next/link";
import { prepareDigest } from "@/app/actions";
import { TYPE_LABEL, type TicketType } from "@/lib/constants";
import { clientDisplayName, formatDuration, formatTicketNumber } from "@/lib/format";
import { prisma } from "@/server/db";
import { buildStats } from "@/server/stats";

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const params = await searchParams;
  const stats = await buildStats();
  const digests = await prisma.digestLog.findMany({ orderBy: { createdAt: "desc" }, take: 5 });

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl">Stats</h1>
      <p className="mt-1 text-sm text-mute">
        {stats.openCount} open · {stats.resolvedCount} finished with a timer · averages ignore junk
      </p>
      {params.notice ? <p className="mt-4 rounded-2xl bg-teal-soft px-4 py-3 text-sm text-teal-dark">{params.notice}</p> : null}
      {params.error ? <p className="mt-4 rounded-2xl bg-rose-soft px-4 py-3 text-sm text-rose">{params.error}</p> : null}

      <section className="mt-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-mute">Average time by engineer</h2>
        <ul className="mt-2 space-y-2">
          {stats.byEngineer.length === 0 ? <li className="text-sm text-mute">No resolved tickets yet.</li> : null}
          {stats.byEngineer.map((row) => (
            <li key={row.key} className="flex items-center justify-between rounded-2xl bg-card px-4 py-3">
              <span className="font-semibold">{row.key}</span>
              <span className="text-sm text-mute">
                {formatDuration(row.averageMs)} · {row.count}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-mute">Average time by type</h2>
        <ul className="mt-2 space-y-2">
          {stats.byType.map((row) => (
            <li key={row.key} className="flex items-center justify-between rounded-2xl bg-card px-4 py-3">
              <span className="font-semibold">{TYPE_LABEL[row.key as TicketType] ?? row.key}</span>
              <span className="text-sm text-mute">
                {formatDuration(row.averageMs)} · {row.count}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <FlagList title="Urgent" tickets={stats.urgent} empty="No urgent tickets open." />
      <FlagList title="No update for 3 working days" tickets={stats.stale} empty="Nothing has gone quiet." />

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-mute">Digests</h2>
        <p className="mt-1 text-sm text-mute">
          Visit needed is prepared for weekday mornings, plus a new-ticket summary and a junk list. In shadow mode they are stored here and not emailed.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <DigestButton kind="visit" label="Visit needed" />
          <DigestButton kind="new" label="New tickets" />
          <DigestButton kind="junk" label="Junk closed" />
        </div>
        <ul className="mt-3 space-y-2">
          {digests.map((digest) => (
            <li key={digest.id} className="rounded-2xl bg-card px-4 py-3">
              <p className="text-sm font-semibold">
                {digest.kind} · {digest.delivered ? "emailed" : "not emailed"}
              </p>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-relaxed text-mute">{digest.body}</pre>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function DigestButton({ kind, label }: { kind: string; label: string }) {
  return (
    <form action={prepareDigest}>
      <input type="hidden" name="kind" value={kind} />
      <button type="submit" className="min-h-11 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">
        {label}
      </button>
    </form>
  );
}

function FlagList({
  title,
  tickets,
  empty,
}: {
  title: string;
  tickets: { id: string; number: number; subject: string; client: { company: string; name: string; surname: string } | null }[];
  empty: string;
}) {
  return (
    <section className="mt-5">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-mute">{title}</h2>
      <ul className="mt-2 space-y-2">
        {tickets.length === 0 ? <li className="text-sm text-mute">{empty}</li> : null}
        {tickets.map((ticket) => (
          <li key={ticket.id}>
            <Link href={`/tickets/${ticket.id}`} className="block rounded-2xl bg-card px-4 py-3">
              <span className="font-semibold">{formatTicketNumber(ticket.number)}</span>
              <span className="text-sm text-mute">
                {" "}
                · {ticket.client ? clientDisplayName(ticket.client) : "No client"} · {ticket.subject}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
