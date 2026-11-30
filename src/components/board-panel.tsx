import Link from "next/link";
import { saveNote, saveReply } from "@/app/actions";
import { ReplyBox } from "@/components/reply-box";
import { StatusPill, TrustPackPill } from "@/components/pills";
import { clientDisplayName, formatTicketNumber, formatWhen } from "@/lib/format";
import { timerState } from "@/lib/timer";
import type { Client, Message, Ticket, User } from "@prisma/client";

type PanelTicket = Ticket & {
  client: Client | null;
  assignee: User | null;
  messages: (Message & { author: User | null })[];
};

export function BoardPanel({
  ticket,
  shadow,
  returnTo,
  templates,
}: {
  ticket: PanelTicket;
  shadow: boolean;
  returnTo: string;
  templates: { id: string; name: string; body: string }[];
}) {
  const timer = timerState({
    startedAt: ticket.timerStartedAt,
    stoppedAt: ticket.timerStoppedAt,
    status: ticket.status,
  });
  const params = new URLSearchParams(returnTo.split("?")[1] || "");
  params.delete("ticket");
  params.delete("notice");
  params.delete("error");
  const closeQuery = params.toString();
  const closeHref = closeQuery ? `/board?${closeQuery}` : "/board";

  return (
    <aside className="fixed bottom-0 right-0 top-28 z-30 flex w-[min(100%,440px)] flex-col border-l border-line bg-white shadow-card">
      <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-dark">{formatTicketNumber(ticket.number)}</p>
          <h2 className="font-display text-2xl leading-tight">{ticket.subject}</h2>
        </div>
        <Link href={closeHref} className="border border-line px-2 py-1 text-sm font-semibold" aria-label="Close panel">
          Close
        </Link>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <div className="border border-line p-3">
          {ticket.client ? (
            <>
              <Link href={`/clients/${ticket.client.id}`} className="font-semibold">
                {clientDisplayName(ticket.client)}
              </Link>
              <p className="text-sm text-mute">{ticket.client.clientCode}</p>
              <div className="mt-2">
                <TrustPackPill trustPack={ticket.client.trustPack} renewal={ticket.client.tpRenewal} />
              </div>
              <p className="mt-2 text-sm">{[ticket.client.address, ticket.client.postCode].filter(Boolean).join(", ") || "No address"}</p>
              {ticket.client.phone ? (
                <a href={`tel:${ticket.client.phone.replace(/\s+/g, "")}`} className="mt-2 inline-block font-semibold text-teal-dark">
                  {ticket.client.phone}
                </a>
              ) : null}
            </>
          ) : (
            <p className="text-sm">No client matched.</p>
          )}
          <p className="mt-3 text-sm font-semibold">{timer.label}</p>
          <div className="mt-2">
            <StatusPill status={ticket.status} />
          </div>
          <Link href={`/tickets/${ticket.id}`} className="mt-3 inline-block text-sm font-semibold text-teal-dark">
            Open the full ticket
          </Link>
        </div>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-mute">Thread</h3>
          <ol className="mt-2 space-y-2">
            {ticket.messages.length === 0 ? <li className="text-sm text-mute">No messages yet.</li> : null}
            {ticket.messages.map((message) => {
              const note = message.kind === "NOTE";
              return (
                <li key={message.id} className={`px-3 py-2 text-sm ${note ? "bg-amber-soft" : "border border-line"}`}>
                  <p className="font-semibold">
                    {note ? "Internal note" : message.direction === "OUTBOUND" ? "Reply" : "Email in"}
                    {" · "}
                    {message.fromName || message.author?.name || message.fromEmail || "System"}
                  </p>
                  <p className="text-xs text-mute">
                    {formatWhen(message.createdAt)}
                    {note ? " · Not emailed" : ""}
                    {!note && message.direction === "OUTBOUND" && message.delivery === "SHADOW_HELD" ? " · Not sent — shadow mode" : ""}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">{message.body}</p>
                </li>
              );
            })}
          </ol>
        </section>

        {ticket.readOnly ? (
          <p className="text-sm">This ticket is read-only history.</p>
        ) : (
          <>
            <section className="border border-line p-3">
              <h3 className="font-display text-xl">Reply</h3>
              <ReplyBox
                action={saveReply}
                ticketId={ticket.id}
                draft={ticket.draftReply}
                shadow={shadow}
                returnTo={returnTo}
                templates={templates}
              />
            </section>
            <section className="bg-amber-soft p-3">
              <h3 className="font-display text-xl">Internal note</h3>
              <p className="text-xs font-semibold uppercase tracking-wide text-amber">Not emailed</p>
              <form action={saveNote} className="mt-2 space-y-2">
                <input type="hidden" name="ticketId" value={ticket.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <label className="sr-only" htmlFor="board-note">
                  Internal note
                </label>
                <textarea id="board-note" name="body" required rows={3} className="w-full border border-amber/30 bg-white px-2 py-2" />
                <button type="submit" className="w-full bg-amber py-2 text-sm font-semibold text-white">
                  Save note
                </button>
              </form>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
