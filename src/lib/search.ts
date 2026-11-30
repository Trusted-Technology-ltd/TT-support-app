import type { Prisma } from "@prisma/client";

/** Postgres `contains` is case-sensitive unless mode is set. SQLite rejects that argument. */
export type TextFilter = { contains: string; mode?: "insensitive" };

export function containsFilter(value: string, databaseUrl = process.env.DATABASE_URL ?? ""): TextFilter {
  if (/^postgres(ql)?:\/\//.test(databaseUrl)) return { contains: value, mode: "insensitive" };
  return { contains: value };
}

export function clientSearchWhere(q: string): Prisma.ClientWhereInput {
  const text = containsFilter(q);
  return {
    OR: [
      { name: text },
      { surname: text },
      { company: text },
      { postCode: text },
      { clientCode: text },
      { email: text },
      { emails: { some: { email: containsFilter(q.toLowerCase()) } } },
    ],
  };
}
