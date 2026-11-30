import "../src/server/load-env";
import { readFileSync } from "fs";
import { PrismaClient } from "@prisma/client";
import { mapMondayTicket, type MondayTicket } from "../src/lib/monday-map";
import { timerStopsForStatus } from "../src/lib/timer";

const prisma = new PrismaClient();

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: npm run import:monday -- ./data/monday-sample.json");
    process.exit(1);
  }
  const rows = JSON.parse(readFileSync(file, "utf8")) as MondayTicket[];
  let imported = 0;
  let skipped = 0;
  for (const row of rows) {
    const mapped = mapMondayTicket(row);
    if ("error" in mapped) {
      console.warn(`Skip: ${mapped.error}`);
      skipped += 1;
      continue;
    }
    const existing = await prisma.ticket.findUnique({ where: { number: mapped.number } });
    if (existing) {
      console.warn(`Skip TT-${mapped.number}: already in the database`);
      skipped += 1;
      continue;
    }
    const client = row.clientCode
      ? await prisma.client.findUnique({ where: { clientCode: row.clientCode } })
      : null;
    const assignee = row.assigneeEmail
      ? await prisma.user.findUnique({ where: { email: row.assigneeEmail.toLowerCase() } })
      : null;
    const createdAt = row.createdAt ? new Date(row.createdAt) : new Date();
    const ticket = await prisma.ticket.create({
      data: {
        number: mapped.number,
        subject: mapped.subject,
        siteLabel: row.site ?? "",
        summary: row.summary ?? "",
        status: mapped.status,
        type: mapped.type,
        priority: mapped.priority,
        urgency: mapped.urgency,
        clientId: client?.id,
        assigneeId: assignee?.id,
        cases: row.cases ?? "",
        faultyEquipmentRef: row.faultyEquipmentRef ?? "",
        timerStartedAt: createdAt,
        timerStoppedAt: timerStopsForStatus(mapped.status) ? mapped.timerStoppedAt ?? createdAt : null,
        lastActivityAt: createdAt,
        createdAt,
        readOnly: mapped.readOnly,
        source: "MONDAY",
        mondayId: row.mondayId ?? null,
      },
    });
    for (const update of row.updates ?? []) {
      const kind = update.kind === "reply" || update.kind === "email" ? "EMAIL" : "NOTE";
      await prisma.message.create({
        data: {
          ticketId: ticket.id,
          kind,
          direction: update.direction ?? (kind === "NOTE" ? "INTERNAL" : "INBOUND"),
          body: update.body,
          fromEmail: update.fromEmail ?? "",
          delivery: kind === "NOTE" ? "NOT_SENT" : "RECEIVED",
          deliveryDetail: kind === "NOTE" ? "Imported note. Not emailed." : "Imported from monday. Not re-sent.",
          createdAt: update.createdAt ? new Date(update.createdAt) : createdAt,
        },
      });
    }
    imported += 1;
    console.log(`Imported TT-${mapped.number}${mapped.readOnly ? " (read-only)" : ""}`);
  }
  console.log(`Done. Imported ${imported}, skipped ${skipped}.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
