// CyntrolX Docs - GET /api/cx-analytics-identity
// A ten-minute identity token for the signed-in user, for CyntrolX Analytics (cx/analytics-tag.tsx):
//   base64url(JSON{ u, exp }) + "." + base64url(HMAC-SHA256(key, "ident\n" + body))
// The key is the identity key of the analytics site "docs" (CX_ANALYTICS_IDENT_KEY, server only).
// Without a session or without the key the answer is { identity: null }.
import { createHmac } from "node:crypto";

import { NextApiRequest, NextApiResponse } from "next";

import { getServerSession } from "next-auth/next";

import { CustomUser } from "@/lib/types";

import { authOptions } from "./auth/[...nextauth]";

function signCxIdentity(key: string, userId: string, now = Date.now()): string {
  const body = Buffer.from(
    JSON.stringify({ u: `docs-${userId}`, exp: Math.floor(now / 1000) + 600 }),
  ).toString("base64url");
  const mac = createHmac("sha256", key).update(`ident\n${body}`).digest("base64url");
  return `${body}.${mac}`;
}

export default async function handle(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).end("Method Not Allowed");
  }
  res.setHeader("Cache-Control", "private, no-store");
  const key = process.env.CX_ANALYTICS_IDENT_KEY;
  const session = key ? await getServerSession(req, res, authOptions) : null;
  const userId = session ? (session.user as CustomUser).id : null;
  return res.status(200).json({ identity: key && userId ? signCxIdentity(key, userId) : null });
}
