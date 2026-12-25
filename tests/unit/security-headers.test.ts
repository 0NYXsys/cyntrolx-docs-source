// Response headers per route type. next.config.mjs headers() are evaluated
// with the matcher Next.js itself uses (path-match + modifyRouteRegex, as in
// next/dist/server/lib/router-utils/filesystem.js), and middleware.ts is run
// for the Content-Security-Policy, which carries the framing rules.
//
// HSTS and X-Content-Type-Options are also set by the load balancer; the app
// must not send HSTS itself.
import nextConfig from "@/next.config.mjs";
import { createRequire } from "node:module";
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { getPathMatch } = require("next/dist/shared/lib/router/utils/path-match");
const { modifyRouteRegex } = require("next/dist/lib/redirect-status");

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

let rules: HeaderRule[] = [];

beforeAll(async () => {
  rules = await (nextConfig as any).headers();
  process.env.NEXTAUTH_SECRET ||= "unit-test-secret-unit-test-secret-0000";
});

/** Headers next.config.mjs adds to a response for `path` (later rules win). */
function configHeaders(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rule of rules) {
    const match = getPathMatch(rule.source, {
      strict: true,
      removeUnnamedParams: true,
      regexModifier: (regex: string) => modifyRouteRegex(regex),
    });
    if (match(path) === false) continue;
    for (const { key, value } of rule.headers) out[key.toLowerCase()] = value;
  }
  return out;
}

async function middlewareResponse(path: string, init?: RequestInit) {
  const { default: middleware } = await import("@/middleware");
  return middleware(new NextRequest(`http://localhost:3210${path}`, init as any));
}

const ROUTES = {
  login: "/login",
  dashboard: "/dashboard",
  viewer: "/view/clx0s8k2e0000abcd1234efgh",
  viewerDocument: "/view/clx0s8k2e0000abcd1234efgh/d/clx0s8k2e0001abcd1234efgh",
  embed: "/view/clx0s8k2e0000abcd1234efgh/embed",
  health: "/api/health",
  apiView: "/api/views",
  staticChunk: "/_next/static/chunks/main.js",
};

describe("security headers from next.config.mjs", () => {
  it.each(Object.entries(ROUTES))("%s (%s) gets the baseline", (_name, path) => {
    const headers = configHeaders(path);
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toBe(
      "camera=(), microphone=(), geolocation=(), payment=()",
    );
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
    expect(headers["x-content-type-options"]).toBe("nosniff");
  });

  it("leaves HSTS to the load balancer", () => {
    for (const path of Object.values(ROUTES)) {
      expect(configHeaders(path)).not.toHaveProperty("strict-transport-security");
    }
  });

  it("never sends X-Frame-Options (framing is set by the CSP)", () => {
    for (const path of Object.values(ROUTES)) {
      expect(configHeaders(path)).not.toHaveProperty("x-frame-options");
    }
  });

  it("keeps the robots rules per route", () => {
    expect(configHeaders(ROUTES.viewer)["x-robots-tag"]).toBe("noindex");
    expect(configHeaders(ROUTES.embed)["x-robots-tag"]).toBe("noindex");
    expect(configHeaders(ROUTES.login)["x-robots-tag"]).toBe("noindex, nofollow");
    expect(configHeaders(ROUTES.health)).not.toHaveProperty("x-robots-tag");
  });
});

describe("Content-Security-Policy from middleware.ts", () => {
  function frameAncestors(csp: string | null) {
    return csp
      ?.split(";")
      .map((d) => d.trim())
      .find((d) => d.startsWith("frame-ancestors"));
  }

  it("refuses framing of the sign-in page and the viewer", async () => {
    for (const path of [ROUTES.login, ROUTES.viewer, ROUTES.viewerDocument]) {
      const res = await middlewareResponse(path);
      expect(frameAncestors(res.headers.get("content-security-policy"))).toBe(
        "frame-ancestors 'none'",
      );
    }
  });

  it("lets any site frame the embedded viewer", async () => {
    const res = await middlewareResponse(ROUTES.embed);
    expect(frameAncestors(res.headers.get("content-security-policy"))).toBe(
      "frame-ancestors *",
    );
  });

  it("does not run for API routes (they return JSON, not documents)", async () => {
    const { config } = await import("@/middleware");
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    expect(matcher.test(ROUTES.health)).toBe(false);
    expect(matcher.test(ROUTES.viewer)).toBe(true);
    expect(matcher.test(ROUTES.login)).toBe(true);
  });

  it("serves the sign-in screens' artwork without the sign-in redirect", async () => {
    const { config } = await import("@/middleware");
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    expect(matcher.test("/cyntrolx/cyntrolx-guilloche-dark.svg")).toBe(false);
  });
});
