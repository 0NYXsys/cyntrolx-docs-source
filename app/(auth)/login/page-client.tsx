"use client";

// Rewritten for CyntrolX Docs (2026-11-14): sign-in is delegated to the
// organisation's identity provider (OpenID Connect). There are no passwords,
// magic links, social logins or passkeys.
//
// Changed 2026-11-16: when OIDC is the only sign-in method, /login hands the
// browser to the provider by itself behind the "Redirecting to CyntrolX…"
// screen, shown for at least MIN_SCREEN_MS. The form below is shown instead
// for ?error=, after sign-out, when the browser comes back to this page, when
// the loop guard trips (LOOP_LIMIT hand-offs in LOOP_WINDOW_MS) and when the
// hand-off cannot start.
import { useSearchParams } from "next/navigation";

import { useEffect, useRef, useState } from "react";

import {
  type AuthorizeResult,
  HAND_OFF_TIMEOUT_MS,
  MIN_SCREEN_MS,
  clearSignedOut,
  isMarkedSignedOut,
  isSignedOutReturn,
  loopGuardAllows,
  recordAutoRedirect,
  requestAuthorizeUrl,
  usableSessionStorage,
  withJourneyStart,
} from "@/cx/auth/auto-sign-in";
import { ArrowLeftIcon, LockIcon } from "lucide-react";
import { signIn, useSession } from "next-auth/react";

import { ProductWordmark } from "@/components/shared/product-wordmark";
import { Button } from "@/components/ui/button";

import { LoginIllustration } from "./login-illustration";
import { RedirectScreen } from "./redirect-screen";
import { FOCUS_RING, TrustLinks } from "./trust-links";

const ERRORS: Record<string, string> = {
  NoTenant:
    "Your identity provider did not say which organisation you belong to. Ask your administrator to add the tenant claim to your account.",
  AccessDenied:
    "Your identity provider did not allow this sign-in, or your e-mail address is not verified.",
  RateLimited:
    "Too many sign-in attempts from this network. Wait a few minutes and try again.",
  OAuthSignin:
    "The identity provider could not be reached. Try again in a moment.",
  OAuthCallback:
    "The identity provider returned an invalid response. Try again.",
  Callback: "Sign-in could not be completed. Try again.",
  SessionRequired: "Sign in to continue.",
  Configuration:
    "Sign-in is misconfigured on this server. Contact your administrator.",
};

function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/dashboard";
  }
  return value;
}

type Notice = { tone: "info" | "error"; text: string };
type View = { kind: "redirect" } | { kind: "form"; notice: Notice | null };

const SIGNED_OUT: Notice = { tone: "info", text: "You are signed out." };
const LOOP_STOPPED: Notice = {
  tone: "info",
  text: "Automatic sign-in did not complete. Continue to try again.",
};

function handOffFailed(code: string | null): Notice {
  return {
    tone: "error",
    text:
      (code && ERRORS[code]) ||
      "Automatic sign-in could not start. Continue to try again.",
  };
}

/** True when this document was reached with the browser's back or forward button. */
function cameBackToThisPage(): boolean {
  try {
    const nav = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    return nav?.type === "back_forward";
  } catch {
    return false;
  }
}

export default function Login({
  providerName,
  host,
  autoRedirect,
}: {
  providerName: string | null;
  host: string;
  /** OIDC is the only sign-in method, so /login may hand off by itself. */
  autoRedirect: boolean;
}) {
  const searchParams = useSearchParams();
  const next = safeNext(searchParams?.get("next"));
  const errorCode = searchParams?.get("error") ?? null;
  const errorMessage = errorCode
    ? (ERRORS[errorCode] ?? "Sign-in failed. Try again.")
    : null;
  const signedOutReturn = searchParams
    ? isSignedOutReturn(searchParams)
    : false;
  const [pending, setPending] = useState(false);
  const { status: sessionStatus } = useSession();
  // What the server can decide is decided on the first render, so the screen
  // is in the HTML; what only the browser knows is checked after mounting.
  const [view, setView] = useState<View>(() =>
    autoRedirect && providerName && !errorCode && !signedOutReturn
      ? { kind: "redirect" }
      : { kind: "form", notice: signedOutReturn ? SIGNED_OUT : null },
  );
  // Kept across React's development double-mount: one journey start, one
  // sign-in request (a second one would replace the state and PKCE cookies).
  const journey = useRef<{
    startedAt: number;
    mountedAt: number;
    request?: Promise<AuthorizeResult>;
  } | null>(null);

  useEffect(() => {
    if (view.kind !== "redirect") return;
    const storage = usableSessionStorage();
    if (!storage || cameBackToThisPage()) {
      setView({ kind: "form", notice: null });
      return;
    }
    if (isMarkedSignedOut(storage)) {
      setView({ kind: "form", notice: SIGNED_OUT });
      return;
    }
    if (!loopGuardAllows(storage, Date.now())) {
      setView({ kind: "form", notice: LOOP_STOPPED });
      return;
    }
    journey.current ??= { startedAt: Date.now(), mountedAt: performance.now() };
    // The session request SessionProvider makes on mount answers with the
    // default callback-URL cookie; started before it settles, the sign-in
    // request's cookie (the `next` destination) could be overwritten by it.
    if (sessionStatus === "loading") return;
    const j = journey.current;
    j.request ??= requestAuthorizeUrl(next, { origin: window.location.origin });
    const { startedAt, mountedAt, request } = j;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void request.then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setView({ kind: "form", notice: handOffFailed(result.error) });
        return;
      }
      const wait = Math.max(0, MIN_SCREEN_MS - (performance.now() - mountedAt));
      timer = setTimeout(() => {
        if (cancelled) return;
        recordAutoRedirect(storage, Date.now());
        window.location.assign(withJourneyStart(result.url, startedAt));
      }, wait);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [view.kind, next, sessionStatus]);

  // Whatever stalls (the session request, the provider's discovery document),
  // the screen does not spin forever.
  useEffect(() => {
    if (view.kind !== "redirect") return;
    const stalled = setTimeout(
      () => setView({ kind: "form", notice: handOffFailed(null) }),
      HAND_OFF_TIMEOUT_MS,
    );
    return () => clearTimeout(stalled);
  }, [view.kind]);

  // Restored from the back/forward cache after the hand-off: the screen would
  // spin forever, so show the form.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setView((v) =>
          v.kind === "redirect" ? { kind: "form", notice: null } : v,
        );
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  if (view.kind === "redirect") return <RedirectScreen />;
  const notice = errorMessage ? null : view.notice;

  return (
    <div className="grid min-h-screen w-full bg-background text-foreground lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col items-center px-4 py-6 sm:items-start sm:px-14 sm:py-7">
        <header className="flex w-full max-w-[407px] items-center justify-between gap-4">
          <ProductWordmark />
          <a
            href="https://cyntrolx.com"
            className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-[6px] border border-[#191724]/25 px-3.5 text-[13px] font-medium text-foreground transition-colors hover:bg-foreground/5 dark:border-white/[0.18] ${FOCUS_RING}`}
          >
            <ArrowLeftIcon className="h-4 w-4" aria-hidden />
            Back to site
          </a>
        </header>

        <div className="my-auto w-full max-w-[407px] py-12">
          {host ? (
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#191724]/15 px-3 py-1.5 font-mono text-xs text-muted-foreground dark:border-white/10">
              <LockIcon
                className="h-3.5 w-3.5 text-[#5b2fc4] dark:text-[#b59cf0]"
                aria-hidden
              />
              {host}
            </p>
          ) : null}
          <h1 className="text-[32px] font-medium leading-[1.08] tracking-[-0.03em] sm:text-[44px]">
            Sign in to
            <span className="block text-[#5b2fc4] dark:text-[#b59cf0]">
              CyntrolX Docs.
            </span>
          </h1>
          <p className="mt-[18px] text-[15px] leading-[1.6] text-muted-foreground">
            Continue with your CyntrolX account. Access follows your workspace
            membership.
          </p>

          {errorMessage ? (
            <div
              role="alert"
              className="mt-8 rounded-[7px] border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground"
            >
              {errorMessage}
            </div>
          ) : notice ? (
            <div
              role={notice.tone === "error" ? "alert" : "status"}
              className={
                notice.tone === "error"
                  ? "mt-8 rounded-[7px] border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground"
                  : "mt-8 rounded-[7px] border border-[#191724]/15 px-4 py-3 text-sm text-foreground dark:border-white/10"
              }
            >
              {notice.text}
            </div>
          ) : null}

          <div className="mt-8">
            {providerName ? (
              <Button
                size="lg"
                className={`h-12 w-full rounded-[7px] bg-[#713dff] px-5 text-[15px] font-medium text-white hover:bg-[#6230e7] ${FOCUS_RING}`}
                disabled={pending}
                onClick={() => {
                  setPending(true);
                  clearSignedOut(usableSessionStorage());
                  void signIn("oidc", { callbackUrl: next });
                }}
              >
                {pending ? "Redirecting…" : `Continue with ${providerName}`}
              </Button>
            ) : (
              <div className="rounded-[7px] border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                Sign-in is not configured on this server. An administrator needs
                to set OIDC_ISSUER, OIDC_CLIENT_ID and OIDC_CLIENT_SECRET.
              </div>
            )}
          </div>
        </div>

        <footer className="w-full max-w-[407px] border-t border-[#191724]/15 pt-[18px] dark:border-white/10">
          <TrustLinks />
        </footer>
      </div>

      <LoginIllustration />
    </div>
  );
}
