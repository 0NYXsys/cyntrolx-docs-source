// CyntrolX Docs - sliding-window rate limiter on Redis.
// One sorted set per key; each request is a member scored by its timestamp.
// The check-and-insert is a single Lua script so concurrent requests cannot
// both slip under the limit.
import { randomUUID } from "node:crypto";

import { clientIp } from "./net";
import { connection } from "./redis";

export type Window = `${number} ${"ms" | "s" | "m" | "h" | "d"}`;

export type LimitResult = {
  success: boolean;
  limit: number;
  remaining: number;
  /** Unix ms at which the oldest counted request leaves the window. */
  reset: number;
  pending: Promise<void>;
};

const UNIT_MS = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

export function windowToMs(window: Window): number {
  const [amount, unit] = window.split(" ") as [string, keyof typeof UNIT_MS];
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0 || !(unit in UNIT_MS)) {
    throw new Error(`Invalid rate limit window: ${window}`);
  }
  return n * UNIT_MS[unit];
}

const SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local max = tonumber(ARGV[3])
local member = ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
local allowed = 0
if count < max then
  redis.call('ZADD', key, now, member)
  count = count + 1
  allowed = 1
end
redis.call('PEXPIRE', key, window)
local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
local reset = now + window
if oldest[2] then reset = tonumber(oldest[2]) + window end
return {allowed, count, reset}
`;

export interface LimiterStore {
  eval(
    script: string,
    numKeys: number,
    ...args: (string | number)[]
  ): Promise<unknown>;
}

export class SlidingWindowLimiter {
  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly prefix = "cxdocs:rl",
    private readonly store?: LimiterStore,
    private readonly now: () => number = Date.now,
  ) {}

  async limit(identifier: string): Promise<LimitResult> {
    const store = this.store ?? (connection() as unknown as LimiterStore);
    const now = this.now();
    try {
      const [allowed, count, reset] = (await store.eval(
        SCRIPT,
        1,
        `${this.prefix}:${identifier}`,
        now,
        this.windowMs,
        this.max,
        `${now}:${randomUUID()}`,
      )) as [number, number, number];
      return {
        success: allowed === 1,
        limit: this.max,
        remaining: Math.max(0, this.max - count),
        reset,
        pending: Promise.resolve(),
      };
    } catch (err) {
      // Fail open or closed by policy. Closed is the default: an unreachable
      // limiter must not turn into an unlimited endpoint.
      if (process.env.RATE_LIMIT_FAIL_OPEN === "true") {
        return {
          success: true,
          limit: this.max,
          remaining: this.max,
          reset: now + this.windowMs,
          pending: Promise.resolve(),
        };
      }
      console.error("[ratelimit] store unavailable:", (err as Error).message);
      return {
        success: false,
        limit: this.max,
        remaining: 0,
        reset: now + this.windowMs,
        pending: Promise.resolve(),
      };
    }
  }
}

export function ratelimit(requests = 10, window: Window = "10 s") {
  return new SlidingWindowLimiter(requests, windowToMs(window));
}

/** Named limiters used by API routes. */
export const rateLimiters = {
  auth: new SlidingWindowLimiter(10, windowToMs("20 m"), "cxdocs:rl:auth"),
  billing: new SlidingWindowLimiter(20, windowToMs("20 m"), "cxdocs:rl:billing"),
  bulkLinkImport: new SlidingWindowLimiter(
    5,
    windowToMs("1 h"),
    "cxdocs:rl:bulk-link-import",
  ),
  domainVerification: new SlidingWindowLimiter(
    10,
    windowToMs("1 m"),
    "cxdocs:rl:domain-verify",
  ),
};

export async function checkRateLimit(
  limiter: SlidingWindowLimiter,
  identifier: string,
) {
  const result = await limiter.limit(identifier);
  return {
    success: result.success,
    limit: result.limit,
    remaining: result.remaining,
    reset: result.reset,
    error: result.success ? undefined : "Too many requests",
  };
}

/** Client IP as seen through the operator's trusted proxies (cx/net). */
export function getClientIp(req: {
  headers: Record<string, string | string[] | undefined> | Headers;
}): string {
  return clientIp(req.headers);
}
