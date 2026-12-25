// Signed, short-lived tokens that let a browser poll job progress for one tag
// without holding any other credential.
import { createHmac, timingSafeEqual } from "node:crypto";

const TTL_MS = 15 * 60 * 1000;

function secret(): string {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("NEXTAUTH_SECRET is not set");
  return s;
}

const sign = (body: string) =>
  createHmac("sha256", secret()).update(`progress\n${body}`).digest("base64url");

export function createProgressToken(tag: string, now = Date.now()): string {
  const body = Buffer.from(
    JSON.stringify({ tag, exp: now + TTL_MS }),
  ).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function verifyProgressToken(
  token: string | undefined,
  now = Date.now(),
): string | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof parsed.tag !== "string" || typeof parsed.exp !== "number") {
      return null;
    }
    return parsed.exp > now ? parsed.tag : null;
  } catch {
    return null;
  }
}
