# Changes in CyntrolX Docs

CyntrolX Docs is a modified version of Papermark (AGPL-3.0). This file lists
the changes made by CyntrolX, as required by AGPL-3.0 section 5(a).

## 2026-11-14 - first CyntrolX release (based on upstream commit ed19717e)

### Removed
- The commercially licensed `ee/` and `app/(ee)/` directories (187 files) and
  every import of them. Their LICENSE.md files are kept.
- Features that depended on that code or on hosted services: billing and
  plans, AI agents and chat, data room Q&A, request lists, redaction,
  workflows, data room freeze, e-mail invitations to data rooms, per-link
  file permission editing, custom branding (brands, banners, layouts, link
  preview designs), partner referrals, SAML/SCIM single sign-on, passkeys,
  e-mail magic links and social sign-in, Slack, outbound and incoming
  webhooks, custom domains, API token management, e-signature agreements,
  zip downloads of rooms and folders, Office/Keynote conversion, video
  transcoding, year-in-review, onboarding emails and product telemetry.

### Replaced with first-party code (cx/)
- Storage: S3-compatible object storage configured by `STORAGE_S3_*`
  (AWS S3, MinIO, Ceph and similar); images served through the app.
- View analytics: Postgres tables and queries instead of Tinybird; location
  only from trusted proxy headers; no IP addresses stored.
- Background jobs: BullMQ on Redis instead of Trigger.dev and QStash, with a
  worker in the server process and scheduled digests.
- Rate limits and locks: Redis (ioredis) instead of Upstash.
- E-mail: SMTP instead of Resend.
- Sign-in: one external OpenID Connect provider; the `tenant` claim selects
  or creates the team.
- Runtime settings: environment variables instead of Vercel Edge Config.
- Modules upstream imports but never published (API errors, data room
  default permissions, token revocation) were implemented.

### Added
- CyntrolX Docs branding (dark default theme with light theme, General Sans,
  CyntrolX logo), an in-app Source link, CSV export of visits, a health check
  covering database and Redis, Dockerfile, AWS CloudFormation template,
  tests and an end-to-end harness.

## 2026-11-14 - security updates after the first image scan

See docs/SECURITY-ADVISORIES.md for each advisory.

### Changed
- Dependencies: nodemailer 10.1.4, react-pdf 9.0.0 (pdf.js 4.3.136), and
  npm overrides for sharp 0.35.5, postcss, brace-expansion, uuid (exceljs)
  and tar.
- PDF viewer: opens documents with `isEvalSupported: false` (cx/pdfjs.ts),
  loads the pdf.js worker from this origin instead of a CDN, and is loaded in
  the browser only.
- Container image: Debian 13 (trixie) base with security updates applied; no
  package managers in the runtime stage; the server refuses HTTP upgrade
  requests (docker/refuse-upgrades.cjs).

## 2026-11-14 - hardening after the second image scan

### Removed
- Every remaining call to a third-party service (docs/ENVIRONMENT.md,
  "Outbound connections"): fallback avatars, country flags and browser
  icons from hosted image services, Gravatar, the Handsontable script from a
  CDN (now served from `public/vendor/handsontable`), and the advanced Excel
  mode that framed Microsoft Office Online and handed it signed file URLs.
  `VERCEL_BLOB_HOST` and `VERCEL` are no longer read.

### Changed
- Next.js telemetry is switched off in `next.config.mjs` regardless of the
  environment; the Prisma CLI update check is off in the image, the
  entrypoint and the npm scripts (`CHECKPOINT_DISABLE=1`).
- Responses carry `Cross-Origin-Opener-Policy: same-origin-allow-popups` and
  deny the Payment API in `Permissions-Policy`.
- Dependencies: sanitize-html 2.18.2, AWS SDK 3.1157.0 (drops
  fast-xml-parser); the unused fast-xml-parser and zod-openapi packages are
  removed (docs/SECURITY-ADVISORIES.md).
- Request bodies of the App Router endpoints are limited (1 MB, 16 KB for
  page batches) and every array in a request schema is length-checked before
  its elements are parsed (zod 3, GHSA-mrhx-c7xc-m3w5). The unused CSP report
  endpoint is removed.
- Next.js 14 hardening: client-sent `Content-Security-Policy` request headers
  are dropped before rendering (CVE-2026-44581) and App Router code does not
  use the fetch data cache (CVE-2026-64647, CVE-2026-64648,
  GHSA-pc58-hwjq-p385).

## 2026-11-16 - sign-in hands off to the identity provider by itself

### Changed
- `/login` sends the browser to the OIDC provider by itself when OIDC is the
  only sign-in method, behind a "Redirecting to CyntrolX…" screen shown for at
  least 4 seconds (CyntrolX wordmark, spinner, status line, trust links with
  the Source link, on the CyntrolX guilloche). The sign-in form is shown
  instead for `?error=`, after sign-out (`?signed_out=1`, or the logout
  `state` echoed by the provider), when the browser comes back to the page,
  after two automatic hand-offs within two minutes in the same tab, and when
  the hand-off cannot start (cx/auth/auto-sign-in.ts).
- On the CyntrolX provider's `/oidc/authorize`, the hand-off adds `cx_hs`,
  the time the sign-in journey started, so the provider's own screen waits
  only for the rest of the minimum.
- Sign-out paths return to `/login` marked as signed out.
- `public/cyntrolx/` (the guilloche, original CyntrolX artwork generated by
  `scripts/gen-guilloche.mjs`) is served without the sign-in redirect.

## 2026-12-23 - dependency security updates

See docs/SECURITY-ADVISORIES.md for each advisory.

### Changed
- Next.js 15.5.29 (was 14.2.35), with React 18.3.1 kept. Configuration and
  code follow the Next.js 15 API: top-level `serverExternalPackages`,
  `outputFileTracingIncludes` and `outputFileTracingRoot`, no
  instrumentation flag, awaited `cookies()` and page `searchParams`; the
  Vercel-only `supportsResponseStreaming` route option is removed where it
  was the only option.
- Dependencies: tiptap 3.35.3, i18next 26.3.4, and an npm override for
  unzipper 0.12.5 (exceljs).
