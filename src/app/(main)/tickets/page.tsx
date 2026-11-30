import Link from "next/link";
import { DesktopBoardRedirect } from "@/components/desktop-board-redirect";
import { StatusPill, TrustPackPill } from "@/components/pills";
import { FILTERS } from "@/lib/constants";
import { clientDisplayName, formatTicketNumber } from "@/lib/format";
import { isStale, isUrgentTicket } from "@/lib/stale";
import { timerState } from "@/lib/timer";
import { requireUser } from "@/server/guard";
import { listTickets } from "@/server/queries";

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const filter = params.filter || "open";
  const q = params.q || "";
  const tickets = await listTickets(filter, q, user.id);

  return (
    <div>
      <DesktopBoardRedirect enabled={user.role !== "ENGINEER"} />
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Tickets</h1>
          <p className="mt-1 text-sm text-mute">{tickets.length} shown</p>
        </div>
        <div className="flex gap-2">
          {user.role !== "ENGINEER" ? (
            <Link href="/board" className="min-h-11 border border-ink px-4 py-2 text-sm font-semibold">
              Office board
            </Link>
          ) : null}
          <Link href="/tickets/new" className="min-h-11 bg-teal px-4 py-2 text-sm font-semibold text-white">
            New
          </Link>
        </div>
      </div>

      <form action="/tickets" className="mt-4 flex gap-2">
        <input type="hidden" name="filter" value={filter} />
        <label className="sr-only" htmlFor="q">
          Search by client, postcode or TT number
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Client, postcode or TT number"
          className="min-h-12 w-full rounded-2xl border border-line bg-card px-4 text-base"
        />
        <button type="submit" className="min-h-12 rounded-2xl bg-ink px-4 text-sm font-semibold text-white">
          Search
        </button>
      </form>

      <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map((item) => {
          const active = filter === item.id;
          const href = `/tickets?filter=${item.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
          return (
            <Link
              key={item.id}
              href={href}
              className={`whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold ${active ? "bg-ink text-white" : "bg-card text-ink"}`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      <ul className="mt-4 space-y-3">
        {tickets.length === 0 ? (
          <li className="rounded-3xl border border-dashed border-line bg-card px-4 py-10 text-center text-mute">
            Nothing in this list. Try another filter, or raise a ticket.
          </li>
        ) : null}
        {tickets.map((ticket) => {
          const timer = timerState({
            startedAt: ticket.timerStartedAt,
            stoppedAt: ticket.timerStoppedAt,
            status: ticket.status,
          });
          const urgent = isUrgentTicket(ticket);
          const stale = isStale({ lastActivityAt: ticket.lastActivityAt, status: ticket.status });
          const who = ticket.client ? clientDisplayName(ticket.client) : "No client match";
          return (
            <li key={ticket.id}>
              <Link href={`/tickets/${ticket.id}`} className="block rounded-3xl border border-line bg-card p-4 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold">
                    {formatTicketNumber(ticket.number)}
                    {ticket.siteLabel ? ` · ${ticket.siteLabel}` : ""}
                  </p>
                  <p className="shrink-0 text-sm font-semibold text-teal-dark">{timer.short}</p>
                </div>
                <p className="mt-1 text-sm text-mute">
                  {who}
                  {ticket.client?.postCode ? ` · ${ticket.client.postCode}` : ""}
                  {ticket.assignee ? ` · ${ticket.assignee.name}` : ""}
                </p>
                <p className="mt-2 line-clamp-2 text-base">{ticket.summary || ticket.subject}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <StatusPill status={ticket.status} />
                  {ticket.client ? <TrustPackPill trustPack={ticket.client.trustPack} renewal={ticket.client.tpRenewal} compact /> : null}
                  {urgent ? <span className="rounded-full bg-rose-soft px-2.5 py-1 text-xs font-semibold text-rose">Urgent</span> : null}
                  {stale ? <span className="rounded-full bg-amber-soft px-2.5 py-1 text-xs font-semibold text-amber">No update 3+ days</span> : null}
                  {ticket.isJunk ? <span className="rounded-full bg-line px-2.5 py-1 text-xs font-semibold text-mute">Junk</span> : null}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
