// CyntrolX Docs - product identity. One place for names and public links.

export const PRODUCT_NAME = "CyntrolX Docs";
export const COMPANY_NAME = "CyntrolX";
export const PRODUCT_TAGLINE = "Share documents. See the evidence.";
export const PRODUCT_DESCRIPTION =
  "Share documents and data rooms through controlled links, and see who viewed what, page by page.";

/**
 * Where the corresponding source of this deployment can be obtained. AGPL-3.0
 * section 13 requires offering it to every user who interacts with the service
 * over a network; the link is shown in the app and on public viewer pages.
 */
export function sourceUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SOURCE_URL ||
    "https://github.com/0NYXsys/cyntrolx-docs-source"
  );
}

export function appUrl(): string {
  return (
    process.env.NEXT_PUBLIC_BASE_URL ||
    process.env.NEXTAUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export function supportEmail(): string | undefined {
  return process.env.NEXT_PUBLIC_SUPPORT_EMAIL || undefined;
}

/**
 * Base URL the app uses to call its own endpoints from background jobs.
 * Defaults to loopback so these calls never leave the container.
 */
export function internalUrl(): string {
  return (
    process.env.INTERNAL_BASE_URL ||
    `http://127.0.0.1:${process.env.PORT || "3000"}`
  ).replace(/\/$/, "");
}
