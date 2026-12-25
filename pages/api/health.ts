// Modified for CyntrolX Docs (2026-11-14): readiness covers the database and
// Redis (jobs, rate limits, sessions for uploads). Used by the load balancer.
import type { NextApiRequest, NextApiResponse } from "next";

import { redis } from "@/cx/redis";

import prisma from "@/lib/prisma";

async function timed<T>(fn: () => Promise<T>, ms = 3000): Promise<T> {
  return Promise.race([
    fn(),
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), ms),
    ),
  ]);
}

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  const checks: Record<string, "ok" | "error"> = {};
  await Promise.all([
    timed(() => prisma.$queryRaw`SELECT 1`)
      .then(() => (checks.database = "ok"))
      .catch(() => (checks.database = "error")),
    timed(() => redis.ping())
      .then(() => (checks.redis = "ok"))
      .catch(() => (checks.redis = "error")),
  ]);
  const healthy = Object.values(checks).every((v) => v === "ok");
  return res.status(healthy ? 200 : 503).json({
    status: healthy ? "ok" : "degraded",
    checks,
  });
}
