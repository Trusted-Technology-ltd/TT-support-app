import { formatDuration } from "./format";

export type TimerState = {
  running: boolean;
  elapsedMs: number;
  label: string;
  short: string;
};

export function timerState(input: {
  startedAt: Date;
  stoppedAt: Date | null;
  status: string;
  now?: Date;
}): TimerState {
  const now = input.now ?? new Date();
  const end = input.stoppedAt ?? now;
  const elapsedMs = Math.max(0, end.getTime() - input.startedAt.getTime());
  const running = !input.stoppedAt;
  const duration = formatDuration(elapsedMs, "long");
  const short = formatDuration(elapsedMs, "short");
  let label = `Open for ${duration}`;
  if (!running && input.status === "RESOLVED") label = `Resolved in ${duration}`;
  else if (!running && input.status === "CLOSED") label = `Closed after ${duration}`;
  else if (!running) label = `Stopped at ${duration}`;
  return { running, elapsedMs, label, short };
}

/** The clock stops on Resolved or Closed, and runs the rest of the time, including while we wait. */
export function timerStopsForStatus(status: string): boolean {
  return status === "RESOLVED" || status === "CLOSED";
}

export type TimerSample = { key: string; ms: number };

export function averageMs(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function groupAverages(rows: TimerSample[]): { key: string; averageMs: number; count: number }[] {
  const buckets = new Map<string, number[]>();
  for (const row of rows) {
    const list = buckets.get(row.key) ?? [];
    list.push(row.ms);
    buckets.set(row.key, list);
  }
  return [...buckets.entries()]
    .map(([key, values]) => ({ key, averageMs: averageMs(values) ?? 0, count: values.length }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}
