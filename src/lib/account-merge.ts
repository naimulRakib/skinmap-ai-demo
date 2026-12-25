import type { AccountState } from "@/contracts";

const by = <T>(key: (x: T) => string, order: (x: T) => number, max: number, ...lists: T[][]): T[] => {
  const m = new Map<string, T>();
  for (const x of lists.flat()) if (!m.has(key(x))) m.set(key(x), x);
  return [...m.values()].sort((a, b) => order(b) - order(a)).slice(0, max);
};

/**
 * Two devices changed the same account. Logs are joined, so nothing a person recorded is lost; settings and same-day entries
 * come from `mine`, the device that is saving now. Warning signs from both sides are kept.
 */
export function mergeStates(mine: AccountState, theirs: AccountState): AccountState {
  const reports = { ...theirs.reports, ...mine.reports };
  for (const [d, r] of Object.entries(mine.reports)) {
    const o = theirs.reports[d];
    if (o) reports[d] = { ...r, irritationLevel: Math.max(r.irritationLevel, o.irritationLevel), redFlags: [...new Set([...o.redFlags, ...r.redFlags])], note: r.note ?? o.note };
  }
  const ticks = { ...theirs.ticks };
  for (const [d, ids] of Object.entries(mine.ticks)) ticks[d] = [...new Set([...(theirs.ticks[d] ?? []), ...ids])];
  const newer = theirs.clinic.sharedAt && (theirs.clinic.sharedAt > (mine.clinic.sharedAt ?? "")) ? theirs.clinic : mine.clinic;
  return {
    ...mine, reports, ticks, clinic: newer,
    profile: mine.profile.updatedAt >= theirs.profile.updatedAt ? mine.profile : theirs.profile,
    measurements: by((m) => `${m.endedAt}|${String(m.zone)}`, (m) => m.endedAt, 50, mine.measurements, theirs.measurements),
    scans: by((s) => String(s.ts), (s) => s.ts, 20, mine.scans, theirs.scans),
    agent: {
      ...mine.agent,
      contributorId: theirs.agent.contributorId ?? mine.agent.contributorId, // one id per person keeps their photos in one split
      contributions: by((c) => c.id, (c) => Date.parse(c.at) || 0, 200, mine.agent.contributions, theirs.agent.contributions),
    },
  };
}
