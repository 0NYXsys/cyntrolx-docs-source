// CyntrolX Docs - scheduled endpoints are called by your own scheduler
// (EventBridge, cron, Kubernetes CronJob) with a shared bearer secret.
import { timingSafeEqual } from "node:crypto";

export function verifyCronSecret(
  authorization: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const secret = env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(authorization ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
