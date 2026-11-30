import Link from "next/link";
import { createTicket } from "@/app/actions";
import { PRIORITIES, PRIORITY_LABEL, TYPES, TYPE_LABEL, URGENCIES, URGENCY_LABEL } from "@/lib/constants";
import { clientDisplayName } from "@/lib/format";
import { prisma } from "@/server/db";

export default async function NewTicketPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const [clients, staff] = await Promise.all([
    prisma.client.findMany({ orderBy: { clientCode: "asc" } }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="mx-auto max-w-xl">
      <Link href="/tickets" className="text-sm font-semibold text-teal-dark">
        Back to tickets
      </Link>
      <h1 className="mt-2 font-display text-3xl">New ticket</h1>
      <p className="mt-2 text-sm text-mute">For a phone call or a visit. Emails to support@ still open their own tickets.</p>
      {params.error ? <p className="mt-4 rounded-2xl bg-rose-soft px-4 py-3 text-sm text-rose">{params.error}</p> : null}
      <form action={createTicket} className="mt-5 space-y-4">
        <Field label="Subject" name="subject" required />
        <label className="block text-sm font-semibold" htmlFor="details">
          What happened
        </label>
        <textarea id="details" name="details" rows={5} className="w-full rounded-2xl border border-line bg-card px-3 py-3" />
        <label className="block text-sm font-semibold" htmlFor="clientId">
          Client
        </label>
        <select id="clientId" name="clientId" className="w-full rounded-2xl border border-line bg-card px-3 py-3">
          <option value="">No client yet</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.clientCode} · {clientDisplayName(client)}
            </option>
          ))}
        </select>
        <Field label="Site" name="siteLabel" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select label="Type" name="type" options={TYPES.map((value) => ({ value, label: TYPE_LABEL[value] }))} />
          <Select label="Priority" name="priority" options={PRIORITIES.map((value) => ({ value, label: PRIORITY_LABEL[value] }))} defaultValue="NORMAL" />
          <Select label="Urgency" name="urgency" options={URGENCIES.map((value) => ({ value, label: URGENCY_LABEL[value] }))} defaultValue="STANDARD" />
        </div>
        <label className="block text-sm font-semibold" htmlFor="assigneeId">
          Assign
        </label>
        <select id="assigneeId" name="assigneeId" className="w-full rounded-2xl border border-line bg-card px-3 py-3">
          <option value="">Unassigned</option>
          {staff.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
        <button type="submit" className="min-h-12 w-full rounded-2xl bg-teal py-3 font-semibold text-white">
          Open ticket
        </button>
      </form>
    </div>
  );
}

function Field({ label, name, required }: { label: string; name: string; required?: boolean }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input name={name} required={required} className="mt-1 w-full rounded-2xl border border-line bg-card px-3 py-3 font-normal" />
    </label>
  );
}

function Select({
  label,
  name,
  options,
  defaultValue,
}: {
  label: string;
  name: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
}) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <select name={name} defaultValue={defaultValue || options[0]?.value} className="mt-1 w-full rounded-2xl border border-line bg-card px-3 py-3 font-normal">
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
