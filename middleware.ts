import { NextRequest, NextResponse } from "next/server";

import { contentSecurityPolicy } from "@/cx/csp";

import AppMiddleware from "@/lib/middleware/app";

import { BLOCKED_PATHNAMES } from "./lib/constants";

// Modified for CyntrolX Docs (2026-11-14): single-host deployment. Custom
// domains, the hosted API/MCP hosts and analytics proxying were removed.

export const config = {
  matcher: [
    /*
     * Match all paths except /api/, Next.js internals, static assets
     * (public/cyntrolx/ holds the sign-in screens' artwork) and well-known
     * files.
     */
    "/((?!api/|_next/|_static|vendor|_icons|fonts/|cyntrolx/|favicon.ico|favicon.svg|sitemap.xml|robots.txt).*)",
  ],
};

const PUBLIC_PREFIXES = [
  "/view/",
  "/verify",
  "/unsubscribe",
  "/notification-preferences",
];

// Request headers a client never needs to send. Next.js 14 takes a script
// nonce from the request's Content-Security-Policy header when it renders an
// App Router page and writes it into the HTML; behind a shared cache that is
// stored XSS (CVE-2026-44581, fixed only in 15.5.16/16.2.5). Dropping them
// before rendering is the workaround the advisory gives.
const CSP_REQUEST_HEADERS = [
  "content-security-policy",
  "content-security-policy-report-only",
];

function dropCspRequestHeaders(req: NextRequest, res: NextResponse) {
  const passesThrough = res.headers.get("x-middleware-next") === "1";
  if (!passesThrough || !CSP_REQUEST_HEADERS.some((h) => req.headers.has(h))) {
    return res;
  }
  const headers = new Headers(req.headers);
  for (const name of CSP_REQUEST_HEADERS) headers.delete(name);
  return NextResponse.next({ request: { headers }, headers: res.headers });
}

export default async function middleware(req: NextRequest) {
  const res = dropCspRequestHeaders(req, await route(req));
  const path = req.nextUrl.pathname;
  res.headers.set(
    "Content-Security-Policy",
    contentSecurityPolicy({ embed: /^\/view\/[^/]+\/embed\/?$/.test(path) }),
  );
  return res;
}

async function route(req: NextRequest): Promise<NextResponse> {
  const path = req.nextUrl.pathname;

  if (!PUBLIC_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return AppMiddleware(req);
  }

  if (
    path.startsWith("/view/") &&
    (BLOCKED_PATHNAMES.some((blockedPath) => path.includes(blockedPath)) ||
      path.includes("."))
  ) {
    const url = req.nextUrl.clone();
    url.pathname = "/404";
    return NextResponse.rewrite(url, { status: 404 });
  }

  return NextResponse.next();
}
