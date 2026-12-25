import { NextApiRequest, NextApiResponse } from "next";

import { runs } from "@/cx/jobs";
import { verifyProgressToken } from "@/cx/jobs/progress";

// CyntrolX Docs: job progress for one tag, authorised by a signed token.
export default async function handle(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const token = typeof req.query.token === "string" ? req.query.token : undefined;
  const tag = verifyProgressToken(token);
  if (!tag) return res.status(401).json({ error: "Invalid or expired token" });

  const { data } = await runs.list({ tag, limit: 20 });
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({
    runs: data.map((r) => ({
      id: r.id,
      status: r.status,
      metadata: r.metadata,
      createdAt: r.createdAt,
    })),
  });
}
