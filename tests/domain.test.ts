import { describe, expect, it } from "vitest";
import { mapAirtableRecord } from "@/lib/airtable-map";
import { junkDigest, newTicketsDigest, visitNeededDigest } from "@/lib/digest";
import { envAllowsSend, planDelivery } from "@/lib/delivery";
import { composeOutbound, signatureFor } from "@/lib/email";
import { formatDuration, formatTicketNumber, ticketNumberFromSubject } from "@/lib/format";
import { classifyJunk } from "@/lib/junk";
import { weekdayMidnightsCrossed } from "@/lib/london";
import { chooseClient, isAnchorOrWaterside, type MatchableClient } from "@/lib/matching";
import { mapMondayStatus, mapMondayTicket } from "@/lib/monday-map";
import { isStale } from "@/lib/stale";
import { draftHoldingReply, htmlToText, summariseEmail } from "@/lib/summary";
import { replySubject } from "@/lib/threading";
import { averageMs, groupAverages, timerState, timerStopsForStatus } from "@/lib/timer";
import { suggestTicketType, trustPackBadge } from "@/lib/trustpack";
import { absoluteUrl } from "@/lib/url";

const clients: MatchableClient[] = [
  {
    id: "paul",
    clientCode: "TT-0001",
    name: "Paul",
    surname: "Wright",
    company: "",
    source: "CLIENT_DATABASE",
    emails: ["paul.wright@example.com"],
  },
  {
    id: "mica",
    clientCode: "TT-0144",
    name: "",
    surname: "",
    company: "Mica Redd Ltd",
    source: "COMMERCIAL",
    emails: ["accounts@micaredd.example"],
  },
  {
    id: "ian",
    clientCode: "TT-0202",
    name: "Ian",
    surname: "Radford",
    company: "",
    source: "CLIENT_DATABASE",
    emails: ["ian.radford@example.com", "ian.radford@other.example"],
  },
  {
    id: "ian-old",
    clientCode: "TT-9001",
    name: "Ian",
    surname: "Radford",
    company: "",
    source: "OLD_CLIENT_DATABASE",
    emails: ["ian.radford@example.com"],
  },
];

describe("redirects", () => {
  it("keeps the session on localhost when the dev server is bound to 0.0.0.0", () => {
    const previous = process.env.APP_BASE_URL;
    delete process.env.APP_BASE_URL;
    const request = new Request("http://0.0.0.0:3000/api/auth/dev", { headers: { host: "0.0.0.0:3000" } });
    expect(absoluteUrl("/tickets", request).href).toBe("http://localhost:3000/tickets");
    process.env.APP_BASE_URL = "https://support.example";
    expect(absoluteUrl("/login?error=entra", request).href).toBe("https://support.example/login?error=entra");
    if (previous === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = previous;
  });
});

describe("TrustPack badge", () => {
  const now = new Date("2026-11-30T12:00:00.000Z");

  it("flags a lapsed monthly plan", () => {
    const badge = trustPackBadge({ trustPack: "MONTHLY", renewal: new Date("2026-02-01T00:00:00.000Z"), now });
    expect(badge.kind).toBe("expired");
    expect(badge.detail).toContain("TrustPack Monthly");
    expect(suggestTicketType(badge)).toBe("SUPPORT");
  });

  it("keeps an annual plan that has not reached its renewal date", () => {
    const badge = trustPackBadge({ trustPack: "TrustPack Annual", renewal: new Date("2027-06-01T00:00:00.000Z"), now });
    expect(badge.kind).toBe("annual");
    expect(badge.label).toBe("TrustPack Annual");
    expect(suggestTicketType(badge)).toBe("TRUSTPACK");
  });

  it("treats the renewal day itself as still active", () => {
    const badge = trustPackBadge({
      trustPack: "Monthly",
      renewal: new Date("2026-11-30T00:00:00.000Z"),
      now,
    });
    expect(badge.expired).toBe(false);
  });

  it("says there is no plan when the field is empty", () => {
    const badge = trustPackBadge({ trustPack: "", renewal: null, now });
    expect(badge.kind).toBe("none");
    expect(badge.label).toBe("No plan");
  });
});

describe("timer", () => {
  it("formats the raised-to-resolved clock", () => {
    const started = new Date("2026-11-26T23:00:00.000Z");
    const now = new Date(started.getTime() + (3 * 24 + 14) * 3600 * 1000);
    const state = timerState({ startedAt: started, stoppedAt: null, status: "AWAITING_CUSTOMER", now });
    expect(state.running).toBe(true);
    expect(state.label).toBe("Open for 3 days 14 hrs");
    expect(formatDuration(state.elapsedMs, "short")).toBe("3d 14h");
  });

  it("stops for resolved and closed only", () => {
    expect(timerStopsForStatus("RESOLVED")).toBe(true);
    expect(timerStopsForStatus("CLOSED")).toBe(true);
    expect(timerStopsForStatus("AWAITING_CUSTOMER")).toBe(false);
    expect(timerStopsForStatus("VISIT_BOOKED")).toBe(false);
  });

  it("averages by engineer", () => {
    const grouped = groupAverages([
      { key: "Martin", ms: 5 * 3600 * 1000 },
      { key: "Martin", ms: 60 * 60 * 1000 },
    ]);
    expect(grouped[0].key).toBe("Martin");
    expect(averageMs([5, 1])).toBe(3);
    expect(grouped[0].averageMs).toBe(3 * 3600 * 1000);
  });
});

describe("client matching", () => {
  it("matches email without caring about case, and prefers the current database", () => {
    const match = chooseClient(clients, {
      fromEmail: "IAN.RADFORD@example.com",
      fromName: "Ian",
      subject: "Keypad",
    });
    expect(match.reason).toBe("email");
    expect(match.client?.id).toBe("ian");
  });

  it("matches a second address on the same client", () => {
    const match = chooseClient(clients, {
      fromEmail: "ian.radford@other.example",
      fromName: "Ian Radford",
      subject: "From my other inbox",
    });
    expect(match.client?.clientCode).toBe("TT-0202");
  });

  it("gives The Anchor and Waterside Brasserie to Mica Redd Ltd", () => {
    expect(isAnchorOrWaterside({ fromEmail: "x@y.example", fromName: "The Anchor", subject: "Tonight" })).toBe(true);
    const anchor = chooseClient(clients, {
      fromEmail: "paul.wright@example.com",
      fromName: "The Anchor",
      subject: "Bar spots",
    });
    expect(anchor.client?.company).toBe("Mica Redd Ltd");
    const waterside = chooseClient(clients, {
      fromEmail: "guest@example.com",
      fromName: "Front desk",
      subject: "Waterside Brasserie — music zone",
    });
    expect(waterside.reason).toBe("venue");
    expect(waterside.client?.id).toBe("mica");
  });

  it("does not treat a passing mention in the message body as the venue", () => {
    expect(isAnchorOrWaterside({ fromEmail: "paul.wright@example.com", fromName: "Paul Wright", subject: "Loose bolt" })).toBe(false);
  });
});

describe("threading, junk and delivery", () => {
  it("reads the bracketed ticket number and ignores a bare client id", () => {
    expect(ticketNumberFromSubject("Re: Scene [TT-1797]")).toBe(1797);
    expect(ticketNumberFromSubject("Client TT-0001")).toBeNull();
    expect(replySubject("Scene 4 will not hold", 1797)).toBe("Re: Scene 4 will not hold [TT-1797]");
    expect(replySubject("Re: Scene 4 will not hold [TT-1797]", 1797)).toBe("Re: Scene 4 will not hold [TT-1797]");
    expect(formatTicketNumber(1797)).toBe("TT-1797");
  });

  it("closes portal noise and leaves a real UniFi complaint alone", () => {
    expect(classifyJunk({ fromEmail: "noreply@hikvision.com", fromName: "Hikvision", subject: "Alarm" })).toBe("Hikvision portal");
    expect(classifyJunk({ fromEmail: "alerts@ui.com", fromName: "UniFi", subject: "Device offline" })).toBe("UniFi alert");
    expect(classifyJunk({ fromEmail: "reports@emcs.example", fromName: "EMCS", subject: "EMCS report" })).toBe("EMCS report");
    expect(classifyJunk({ fromEmail: "paul.wright@example.com", fromName: "Paul", subject: "The UniFi access point is down" })).toBeNull();
  });

  it("never emails notes or closed tickets, and holds everything else in shadow mode", () => {
    expect(planDelivery({ shadow: true, kind: "note" })).toBe("none");
    expect(planDelivery({ shadow: false, kind: "close" })).toBe("none");
    expect(planDelivery({ shadow: true, kind: "reply" })).toBe("hold");
    expect(planDelivery({ shadow: true, kind: "resolution" })).toBe("hold");
    expect(planDelivery({ shadow: false, kind: "resolution" })).toBe("send");
    expect(envAllowsSend({})).toBe(false);
    expect(envAllowsSend({ SHADOW_MODE: "true" })).toBe(false);
    expect(envAllowsSend({ SHADOW_MODE: "false" })).toBe(true);
  });

  it("signs a reply with the engineer and quotes the thread separately from the note path", () => {
    const body = composeOutbound({
      typed: "We'll book Thursday.",
      signature: signatureFor("Martin", "engineer"),
      quote: "On Monday, Paul wrote:\n> Scene 4 dropped.",
    });
    expect(body).toContain("Martin\nTrusted Technology");
    expect(body).toContain("> Scene 4 dropped.");
    expect(signatureFor("Martin", "generic")).not.toContain("Martin");
  });
});

describe("summary, stale tickets and imports", () => {
  it("summarises the new part of an email", () => {
    const summary = summariseEmail("Subject", "Scene 4 drops after sunset. Please help.\n\nOn Monday Paul wrote:\n> old");
    expect(summary.startsWith("Scene 4 drops")).toBe(true);
    expect(summary).not.toContain("old");
    expect(htmlToText("<p>Hello<br>there</p>")).toBe("Hello\nthere");
    expect(draftHoldingReply("Paul", "TT-1797")).toContain("TT-1797");
  });

  it("flags three working days without an update", () => {
    const monday = new Date("2026-11-23T15:00:00.000Z");
    const thursday = new Date("2026-11-26T15:00:00.000Z");
    expect(weekdayMidnightsCrossed(monday, thursday)).toBe(3);
    expect(isStale({ lastActivityAt: monday, status: "IN_PROGRESS", now: thursday })).toBe(true);
    expect(isStale({ lastActivityAt: monday, status: "RESOLVED", now: thursday })).toBe(false);
  });

  it("maps Airtable client fields", () => {
    const mapped = mapAirtableRecord({
      id: "rec1",
      fields: {
        "Client ID": "TT-0001",
        Name: "Paul",
        Surname: "Wright",
        Email: "Paul.Wright@Example.com",
        "Email 2": "paul.home@example.com",
        Phone: "07700 900123",
        Address: "The Gatehouse",
        "Post Code": "SO23 9AA",
        TrustPack: "TrustPack Monthly",
        "TP Renewal Date": "2026-02-01",
      },
    });
    expect("skip" in mapped).toBe(false);
    if ("skip" in mapped) return;
    expect(mapped.trustPack).toBe("MONTHLY");
    expect(mapped.emails).toEqual(["paul.wright@example.com", "paul.home@example.com"]);
    expect(mapped.postCode).toBe("SO23 9AA");
  });

  it("maps a monday status and keeps closed history read-only", () => {
    expect(mapMondayStatus("NEW REPLY")).toBe("NEW_REPLY");
    const mapped = mapMondayTicket({ ticketNumber: "TT-1601", status: "CLOSED", historical: true, name: "Porch" });
    expect("error" in mapped).toBe(false);
    if ("error" in mapped) return;
    expect(mapped.readOnly).toBe(true);
    expect(mapped.status).toBe("CLOSED");
  });

  it("writes digests even when the lists are empty", () => {
    const now = new Date("2026-11-30T07:45:00.000Z");
    expect(visitNeededDigest([], now)).toContain("No tickets are waiting");
    expect(newTicketsDigest([], now)).toContain("No new tickets");
    expect(junkDigest([], now)).toContain("No junk");
  });
});
