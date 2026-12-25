// Modified for CyntrolX Docs (2026-11-14): images are uploaded to the app,
// checked by content, and stored in the install's bucket (cx/storage/assets).
import type { NextApiRequest, NextApiResponse } from "next";

import { getServerSession } from "next-auth/next";

import { ASSET_MAX_BYTES, putPublicAsset } from "@/cx/storage/assets";

import { authOptions } from "../auth/[...nextauth]";

export const config = { api: { bodyParser: false } };

async function readBody(req: NextApiRequest, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error("too-large");
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: "Method not allowed" });
  }
  const session = await getServerSession(req, res, authOptions);
  if (!session) return res.status(401).json({ error: "Unauthorized" });

  const limit = req.query.type === "profile" ? 2 * 1024 * 1024 : ASSET_MAX_BYTES;
  let body: Buffer;
  try {
    body = await readBody(req, limit);
  } catch {
    return res.status(413).json({ error: "Image is too large" });
  }
  try {
    const url = await putPublicAsset(body);
    return res.status(200).json({ url });
  } catch (error) {
    return res
      .status(400)
      .json({ error: error instanceof Error ? error.message : "Upload failed" });
  }
}
