// CyntrolX Docs - background jobs on BullMQ (Redis).
//
// Core defines work as `task({ id, run })` and enqueues it with
// `someTask.trigger(payload, options)`. This module provides that surface, a
// small run registry in Redis (status, tags, progress metadata) that the UI
// polls, and the worker that executes tasks.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";

import type { Job, Queue, Worker } from "bullmq";

import { connection, queueConnection } from "../redis";

export const QUEUE_NAME = "cxdocs-jobs";
const RUN_TTL_SECONDS = 60 * 60 * 24;
const runKey = (id: string) => `cxdocs:run:${id}`;
const tagKey = (tag: string) => `cxdocs:runs:tag:${tag}`;

export type RunStatus =
  | "QUEUED"
  | "DELAYED"
  | "EXECUTING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELED";

export type RunRecord = {
  id: string;
  taskIdentifier: string;
  status: RunStatus;
  tags: string[];
  metadata: Record<string, unknown>;
  payload: unknown;
  createdAt: number;
  updatedAt: number;
  error?: string;
};

export type TriggerOptions = {
  idempotencyKey?: string;
  tags?: string[];
  delay?: number | string | Date;
  queue?: unknown;
  concurrencyKey?: string;
  [key: string]: unknown;
};

type RunContext = { ctx: { run: { id: string }; attempt: { number: number } } };

export type TaskDefinition<P, R> = {
  id: string;
  run: (payload: P, context: RunContext) => Promise<R>;
  retry?: { maxAttempts?: number };
  [key: string]: unknown;
};

export type Task<P, R> = {
  id: string;
  run: TaskDefinition<P, R>["run"];
  maxAttempts: number;
  trigger: (payload: P, options?: TriggerOptions) => Promise<{ id: string }>;
};

/** Thrown by a task to fail without further retries. */
export class AbortTaskRunError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AbortTaskRunError";
  }
}

// --- registry -------------------------------------------------------------

// Next.js compiles route handlers and the instrumentation hook into separate
// bundles that share one process, so shared state lives on globalThis.
const g = globalThis as unknown as {
  __cxTasks?: Map<string, Task<any, any>>;
  __cxQueue?: Queue;
  __cxWorker?: Worker;
  __cxCurrentRun?: AsyncLocalStorage<{ id: string }>;
};
const registry = (g.__cxTasks ??= new Map());

export function registeredTasks(): string[] {
  return [...registry.keys()];
}

export function task<P = any, R = any>(def: TaskDefinition<P, R>): Task<P, R> {
  const t: Task<P, R> = {
    id: def.id,
    run: def.run,
    maxAttempts: Math.max(1, def.retry?.maxAttempts ?? 1),
    trigger: (payload, options) => enqueue(def.id, payload, options),
  };
  registry.set(def.id, t);
  return t;
}

type Schema<P> = { parse: (input: unknown) => P };

export function schemaTask<P = any, R = any>(
  def: TaskDefinition<P, R> & { schema: Schema<P> },
): Task<P, R> {
  return task<P, R>({
    ...def,
    run: (payload, context) => def.run(def.schema.parse(payload), context),
  });
}

/** Queue declarations are informational; one BullMQ queue serves all tasks. */
export function queue<T extends { name: string }>(def: T): T {
  return def;
}

// --- run records ----------------------------------------------------------

export function parseDelay(delay: TriggerOptions["delay"]): number {
  if (delay === undefined || delay === null) return 0;
  if (delay instanceof Date) return Math.max(0, delay.getTime() - Date.now());
  if (typeof delay === "number") return Math.max(0, delay);
  const m = /^(\d+)\s*(ms|s|m|h|d)$/.exec(delay.trim());
  if (!m) throw new Error(`Invalid delay: ${delay}`);
  const unit = { ms: 1, s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2] as "ms"];
  return Number(m[1]) * unit;
}

export function runIdFor(taskId: string, idempotencyKey?: string): string {
  if (!idempotencyKey) return `run_${randomUUID().replace(/-/g, "")}`;
  const digest = createHash("sha256")
    .update(`${taskId}\n${idempotencyKey}`)
    .digest("hex")
    .slice(0, 32);
  return `run_${digest}`;
}

async function saveRun(record: RunRecord) {
  const c = connection();
  const p = c.multi();
  p.set(runKey(record.id), JSON.stringify(record), "EX", RUN_TTL_SECONDS);
  for (const tag of record.tags) {
    p.zadd(tagKey(tag), record.createdAt, record.id);
    p.expire(tagKey(tag), RUN_TTL_SECONDS);
  }
  await p.exec();
}

async function loadRun(id: string): Promise<RunRecord | null> {
  const raw = await connection().get(runKey(id));
  return raw ? (JSON.parse(raw) as RunRecord) : null;
}

async function patchRun(id: string, patch: Partial<RunRecord>) {
  const current = await loadRun(id);
  if (!current) return;
  const next = { ...current, ...patch, updatedAt: Date.now() };
  await connection().set(runKey(id), JSON.stringify(next), "EX", RUN_TTL_SECONDS);
}

// --- enqueue --------------------------------------------------------------

async function getQueue(): Promise<Queue> {
  if (!g.__cxQueue) {
    const { Queue } = await import("bullmq");
    g.__cxQueue = new Queue(QUEUE_NAME, { connection: queueConnection() });
  }
  return g.__cxQueue;
}

async function enqueue(
  taskId: string,
  payload: unknown,
  options: TriggerOptions = {},
): Promise<{ id: string }> {
  const id = runIdFor(taskId, options.idempotencyKey);

  if (options.idempotencyKey) {
    const existing = await loadRun(id);
    if (existing) return { id };
  }

  const delay = parseDelay(options.delay);
  const now = Date.now();
  await saveRun({
    id,
    taskIdentifier: taskId,
    status: delay > 0 ? "DELAYED" : "QUEUED",
    tags: options.tags ?? [],
    metadata: {},
    payload,
    createdAt: now,
    updatedAt: now,
  });

  const q = await getQueue();
  const attempts = registry.get(taskId)?.maxAttempts ?? 1;
  await q.add(taskId, payload, {
    jobId: id,
    delay,
    attempts,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: { age: 3600, count: 1000 },
    removeOnFail: { age: RUN_TTL_SECONDS },
  });
  return { id };
}

export const tasks = {
  trigger: <T extends Task<any, any> = Task<any, any>>(
    taskId: string,
    payload: T extends Task<infer P, any> ? P : unknown,
    options?: TriggerOptions,
  ) => enqueue(taskId, payload, options),
};

// --- inside a run ---------------------------------------------------------

const currentRun = (g.__cxCurrentRun ??= new AsyncLocalStorage<{ id: string }>());

// Metadata writes for one run are chained so concurrent `set` calls cannot
// overwrite each other with a stale copy.
const metadataChains = new Map<string, Promise<void>>();

export const metadata = {
  set(key: string, value: unknown) {
    const run = currentRun.getStore();
    if (!run) return;
    const previous = metadataChains.get(run.id) ?? Promise.resolve();
    const next = previous
      .then(async () => {
        const record = await loadRun(run.id);
        if (!record) return;
        await patchRun(run.id, {
          metadata: { ...record.metadata, [key]: value },
        });
      })
      .catch(() => undefined);
    metadataChains.set(run.id, next);
    void next.finally(() => {
      if (metadataChains.get(run.id) === next) metadataChains.delete(run.id);
    });
  },
  /** Wait for pending metadata writes of the current run. */
  async flush() {
    const run = currentRun.getStore();
    if (run) await metadataChains.get(run.id);
  },
};

const emit =
  (level: "info" | "warn" | "error" | "debug") =>
  (message: string, fields?: Record<string, unknown>) => {
    const line = JSON.stringify({
      level,
      msg: message,
      run: currentRun.getStore()?.id,
      ...fields,
      ts: new Date().toISOString(),
    });
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  };

export const logger = {
  info: emit("info"),
  log: emit("info"),
  warn: emit("warn"),
  error: emit("error"),
  debug: emit("debug"),
};

// --- run queries ----------------------------------------------------------

export const runs = {
  async retrieve(id: string): Promise<RunRecord> {
    const record = await loadRun(id);
    if (!record) throw new Error(`Run not found: ${id}`);
    return record;
  },

  /** Runs carrying every given tag, newest first. */
  async list(filter: {
    tag?: string | string[];
    status?: RunStatus | RunStatus[];
    taskIdentifier?: string | string[];
    period?: string;
    limit?: number;
  }): Promise<{ data: RunRecord[] }> {
    const tags = filter.tag ? [filter.tag].flat() : [];
    if (tags.length === 0) return { data: [] };
    const statuses = filter.status ? [filter.status].flat() : null;
    const taskIds = filter.taskIdentifier
      ? [filter.taskIdentifier].flat()
      : null;
    const since = filter.period ? Date.now() - parseDelay(filter.period) : 0;

    const ids = await connection().zrevrangebyscore(
      tagKey(tags[0]),
      "+inf",
      since,
      "LIMIT",
      0,
      filter.limit ?? 100,
    );
    const records = (await Promise.all(ids.map(loadRun))).filter(
      (r): r is RunRecord => r !== null,
    );
    return {
      data: records.filter(
        (r) =>
          tags.every((t) => r.tags.includes(t)) &&
          (!statuses || statuses.includes(r.status)) &&
          (!taskIds || taskIds.includes(r.taskIdentifier)),
      ),
    };
  },

  async cancel(id: string): Promise<void> {
    const q = await getQueue();
    const job = await q.getJob(id);
    if (job) {
      const state = await job.getState();
      if (state === "waiting" || state === "delayed" || state === "prioritized") {
        await job.remove();
      }
    }
    await patchRun(id, { status: "CANCELED" });
  },
};

// --- worker ---------------------------------------------------------------

export async function processJob(job: Pick<Job, "id" | "name" | "data" | "attemptsMade" | "opts">) {
  const t = registry.get(job.name);
  const id = String(job.id);
  if (!t) {
    await patchRun(id, { status: "FAILED", error: `Unknown task ${job.name}` });
    const { UnrecoverableError } = await import("bullmq");
    throw new UnrecoverableError(`Unknown task ${job.name}`);
  }
  const record = await loadRun(id);
  if (record?.status === "CANCELED") return null;

  await patchRun(id, { status: "EXECUTING" });
  try {
    const result = await currentRun.run({ id }, async () => {
      const out = await t.run(job.data, {
        ctx: { run: { id }, attempt: { number: job.attemptsMade + 1 } },
      });
      await metadata.flush();
      return out;
    });
    await patchRun(id, { status: "COMPLETED" });
    return result ?? null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    if (err instanceof AbortTaskRunError) {
      await patchRun(id, { status: "FAILED", error: message });
      const { UnrecoverableError } = await import("bullmq");
      throw new UnrecoverableError(message);
    }
    await patchRun(id, {
      status: lastAttempt ? "FAILED" : "QUEUED",
      error: message,
    });
    throw err;
  }
}

export async function startWorker(): Promise<Worker> {
  if (g.__cxWorker) return g.__cxWorker;
  const { Worker } = await import("bullmq");
  const concurrency = Number.parseInt(process.env.JOBS_CONCURRENCY ?? "4", 10);
  const worker = new Worker(QUEUE_NAME, (job) => processJob(job), {
    connection: queueConnection().duplicate(),
    concurrency: Number.isFinite(concurrency) && concurrency > 0 ? concurrency : 4,
  });
  worker.on("failed", (job, err) => {
    console.error(
      JSON.stringify({
        level: "error",
        msg: "job failed",
        task: job?.name,
        run: job?.id,
        error: err.message,
      }),
    );
  });
  g.__cxWorker = worker;
  console.log(
    `[jobs] worker started, concurrency ${worker.opts.concurrency}, tasks: ${registeredTasks().join(", ")}`,
  );
  return worker;
}
