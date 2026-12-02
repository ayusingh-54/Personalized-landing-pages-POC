import { redis } from "../store";

const local = new Map<string, { n: number; until: number }>();

/** Fixed-window rate limit: true while the caller is within `limit` requests per `windowSec`. */
export async function allow(key: string, limit: number, windowSec: number): Promise<boolean> {
  const k = `lead-pilot:rl:${key}:${Math.floor(Date.now() / (windowSec * 1000))}`;
  if (redis) {
    const n = await redis.incr(k);
    if (n === 1) await redis.expire(k, windowSec);
    return n <= limit;
  }
  const now = Date.now();
  const e = local.get(k);
  if (!e || e.until < now) {
    local.set(k, { n: 1, until: now + windowSec * 1000 });
    return true;
  }
  e.n++;
  return e.n <= limit;
}
