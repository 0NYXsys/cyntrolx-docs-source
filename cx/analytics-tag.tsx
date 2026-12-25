// CyntrolX Docs - CyntrolX Analytics tag (site "docs", identified tier).
//
// Loaded from the dashboard only. Viewer pages (/view/...) never load it: their address is the
// link itself, its query can carry a visitor's e-mail address and a preview token, and link views
// are already recorded first-party (cx/analytics). Sign-in pages are app-router pages and do not
// render this component.
//
// Build-time configuration (both public values, inlined by Next.js):
//   NEXT_PUBLIC_CX_ANALYTICS_ORIGIN    the collector origin; also read at run time by cx/csp.ts
//   NEXT_PUBLIC_CX_ANALYTICS_SITE_KEY  the site key of "docs"
import { useEffect } from "react";

const ORIGIN = (process.env.NEXT_PUBLIC_CX_ANALYTICS_ORIGIN ?? "").replace(/\/+$/, "");
const SITE_KEY = process.env.NEXT_PUBLIC_CX_ANALYTICS_SITE_KEY ?? "";
const ENABLED = /^https:\/\/[a-z0-9.-]+$/.test(ORIGIN) && /^[A-Za-z0-9_-]{8,64}$/.test(SITE_KEY);
const REFRESH_MS = 8 * 60 * 1000; // the identity token lives ten minutes

type Queue = { q?: unknown[][]; identify?: (token: string | null) => void };

async function identify() {
  try {
    const res = await fetch("/api/cx-analytics-identity", { credentials: "same-origin" });
    if (!res.ok) return;
    const { identity } = (await res.json()) as { identity: string | null };
    const w = window as unknown as { cxa?: Queue };
    // Before the tracker has loaded, calls wait in cxa.q and are replayed by it.
    if (w.cxa?.identify) w.cxa.identify(identity);
    else (w.cxa = w.cxa ?? { q: [] }).q?.push(["identify", identity]);
  } catch {
    // analytics never breaks the app
  }
}

export function CxAnalyticsTag({ pathname }: { pathname: string }) {
  const viewer = pathname.startsWith("/view/");
  useEffect(() => {
    if (!ENABLED || viewer) return;
    if (!document.querySelector("script[data-site]")) {
      const tag = document.createElement("script");
      tag.defer = true;
      tag.src = `${ORIGIN}/a.js`;
      tag.dataset.site = SITE_KEY;
      tag.dataset.mode = "app"; // element names only, never text
      document.head.appendChild(tag);
    }
    void identify();
    const timer = window.setInterval(identify, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [viewer]);
  return null;
}
