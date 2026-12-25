import { afterAll, describe, expect, it } from "vitest";

import { SlidingWindowLimiter, windowToMs } from "@/cx/ratelimit";
import { clientIp } from "@/cx/net";

describe("rate limit windows", () => {
  it("parses window strings", () => {
    expect(windowToMs("10 s")).toBe(10_000);
    expect(windowToMs("20 m")).toBe(1_200_000);
    expect(() => windowToMs("10 years" as any)).toThrow();
  });
});

describe("client address behind trusted proxies", () => {
  const h = (xff: string) => ({ "x-forwarded-for": xff });
  it("takes the entry added by the trusted hop, not the client-supplied one", () => {
    // Client sent "1.2.3.4"; the ALB appended the real address.
    expect(clientIp(h("1.2.3.4, 198.51.100.23"), { TRUSTED_PROXY_HOPS: "1" })).toBe("198.51.100.23");
    expect(clientIp(h("198.51.100.23, 10.0.1.5"), { TRUSTED_PROXY_HOPS: "2" })).toBe("198.51.100.23");
  });
  it("ignores the header when no proxy is trusted", () => {
    expect(clientIp(h("1.2.3.4"), { TRUSTED_PROXY_HOPS: "0" })).toBe("127.0.0.1");
  });
  it("rejects values that are not addresses", () => {
    expect(clientIp(h("evil<script>"), { TRUSTED_PROXY_HOPS: "1" })).toBe("127.0.0.1");
  });
});

describe("store failures", () => {
  it("fails closed when the store is unreachable", async () => {
    const broken = { eval: async () => { throw new Error("down"); } };
    const l = new SlidingWindowLimiter(3, 1000, "t", broken);
    expect((await l.limit("x")).success).toBe(false);
  });
});

const REDIS = process.env.TEST_REDIS_URL;

describe.skipIf(!REDIS)("sliding window on Redis (integration)", async () => {
  const { default: IORedis } = await import("ioredis");
  const redis = new IORedis(REDIS!);
  afterAll(async () => {
    await redis.quit();
  });
  const store = { eval: (s: string, n: number, ...a: (string | number)[]) => redis.eval(s, n, ...a) };

  it("allows up to the limit inside the window, then blocks", async () => {
    let now = 1_000_000;
    const prefix = `test:rl:${Date.now()}`;
    const l = new SlidingWindowLimiter(3, 10_000, prefix, store, () => now);
    const results = [];
    for (let i = 0; i < 4; i++) results.push((await l.limit("198.51.100.7")).success);
    expect(results).toEqual([true, true, true, false]);
    // Separate identifiers do not share a budget.
    expect((await l.limit("198.51.100.8")).success).toBe(true);
    // After the window slides past the first requests, capacity returns.
    now += 10_001;
    expect((await l.limit("198.51.100.7")).success).toBe(true);
  });

  it("counts concurrent requests atomically", async () => {
    const prefix = `test:rl:c:${Date.now()}`;
    const l = new SlidingWindowLimiter(5, 60_000, prefix, store);
    const results = await Promise.all(Array.from({ length: 20 }, () => l.limit("same")));
    expect(results.filter((r) => r.success)).toHaveLength(5);
  });
});
