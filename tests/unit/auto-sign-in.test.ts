import { describe, expect, it } from "vitest";

import {
  LOOP_WINDOW_MS,
  type StorageLike,
  clearSignedOut,
  interpretSignInUrl,
  isMarkedSignedOut,
  isSignedOutReturn,
  loopGuardAllows,
  markSignedOut,
  recordAutoRedirect,
  requestAuthorizeUrl,
  withJourneyStart,
} from "@/cx/auth/auto-sign-in";

const ORIGIN = "https://docs.example.com";

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
  };
}

describe("loop guard", () => {
  it("allows two automatic redirects in two minutes, then stops", () => {
    const s = memoryStorage();
    const t0 = 1_794_800_000_000;
    expect(loopGuardAllows(s, t0)).toBe(true);
    recordAutoRedirect(s, t0);
    expect(loopGuardAllows(s, t0 + 5_000)).toBe(true);
    recordAutoRedirect(s, t0 + 5_000);
    expect(loopGuardAllows(s, t0 + 10_000)).toBe(false);
    // once the first one is older than the window, one more is allowed
    expect(loopGuardAllows(s, t0 + LOOP_WINDOW_MS + 1)).toBe(true);
  });

  it("ignores garbage and future timestamps", () => {
    const s = memoryStorage();
    s.setItem("cx-docs:auto-sign-in", "not json");
    expect(loopGuardAllows(s, 1000)).toBe(true);
    s.setItem("cx-docs:auto-sign-in", JSON.stringify(["x", null, 9e15, 9e15]));
    expect(loopGuardAllows(s, 1000)).toBe(true);
  });
});

describe("signed-out return", () => {
  it("is read from ?signed_out=1 or the echoed logout state", () => {
    expect(isSignedOutReturn(new URLSearchParams("signed_out=1"))).toBe(true);
    expect(isSignedOutReturn(new URLSearchParams("state=signed_out"))).toBe(true);
    expect(isSignedOutReturn(new URLSearchParams("next=%2Fdashboard"))).toBe(false);
    expect(isSignedOutReturn(new URLSearchParams("signed_out=0"))).toBe(false);
  });

  it("marker survives until cleared", () => {
    const s = memoryStorage();
    expect(isMarkedSignedOut(s)).toBe(false);
    markSignedOut(s);
    expect(isMarkedSignedOut(s)).toBe(true);
    clearSignedOut(s);
    expect(isMarkedSignedOut(s)).toBe(false);
    markSignedOut(null); // no storage: no throw
  });
});

describe("journey start", () => {
  const authorize =
    "https://platform.example.com/oidc/authorize?client_id=docs&scope=openid+profile+email&state=abc&code_challenge=xyz";

  it("adds cx_hs only to the CyntrolX authorize endpoint", () => {
    const out = new URL(withJourneyStart(authorize, 1_794_800_000_123.7));
    expect(out.searchParams.get("cx_hs")).toBe("1794800000123");
    expect(out.searchParams.get("state")).toBe("abc");
    expect(out.searchParams.get("scope")).toBe("openid profile email");
    const other = "https://login.example.com/realms/acme/protocol/openid-connect/auth?state=abc";
    expect(withJourneyStart(other, 1_794_800_000_000)).toBe(other);
  });

  it("replaces a cx_hs already in the URL and refuses non-numbers", () => {
    const out = new URL(withJourneyStart(`${authorize}&cx_hs=evil`, 1_794_800_000_000));
    expect(out.searchParams.getAll("cx_hs")).toEqual(["1794800000000"]);
    expect(withJourneyStart(authorize, Number.NaN)).toBe(authorize);
  });
});

describe("sign-in response", () => {
  it("accepts the provider's authorize URL", () => {
    expect(interpretSignInUrl("https://id.example.com/authorize?x=1", ORIGIN)).toEqual({
      ok: true,
      url: "https://id.example.com/authorize?x=1",
    });
  });

  it("treats this app's own pages and error URLs as failures", () => {
    expect(interpretSignInUrl(`${ORIGIN}/api/auth/error?error=OAuthSignin`, ORIGIN)).toEqual({
      ok: false,
      error: "OAuthSignin",
    });
    expect(interpretSignInUrl(`${ORIGIN}/api/auth/signin`, ORIGIN)).toEqual({ ok: false, error: null });
    expect(interpretSignInUrl(`${ORIGIN}/login`, ORIGIN)).toEqual({ ok: false, error: null });
    expect(interpretSignInUrl("javascript:alert(1)", ORIGIN)).toEqual({ ok: false, error: null });
    expect(interpretSignInUrl(undefined, ORIGIN)).toEqual({ ok: false, error: null });
  });

  it("posts the CSRF token and the validated callback URL with json=true", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = (async (url: URL | string, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith("/api/auth/csrf")) {
        return new Response(JSON.stringify({ csrfToken: "tok" }), { status: 200 });
      }
      return new Response(JSON.stringify({ url: "https://id.example.com/oidc/authorize?state=s" }), {
        status: 200,
      });
    }) as typeof fetch;
    const result = await requestAuthorizeUrl("/documents", { origin: ORIGIN, fetchImpl });
    expect(result).toEqual({ ok: true, url: "https://id.example.com/oidc/authorize?state=s" });
    expect(calls.map((c) => c.url)).toEqual([
      `${ORIGIN}/api/auth/csrf`,
      `${ORIGIN}/api/auth/signin/oidc`,
    ]);
    const body = new URLSearchParams(String(calls[1].init?.body));
    expect(Object.fromEntries(body)).toEqual({ csrfToken: "tok", callbackUrl: "/documents", json: "true" });
  });

  it("asks once more when next-auth refuses a stale CSRF token, not twice", async () => {
    let posts = 0;
    const fetchImpl = (async (url: URL | string) => {
      if (String(url).endsWith("/api/auth/csrf")) {
        return new Response(JSON.stringify({ csrfToken: `tok${posts}` }), { status: 200 });
      }
      posts += 1;
      const body = posts === 1 ? `${ORIGIN}/api/auth/signin?csrf=true` : "https://id.example.com/authorize";
      return new Response(JSON.stringify({ url: body }), { status: 200 });
    }) as typeof fetch;
    expect(await requestAuthorizeUrl("/dashboard", { origin: ORIGIN, fetchImpl })).toEqual({
      ok: true,
      url: "https://id.example.com/authorize",
    });
    expect(posts).toBe(2);
    const alwaysStale = (async (url: URL | string) =>
      new Response(
        JSON.stringify(
          String(url).endsWith("/csrf") ? { csrfToken: "t" } : { url: `${ORIGIN}/api/auth/signin?csrf=true` },
        ),
      )) as typeof fetch;
    expect(await requestAuthorizeUrl("/dashboard", { origin: ORIGIN, fetchImpl: alwaysStale })).toEqual({
      ok: false,
      error: null,
    });
  });

  it("fails closed when a request fails", async () => {
    const down = (async () => {
      throw new TypeError("network down");
    }) as typeof fetch;
    expect(await requestAuthorizeUrl("/dashboard", { origin: ORIGIN, fetchImpl: down })).toEqual({
      ok: false,
      error: null,
    });
    const refused = (async () => new Response("{}", { status: 500 })) as typeof fetch;
    expect(await requestAuthorizeUrl("/dashboard", { origin: ORIGIN, fetchImpl: refused })).toEqual({
      ok: false,
      error: null,
    });
  });
});
