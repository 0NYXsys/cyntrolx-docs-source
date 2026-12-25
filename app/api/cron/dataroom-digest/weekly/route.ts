import { NextResponse } from "next/server";

import { verifyCronSecret } from "@/cx/cron";
import { processDataroomDigest } from "@/lib/emails/process-dataroom-digest";
import { log } from "@/lib/utils";

// Runs weekly on Monday at 9 AM UTC (0 9 * * 1)
export const maxDuration = 300;
// No Next.js data cache for fetch() here (CVE-2026-64647, CVE-2026-64648,
// GHSA-pc58-hwjq-p385; see docs/SECURITY-ADVISORIES.md).
export const fetchCache = "force-no-store";

export async function POST(req: Request) {
  // Modified for CyntrolX Docs (2026-11-14): the worker runs this digest on
  // its own schedule; this endpoint is for manual runs and needs CRON_SECRET.
  if (!verifyCronSecret(req.headers.get("authorization"))) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const result = await processDataroomDigest("weekly");
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    await log({
      message: `Weekly dataroom digest cron failed. \n\nError: ${(error as Error).message}`,
      type: "cron",
      mention: true,
    });
    return NextResponse.json({ error: (error as Error).message });
  }
}
