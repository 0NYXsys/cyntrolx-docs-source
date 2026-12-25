// CyntrolX Docs: after the local session is cleared, send the browser to the
// identity provider's end-session endpoint (RP-initiated logout) when it
// publishes one, so signing out of the app also ends the provider session.
import type { NextApiRequest, NextApiResponse } from "next";

import { oidcConfigured, readOidcConfig } from "@/cx/auth/config";
import { appUrl } from "@/cx/brand";

let cached: { at: number; endpoint: string | null } | undefined;

async function endSessionEndpoint(): Promise<string | null> {
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.endpoint;
  const { wellKnown } = readOidcConfig();
  try {
    const res = await fetch(wellKnown, {
      signal: AbortSignal.timeout(5000),
    });
    const doc = (await res.json()) as { end_session_endpoint?: unknown };
    const endpoint =
      typeof doc.end_session_endpoint === "string" ? doc.end_session_endpoint : null;
    cached = { at: Date.now(), endpoint };
    return endpoint;
  } catch {
    return null;
  }
}

// /login hands the browser to the provider by itself, so the way back from
// sign-out must say "signed out" or it would sign the user straight in again.
// Back from here: ?signed_out=1. Back from the provider: the registered
// post-logout URI is exactly /login, so the flag travels as the logout `state`,
// which the provider echoes (OpenID Connect RP-Initiated Logout 1.0).
const SIGNED_OUT_STATE = "signed_out";

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  const back = `${appUrl()}/login`;
  const signedOut = `${back}?signed_out=1`;
  res.setHeader("Cache-Control", "no-store");
  if (!oidcConfigured()) return res.redirect(302, signedOut);
  const endpoint = await endSessionEndpoint();
  if (!endpoint) return res.redirect(302, signedOut);
  const target = new URL(endpoint);
  target.searchParams.set("client_id", readOidcConfig().clientId);
  target.searchParams.set("post_logout_redirect_uri", back);
  target.searchParams.set("state", SIGNED_OUT_STATE);
  return res.redirect(302, target.toString());
}
