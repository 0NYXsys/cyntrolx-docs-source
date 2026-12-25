// CyntrolX Docs - recurring jobs. The worker registers these schedules with
// the queue on start (idempotent), so no external scheduler is required.
import { processDataroomDigest } from "@/lib/emails/process-dataroom-digest";

import { logger, task } from "./index";

export const dataroomDigestTask = task<{ frequency: "daily" | "weekly" }, unknown>({
  id: "dataroom-digest",
  retry: { maxAttempts: 2 },
  run: async ({ frequency }) => {
    const result = await processDataroomDigest(frequency);
    logger.info("dataroom digest sent", { frequency });
    return result;
  },
});

export const SCHEDULES = [
  {
    id: "dataroom-digest-daily",
    pattern: "0 9 * * *",
    task: "dataroom-digest",
    data: { frequency: "daily" },
  },
  {
    id: "dataroom-digest-weekly",
    pattern: "0 9 * * 1",
    task: "dataroom-digest",
    data: { frequency: "weekly" },
  },
] as const;
