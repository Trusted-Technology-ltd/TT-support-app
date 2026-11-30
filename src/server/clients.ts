import { mapAirtableRecord, type AirtableRecord, type MappedClient } from "@/lib/airtable-map";
import { prisma } from "./db";

const BASE = () => process.env.AIRTABLE_BASE_ID || "appHY0iMORvfBOPbb";
const TABLE = () => process.env.AIRTABLE_TABLE_ID || "tblyzmWGOWjQcI1Mu";

export async function fetchAirtableClients(): Promise<AirtableRecord[]> {
  const token = process.env.AIRTABLE_TOKEN;
  if (!token) throw new Error("AIRTABLE_TOKEN is not set.");
  const records: AirtableRecord[] = [];
  let offset: string | undefined;
  do {
    const url = new URL(`https://api.airtable.com/v0/${BASE()}/${TABLE()}`);
    url.searchParams.set("pageSize", "100");
    if (offset) url.searchParams.set("offset", offset);
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const json = (await response.json()) as {
      records?: AirtableRecord[];
      offset?: string;
      error?: { message?: string };
    };
    if (!response.ok) throw new Error(json.error?.message || `Airtable request failed (${response.status}).`);
    records.push(...(json.records ?? []));
    offset = json.offset;
  } while (offset);
  return records;
}

async function upsertMapped(mapped: MappedClient): Promise<void> {
  const existing = await prisma.client.findFirst({
    where: { OR: [{ airtableId: mapped.airtableId }, { clientCode: mapped.clientCode }] },
  });
  const data = {
    clientCode: mapped.clientCode,
    name: mapped.name,
    surname: mapped.surname,
    company: mapped.company,
    email: mapped.email,
    phone: mapped.phone,
    address: mapped.address,
    postCode: mapped.postCode,
    trustPack: mapped.trustPack,
    tpRenewal: mapped.tpRenewal,
    source: mapped.source,
    sites: mapped.sites,
    airtableId: mapped.airtableId,
    syncedAt: new Date(),
  };
  const client = existing
    ? await prisma.client.update({ where: { id: existing.id }, data })
    : await prisma.client.create({ data });
  await prisma.clientEmail.deleteMany({ where: { clientId: client.id } });
  if (mapped.emails.length > 0) {
    await prisma.clientEmail.createMany({
      data: mapped.emails.map((email) => ({ clientId: client.id, email })),
    });
  }
}

export async function syncClientsFromRecords(records: AirtableRecord[]): Promise<{ upserted: number; skipped: string[] }> {
  let upserted = 0;
  const skipped: string[] = [];
  for (const record of records) {
    const mapped = mapAirtableRecord(record);
    if ("skip" in mapped) {
      skipped.push(mapped.skip);
      continue;
    }
    await upsertMapped(mapped);
    upserted += 1;
  }
  return { upserted, skipped };
}

export async function syncClients(): Promise<{ mode: string; upserted: number; skipped: string[] }> {
  if (process.env.AIRTABLE_MODE !== "live") {
    const summary = "Mock mode: Airtable was not called. Clients already in the database were left as they are.";
    await prisma.syncLog.create({ data: { source: "airtable", summary } });
    return { mode: "mock", upserted: 0, skipped: [] };
  }
  const records = await fetchAirtableClients();
  const result = await syncClientsFromRecords(records);
  const summary = `Synced ${result.upserted} client${result.upserted === 1 ? "" : "s"} from Airtable. Skipped ${result.skipped.length}.`;
  await prisma.syncLog.create({ data: { source: "airtable", summary } });
  await prisma.appSetting.upsert({
    where: { key: "lastClientSyncAt" },
    create: { key: "lastClientSyncAt", value: new Date().toISOString() },
    update: { value: new Date().toISOString() },
  });
  return { mode: "live", ...result };
}
