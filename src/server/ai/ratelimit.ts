/** In-memory fixed-window limiter (demo-grade: per server process, not distributed). */
export function createRateLimiter(opts: { limit: number; windowMs: number; now?: () => number }) {
  const now = opts.now ?? Date.now;
  const hits = new Map<string, { count: number; resetAt: number }>();
  return {
    /** true if the request is allowed */
    take(key: string): boolean {
      const t = now();
      const h = hits.get(key);
      if (!h || t >= h.resetAt) {
        hits.set(key, { count: 1, resetAt: t + opts.windowMs });
        if (hits.size > 1000) for (const [k, v] of hits) if (t >= v.resetAt) hits.delete(k);
        return true;
      }
      if (h.count >= opts.limit) return false;
      h.count++;
      return true;
    },
  };
}
