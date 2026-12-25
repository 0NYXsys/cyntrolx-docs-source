// CyntrolX Docs - start the job worker and register recurring schedules.
import "./registry";

import { QUEUE_NAME, startWorker } from "./index";
import { SCHEDULES } from "./scheduled";
import { queueConnection } from "../redis";

let started: Promise<void> | undefined;

export function startJobs(): Promise<void> {
  started ??= (async () => {
    await startWorker();
    const { Queue } = await import("bullmq");
    const queue = new Queue(QUEUE_NAME, { connection: queueConnection() });
    for (const s of SCHEDULES) {
      await queue.upsertJobScheduler(
        s.id,
        { pattern: s.pattern, tz: "UTC" },
        { name: s.task, data: s.data },
      );
    }
    console.log(
      JSON.stringify({
        level: "info",
        msg: "job schedules registered",
        schedules: SCHEDULES.map((s) => `${s.id} ${s.pattern}`),
      }),
    );
  })().catch((error) => {
    started = undefined;
    console.error(
      JSON.stringify({
        level: "error",
        msg: "job worker failed to start",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  });
  return started;
}

/** Entry point for the server's instrumentation hook. */
export async function startJobsIfEnabled(): Promise<void> {
  if (process.env.RUN_WORKER === "false") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  await startJobs();
}
