import type { ExpertLabel, Lesion, LesionClass, SampleStatus } from "@/contracts";

/** Experts must agree on at least this much of the lesion set (F1) for two labels to count as consensus. */
export const MIN_LESION_F1 = 0.5;

const close = (a: Lesion, b: Lesion) => Math.hypot(a.x - b.x, a.y - b.y) <= Math.max(a.r, b.r, 0.012);

/** Greedy one-to-one matching, nearest pairs first. */
export function matchLesions(a: Lesion[], b: Lesion[]): [number, number][] {
  const pairs: [number, number, number][] = [];
  a.forEach((p, i) => b.forEach((q, j) => { if (close(p, q)) pairs.push([Math.hypot(p.x - q.x, p.y - q.y), i, j]); }));
  pairs.sort((x, y) => x[0] - y[0]);
  const ua = new Set<number>(), ub = new Set<number>(), out: [number, number][] = [];
  for (const [, i, j] of pairs) {
    if (ua.has(i) || ub.has(j)) continue;
    ua.add(i); ub.add(j); out.push([i, j]);
  }
  return out;
}

export function lesionF1(a: Lesion[], b: Lesion[]): number {
  return a.length + b.length === 0 ? 1 : (2 * matchLesions(a, b).length) / (a.length + b.length);
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)];

/** Two agreeing experts are enough; a disagreement needs a third opinion, after which the majority decides. */
export function statusOf(labels: ExpertLabel[]): SampleStatus {
  if (labels.length === 0) return "needs_first";
  if (labels.length === 1) return "needs_second";
  const unusable = labels.filter((l) => !l.usable).length;
  if (labels.length === 2) {
    const [a, b] = labels;
    if (a.usable !== b.usable) return "disputed";
    if (!a.usable) return "rejected";
    return Math.abs(a.severity - b.severity) > 1 || lesionF1(a.lesions, b.lesions) < MIN_LESION_F1 ? "disputed" : "ready";
  }
  return unusable * 2 >= labels.length ? "rejected" : "ready";
}

export interface Consensus { severity: number; fitzpatrick: number; lesions: Lesion[] }

/** Lesions marked by at least two experts (positions averaged, majority class); median severity and tone. */
export function consensus(all: ExpertLabel[]): Consensus {
  const labels = all.filter((l) => l.usable);
  const groups: Lesion[][] = [];
  for (const l of labels) {
    const heads = groups.map((g) => g[0]);
    const matched = new Map(matchLesions(heads, l.lesions).map(([g, j]) => [j, g]));
    l.lesions.forEach((les, j) => {
      const g = matched.get(j);
      if (g === undefined) groups.push([les]); else groups[g].push(les);
    });
  }
  const avg = (g: Lesion[], k: "x" | "y" | "r") => Math.round((g.reduce((s, l) => s + l[k], 0) / g.length) * 1e5) / 1e5;
  const majority = (g: Lesion[]): LesionClass => {
    const n = new Map<LesionClass, number>();
    for (const l of g) n.set(l.cls, (n.get(l.cls) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };
  return {
    severity: median(labels.map((l) => l.severity)),
    fitzpatrick: median(labels.map((l) => l.fitzpatrick)),
    lesions: groups.filter((g) => g.length >= 2).map((g) => ({ x: avg(g, "x"), y: avg(g, "y"), r: avg(g, "r"), cls: majority(g) })),
  };
}
