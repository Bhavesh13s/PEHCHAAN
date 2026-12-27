/**
 * Sliding-window limiter held in memory.
 * HONEST LIMIT: each server instance keeps its own counters. On a serverless host such as
 * Vercel, separate instances do not share them, so this slows down casual abuse but is not a
 * hard guarantee. A shared store (for example Redis) would be needed for a strict limit.
 */
const hits = new Map<string, number[]>();

export function checkRate(key: string, limit: number, windowMs = 60_000, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return { ok: false as const, retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000)) };
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  }
  return { ok: true as const };
}

export function resetRateLimits() {
  hits.clear();
}
