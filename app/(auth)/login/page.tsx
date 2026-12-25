// Rewritten for CyntrolX Docs (2026-11-14): single external OIDC provider.
import { Metadata } from "next";

import { oidcConfigured, readOidcConfig } from "@/cx/auth/config";
import { PRODUCT_DESCRIPTION, PRODUCT_NAME, appUrl } from "@/cx/brand";

import LoginClient from "./page-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Sign in | ${PRODUCT_NAME}`,
  description: PRODUCT_DESCRIPTION,
  openGraph: {
    title: `Sign in | ${PRODUCT_NAME}`,
    description: PRODUCT_DESCRIPTION,
    siteName: PRODUCT_NAME,
    images: [
      { url: "/_static/cyntrolx-docs-og.png", width: 1200, height: 630 },
    ],
    type: "website",
  },
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  let providerName: string | null = null;
  if (oidcConfigured()) {
    try {
      providerName = readOidcConfig().providerName;
    } catch {
      providerName = null;
    }
  }
  // Host shown above the heading: the public URL this deployment is configured with.
  let host = "";
  try {
    host = new URL(appUrl()).host;
  } catch {
    host = "";
  }
  // auth-options builds its provider list from the OIDC settings alone, so a
  // configured provider is the only sign-in method and /login may hand the
  // browser to it by itself.
  return (
    <LoginClient
      providerName={providerName}
      host={host}
      autoRedirect={providerName !== null}
    />
  );
}
