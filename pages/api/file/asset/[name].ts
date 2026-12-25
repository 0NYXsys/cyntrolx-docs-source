// CyntrolX Docs: serves images stored by /api/file/image-upload.
import type { NextApiRequest, NextApiResponse } from "next";

import { getPublicAsset } from "@/cx/storage/assets";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", ["GET", "HEAD"]);
    return res.status(405).end();
  }
  const name = typeof req.query.name === "string" ? req.query.name : "";
  const asset = await getPublicAsset(name);
  if (!asset) return res.status(404).end();
  res.setHeader("Content-Type", asset.contentType);
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  return res.status(200).send(Buffer.from(asset.bytes));
}
