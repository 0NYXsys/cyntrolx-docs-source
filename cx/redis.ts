// CyntrolX Docs - Redis client.
// A thin wrapper over ioredis exposing only the commands core uses. Values are
// stored as JSON so objects, numbers and strings round-trip.
import IORedis, { type Redis as IORedisClient } from "ioredis";

type SetOptions = {
  ex?: number;
  px?: number;
  exat?: number;
  pxat?: number;
  nx?: boolean;
  xx?: boolean;
};

export function encode(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

export function decode<T = unknown>(raw: string | null): T | null {
  if (raw === null || raw === undefined) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return raw as unknown as T;
  }
}

function setArgs(opts?: SetOptions): (string | number)[] {
  const args: (string | number)[] = [];
  if (!opts) return args;
  if (opts.ex !== undefined) args.push("EX", opts.ex);
  else if (opts.px !== undefined) args.push("PX", opts.px);
  else if (opts.exat !== undefined) args.push("EXAT", opts.exat);
  else if (opts.pxat !== undefined) args.push("PXAT", opts.pxat);
  if (opts.nx) args.push("NX");
  else if (opts.xx) args.push("XX");
  return args;
}

const globalForRedis = globalThis as unknown as {
  __cxRedis?: IORedisClient;
  __cxRedisBlocking?: IORedisClient;
};

export function redisUrl(): string {
  return process.env.REDIS_URL || "redis://127.0.0.1:6379";
}

/** Shared command connection. Created lazily so builds do not need Redis. */
export function connection(): IORedisClient {
  if (!globalForRedis.__cxRedis) {
    globalForRedis.__cxRedis = new IORedis(redisUrl(), {
      lazyConnect: false,
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });
    globalForRedis.__cxRedis.on("error", (err) => {
      console.error("[redis] connection error:", err.message);
    });
  }
  return globalForRedis.__cxRedis;
}

/** Connection options for BullMQ, which manages its own sockets. */
export function queueConnection(): IORedisClient {
  if (!globalForRedis.__cxRedisBlocking) {
    globalForRedis.__cxRedisBlocking = new IORedis(redisUrl(), {
      maxRetriesPerRequest: null,
    });
    globalForRedis.__cxRedisBlocking.on("error", (err) => {
      console.error("[redis] queue connection error:", err.message);
    });
  }
  return globalForRedis.__cxRedisBlocking;
}

class Pipeline {
  private ops: ((p: ReturnType<IORedisClient["multi"]>) => void)[] = [];

  set(key: string, value: unknown, opts?: SetOptions) {
    this.ops.push((p) => (p as any).set(key, encode(value), ...setArgs(opts)));
    return this;
  }
  del(...keys: string[]) {
    this.ops.push((p) => p.del(...keys));
    return this;
  }
  sadd(key: string, ...members: unknown[]) {
    this.ops.push((p) => p.sadd(key, ...members.map(encode)));
    return this;
  }
  rpush(key: string, ...values: unknown[]) {
    this.ops.push((p) => p.rpush(key, ...values.map(encode)));
    return this;
  }
  expire(key: string, seconds: number) {
    this.ops.push((p) => p.expire(key, seconds));
    return this;
  }
  async exec(): Promise<unknown[]> {
    const p = connection().multi();
    for (const op of this.ops) op(p);
    const res = await p.exec();
    return (res ?? []).map(([err, value]) => {
      if (err) throw err;
      return value;
    });
  }
}

export class RedisClient {
  async get<T = string>(key: string): Promise<T | null> {
    return decode<T>(await connection().get(key));
  }
  async getdel<T = string>(key: string): Promise<T | null> {
    return decode<T>(await connection().getdel(key));
  }
  async set(
    key: string,
    value: unknown,
    opts?: SetOptions,
  ): Promise<"OK" | null> {
    const res = await (connection() as any).set(
      key,
      encode(value),
      ...setArgs(opts),
    );
    return res === "OK" ? "OK" : null;
  }
  async setex(key: string, seconds: number, value: unknown) {
    return connection().setex(key, seconds, encode(value));
  }
  async del(...keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;
    return connection().del(...keys);
  }
  async expire(key: string, seconds: number): Promise<number> {
    return connection().expire(key, seconds);
  }
  async incr(key: string): Promise<number> {
    return connection().incr(key);
  }
  async hset(key: string, fields: Record<string, unknown>): Promise<number> {
    const flat: string[] = [];
    for (const [k, v] of Object.entries(fields)) flat.push(k, encode(v));
    return connection().hset(key, ...flat);
  }
  async hincrby(key: string, field: string, by: number): Promise<number> {
    return connection().hincrby(key, field, by);
  }
  async sadd(key: string, ...members: unknown[]): Promise<number> {
    return connection().sadd(key, ...members.map(encode));
  }
  async srem(key: string, ...members: unknown[]): Promise<number> {
    return connection().srem(key, ...members.map(encode));
  }
  async smembers<T = string[]>(key: string): Promise<T> {
    const raw = await connection().smembers(key);
    return raw.map((m) => decode(m)) as unknown as T;
  }
  async sismember(key: string, member: unknown): Promise<number> {
    return connection().sismember(key, encode(member));
  }
  async lrange<T = string>(
    key: string,
    start: number,
    stop: number,
  ): Promise<T[]> {
    const raw = await connection().lrange(key, start, stop);
    return raw.map((m) => decode<T>(m) as T);
  }
  async zadd(
    key: string,
    ...entries: { score: number; member: unknown }[]
  ): Promise<number> {
    const flat: (string | number)[] = [];
    for (const e of entries) flat.push(e.score, encode(e.member));
    return connection().zadd(key, ...flat);
  }
  async zrange<T = string[]>(
    key: string,
    min: number | string,
    max: number | string,
    opts?: { rev?: boolean; byScore?: boolean },
  ): Promise<T> {
    const c = connection();
    let raw: string[];
    if (opts?.byScore) {
      raw = opts.rev
        ? await c.zrevrangebyscore(key, max, min)
        : await c.zrangebyscore(key, min, max);
    } else {
      raw = opts?.rev
        ? await c.zrevrange(key, Number(min), Number(max))
        : await c.zrange(key, Number(min), Number(max));
    }
    return raw.map((m) => decode(m)) as unknown as T;
  }
  async zrem(key: string, ...members: unknown[]): Promise<number> {
    return connection().zrem(key, ...members.map(encode));
  }
  pipeline() {
    return new Pipeline();
  }
  multi() {
    return new Pipeline();
  }
  async ping(): Promise<string> {
    return connection().ping();
  }
}

export const redis = new RedisClient();
