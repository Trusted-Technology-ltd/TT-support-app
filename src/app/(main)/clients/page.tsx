import Link from "next/link";
import { TrustPackPill } from "@/components/pills";
import { clientDisplayName } from "@/lib/format";
import { prisma } from "@/server/db";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const params = await searchParams;
  const q = (params.q || "").trim();
  const clients = await prisma.client.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q } },
            { surname: { contains: q } },
            { company: { contains: q } },
            { postCode: { contains: q } },
            { clientCode: { contains: q } },
            { email: { contains: q } },
            { emails: { some: { email: { contains: q.toLowerCase() } } } },
          ],
        }
      : undefined,
    orderBy: { clientCode: "asc" },
    take: 100,
  });

  return (
    <div>
      <h1 className="font-display text-3xl">Clients</h1>
      <p className="mt-1 text-sm text-mute">Copied in from Airtable. The app does not read Airtable on each page.</p>
      <form action="/clients" className="mt-4 flex gap-2">
        <label className="sr-only" htmlFor="client-q">
          Search clients
        </label>
        <input id="client-q" name="q" defaultValue={q} placeholder="Name, postcode or TT number" className="min-h-12 w-full rounded-2xl border border-line bg-card px-4" />
        <button type="submit" className="min-h-12 rounded-2xl bg-ink px-4 text-sm font-semibold text-white">
          Search
        </button>
      </form>
      <ul className="mt-4 space-y-2">
        {clients.map((client) => (
          <li key={client.id}>
            <Link href={`/clients/${client.id}`} className="block rounded-3xl border border-line bg-card px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{clientDisplayName(client)}</p>
                  <p className="text-sm text-mute">
                    {client.clientCode}
                    {client.postCode ? ` · ${client.postCode}` : ""}
                  </p>
                </div>
                <TrustPackPill trustPack={client.trustPack} renewal={client.tpRenewal} compact />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
