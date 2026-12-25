// Modified for CyntrolX Docs (2026-11-14): product metadata and brand font.
import { Metadata } from "next";

import { PRODUCT_DESCRIPTION, PRODUCT_NAME, appUrl } from "@/cx/brand";

import "@/styles/globals.css";

// No Next.js data cache for fetch() here (CVE-2026-64647, CVE-2026-64648,
// GHSA-pc58-hwjq-p385; see docs/SECURITY-ADVISORIES.md).
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: PRODUCT_NAME,
  description: PRODUCT_DESCRIPTION,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
  },
  openGraph: {
    title: PRODUCT_NAME,
    description: PRODUCT_DESCRIPTION,
    siteName: PRODUCT_NAME,
    images: [{ url: "/_static/cyntrolx-docs-og.png", width: 1200, height: 630 }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: PRODUCT_NAME,
    description: PRODUCT_DESCRIPTION,
    images: ["/_static/cyntrolx-docs-og.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans">{children}</body>
    </html>
  );
}
