import { addStaff, ingestNow, saveStaff, setShadow, simulateEmail, syncClientsNow } from "@/app/actions";
import { ROLE_LABEL, ROLES, type Role } from "@/lib/constants";
import { envAllowsSend } from "@/lib/delivery";
import { prisma } from "@/server/db";
import { requireOffice } from "@/server/guard";
import { integrationStatus, isShadowMode } from "@/server/settings";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const user = await requireOffice();
  const params = await searchParams;
  const [shadow, status, logs, staff] = await Promise.all([
    isShadowMode(),
    Promise.resolve(integrationStatus()),
    prisma.syncLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.user.findMany({ orderBy: { name: "asc" } }),
  ]);
  const admin = user.role === "ADMIN";
  const allows = envAllowsSend();

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-3xl">Settings</h1>
      {params.notice ? <p className="mt-4 rounded-2xl bg-teal-soft px-4 py-3 text-sm text-teal-dark">{params.notice}</p> : null}
      {params.error ? <p className="mt-4 rounded-2xl bg-rose-soft px-4 py-3 text-sm text-rose">{params.error}</p> : null}

      <section className="mt-5 rounded-3xl border border-line bg-card p-4">
        <h2 className="font-display text-2xl">Shadow mode</h2>
        <p className="mt-2 text-sm leading-relaxed text-mute">
          {shadow
            ? "On. Mail can be read into tickets. Replies, resolved emails and digests are saved and not sent."
            : "Off. Replies leave from support@."}
          {!allows
            ? " The server variable SHADOW_MODE is not false, so sending stays locked off no matter what is chosen here."
            : " The server allows sending. Turning this off is the second step, and it really emails clients."}
        </p>
        {admin && allows ? (
          shadow ? (
            <form action={setShadow} className="mt-4 space-y-3">
              <input type="hidden" name="shadow" value="false" />
              <label className="block text-sm font-semibold">
                Type SEND to allow email
                <input name="phrase" className="mt-1 w-full rounded-2xl border border-line px-3 py-3 font-normal" autoComplete="off" />
              </label>
              <button type="submit" className="min-h-12 rounded-2xl bg-rose px-4 py-3 text-sm font-semibold text-white">
                Turn shadow mode off
              </button>
            </form>
          ) : (
            <form action={setShadow} className="mt-4">
              <input type="hidden" name="shadow" value="true" />
              <button type="submit" className="min-h-12 rounded-2xl bg-ink px-4 py-3 text-sm font-semibold text-white">
                Turn shadow mode on
              </button>
            </form>
          )
        ) : (
          <p className="mt-3 text-sm">
            {admin
              ? "Sending stays off until SHADOW_MODE=false is set on the server."
              : "Only an admin can change this."}
          </p>
        )}
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-card p-4 text-sm">
        <h2 className="font-display text-2xl">Connections</h2>
        <dl className="mt-3 space-y-2">
          <Row label="Microsoft sign-in" value={status.entra ? "Configured" : "Not configured"} />
          <Row label="Mailbox" value={`${status.mailbox} · ${status.graphMode}`} />
          <Row label="Airtable" value={`${status.airtableMode}${status.airtableToken ? " · token set" : " · no token"}`} />
          <Row label="Base" value={status.baseId} />
          <Row label="Table" value={status.tableId} />
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <form action={syncClientsNow}>
            <button type="submit" className="min-h-11 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">
              Sync clients
            </button>
          </form>
          <form action={ingestNow}>
            <button type="submit" className="min-h-11 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">
              Check mailbox
            </button>
          </form>
        </div>
        <ul className="mt-4 space-y-2 text-mute">
          {logs.map((log) => (
            <li key={log.id}>
              {log.source}: {log.summary}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-card p-4">
        <h2 className="font-display text-2xl">Simulate an email</h2>
        <p className="mt-1 text-sm text-mute">Use this while Graph is in mock mode. It runs the same matching, junk and threading rules as a real message.</p>
        <form action={simulateEmail} className="mt-3 space-y-3">
          <label className="block text-sm font-semibold">
            Preset
            <select name="preset" className="mt-1 w-full rounded-2xl border border-line px-3 py-3 font-normal">
              <option value="custom">Custom</option>
              <option value="anchor">The Anchor → Mica Redd Ltd</option>
              <option value="waterside">Waterside Brasserie → Mica Redd Ltd</option>
              <option value="hikvision">Hikvision portal (closes, no email)</option>
              <option value="unifi">UniFi alert (closes, no email)</option>
              <option value="emcs">EMCS report (closes, no email)</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            From name
            <input name="fromName" className="mt-1 w-full rounded-2xl border border-line px-3 py-3 font-normal" />
          </label>
          <label className="block text-sm font-semibold">
            From email
            <input name="fromEmail" type="email" className="mt-1 w-full rounded-2xl border border-line px-3 py-3 font-normal" placeholder="paul.wright@example.com" />
          </label>
          <label className="block text-sm font-semibold">
            Subject
            <input name="subject" className="mt-1 w-full rounded-2xl border border-line px-3 py-3 font-normal" placeholder="Re: Scene 4 will not hold [TT-1797]" />
          </label>
          <label className="block text-sm font-semibold">
            Message
            <textarea name="body" rows={4} className="mt-1 w-full rounded-2xl border border-line px-3 py-3 font-normal" />
          </label>
          <button type="submit" className="min-h-12 w-full rounded-2xl bg-teal py-3 font-semibold text-white">
            Create ticket from this email
          </button>
        </form>
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-card p-4">
        <h2 className="font-display text-2xl">Staff</h2>
        <p className="mt-1 text-sm text-mute">Placeholder people until the real list is added. Microsoft sign-in matches on the work email.</p>
        <ul className="mt-3 space-y-3">
          {staff.map((person) => (
            <li key={person.id} className="rounded-2xl bg-paper px-3 py-3">
              <p className="font-semibold">{person.name}</p>
              <p className="text-sm text-mute">{person.email}</p>
              {admin ? (
                <form action={saveStaff} className="mt-2 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={person.id} />
                  <select name="role" defaultValue={person.role} className="rounded-xl border border-line bg-white px-2 py-2">
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABEL[role]}
                      </option>
                    ))}
                  </select>
                  <select name="active" defaultValue={person.active ? "true" : "false"} className="rounded-xl border border-line bg-white px-2 py-2">
                    <option value="true">Active</option>
                    <option value="false">Off</option>
                  </select>
                  <button type="submit" className="rounded-xl bg-ink px-3 py-2 text-sm font-semibold text-white">
                    Save
                  </button>
                </form>
              ) : (
                <p className="mt-1 text-sm">{ROLE_LABEL[person.role as Role]}</p>
              )}
            </li>
          ))}
        </ul>
        {admin ? (
          <form action={addStaff} className="mt-4 space-y-2">
            <h3 className="text-sm font-semibold">Add someone</h3>
            <input name="name" placeholder="Name" required className="w-full rounded-2xl border border-line px-3 py-3" />
            <input name="email" type="email" placeholder="Work email" required className="w-full rounded-2xl border border-line px-3 py-3" />
            <select name="role" className="w-full rounded-2xl border border-line px-3 py-3">
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABEL[role]}
                </option>
              ))}
            </select>
            <button type="submit" className="min-h-12 w-full rounded-2xl bg-ink py-3 font-semibold text-white">
              Add to the staff list
            </button>
          </form>
        ) : null}
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-mute">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
