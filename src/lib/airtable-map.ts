import { normaliseEmail } from "./format";
import { parseTrustPack, type TrustPackValue } from "./trustpack";

export type AirtableRecord = {
  id: string;
  fields: Record<string, unknown>;
};

export type MappedClient = {
  airtableId: string;
  clientCode: string;
  name: string;
  surname: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  postCode: string;
  trustPack: TrustPackValue;
  tpRenewal: Date | null;
  source: string;
  sites: string;
  emails: string[];
};

const ALIASES: Record<string, string[]> = {
  clientCode: ["Client ID", "ClientID", "Client Id"],
  name: ["Name", "First Name", "First name"],
  surname: ["Surname", "Last Name", "Last name"],
  company: ["Company", "Company Name", "Organisation"],
  email: ["Email", "Email Address", "E-mail"],
  email2: ["Email 2", "Secondary Email", "Alt Email", "Email 2 Address"],
  phone: ["Phone", "Telephone", "Mobile", "Phone Number"],
  address: ["Address", "Site Address", "Address 1"],
  postCode: ["Post Code", "Postcode", "Postal Code", "Post code"],
  trustPack: ["TrustPack", "Trust Pack", "Plan"],
  tpRenewal: ["TP Renewal Date", "TrustPack Renewal", "Renewal Date", "TP Renewal"],
  source: ["Source", "Database", "Client Type", "List"],
  sites: ["Sites", "Site", "Site Name"],
};

function pick(fields: Record<string, unknown>, key: string): unknown {
  for (const alias of ALIASES[key]) {
    if (alias in fields && fields[alias] != null && fields[alias] !== "") return fields[alias];
  }
  return undefined;
}

function asString(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(asString).filter(Boolean).join(", ");
  return String(value).trim();
}

function parseDate(value: unknown): Date | null {
  const text = asString(value);
  if (!text) return null;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function deriveCompany(name: string, surname: string, company: string): string {
  if (company.trim()) return company.trim();
  const combined = [name, surname].filter(Boolean).join(" ").trim();
  if (/\b(ltd|limited|llp|plc)\b/i.test(combined)) return combined;
  return "";
}

export function mapSource(raw: string): string {
  const value = raw.trim().toLowerCase();
  if (!value) return "CLIENT_DATABASE";
  if (value.includes("old")) return "OLD_CLIENT_DATABASE";
  if (value.includes("commercial")) return "COMMERCIAL";
  return "CLIENT_DATABASE";
}

function collectEmails(primary: string, extra: string): string[] {
  const all = `${primary},${extra}`
    .split(/[,;\s]+/)
    .map((part) => normaliseEmail(part))
    .filter((part) => part.includes("@"));
  return [...new Set(all)];
}

export function mapAirtableRecord(record: AirtableRecord): MappedClient | { skip: string } {
  const fields = record.fields ?? {};
  const clientCode = asString(pick(fields, "clientCode"));
  if (!clientCode) return { skip: `${record.id}: missing Client ID` };
  const name = asString(pick(fields, "name"));
  const surname = asString(pick(fields, "surname"));
  const company = deriveCompany(name, surname, asString(pick(fields, "company")));
  const email = asString(pick(fields, "email"));
  const emails = collectEmails(email, asString(pick(fields, "email2")));
  return {
    airtableId: record.id,
    clientCode,
    name: company && name === company ? "" : name,
    surname,
    company,
    email,
    phone: asString(pick(fields, "phone")),
    address: asString(pick(fields, "address")),
    postCode: asString(pick(fields, "postCode")),
    trustPack: parseTrustPack(asString(pick(fields, "trustPack"))),
    tpRenewal: parseDate(pick(fields, "tpRenewal")),
    source: mapSource(asString(pick(fields, "source"))),
    sites: asString(pick(fields, "sites")),
    emails,
  };
}
