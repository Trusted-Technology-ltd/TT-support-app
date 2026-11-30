"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isPriority, isRole, isStatus, isTicketType, isUrgency } from "@/lib/constants";
import { envAllowsSend } from "@/lib/delivery";
import { summariseEmail } from "@/lib/summary";
import { syncClients } from "@/server/clients";
import { prisma } from "@/server/db";
import { runDigest } from "@/server/digests";
import { requireAdmin, requireOffice, requireUser } from "@/server/guard";
import { allocateTicketNumber, ingestEmail, ingestMailbox } from "@/server/ingest";
import { setSetting } from "@/server/settings";
import { bulkUpdateTickets, deleteBoardView, inlineUpdateTicket, saveBoardView } from "@/server/board";
import { addInternalNote, changeStatus, sendReply } from "@/server/tickets";

function safeReturn(formData: FormData, fallback: string): string {
  const raw = String(formData.get("returnTo") || "");
  if (raw.startsWith("/board") || raw.startsWith("/tickets")) return raw;
  return fallback;
}

function ticketError(ticketId: string, error: unknown): never {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  redirect(`/tickets/${ticketId}?error=${encodeURIComponent(message)}`);
}

export async function saveReply(formData: FormData) {
  const user = await requireUser();
  const ticketId = String(formData.get("ticketId") || "");
  try {
    await sendReply({ ticketId, authorId: user.id, body: String(formData.get("body") || "") });
  } catch (error) {
    const back = safeReturn(formData, `/tickets/${ticketId}`);
    if (back.startsWith("/board")) {
      const message = error instanceof Error ? error.message : "Could not save the reply.";
      redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
    }
    ticketError(ticketId, error);
  }
  revalidatePath(`/tickets/${ticketId}`);
  revalidatePath("/board");
  const back = safeReturn(formData, "");
  if (back.startsWith("/board")) redirect(back);
}

export async function saveNote(formData: FormData) {
  const user = await requireUser();
  const ticketId = String(formData.get("ticketId") || "");
  try {
    await addInternalNote({ ticketId, authorId: user.id, body: String(formData.get("body") || "") });
  } catch (error) {
    const back = safeReturn(formData, `/tickets/${ticketId}`);
    if (back.startsWith("/board")) {
      const message = error instanceof Error ? error.message : "Could not save the note.";
      redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
    }
    ticketError(ticketId, error);
  }
  revalidatePath(`/tickets/${ticketId}`);
  revalidatePath("/board");
  const back = safeReturn(formData, "");
  if (back.startsWith("/board")) redirect(back);
}

export async function saveStatus(formData: FormData) {
  const user = await requireUser();
  const ticketId = String(formData.get("ticketId") || "");
  const status = String(formData.get("status") || "");
  if (!isStatus(status)) ticketError(ticketId, new Error("Unknown status."));
  if ((status === "RESOLVED" || status === "CLOSED") && String(formData.get("confirm") || "") !== "yes") {
    ticketError(ticketId, new Error("Confirm that change before it is saved."));
  }
  const visitRaw = String(formData.get("visitAt") || "");
  const visitAt = formData.has("visitAt") ? (visitRaw ? new Date(visitRaw) : null) : undefined;
  const visitEngineerId = formData.has("visitEngineerId")
    ? String(formData.get("visitEngineerId") || "") || null
    : undefined;
  try {
    await changeStatus({ ticketId, authorId: user.id, status, visitAt, visitEngineerId });
  } catch (error) {
    ticketError(ticketId, error);
  }
  revalidatePath(`/tickets/${ticketId}`);
  redirect(`/tickets/${ticketId}`);
}

export async function saveDetails(formData: FormData) {
  const user = await requireUser();
  const ticketId = String(formData.get("ticketId") || "");
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) ticketError(ticketId, new Error("Ticket not found."));
  if (ticket.readOnly) ticketError(ticketId, new Error("This ticket is read-only history."));
  const type = String(formData.get("type") || ticket.type);
  const priority = String(formData.get("priority") || ticket.priority);
  const urgency = String(formData.get("urgency") || ticket.urgency);
  if (!isTicketType(type) || !isPriority(priority) || !isUrgency(urgency)) {
    ticketError(ticketId, new Error("Check type, priority and urgency."));
  }
  const assigneeId = String(formData.get("assigneeId") || "") || null;
  const clientId = String(formData.get("clientId") || "") || null;
  const visitRaw = String(formData.get("visitAt") || "");
  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      type,
      priority,
      urgency,
      assigneeId,
      clientId,
      agent: String(formData.get("agent") || ""),
      cases: String(formData.get("cases") || ""),
      faultyEquipmentRef: String(formData.get("faultyEquipmentRef") || ""),
      filesNote: String(formData.get("filesNote") || ""),
      siteLabel: String(formData.get("siteLabel") || ""),
      visitAt: visitRaw ? new Date(visitRaw) : null,
      visitEngineerId: String(formData.get("visitEngineerId") || "") || null,
      lastActivityAt: new Date(),
    },
  });
  await prisma.message.create({
    data: {
      ticketId,
      kind: "NOTE",
      direction: "INTERNAL",
      body: `${user.name} updated the ticket details.`,
      fromName: user.name,
      authorId: user.id,
      delivery: "NOT_SENT",
      deliveryDetail: "Detail change. Not emailed.",
    },
  });
  revalidatePath(`/tickets/${ticketId}`);
  redirect(`/tickets/${ticketId}`);
}

export async function createTicket(formData: FormData) {
  const user = await requireUser();
  const subject = String(formData.get("subject") || "").trim();
  const details = String(formData.get("details") || "").trim();
  if (!subject) redirect("/tickets/new?error=Add%20a%20subject.");
  const type = String(formData.get("type") || "SUPPORT");
  const priority = String(formData.get("priority") || "NORMAL");
  const urgency = String(formData.get("urgency") || "STANDARD");
  if (!isTicketType(type) || !isPriority(priority) || !isUrgency(urgency)) {
    redirect("/tickets/new?error=Check%20type%2C%20priority%20and%20urgency.");
  }
  const now = new Date();
  const number = await allocateTicketNumber();
  const clientId = String(formData.get("clientId") || "") || null;
  const ticket = await prisma.ticket.create({
    data: {
      number,
      subject,
      summary: summariseEmail(subject, details),
      status: "NEW",
      type,
      priority,
      urgency,
      clientId,
      assigneeId: String(formData.get("assigneeId") || "") || null,
      siteLabel: String(formData.get("siteLabel") || ""),
      source: "MANUAL",
      timerStartedAt: now,
      lastActivityAt: now,
      messages: details
        ? {
            create: {
              kind: "NOTE",
              direction: "INTERNAL",
              body: details,
              fromName: user.name,
              authorId: user.id,
              delivery: "NOT_SENT",
              deliveryDetail: "Internal note. Never emailed.",
            },
          }
        : undefined,
    },
  });
  redirect(`/tickets/${ticket.id}`);
}

export async function syncClientsNow() {
  await requireOffice();
  try {
    await syncClients();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed.";
    redirect(`/settings?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/clients");
  redirect("/settings?notice=Client%20sync%20finished.");
}

export async function ingestNow() {
  await requireOffice();
  try {
    await ingestMailbox();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingest failed.";
    redirect(`/settings?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/tickets");
  redirect("/settings?notice=Mailbox%20check%20finished.");
}

export async function prepareDigest(formData: FormData) {
  await requireOffice();
  const kind = String(formData.get("kind") || "");
  if (kind !== "visit" && kind !== "new" && kind !== "junk") {
    redirect("/stats?error=Unknown%20digest.");
  }
  await runDigest(kind);
  revalidatePath("/stats");
  redirect("/stats?notice=Digest%20saved.");
}

export async function setShadow(formData: FormData) {
  await requireAdmin();
  const next = String(formData.get("shadow") || "true");
  if (next === "false") {
    if (!envAllowsSend()) {
      redirect("/settings?error=Shadow%20mode%20is%20locked%20on%20by%20SHADOW_MODE.%20Set%20that%20to%20false%20before%20sending%20is%20possible.");
    }
    if (String(formData.get("phrase") || "") !== "SEND") {
      redirect("/settings?error=Type%20SEND%20to%20turn%20shadow%20mode%20off.");
    }
    await setSetting("shadowMode", "false");
  } else {
    await setSetting("shadowMode", "true");
  }
  redirect("/settings?notice=Shadow%20mode%20updated.");
}

export async function saveStaff(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") || "");
  const role = String(formData.get("role") || "");
  const active = String(formData.get("active") || "true") === "true";
  if (!isRole(role)) redirect("/settings?error=Unknown%20role.");
  if (id === admin.id && !active) redirect("/settings?error=You%20can't%20switch%20off%20your%20own%20account.");
  await prisma.user.update({ where: { id }, data: { role, active } });
  redirect("/settings?notice=Staff%20updated.");
}

export async function addStaff(formData: FormData) {
  await requireAdmin();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const name = String(formData.get("name") || "").trim();
  const role = String(formData.get("role") || "ENGINEER");
  if (!email.includes("@") || !name || !isRole(role)) {
    redirect("/settings?error=Name%2C%20work%20email%20and%20role%20are%20required.");
  }
  await prisma.user.upsert({
    where: { email },
    create: { email, name, role },
    update: { name, role, active: true },
  });
  redirect("/settings?notice=Staff%20saved.");
}

export async function simulateEmail(formData: FormData) {
  await requireOffice();
  const preset = String(formData.get("preset") || "custom");
  let fromName = String(formData.get("fromName") || "");
  let fromEmail = String(formData.get("fromEmail") || "");
  let subject = String(formData.get("subject") || "");
  let body = String(formData.get("body") || "");
  if (preset === "anchor") {
    fromName = "The Anchor";
    fromEmail = fromEmail || "events@theanchor.example";
    subject = subject || "The Anchor — evening scene";
    body = body || "The evening scene at The Anchor didn't come on tonight.";
  } else if (preset === "waterside") {
    fromName = "Waterside Brasserie";
    fromEmail = fromEmail || "bookings@waterside.example";
    subject = subject || "Waterside Brasserie booking desk";
    body = body || "The music zone in the dining room is stuck on.";
  } else if (preset === "hikvision") {
    fromName = "Hikvision";
    fromEmail = "noreply@hikvision.com";
    subject = subject || "Hikvision alarm";
    body = body || "Motion detected.";
  } else if (preset === "unifi") {
    fromName = "UniFi";
    fromEmail = "alerts@ui.com";
    subject = subject || "UniFi alert: device offline";
    body = body || "A device went offline.";
  } else if (preset === "emcs") {
    fromName = "EMCS";
    fromEmail = "reports@emcs.example";
    subject = subject || "EMCS report";
    body = body || "Daily EMCS report attached.";
  }
  if (!fromEmail.includes("@") || !subject.trim()) {
    redirect("/settings?error=An%20email%20address%20and%20a%20subject%20are%20required.");
  }
  const result = await ingestEmail({
    internetMessageId: `<sim-${crypto.randomUUID()}@local>`,
    fromEmail,
    fromName,
    toEmail: "support@trustedtechnology.co.uk",
    subject,
    body,
    receivedAt: new Date(),
  });
  revalidatePath("/tickets");
  revalidatePath("/board");
  if (result.ticketId) redirect(`/tickets/${result.ticketId}`);
  redirect("/tickets");
}

function boardReturn(formData: FormData, notice?: string, error?: string): never {
  const back = safeReturn(formData, "/board");
  const url = new URL(back, "http://local");
  url.searchParams.delete("error");
  url.searchParams.delete("notice");
  if (notice) url.searchParams.set("notice", notice);
  if (error) url.searchParams.set("error", error);
  redirect(`${url.pathname}${url.search}`);
}

export async function boardInline(formData: FormData) {
  const user = await requireOffice();
  try {
    await inlineUpdateTicket({
      ticketId: String(formData.get("ticketId") || ""),
      authorId: user.id,
      field: String(formData.get("field") || "") as "status" | "assignee" | "type" | "priority" | "urgency",
      value: String(formData.get("value") || ""),
      confirm: String(formData.get("confirm") || "") === "yes",
    });
  } catch (error) {
    boardReturn(formData, undefined, error instanceof Error ? error.message : "Could not update the ticket.");
  }
  revalidatePath("/board");
  boardReturn(formData, "Saved.");
}

export async function boardBulk(formData: FormData) {
  const user = await requireOffice();
  const ids = formData.getAll("ids").map(String).filter(Boolean);
  const status = String(formData.get("status") || "");
  const assignee = String(formData.get("assignee") || "");
  const assigneeSet = formData.get("assigneeSet") === "yes";
  try {
    const result = await bulkUpdateTickets({
      ticketIds: ids,
      authorId: user.id,
      status: status || undefined,
      assigneeId: assigneeSet ? assignee : undefined,
      confirm: String(formData.get("confirm") || "") === "yes",
    });
    revalidatePath("/board");
    const skipped = result.skipped.length ? ` ${result.skipped.length} skipped.` : "";
    boardReturn(formData, `Updated ${result.updated}.${skipped}`);
  } catch (error) {
    boardReturn(formData, undefined, error instanceof Error ? error.message : "Could not update those tickets.");
  }
}

export async function boardSaveView(formData: FormData) {
  const user = await requireOffice();
  try {
    await saveBoardView({
      userId: user.id,
      name: String(formData.get("name") || ""),
      query: String(formData.get("query") || ""),
    });
  } catch (error) {
    boardReturn(formData, undefined, error instanceof Error ? error.message : "Could not save the view.");
  }
  revalidatePath("/board");
  boardReturn(formData, "View saved.");
}

export async function boardDeleteView(formData: FormData) {
  const user = await requireOffice();
  try {
    await deleteBoardView({ userId: user.id, id: String(formData.get("id") || "") });
  } catch (error) {
    boardReturn(formData, undefined, error instanceof Error ? error.message : "Could not delete the view.");
  }
  revalidatePath("/board");
  boardReturn(formData, "View removed.");
}
