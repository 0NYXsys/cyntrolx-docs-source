// Modified for CyntrolX Docs (2026-11-14): product metadata, brand font and
// dark default theme; no third-party product analytics. CyntrolX's own
// first-party analytics (cx/analytics-tag.tsx) loads on dashboard pages only.
import type { AppProps } from "next/app";
import Head from "next/head";

import { TeamProvider } from "@/context/team-context";
import { UploadProgressProvider } from "@/context/upload-progress-context";
import type { Session } from "next-auth";
import { SessionProvider } from "next-auth/react";
import { NuqsAdapter } from "nuqs/adapters/next/pages";

import { EXCLUDED_PATHS } from "@/lib/constants";
import { useTrackLastVisited } from "@/lib/hooks/use-last-visited";

import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import "@/styles/globals.css";

import { CxAnalyticsTag } from "@/cx/analytics-tag";

function LastVisitedTracker() {
  useTrackLastVisited();
  return null;
}

export default function App({
  Component,
  pageProps: { session, ...pageProps },
  router,
}: AppProps<{ session: Session }>) {
  return (
    <>
      <Head>
        <title>CyntrolX Docs</title>
        <meta name="theme-color" content="#08070d" key="theme-color" />
        <meta
          name="description"
          content="Share documents and data rooms through controlled links, and see who viewed what, page by page."
          key="description"
        />
        <meta property="og:title" content="CyntrolX Docs" key="og-title" />
        <meta
          property="og:description"
          content="Share documents and data rooms through controlled links, and see who viewed what, page by page."
          key="og-description"
        />
        <meta
          property="og:image"
          content="/_static/cyntrolx-docs-og.png"
          key="og-image"
        />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="CyntrolX Docs" key="tw-title" />
        <meta
          name="twitter:image"
          content="/_static/cyntrolx-docs-og.png"
          key="tw-image"
        />
        <link rel="icon" href="/favicon.ico" sizes="any" key="favicon" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" key="favicon-svg" />
      </Head>
      <CxAnalyticsTag pathname={router.pathname} />
      <SessionProvider session={session}>
          <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
            <NuqsAdapter>
              <main className="font-sans">
                <Toaster closeButton />
                <TooltipProvider delayDuration={100}>
                  {EXCLUDED_PATHS.includes(router.pathname) ? (
                    <Component {...pageProps} />
                  ) : (
                    <TeamProvider>
                      <LastVisitedTracker />
                      <UploadProgressProvider>
                        <Component {...pageProps} />
                      </UploadProgressProvider>
                    </TeamProvider>
                  )}
                </TooltipProvider>
              </main>
            </NuqsAdapter>
          </ThemeProvider>
      </SessionProvider>
    </>
  );
}
