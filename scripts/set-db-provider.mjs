// Switches the Prisma datasource provider to match DATABASE_URL.
// Local dev and tests use SQLite (file:...). Production (Vercel) uses
// Supabase Postgres (postgresql://...). Run before `prisma generate`.
import { readFileSync, writeFileSync } from "node:fs";

const path = new URL("../prisma/schema.prisma", import.meta.url);
const url = process.env.DATABASE_URL ?? "";
const provider = /^postgres(ql)?:\/\//.test(url) ? "postgresql" : "sqlite";
const schema = readFileSync(path, "utf8");
const next = schema.replace(
  /(datasource db \{[^}]*provider\s*=\s*)"[^"]+"/,
  `$1"${provider}"`,
);
writeFileSync(path, next);
console.log(`Prisma provider: ${provider}`);
