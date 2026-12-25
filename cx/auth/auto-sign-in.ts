// CyntrolX Docs - automatic hand-off from /login to the identity provider.
//
// When OIDC is the only sign-in method, /login shows "Redirecting to
// CyntrolX…" and sends the browser to the provider by itself. This module
// holds the parts that are not React: the loop guard and the signed-out
// marker (both in sessionStorage, so per tab), the request for the provider's
// authorize URL, and the journey-start parameter for the CyntrolX provider.

/** The redirect screen stays up at least this long. */
export const MIN_SCREEN_MS = 4000;
/** Without a navigation by then, the screen gives way to the form. */
export const HAND_OFF_TIMEOUT_MS = 20000;
/** At most LOOP_LIMIT automatic redirects per LOOP_WINDOW_MS; then the form. */
export const LOOP_WINDOW_MS = 2 * 60 * 1000;
export const LOOP_LIMIT = 2;

const AUTO_KEY = "cx-docs:auto-sign-in";
const SIGNED_OUT_KEY = "cx-docs:signed-out";
const PROBE_KEY = "cx-docs:probe";
const SIGN_IN_PATH = "/api/auth/signin/oidc";
const CSRF_PATH = "/api/auth/csrf";

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * sessionStorage when it can be read and written, else null. Without it the
 * loop guard cannot count, so the caller shows the form instead.
 */
export function usableSessionStorage(): StorageLike | null {
  try {
    const s = window.sessionStorage;
    s.setItem(PROBE_KEY, "1");
    s.removeItem(PROBE_KEY);
    return s;
  } catch {
    return null;
  }
}

function recent(storage: StorageLike, now: number): number[] {
  try {
    const list: unknown = JSON.parse(storage.getItem(AUTO_KEY) ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.filter(
      (t): t is number =>
        typeof t === "number" &&
        Number.isFinite(t) &&
        t <= now &&
        now - t < LOOP_WINDOW_MS,
    );
  } catch {
    return [];
  }
}

/** False once LOOP_LIMIT automatic redirects happened in the last LOOP_WINDOW_MS. */
export function loopGuardAllows(storage: StorageLike, now: number): boolean {
  return recent(storage, now).length < LOOP_LIMIT;
}

export function recordAutoRedirect(storage: StorageLike, now: number): void {
  try {
    storage.setItem(AUTO_KEY, JSON.stringify([...recent(storage, now), now]));
  } catch {
    // the probe passed a moment ago; nothing useful to do if it fails now
  }
}

/** Set before sign-out leaves the app, so /login shows the form on the way back. */
export function markSignedOut(storage: StorageLike | null): void {
  try {
    storage?.setItem(SIGNED_OUT_KEY, "1");
  } catch {
    // the query flag on the return URL still covers the usual case
  }
}

export function isMarkedSignedOut(storage: StorageLike): boolean {
  try {
    return storage.getItem(SIGNED_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

export function clearSignedOut(storage: StorageLike | null): void {
  try {
    storage?.removeItem(SIGNED_OUT_KEY);
  } catch {
    // nothing to clear
  }
}

/**
 * The return from sign-out: `signed_out=1` when the app redirects to /login
 * itself, `state=signed_out` when the identity provider echoes the state of
 * an RP-initiated logout (the registered post-logout URI is exactly /login).
 */
export function isSignedOutReturn(params: {
  get(name: string): string | null;
}): boolean {
  return (
    params.get("signed_out") === "1" || params.get("state") === "signed_out"
  );
}

/**
 * The CyntrolX provider's authorize endpoint takes `cx_hs`, the epoch
 * milliseconds at which this sign-in journey started, so its own redirect
 * screen only waits for the rest of the minimum time. Any other URL is
 * returned unchanged.
 */
export function withJourneyStart(url: string, startedAtMs: number): string {
  if (!Number.isFinite(startedAtMs) || startedAtMs <= 0) return url;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  if (!u.pathname.endsWith("/oidc/authorize")) return url;
  u.searchParams.set("cx_hs", String(Math.floor(startedAtMs)));
  return u.toString();
}

export type AuthorizeResult =
  | { ok: true; url: string }
  | { ok: false; error: string | null };

/**
 * Reads the URL next-auth returns for `json: true`. It is the provider's
 * authorize URL, or one of this app's own pages (an error page, the sign-in
 * page) when sign-in could not start; the latter is a failure, never a target.
 */
export function interpretSignInUrl(
  value: unknown,
  origin: string,
): AuthorizeResult {
  if (typeof value !== "string" || value === "")
    return { ok: false, error: null };
  let u: URL;
  try {
    u = new URL(value, origin);
  } catch {
    return { ok: false, error: null };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    return { ok: false, error: null };
  }
  const error = u.searchParams.get("error");
  if (error) return { ok: false, error };
  if (
    u.origin === origin &&
    (u.pathname.startsWith("/api/auth") || u.pathname === "/login")
  ) {
    return { ok: false, error: null };
  }
  return { ok: true, url: u.toString() };
}

/** next-auth's answer when the CSRF token and its cookie do not match. */
function isCsrfRejection(value: unknown, origin: string): boolean {
  if (typeof value !== "string") return false;
  try {
    const u = new URL(value, origin);
    return (
      u.origin === origin &&
      u.pathname === "/api/auth/signin" &&
      u.searchParams.get("csrf") === "true"
    );
  } catch {
    return false;
  }
}

/**
 * What `signIn("oidc", { callbackUrl, redirect: false })` would do if
 * next-auth 4 honoured `redirect: false` for OAuth providers (it does not: it
 * navigates at once). Same two requests: the CSRF token, then the sign-in POST
 * with `json: true`, whose response sets the state, PKCE and nonce cookies and
 * carries the authorize URL. The callback URL was validated by the caller and
 * is validated again by next-auth's redirect callback.
 *
 * Any other next-auth request still in flight without cookies (the session
 * request of the page) answers with a fresh CSRF cookie and can make the token
 * stale; next-auth then refuses the POST, and the pair is asked for once more.
 */
export async function requestAuthorizeUrl(
  callbackUrl: string,
  {
    origin,
    fetchImpl = fetch,
    timeoutMs = 15000,
  }: { origin: string; fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<AuthorizeResult> {
  try {
    const signal =
      typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
    for (let attempt = 1; ; attempt += 1) {
      const csrfRes = await fetchImpl(new URL(CSRF_PATH, origin), {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });
      if (!csrfRes.ok) return { ok: false, error: null };
      const { csrfToken } = (await csrfRes.json()) as { csrfToken?: unknown };
      if (typeof csrfToken !== "string" || !csrfToken) {
        return { ok: false, error: null };
      }
      const res = await fetchImpl(new URL(SIGN_IN_PATH, origin), {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken, callbackUrl, json: "true" }),
        signal,
      });
      if (!res.ok) return { ok: false, error: null };
      const data = (await res.json()) as { url?: unknown };
      if (attempt < 2 && isCsrfRejection(data.url, origin)) continue;
      return interpretSignInUrl(data.url, origin);
    }
  } catch {
    return { ok: false, error: null };
  }
}
