import "../src/server/load-env";
import { PrismaClient } from "@prisma/client";
import { draftHoldingReply } from "../src/lib/summary";

const prisma = new PrismaClient();

function ago(ms: number) {
  return new Date(Date.now() - ms);
}

const hour = 3600 * 1000;
const day = 24 * hour;

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.SEED_CONFIRM !== "yes") {
    throw new Error("Refusing to seed production. Set SEED_CONFIRM=yes if you really mean to replace data.");
  }

  await prisma.message.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.clientEmail.deleteMany();
  await prisma.client.deleteMany();
  await prisma.user.deleteMany();
  await prisma.replyTemplate.deleteMany();
  await prisma.digestLog.deleteMany();
  await prisma.syncLog.deleteMany();
  await prisma.mockInbound.deleteMany();
  await prisma.appSetting.deleteMany();

  const lindsey = await prisma.user.create({
    data: {
      name: "Lindsey Stevenson",
      email: "lindsey.stevenson@trustedtechnology.co.uk",
      role: "ADMIN",
    },
  });
  const andy = await prisma.user.create({
    data: { name: "Andy", email: "andy@trustedtechnology.co.uk", role: "OFFICE" },
  });
  const martin = await prisma.user.create({
    data: { name: "Martin", email: "martin@trustedtechnology.co.uk", role: "ENGINEER" },
  });

  const paul = await prisma.client.create({
    data: {
      clientCode: "TT-0001",
      name: "Paul",
      surname: "Wright",
      email: "paul.wright@example.com",
      phone: "07700 900123",
      address: "The Gatehouse",
      postCode: "SO23 9AA",
      trustPack: "MONTHLY",
      tpRenewal: new Date("2026-02-01T00:00:00.000Z"),
      source: "CLIENT_DATABASE",
      sites: "The Gatehouse",
      emails: { create: [{ email: "paul.wright@example.com" }] },
    },
  });

  const mica = await prisma.client.create({
    data: {
      clientCode: "TT-0144",
      company: "Mica Redd Ltd",
      email: "accounts@micaredd.example",
      phone: "07700 900456",
      address: "Waterside",
      postCode: "SO14 3AA",
      source: "COMMERCIAL",
      sites: "The Anchor\nWaterside Brasserie",
      emails: { create: [{ email: "accounts@micaredd.example" }] },
    },
  });

  const helen = await prisma.client.create({
    data: {
      clientCode: "TT-0088",
      name: "Helen",
      surname: "Cho",
      email: "helen.cho@example.com",
      phone: "07700 900789",
      address: "12 Example Lane",
      postCode: "PO1 1AA",
      trustPack: "ANNUAL",
      tpRenewal: new Date("2027-06-01T00:00:00.000Z"),
      source: "CLIENT_DATABASE",
      sites: "Example Lane",
      emails: { create: [{ email: "helen.cho@example.com" }] },
    },
  });

  const ian = await prisma.client.create({
    data: {
      clientCode: "TT-0202",
      name: "Ian",
      surname: "Radford",
      email: "ian.radford@example.com",
      phone: "07700 900321",
      address: "4 Example Close",
      postCode: "GU1 1AA",
      source: "CLIENT_DATABASE",
      sites: "Example Close",
      emails: {
        create: [{ email: "ian.radford@example.com" }, { email: "ian.radford@other.example" }],
      },
    },
  });

  await prisma.client.create({
    data: {
      clientCode: "TT-9001",
      name: "Ian",
      surname: "Radford",
      email: "ian.radford@example.com",
      source: "OLD_CLIENT_DATABASE",
      address: "Old address, do not use",
      postCode: "GU1 9ZZ",
      emails: { create: [{ email: "ian.radford@example.com" }] },
    },
  });

  const started1797 = ago(3 * day + 14 * hour);
  await prisma.ticket.create({
    data: {
      number: 1797,
      subject: "Scene 4 will not hold",
      siteLabel: "The Gatehouse",
      summary: "Scene 4 on the lighting panel is not holding after sunset.",
      draftReply: "",
      status: "AWAITING_CUSTOMER",
      type: "SUPPORT",
      priority: "NORMAL",
      urgency: "STANDARD",
      assigneeId: martin.id,
      clientId: paul.id,
      agent: "Martin",
      faultyEquipmentRef: "Lighting panel — scene 4",
      timerStartedAt: started1797,
      lastActivityAt: ago(5 * hour),
      createdAt: started1797,
      source: "EMAIL",
      messages: {
        create: [
          {
            kind: "EMAIL",
            direction: "INBOUND",
            subject: "Scene 4 will not hold",
            body: "Hello, scene 4 at The Gatehouse drops out after sunset. The rest of the panel is fine. Can someone take a look?",
            fromEmail: "paul.wright@example.com",
            fromName: "Paul Wright",
            toEmail: "support@trustedtechnology.co.uk",
            internetMessageId: "<seed-1797-in@example>",
            delivery: "RECEIVED",
            createdAt: started1797,
          },
          {
            kind: "NOTE",
            direction: "INTERNAL",
            body: "Checked the panel remotely. Scene 4 is not saving. Asked Paul to confirm he will be home so we can visit. Do not send the panel login to the client.",
            fromName: "Martin",
            authorId: martin.id,
            delivery: "NOT_SENT",
            deliveryDetail: "Internal note. Never emailed.",
            createdAt: ago(6 * hour),
          },
          {
            kind: "EMAIL",
            direction: "OUTBOUND",
            subject: "Re: Scene 4 will not hold [TT-1797]",
            body: "Hello Paul,\n\nThank you for emailing Trusted Technology. We've logged this as TT-1797 and will come back to you shortly.\n\nMartin\nTrusted Technology",
            fromEmail: "support@trustedtechnology.co.uk",
            fromName: "Martin",
            toEmail: "paul.wright@example.com",
            authorId: martin.id,
            delivery: "SHADOW_HELD",
            deliveryDetail: "Saved in the app. Not sent — shadow mode is on.",
            createdAt: ago(5 * hour),
          },
        ],
      },
    },
  });

  const anchorAt = ago(2 * day);
  await prisma.ticket.create({
    data: {
      number: 1801,
      subject: "The Anchor — bar spots flickering",
      siteLabel: "The Anchor",
      summary: "Bar spotlights at The Anchor flicker when the evening scene starts.",
      status: "IN_PROGRESS",
      type: "SUPPORT",
      priority: "HIGH",
      urgency: "STANDARD",
      assigneeId: martin.id,
      clientId: mica.id,
      timerStartedAt: anchorAt,
      lastActivityAt: ago(3 * hour),
      createdAt: anchorAt,
      source: "EMAIL",
      messages: {
        create: {
          kind: "EMAIL",
          direction: "INBOUND",
          subject: "The Anchor — bar spots flickering",
          body: "The bar spots flicker when we start the evening scene. Waterside is fine.",
          fromEmail: "manager@theanchor.example",
          fromName: "The Anchor",
          toEmail: "support@trustedtechnology.co.uk",
          internetMessageId: "<seed-1801-in@example>",
          delivery: "RECEIVED",
          createdAt: anchorAt,
        },
      },
    },
  });

  const visitAt = ago(26 * hour);
  await prisma.ticket.create({
    data: {
      number: 1802,
      subject: "Kitchen keypad dead",
      siteLabel: "Example Close",
      summary: "The kitchen keypad does not respond at all.",
      status: "VISIT_NEEDED",
      type: "SUPPORT",
      priority: "HIGH",
      urgency: "URGENT",
      assigneeId: martin.id,
      clientId: ian.id,
      faultyEquipmentRef: "Keypad — kitchen",
      timerStartedAt: visitAt,
      lastActivityAt: visitAt,
      createdAt: visitAt,
      source: "EMAIL",
      messages: {
        create: {
          kind: "EMAIL",
          direction: "INBOUND",
          subject: "Urgent: kitchen keypad dead",
          body: "The keypad by the kitchen door is completely dead. Please can someone come out.",
          fromEmail: "ian.radford@other.example",
          fromName: "Ian Radford",
          toEmail: "support@trustedtechnology.co.uk",
          internetMessageId: "<seed-1802-in@example>",
          delivery: "RECEIVED",
          createdAt: visitAt,
        },
      },
    },
  });

  const newAt = ago(20 * 60 * 1000);
  await prisma.ticket.create({
    data: {
      number: 1804,
      subject: "Annual check before Christmas",
      siteLabel: "Example Lane",
      summary: "Helen would like the annual check done before Christmas.",
      draftReply: draftHoldingReply("Helen", "TT-1804"),
      status: "NEW",
      type: "TRUSTPACK",
      priority: "NORMAL",
      urgency: "STANDARD",
      clientId: helen.id,
      timerStartedAt: newAt,
      lastActivityAt: newAt,
      createdAt: newAt,
      source: "EMAIL",
      messages: {
        create: {
          kind: "EMAIL",
          direction: "INBOUND",
          subject: "Annual check before Christmas",
          body: "Hello, could we book the annual check before Christmas? Mornings are best.",
          fromEmail: "helen.cho@example.com",
          fromName: "Helen Cho",
          toEmail: "support@trustedtechnology.co.uk",
          internetMessageId: "<seed-1804-in@example>",
          delivery: "RECEIVED",
          createdAt: newAt,
        },
      },
    },
  });

  const booked = new Date(Date.now() + day);
  await prisma.ticket.create({
    data: {
      number: 1805,
      subject: "Visit booked for the rack cooling",
      siteLabel: "Example Lane",
      summary: "Rack fan is noisy. Visit is booked.",
      status: "VISIT_BOOKED",
      type: "TRUSTPACK",
      priority: "NORMAL",
      urgency: "STANDARD",
      assigneeId: martin.id,
      visitEngineerId: martin.id,
      visitAt: booked,
      clientId: helen.id,
      timerStartedAt: ago(4 * day),
      lastActivityAt: ago(day),
      createdAt: ago(4 * day),
      source: "MANUAL",
    },
  });

  const resolvedStart = ago(8 * day);
  await prisma.ticket.create({
    data: {
      number: 1794,
      subject: "Remote scene tidy-up",
      siteLabel: "Example Close",
      summary: "Renamed the away scene and checked it from the app.",
      status: "RESOLVED",
      type: "SUPPORT",
      assigneeId: martin.id,
      clientId: ian.id,
      timerStartedAt: resolvedStart,
      timerStoppedAt: new Date(resolvedStart.getTime() + 5 * hour),
      resolutionNotifiedAt: new Date(resolvedStart.getTime() + 5 * hour),
      lastActivityAt: new Date(resolvedStart.getTime() + 5 * hour),
      createdAt: resolvedStart,
      source: "EMAIL",
    },
  });

  const trustStart = ago(10 * day);
  await prisma.ticket.create({
    data: {
      number: 1788,
      subject: "TrustPack lamp swap",
      siteLabel: "Example Lane",
      summary: "Replaced two failed lamps on the TrustPack visit.",
      status: "RESOLVED",
      type: "TRUSTPACK",
      assigneeId: andy.id,
      clientId: helen.id,
      timerStartedAt: trustStart,
      timerStoppedAt: new Date(trustStart.getTime() + 2 * day),
      resolutionNotifiedAt: new Date(trustStart.getTime() + 2 * day),
      lastActivityAt: new Date(trustStart.getTime() + 2 * day),
      createdAt: trustStart,
      source: "EMAIL",
    },
  });

  const staleAt = ago(8 * day);
  await prisma.ticket.create({
    data: {
      number: 1770,
      subject: "Quote for extra keypad",
      siteLabel: "The Gatehouse",
      summary: "Paul asked for a price on a second keypad. Nobody has replied.",
      status: "IN_PROGRESS",
      type: "QUOTE",
      priority: "LOW",
      assigneeId: andy.id,
      clientId: paul.id,
      timerStartedAt: staleAt,
      lastActivityAt: staleAt,
      createdAt: staleAt,
      source: "MANUAL",
    },
  });

  const junkAt = ago(2 * hour);
  await prisma.ticket.create({
    data: {
      number: 1790,
      subject: "Hikvision motion alarm",
      summary: "Hikvision portal closed automatically.",
      status: "CLOSED",
      type: "NONE",
      isJunk: true,
      junkReason: "Hikvision portal",
      timerStartedAt: junkAt,
      timerStoppedAt: junkAt,
      lastActivityAt: junkAt,
      createdAt: junkAt,
      source: "EMAIL",
      messages: {
        create: {
          kind: "EMAIL",
          direction: "INBOUND",
          subject: "Hikvision motion alarm",
          body: "Motion detected on channel 2.",
          fromEmail: "noreply@hikvision.com",
          fromName: "Hikvision",
          toEmail: "support@trustedtechnology.co.uk",
          internetMessageId: "<seed-1790-in@example>",
          delivery: "RECEIVED",
          createdAt: junkAt,
        },
      },
    },
  });

  await prisma.replyTemplate.createMany({
    data: [
      {
        name: "Holding reply",
        purpose: "REPLY",
        sort: 1,
        body: "Hello,\n\nThank you for getting in touch. We've got your message and will reply properly as soon as we can.\n\nYour ticket number is {{ticket}}.",
      },
      {
        name: "Confirm someone is home",
        purpose: "REPLY",
        sort: 2,
        body: "Hello,\n\nWe need to book a visit. Please reply with a day and a time when someone will be home, and a phone number we can use on the day.\n\nYour ticket number is {{ticket}}.",
      },
      {
        name: "Resolved",
        purpose: "RESOLUTION",
        sort: 3,
        body: "Hello {{name}},\n\nWe've marked {{ticket}} as resolved. If anything is still not right, reply to this email and the ticket will reopen.",
      },
    ],
  });

  await prisma.appSetting.create({ data: { key: "shadowMode", value: "true" } });

  console.log("Seeded Trusted Technology support.");
  console.log(`  Admin:   ${lindsey.email}`);
  console.log(`  Office:  ${andy.email}`);
  console.log(`  Engineer:${martin.email}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
