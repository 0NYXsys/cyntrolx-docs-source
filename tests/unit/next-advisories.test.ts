// The Next.js 14.2 advisories (see docs/SECURITY-ADVISORIES.md) are fixed in
// 15.5.29, which this app now runs. They were also out of reach because this
// app does not use the features they are in; each test pins one of those facts
// as defence in depth. If one fails, re-read the listed advisories before
// changing the test or the code.
import nextConfig from "@/next.config.mjs";
import { NextRequest } from "next/server";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SOURCE_DIRS = [
  "app",
  "components",
  "context",
  "cx",
  "ee",
  "lib",
  "pages",
];

function sourceFiles(dir: string): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(tsx?|jsx?|mjs)$/.test(entry.name) ? [path] : [];
  });
}

const sources = [
  ...SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir))),
  join(ROOT, "middleware.ts"),
].map((path) => ({ path, source: readFileSync(path, "utf8") }));

const config = nextConfig as Record<string, any>;

describe("Next.js advisories stay out of reach", () => {
  // GHSA-2xp9-vwfh-vxw4, GHSA-2464-fhr4-w9xw, CVE-2026-96889, CVE-2026-44577,
  // CVE-2025-59471, CVE-2026-27980, CVE-2025-57752: /_next/image answers 404.
  it("keeps the image optimizer off", () => {
    expect(config.images?.unoptimized).toBe(true);
    expect(config.images?.remotePatterns ?? []).toEqual([]);
  });

  // CVE-2026-23864, CVE-2026-23869, CVE-2026-23870, CVE-2026-94482,
  // CVE-2026-64641, CVE-2024-56332, CVE-2026-64643/64646/64649: with no
  // Server Actions, Next.js 404s an action request before decoding its body.
  it("has no Server Actions", () => {
    const withActions = sources
      .filter(({ source }) => /^\s*["']use server["']/m.test(source))
      .map(({ path }) => path);
    expect(withActions).toEqual([]);
  });

  // CVE-2026-44573: middleware is skipped for locale-less /_next/data routes.
  it("has no i18n routing", () => {
    expect(config.i18n).toBeUndefined();
  });

  // CVE-2026-29057, CVE-2026-64645: rewrites and redirects to external hosts.
  it("has no rewrites and only same-origin redirects", async () => {
    expect(config.rewrites).toBeUndefined();
    const redirects: { destination: string }[] = await config.redirects();
    for (const { destination } of redirects) {
      expect(destination).toMatch(/^\/(?!\/)/);
    }
  });

  // CVE-2026-44580: beforeInteractive scripts with untrusted content.
  it("has no beforeInteractive scripts", () => {
    const withScripts = sources
      .filter(({ source }) => source.includes("beforeInteractive"))
      .map(({ path }) => path);
    expect(withScripts).toEqual([]);
  });

  // Next.js's own postcss copy (CVE-2026-45623, CVE-2026-73646) only runs at
  // request time through critters for experimental.optimizeCss.
  it("does not inline critical CSS at request time", () => {
    expect(config.experimental?.optimizeCss).toBeFalsy();
  });

  // CVE-2026-44578: the production server refuses upgrade requests.
  it("starts the server with the upgrade guard", () => {
    const entrypoint = readFileSync(
      join(ROOT, "docker/docker-entrypoint.sh"),
      "utf8",
    );
    expect(entrypoint).toMatch(
      /exec node --require \S*refuse-upgrades\.cjs server\.js/,
    );
  });

  // CVE-2026-75604: only Windows file systems turn backslashes in route
  // segments into path separators.
  it("runs on Linux", () => {
    const dockerfile = readFileSync(join(ROOT, "Dockerfile"), "utf8");
    expect(dockerfile).toMatch(/^ARG NODE_IMAGE=node:\d+-(trixie|bookworm)-slim$/m);
    expect(dockerfile).not.toMatch(/windowsservercore|nanoserver/i);
  });

  // CVE-2026-44581: Next.js 14 takes a script nonce from the request's
  // Content-Security-Policy header when rendering App Router pages. The
  // middleware drops client-sent CSP headers, and the app's own policy, which
  // Next.js also hands to the renderer, carries no nonce.
  it("never renders with a client-supplied CSP nonce", async () => {
    process.env.NEXTAUTH_SECRET ||= "unit-test-secret-unit-test-secret-0000";
    const { default: middleware } = await import("@/middleware");
    for (const path of ["/login", "/verify/invitation", "/view/clx0s8k2e0000abcd1234efgh"]) {
      const res = await middleware(
        new NextRequest(`http://localhost:3210${path}`, {
          headers: {
            "content-security-policy": "script-src 'nonce-\"><script>alert(1)</script>'",
            "content-security-policy-report-only": "script-src 'nonce-abc'",
            "user-agent": "unit-test",
          },
        }),
      );
      const forwarded = (res.headers.get("x-middleware-override-headers") ?? "").split(",");
      expect(forwarded, path).toContain("user-agent");
      expect(forwarded, path).not.toContain("content-security-policy");
      expect(forwarded, path).not.toContain("content-security-policy-report-only");
      expect(res.headers.get("content-security-policy"), path).not.toMatch(/nonce-/);
    }
  });

  // CVE-2026-64647, CVE-2026-64648, GHSA-pc58-hwjq-p385 (CVE-2026-119348):
  // cache confusion and response desync through the App Router fetch cache,
  // and route handlers returning a fetched response unchanged.
  it("keeps fetch() out of the App Router data cache", () => {
    // The root layout's setting covers every App Router page below it (the
    // nested layouts are client components); route handlers set their own.
    const segments = [
      join(ROOT, "app/layout.tsx"),
      ...sourceFiles(join(ROOT, "app")).filter((path) => path.endsWith("route.ts")),
    ];
    expect(segments.length).toBeGreaterThan(0);
    for (const path of segments) {
      expect(readFileSync(path, "utf8"), path).toMatch(
        /^export const fetchCache = "force-no-store";$/m,
      );
    }
    const routeHandlersFetching = segments
      .filter((path) => path.endsWith("route.ts"))
      .filter((path) => /\bfetch\(/.test(stripLineComments(readFileSync(path, "utf8"))));
    expect(routeHandlersFetching).toEqual([]);
    const requestObjectFetches = sources
      .filter(({ source }) => /\bfetch\(\s*new Request\(/.test(source))
      .map(({ path }) => path);
    expect(requestObjectFetches).toEqual([]);
  });

  // CVE-2025-30218: x-middleware-subrequest-id leaks to hosts the middleware
  // fetches from. The middleware fetches nothing.
  it("makes no requests from middleware", () => {
    const middlewareSources = [
      join(ROOT, "middleware.ts"),
      ...sourceFiles(join(ROOT, "lib/middleware")),
    ];
    for (const path of middlewareSources) {
      expect(stripLineComments(readFileSync(path, "utf8")), path).not.toMatch(/\bfetch\(/);
    }
  });

  // CVE-2025-48068 affects the development server only; the image runs the
  // standalone production server.
  it("never runs the development server in the image", () => {
    const entrypoint = readFileSync(join(ROOT, "docker/docker-entrypoint.sh"), "utf8");
    const dockerfile = readFileSync(join(ROOT, "Dockerfile"), "utf8");
    expect(entrypoint).not.toMatch(/next dev|next-dev/);
    expect(dockerfile).toMatch(/NODE_ENV=production/);
  });

  // 15.5.29 is the first 15.x release outside every advisory above, including
  // GHSA-pc58-hwjq-p385 (<= 15.5.28) and the critical GHSA-2464-fhr4-w9xw
  // (<= 15.5.27).
  it("is on a Next.js 15.5 release with the fixes", () => {
    const { version } = JSON.parse(
      readFileSync(join(ROOT, "node_modules/next/package.json"), "utf8"),
    );
    const [major, minor, patch] = version.split(".").map(Number);
    expect([major, minor]).toEqual([15, 5]);
    expect(patch).toBeGreaterThanOrEqual(29);
  });
});

function stripLineComments(source: string): string {
  return source.replace(/^\s*\/\/.*$/gm, "");
}
