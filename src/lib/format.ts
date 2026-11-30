export function formatTicketNumber(n: number): string {
  return `TT-${n}`;
}

/** Ticket tokens we put on subjects. Brackets keep them distinct from client IDs such as TT-0001. */
export function ticketNumberFromSubject(subject: string): number | null {
  const match = subject.match(/\[TT-(\d+)\]/i);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

export function formatDuration(ms: number, style: "short" | "long" = "long"): string {
  const safe = Math.max(0, Math.floor(ms));
  const totalMinutes = Math.floor(safe / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes - days * 24 * 60) / 60);
  const minutes = totalMinutes % 60;

  if (style === "short") {
    if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
    if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
    return `${minutes}m`;
  }

  const dayLabel = `${days} ${days === 1 ? "day" : "days"}`;
  const hourLabel = `${hours} ${hours === 1 ? "hr" : "hrs"}`;
  const minuteLabel = `${minutes} ${minutes === 1 ? "min" : "mins"}`;
  if (days > 0) return hours > 0 ? `${dayLabel} ${hourLabel}` : dayLabel;
  if (hours > 0) return minutes > 0 ? `${hourLabel} ${minuteLabel}` : hourLabel;
  return minuteLabel;
}

export function clientDisplayName(client: {
  company?: string | null;
  name?: string | null;
  surname?: string | null;
}): string {
  const company = client.company?.trim();
  if (company) return company;
  const person = [client.name, client.surname].map((p) => p?.trim()).filter(Boolean).join(" ");
  return person || "Unknown client";
}

export function personFirstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name.trim();
}

const londonDateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const londonDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatWhen(date: Date): string {
  return londonDateTime.format(date);
}

export function formatDay(date: Date): string {
  return londonDate.format(date);
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normaliseName(value: string): string {
  return value.toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ").trim();
}
