import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

export function ticketWhere(filter: string, query: string, userId: string): Prisma.TicketWhereInput {
  const where: Prisma.TicketWhereInput = {};
  if (filter === "mine") where.assigneeId = userId;
  else if (filter === "new") where.status = { in: ["NEW", "NEW_REPLY"] };
  else if (filter === "visit") where.status = "VISIT_NEEDED";
  else if (filter === "booked") where.status = "VISIT_BOOKED";
  else if (filter === "awaiting") where.status = "AWAITING_CUSTOMER";
  else if (filter === "urgent") {
    where.status = { notIn: ["RESOLVED", "CLOSED"] };
    where.OR = [{ urgency: "URGENT" }, { priority: { in: ["HIGH", "URGENT"] } }];
  } else if (filter === "resolved") where.status = "RESOLVED";
  else if (filter === "all") {
    /* no status constraint */
  } else where.status = { notIn: ["RESOLVED", "CLOSED"] };

  const q = query.trim();
  if (!q) return where;
  const digits = q.match(/\d+/);
  const or: Prisma.TicketWhereInput[] = [
    { subject: { contains: q } },
    { siteLabel: { contains: q } },
    { summary: { contains: q } },
    { client: { name: { contains: q } } },
    { client: { surname: { contains: q } } },
    { client: { company: { contains: q } } },
    { client: { postCode: { contains: q } } },
    { client: { clientCode: { contains: q } } },
  ];
  if (digits) or.push({ number: Number(digits[0]) });
  where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), { OR: or }];
  return where;
}

export async function listTickets(filter: string, query: string, userId: string) {
  return prisma.ticket.findMany({
    where: ticketWhere(filter, query, userId),
    include: { client: true, assignee: true },
    orderBy: { lastActivityAt: "desc" },
    take: 200,
  });
}
