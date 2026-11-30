import { envAllowsSend } from "@/lib/delivery";
import { prisma } from "./db";

export async function getSetting(key: string): Promise<string | null> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
}

/**
 * Shadow mode is on unless the server explicitly allows sending AND an admin
 * has turned the in-app flag off. The default is read-only.
 */
export async function isShadowMode(): Promise<boolean> {
  if (!envAllowsSend()) return true;
  const flag = await getSetting("shadowMode");
  return flag !== "false";
}

export function integrationStatus() {
  return {
    entra: Boolean(process.env.ENTRA_TENANT_ID && process.env.ENTRA_CLIENT_ID && process.env.ENTRA_CLIENT_SECRET),
    graphMode: process.env.GRAPH_MODE === "live" ? "live" : "mock",
    airtableMode: process.env.AIRTABLE_MODE === "live" ? "live" : "mock",
    airtableToken: Boolean(process.env.AIRTABLE_TOKEN),
    mailbox: process.env.GRAPH_MAILBOX || "support@trustedtechnology.co.uk",
    envAllowsSend: envAllowsSend(),
    baseId: process.env.AIRTABLE_BASE_ID || "appHY0iMORvfBOPbb",
    tableId: process.env.AIRTABLE_TABLE_ID || "tblyzmWGOWjQcI1Mu",
  };
}
