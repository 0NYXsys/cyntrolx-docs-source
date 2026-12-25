// Modified for CyntrolX Docs (2026-11-14): view notifications are sent by the
// background worker (cx/jobs/notify-view). This internal endpoint remains for
// operators who want to trigger one by hand; it requires INTERNAL_API_KEY.
import { NextApiRequest, NextApiResponse } from "next";

import { timingSafeEqual } from "node:crypto";

import { sendViewNotification } from "@/cx/jobs/notify-view";

function authorised(header: string | undefined): boolean {
  const key = process.env.INTERNAL_API_KEY;
  if (!key || !header) return false;
  const given = Buffer.from(header);
  const expected = Buffer.from(`Bearer ${key}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export default async function handle(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ message: "Method Not Allowed" });
  }
  if (!authorised(req.headers.authorization)) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  const { viewId, locationData } = req.body ?? {};
  if (typeof viewId !== "string") {
    return res.status(400).json({ message: "viewId is required" });
  }
  try {
    const result = await sendViewNotification({ viewId, locationData });
    return res.status(200).json(result);
  } catch (error) {
    console.error("[send-notification]", error);
    return res.status(500).json({ message: "Failed to send notification" });
  }
}
