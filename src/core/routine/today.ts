import type { CheckIn } from "@/db/schema";

/** Local calendar day, YYYY-MM-DD (the user's day, not UTC). */
export function localDay(d: Date | string | number): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1, d + n));
}

/** Fraction of planned steps done per day (0..1), from check-ins (+ optional extra ticks keyed by day). */
export function completionByDay(checkIns: CheckIn[], totalSteps: number, extra: Record<string, string[]> = {}): Record<string, number> {
  const ids: Record<string, Set<string>> = {};
  for (const c of checkIns) {
    const k = localDay(c.date);
    ids[k] ??= new Set();
    for (const s of c.completedStepIds) ids[k].add(s);
  }
  for (const [k, list] of Object.entries(extra)) {
    ids[k] ??= new Set();
    for (const s of list) ids[k].add(s);
  }
  const out: Record<string, number> = {};
  for (const [k, set] of Object.entries(ids)) out[k] = totalSteps ? Math.min(1, set.size / totalSteps) : 0;
  return out;
}

/** Consecutive days with at least half the routine done, ending today (or yesterday if today isn't done yet). */
export function streak(byDay: Record<string, number>, today: string, threshold = 0.5): number {
  let day = (byDay[today] ?? 0) >= threshold ? today : addDays(today, -1);
  let n = 0;
  while ((byDay[day] ?? 0) >= threshold) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export type HeatCell = { date: string; value: number | null; isToday: boolean };

/** The last `days` days, oldest first; null = no data that day. */
export function heatmap(byDay: Record<string, number>, today: string, days = 30): HeatCell[] {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i - days + 1);
    return { date, value: date in byDay ? byDay[date] : null, isToday: date === today };
  });
}

/** Morning until 3 pm, evening after. */
export function defaultPeriod(now: Date): "morning" | "evening" {
  return now.getHours() < 15 ? "morning" : "evening";
}
