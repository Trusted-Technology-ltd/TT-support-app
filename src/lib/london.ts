export type LondonParts = {
  year: number;
  month: number;
  day: number;
  weekday: number;
  key: string;
};

const weekdayIndex: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function londonParts(date: Date): LondonParts {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });
  const bag: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  const year = Number(bag.year);
  const month = Number(bag.month);
  const day = Number(bag.day);
  const weekday = weekdayIndex[bag.weekday.slice(0, 3)] ?? 0;
  return {
    year,
    month,
    day,
    weekday,
    key: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
  };
}

export function isSameLondonDay(a: Date, b: Date): boolean {
  return londonParts(a).key === londonParts(b).key;
}

/** True when today's London date is after the renewal date. The renewal day itself is still active. */
export function renewalHasPassed(renewal: Date, now: Date): boolean {
  return londonParts(now).key > londonParts(renewal).key;
}

function addDays(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

function weekdayOfKey(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Weekday midnights crossed between two instants, in the London calendar.
 * Monday 15:00 to Thursday 15:00 is 3. Bank holidays are not excluded.
 */
export function weekdayMidnightsCrossed(from: Date, to: Date): number {
  if (to.getTime() <= from.getTime()) return 0;
  const start = londonParts(from).key;
  const end = londonParts(to).key;
  let count = 0;
  let cursor = addDays(start, 1);
  while (cursor <= end) {
    const day = weekdayOfKey(cursor);
    if (day !== 0 && day !== 6) count += 1;
    cursor = addDays(cursor, 1);
  }
  return count;
}
