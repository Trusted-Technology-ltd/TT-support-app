import Link from "next/link";
import { saveDetails, saveNote, saveReply, saveStatus } from "@/app/actions";
import { ReplyBox } from "@/components/reply-box";
import { StatusPill, TrustPackPill, TypePill } from "@/components/pills";
import {
  PRIORITIES,
  PRIORITY_LABEL,
  STATUS_LABEL,
  STATUSES,
  TYPES,
  TYPE_LABEL,
  URGENCIES,
  URGENCY_LABEL,
  type Status,
} from "@/lib/constants";
import { clientDisplayName, formatTicketNumber, formatWhen } from "@/lib/format";
import { timerState } from "@/lib/timer";
import { prisma } from "@/server/db";
import { isShadowMode } from "@/server/settings";
import { notFound } from "next/navigation";

export default async function TicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; confirm?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      client: { include: { emails: true } },
      assignee: true,
      visitEngineer: true,
      messages: { orderBy: { createdAt: "asc" }, include: { author: true } },
    },
  });
  if (!ticket) notFound();

  const [staff, clients, templates, shadow] = await Promise.all([
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.client.findMany({ orderBy: { clientCode: "asc" } }),
    prisma.replyTemplate.findMany({ where: { purpose: "REPLY" }, orderBy: { sort: "asc" } }),
    isShadowMode(),
  ]);
  const timer = timerState({
    startedAt: ticket.timerStartedAt,
    stoppedAt: ticket.timerStoppedAt,
    status: ticket.status,
  });
  const confirm = query.confirm === "RESOLVED" || query.confirm === "CLOSED" ? query.confirm : null;
  const visitValue = ticket.visitAt ? toLocalInput(ticket.visitAt) : "";

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/tickets" className="text-sm font-semibold text-teal-dark">
        Tickets
      </Link>
      <p className="mt-3 text-sm font-semibold text-mute">
        {formatTicketNumber(ticket.number)}
        {ticket.siteLabel ? ` · ${ticket.siteLabel}` : ""}
      </p>
      <h1 className="mt-1 font-display text-3xl leading-tight">{ticket.subject}</h1>

      {query.error ? <p className="mt-4 rounded-2xl bg-rose-soft px-4 py-3 text-sm text-rose">{query.error}</p> : null}
      {ticket.readOnly ? (
        <p className="mt-4 rounded-2xl bg-paper px-4 py-3 text-sm">Read-only history brought across from monday. It can&apos;t be changed here.</p>
      ) : null}

      <section className="mt-4 rounded-3xl border border-line bg-card p-4 shadow-card">
        {ticket.client ? (
          <>
            <div>
              <Link href={`/clients/${ticket.client.id}`} className="text-lg font-semibold">
                {clientDisplayName(ticket.client)}
              </Link>
              <p className="text-sm text-mute">{ticket.client.clientCode}</p>
              <div className="mt-2">
                <TrustPackPill trustPack={ticket.client.trustPack} renewal={ticket.client.tpRenewal} />
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed">
              {[ticket.client.address, ticket.client.postCode].filter(Boolean).join(", ") || "No address on file"}
            </p>
            {ticket.client.phone ? (
              <a href={`tel:${ticket.client.phone.replace(/\s+/g, "")}`} className="mt-3 flex min-h-12 items-center justify-center rounded-2xl bg-teal-soft text-base font-semibold text-teal-dark">
                Call {ticket.client.phone}
              </a>
            ) : (
              <p className="mt-3 text-sm text-mute">No phone number on file.</p>
            )}
          </>
        ) : (
          <p className="text-sm">No client matched this email. Attach one in the details below.</p>
        )}
      </section>

      <section className="mt-3 rounded-3xl bg-ink px-4 py-4 text-white">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/70">Raised to resolved</p>
        <p className="mt-1 font-display text-3xl">{timer.label}</p>
        <p className="mt-1 text-sm text-white/70">
          {timer.running ? "Running since the email arrived. It does not pause while we wait." : "Stopped."}
        </p>
      </section>

      {ticket.summary ? (
        <section className="mt-3 rounded-3xl border border-line bg-card px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mute">Summary</p>
          <p className="mt-1 text-base leading-relaxed">{ticket.summary}</p>
        </section>
      ) : null}

      {ticket.visitAt ? (
        <p className="mt-3 text-sm">
          Visit {formatWhen(ticket.visitAt)}
          {ticket.visitEngineer ? ` · ${ticket.visitEngineer.name}` : ""}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <StatusPill status={ticket.status} />
        <TypePill type={ticket.type} />
        <span className="rounded-full bg-paper px-2.5 py-1 text-xs font-medium">Priority {PRIORITY_LABEL[ticket.priority as keyof typeof PRIORITY_LABEL] ?? ticket.priority}</span>
        <span className="rounded-full bg-paper px-2.5 py-1 text-xs font-medium">Urgency {URGENCY_LABEL[ticket.urgency as keyof typeof URGENCY_LABEL] ?? ticket.urgency}</span>
      </div>

      {!ticket.readOnly ? (
        <section className="mt-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-mute">Status</h2>
          {confirm ? (
            <form action={saveStatus} className="mt-3 rounded-3xl border border-line bg-card p-4">
              <input type="hidden" name="ticketId" value={ticket.id} />
              <input type="hidden" name="status" value={confirm} />
              <input type="hidden" name="confirm" value="yes" />
              <p className="text-base leading-relaxed">
                {confirm === "RESOLVED"
                  ? shadow
                    ? "Resolved would email the client. Shadow mode is on, so the message is saved on the ticket and is not sent."
                    : "Resolved emails the client once, from support@."
                  : "Closed does not email anyone. Use it for junk and duplicates."}
              </p>
              <button type="submit" className="mt-4 min-h-12 w-full rounded-2xl bg-ink py-3 font-semibold text-white">
                Confirm {STATUS_LABEL[confirm]}
              </button>
              <Link href={`/tickets/${ticket.id}`} className="mt-2 block text-center text-sm font-semibold text-mute">
                Cancel
              </Link>
            </form>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {STATUSES.map((status) => {
                const current = ticket.status === status;
                if (status === "RESOLVED" || status === "CLOSED") {
                  return (
                    <Link
                      key={status}
                      href={`/tickets/${ticket.id}?confirm=${status}`}
                      className={`flex min-h-12 items-center justify-center rounded-2xl px-2 text-center text-sm font-semibold ${current ? "bg-ink text-white" : "bg-card text-ink"}`}
                    >
                      {STATUS_LABEL[status]}
                    </Link>
                  );
                }
                return (
                  <form key={status} action={saveStatus}>
                    <input type="hidden" name="ticketId" value={ticket.id} />
                    <input type="hidden" name="status" value={status} />
                    <button
                      type="submit"
                      className={`min-h-12 w-full rounded-2xl px-2 text-sm font-semibold ${current ? "bg-ink text-white" : "bg-card text-ink"}`}
                    >
                      {STATUS_LABEL[status as Status]}
                    </button>
                  </form>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-mute">Thread</h2>
        <ol className="mt-3 space-y-3">
          {ticket.messages.length === 0 ? <li className="text-sm text-mute">No messages yet.</li> : null}
          {ticket.messages.map((message) => {
            const note = message.kind === "NOTE";
            return (
              <li key={message.id} className={`rounded-3xl px-4 py-3 ${note ? "border border-amber/30 bg-amber-soft" : "border border-line bg-card"}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-semibold">
                    {note ? "Internal note" : message.direction === "OUTBOUND" ? "Reply" : "Email in"}
                    {" · "}
                    {message.fromName || message.fromEmail || message.author?.name || "System"}
                  </p>
                  <time className="shrink-0 text-xs text-mute" dateTime={message.createdAt.toISOString()}>
                    {formatWhen(message.createdAt)}
                  </time>
                </div>
                {note ? <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-amber">Not emailed</p> : null}
                {!note && message.direction === "OUTBOUND" ? (
                  <p className="mt-1 text-xs text-mute">{message.delivery === "SHADOW_HELD" ? "Not sent — shadow mode" : message.deliveryDetail || message.delivery}</p>
                ) : null}
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{message.body}</p>
              </li>
            );
          })}
        </ol>
      </section>

      {!ticket.readOnly ? (
        <>
          <section className="mt-6 rounded-3xl border border-line bg-card p-4">
            <h2 className="font-display text-2xl">Reply</h2>
            <div className="mt-3">
              <ReplyBox
                action={saveReply}
                ticketId={ticket.id}
                draft={ticket.draftReply}
                shadow={shadow}
                templates={templates.map((template) => ({ id: template.id, name: template.name, body: template.body }))}
              />
            </div>
          </section>

          <section className="mt-4 rounded-3xl border border-amber/40 bg-amber-soft p-4">
            <h2 className="font-display text-2xl">Internal note</h2>
            <p className="mt-1 text-sm text-amber">Only people in this app can see this. It is never emailed.</p>
            <form action={saveNote} className="mt-3 space-y-3">
              <input type="hidden" name="ticketId" value={ticket.id} />
              <label className="sr-only" htmlFor="note-body">
                Internal note
              </label>
              <textarea id="note-body" name="body" required rows={4} className="w-full rounded-2xl border border-amber/30 bg-white px-3 py-3" />
              <button type="submit" className="min-h-12 w-full rounded-2xl bg-amber py-3 font-semibold text-white">
                Save note
              </button>
            </form>
          </section>

          <details className="mt-4 rounded-3xl border border-line bg-card p-4">
            <summary className="cursor-pointer text-base font-semibold">Type, assign, visit</summary>
            <form action={saveDetails} className="mt-4 space-y-3">
              <input type="hidden" name="ticketId" value={ticket.id} />
              <Select name="type" label="Type" value={ticket.type} options={TYPES.map((value) => [value, TYPE_LABEL[value]])} />
              <Select name="priority" label="Priority" value={ticket.priority} options={PRIORITIES.map((value) => [value, PRIORITY_LABEL[value]])} />
              <Select name="urgency" label="Urgency" value={ticket.urgency} options={URGENCIES.map((value) => [value, URGENCY_LABEL[value]])} />
              <Select
                name="assigneeId"
                label="Assignee"
                value={ticket.assigneeId ?? ""}
                options={[["", "Unassigned"], ...staff.map((person) => [person.id, person.name] as [string, string])]}
              />
              <Select
                name="clientId"
                label="Client"
                value={ticket.clientId ?? ""}
                options={[["", "No client"], ...clients.map((client) => [client.id, `${client.clientCode} · ${clientDisplayName(client)}`] as [string, string])]}
              />
              <Text name="siteLabel" label="Site" defaultValue={ticket.siteLabel} />
              <Text name="agent" label="Agent" defaultValue={ticket.agent} />
              <Text name="cases" label="Cases" defaultValue={ticket.cases} />
              <Text name="faultyEquipmentRef" label="Faulty equipment ref" defaultValue={ticket.faultyEquipmentRef} />
              <Text name="filesNote" label="Files note" defaultValue={ticket.filesNote} />
              <label className="block text-sm font-semibold">
                Visit
                <input type="datetime-local" name="visitAt" defaultValue={visitValue} className="mt-1 w-full rounded-2xl border border-line bg-white px-3 py-3 font-normal" />
              </label>
              <Select
                name="visitEngineerId"
                label="Visit engineer"
                value={ticket.visitEngineerId ?? ""}
                options={[["", "Unassigned"], ...staff.map((person) => [person.id, person.name] as [string, string])]}
              />
              <button type="submit" className="min-h-12 w-full rounded-2xl bg-ink py-3 font-semibold text-white">
                Save details
              </button>
            </form>
          </details>
        </>
      ) : null}
    </div>
  );
}

function toLocalInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Text({ name, label, defaultValue }: { name: string; label: string; defaultValue: string }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input name={name} defaultValue={defaultValue} className="mt-1 w-full rounded-2xl border border-line bg-white px-3 py-3 font-normal" />
    </label>
  );
}

function Select({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string;
  options: (readonly [string, string])[];
}) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <select name={name} defaultValue={value} className="mt-1 w-full rounded-2xl border border-line bg-white px-3 py-3 font-normal">
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue || "none"} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}
