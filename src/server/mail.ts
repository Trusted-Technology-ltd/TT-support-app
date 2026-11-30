import { SUPPORT_MAILBOX } from "@/lib/constants";
import { planDelivery, type DeliveryKind } from "@/lib/delivery";
import { htmlToText } from "@/lib/summary";
import { splitReferences } from "@/lib/threading";
import type { InboundEmail } from "./types";
import { prisma } from "./db";

export type OutboundDraft = {
  to: string[];
  subject: string;
  body: string;
  inReplyToGraphId?: string | null;
  ticketNumber?: number;
};

export interface MailGateway {
  listNewMessages(cursor: string | null): Promise<{ messages: InboundEmail[]; cursor: string | null }>;
  send(draft: OutboundDraft): Promise<{ id?: string }>;
}

export async function deliverOutbound(args: {
  shadow: boolean;
  kind: DeliveryKind;
  draft: OutboundDraft;
  gateway: MailGateway;
}): Promise<{ delivery: string; detail: string; graphMessageId?: string }> {
  const plan = planDelivery({ shadow: args.shadow, kind: args.kind });
  if (plan === "none") return { delivery: "NOT_SENT", detail: "Not emailed." };
  if (plan === "hold") {
    return {
      delivery: "SHADOW_HELD",
      detail: "Saved in the app. Not sent — shadow mode is on.",
    };
  }
  if (args.draft.to.length === 0) {
    return { delivery: "NOT_SENT", detail: "No recipient address, so nothing was sent." };
  }
  try {
    const result = await args.gateway.send(args.draft);
    return {
      delivery: "SENT",
      detail: `Sent from ${process.env.GRAPH_MAILBOX || SUPPORT_MAILBOX}.`,
      graphMessageId: result.id,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Send failed";
    return { delivery: "FAILED", detail: message };
  }
}

type GraphMessage = {
  id?: string;
  subject?: string;
  body?: { contentType?: string; content?: string };
  bodyPreview?: string;
  from?: { emailAddress?: { address?: string; name?: string } };
  toRecipients?: { emailAddress?: { address?: string } }[];
  receivedDateTime?: string;
  internetMessageId?: string;
  internetMessageHeaders?: { name?: string; value?: string }[];
};

let tokenCache: { token: string; expiresAt: number } | null = null;

async function graphToken(): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;
  const tenant = process.env.ENTRA_TENANT_ID;
  const clientId = process.env.ENTRA_CLIENT_ID;
  const secret = process.env.ENTRA_CLIENT_SECRET;
  if (!tenant || !clientId || !secret) {
    throw new Error("Graph is set to live but Entra app credentials are missing.");
  }
  const response = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: secret,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
  });
  const json = (await response.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!response.ok || !json.access_token) {
    throw new Error(json.error_description || `Graph token request failed (${response.status}).`);
  }
  tokenCache = { token: json.access_token, expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000 };
  return json.access_token;
}

async function graphFetch(path: string, init?: RequestInit): Promise<Response> {
  const token = await graphToken();
  return fetch(`https://graph.microsoft.com/v1.0${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

function headerValue(message: GraphMessage, name: string): string {
  const found = message.internetMessageHeaders?.find((header) => header.name?.toLowerCase() === name.toLowerCase());
  return found?.value?.trim() ?? "";
}

export function mapGraphMessage(message: GraphMessage): InboundEmail {
  const content = message.body?.content ?? message.bodyPreview ?? "";
  const body = message.body?.contentType?.toLowerCase() === "html" ? htmlToText(content) : content;
  const receivedAt = message.receivedDateTime ? new Date(message.receivedDateTime) : new Date();
  const fromEmail = message.from?.emailAddress?.address ?? "";
  const internetMessageId =
    message.internetMessageId ||
    `<local-${message.id || `${receivedAt.getTime()}-${fromEmail}`}>`;
  return {
    internetMessageId,
    graphMessageId: message.id ?? null,
    fromEmail,
    fromName: message.from?.emailAddress?.name ?? "",
    toEmail: message.toRecipients?.[0]?.emailAddress?.address ?? process.env.GRAPH_MAILBOX ?? SUPPORT_MAILBOX,
    subject: message.subject ?? "(no subject)",
    body,
    inReplyTo: headerValue(message, "In-Reply-To"),
    references: splitReferences(headerValue(message, "References")),
    receivedAt,
  };
}

class LiveGraph implements MailGateway {
  async listNewMessages(cursor: string | null) {
    const hours = Number(process.env.MAIL_INITIAL_LOOKBACK_HOURS || "24");
    const since = cursor
      ? new Date(new Date(cursor).getTime() - 10 * 60 * 1000)
      : new Date(Date.now() - (Number.isFinite(hours) ? hours : 24) * 3600 * 1000);
    const mailbox = encodeURIComponent(process.env.GRAPH_MAILBOX || SUPPORT_MAILBOX);
    const filter = encodeURIComponent(`receivedDateTime ge ${since.toISOString()}`);
    const select = "id,subject,body,from,toRecipients,receivedDateTime,internetMessageId,internetMessageHeaders";
    let next: string | null =
      `/users/${mailbox}/mailFolders/inbox/messages?$top=50&$select=${select}&$filter=${filter}`;
    const collected: InboundEmail[] = [];
    let pages = 0;
    while (next && pages < 10) {
      const response = await graphFetch(next);
      const json = (await response.json()) as {
        value?: GraphMessage[];
        "@odata.nextLink"?: string;
        error?: { message?: string };
      };
      if (!response.ok) throw new Error(json.error?.message || `Graph list failed (${response.status}).`);
      for (const item of json.value ?? []) collected.push(mapGraphMessage(item));
      next = json["@odata.nextLink"] ? json["@odata.nextLink"].replace("https://graph.microsoft.com/v1.0", "") : null;
      pages += 1;
    }
    const at = (value: Date | string) => new Date(value).getTime();
    collected.sort((a, b) => at(a.receivedAt) - at(b.receivedAt));
    const newest = collected.reduce((max, item) => Math.max(max, at(item.receivedAt)), since.getTime());
    return { messages: collected, cursor: new Date(newest).toISOString() };
  }

  async send(draft: OutboundDraft) {
    const mailbox = encodeURIComponent(process.env.GRAPH_MAILBOX || SUPPORT_MAILBOX);
    const recipients = draft.to.map((address) => ({ emailAddress: { address } }));
    if (draft.inReplyToGraphId) {
      const created = await graphFetch(`/users/${mailbox}/messages/${draft.inReplyToGraphId}/createReply`, {
        method: "POST",
      });
      const createdJson = (await created.json()) as { id?: string; error?: { message?: string } };
      if (!created.ok || !createdJson.id) {
        throw new Error(createdJson.error?.message || "Graph could not open a reply on that message.");
      }
      const patched = await graphFetch(`/users/${mailbox}/messages/${createdJson.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          subject: draft.subject,
          body: { contentType: "Text", content: draft.body },
          toRecipients: recipients,
        }),
      });
      if (!patched.ok) {
        const err = (await patched.json()) as { error?: { message?: string } };
        throw new Error(err.error?.message || "Graph could not update the reply.");
      }
      const sent = await graphFetch(`/users/${mailbox}/messages/${createdJson.id}/send`, { method: "POST" });
      if (!sent.ok && sent.status !== 202) {
        const err = (await sent.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(err.error?.message || "Graph could not send the reply.");
      }
      return { id: createdJson.id };
    }

    const response = await graphFetch(`/users/${mailbox}/sendMail`, {
      method: "POST",
      body: JSON.stringify({
        message: {
          subject: draft.subject,
          body: { contentType: "Text", content: draft.body },
          toRecipients: recipients,
          replyTo: [{ emailAddress: { address: process.env.GRAPH_MAILBOX || SUPPORT_MAILBOX } }],
        },
        saveToSentItems: true,
      }),
    });
    if (!response.ok && response.status !== 202) {
      const err = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
      throw new Error(err.error?.message || "Graph could not send the message.");
    }
    return {};
  }
}

class MockGraph implements MailGateway {
  async listNewMessages() {
    const rows = await prisma.mockInbound.findMany({ where: { processed: false }, orderBy: { createdAt: "asc" } });
    const messages: InboundEmail[] = [];
    for (const row of rows) {
      const payload = JSON.parse(row.payload) as InboundEmail;
      messages.push({ ...payload, receivedAt: new Date(payload.receivedAt) });
      await prisma.mockInbound.update({ where: { id: row.id }, data: { processed: true } });
    }
    return { messages, cursor: new Date().toISOString() };
  }

  async send(): Promise<{ id?: string }> {
    throw new Error("GRAPH_MODE is mock, so nothing can be sent. Set GRAPH_MODE=live when shadow mode is turned off.");
  }
}

export function getMailGateway(): MailGateway {
  if (process.env.GRAPH_MODE === "live") return new LiveGraph();
  return new MockGraph();
}
