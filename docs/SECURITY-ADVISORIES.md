# Security advisories

Decisions on the findings of the Amazon ECR enhanced scans (Amazon Inspector)
of the images built on 2026-11-14:

| Image | Findings |
|---|---|
| commit c1e0b6e7 | 5 critical, 36 high, 47 medium, 7 low, 5 untriaged |
| commit 1c3d57f9 (`cyntrolx-docs:1c3d57f9ec89-20261114154855`) | 3 critical, 17 high, 30 medium, 5 low, 6 untriaged |

Advisory texts and ranges were checked against the GitHub advisory database,
OSV (`api.osv.dev`), the Debian security tracker and `nodejs.org/dist/index.json`
on the same day.

## Fixed

| Package | Was | Now | Advisories | How |
|---|---|---|---|---|
| sharp | 0.35.3 | 0.35.5 | GHSA-rgj7-g3m4-5g8c, GHSA-wq5f-xc86-pv6w; the workaround for Next.js GHSA-2464-fhr4-w9xw and CVE-2026-96889 (libheif 1.23.2, librsvg 2.63.2) | `overrides` |
| postcss (Next.js's own copy) | 8.4.31 | 8.5.33 | CVE-2026-45623, CVE-2026-73646, CVE-2026-41305, CVE-2026-69153 | `overrides: { postcss: "$postcss" }`, root `^8.5.23` |
| brace-expansion | 1.1.18, 2.1.0 | 1.1.21, 2.1.7 | CVE-2026-102276, CVE-2026-102278, CVE-2026-102277, CVE-2026-13149, CVE-2026-14257, CVE-2026-69152 | `overrides` per major (5.x as well) |
| nodemailer | 7.0.13 | 10.1.4 | CVE-2026-82659, GHSA-2x7j-588g-ccc2, GHSA-v53p-9fqp-m79j and 17 medium/low | direct dependency; no 7.x or 8.x release has the fixes, 10.1.4 is the first release OSV lists as clean |
| pdfjs-dist | 3.11.174 | 4.3.136 | CVE-2024-4367 | react-pdf 8.0.2 to 9.0.0; see below |
| uuid (exceljs) | 8.3.2 | 11.1.1 | CVE-2026-41907 | `overrides`; exceljs only calls `v4()` |
| undici, brace-expansion 5.0.9, glob, minimatch, ip-address, postcss-selector-parser (bundled in npm) | | removed | CVE-2026-109383 and 17 others | npm, npx, corepack and yarn are removed from the runtime stage; nothing runs them |
| pam | 1.5.2 | 1.7.0 | CVE-2025-6020 | base image Debian 13 (`node:24-trixie-slim`) |
| util-linux | 2.38.1 | 2.41.5 | CVE-2026-53613, CVE-2026-53615, CVE-2026-13595 | same |
| zlib | 1.2.13 | 1.3.1 (deb13u1) | CVE-2026-76844, CVE-2026-85091 | same, plus `apt-get upgrade` for trixie-security (DSA-6613-1) |
| sanitize-html | 2.17.5 | 2.18.2 | CVE-2026-63670, CVE-2026-84371, CVE-2026-113654, CVE-2026-113661 (and GHSA-2rjc-9xvg-45j7, GHSA-6wrv-5cp6-h3c5, GHSA-8g6g-w2rq-xcmc fixed in 2.18.2) | direct dependency, exact pin kept; see below |
| fast-xml-parser | 5.7.3 (AWS SDK), 5.10.1 (unused direct dependency) | removed | CVE-2026-126066 | AWS SDK 3.1053.0 to 3.1157.0, whose `@aws-sdk/xml-builder` no longer uses it; the direct dependency was left over from removed PowerPoint code |
| next (2026-12-23) | 14.2.35 | 15.5.29 | GHSA-2464-fhr4-w9xw, GHSA-2xp9-vwfh-vxw4, GHSA-p293-qw3h-jr36 (critical), GHSA-p3m5-59mp-jv5r, GHSA-89xv-2m56-2m9x, GHSA-p9j2-gv94-2wf4, GHSA-m99w-x7hq-7vfj, GHSA-c4j6-fc7j-m34r, GHSA-36qx-fr4f-26g5, GHSA-8h8q-6873-q5fj, GHSA-q4gf-8mx6-v5v3, GHSA-h25m-26qc-wcjf (high) and every medium/low one in the section below | direct dependency; no 14.x release has the fixes and 15.5.29 is the first 15.x release outside all of them (see below) |
| @tiptap/* (2026-12-23) | 3.22.5 | 3.35.3 | GHSA-j95f-988m-3j2f (high, first fixed in 3.30.5) | direct dependencies; tiptap pins exact sibling versions and `@tiptap/react` resolves its optional menus to the newest 3.x, so the whole set moves to 3.35.3 to keep one `@tiptap/core` |
| unzipper (exceljs, 2026-12-23) | 0.10.14 | 0.12.5 | GHSA-2756-j7rr-9464 (high) | `overrides.exceljs`; the app only writes workbooks, the streaming reader that uses `unzipper.Parse()` is loaded but not called. `Parse({forceStream: true})` returns the same entries on both versions. Drops fstream and its glob 7, minimatch 3 and rimraf copies |
| i18next (2026-12-23) | 26.3.0 | 26.3.4 | GHSA-6jcc-5g8w-32mx (medium) | direct dependency |

The nodemailer changes between 7 and 10 that matter here: the `NoAuth` error
code is now `ENOAUTH` (not used), remote content is fetched with TLS
verification (not used), and Node.js 20 or newer is required. `cx/mail.ts`
needed no change; the end-to-end test sends the verification and view
notification mails through it.

### sanitize-html 2.18.2

Upstream pinned 2.17.5 in a "hotfix" when 2.17.7 broke its build (2.17.6
moved to htmlparser2 12; 2.18.2 requires Node.js 22.12 or newer). With
Node.js 24 the production build succeeds, including the settings page that
sanitizes the team name in the browser. The app uses sanitize-html only to
strip every tag from names and messages (`lib/utils/sanitize-html.ts`,
`allowedTags: []`), which none of the advisories (allowed-tag, SVG, `meta`
refresh, `noscript` and CDATA policies) reach, so the upgrade is defence in
depth.
`tests/unit/sanitize-plain-text.test.ts` pins that behaviour (it passes on
2.17.5 and on 2.18.2), and the package's own test suite for 2.18.2 (303
tests) passes against the installed copy. 2.18.1 also dropped deepmerge.

### PDF viewer (CVE-2024-4367)

The react-pdf viewer opens a document in the visitor's browser when no page
images were rendered for it, so a crafted PDF reaches pdf.js on this origin.
`cx/pdfjs.ts` sets `isEvalSupported: false` for every place that opens a PDF,
on top of the fixed pdf.js, and `tests/unit/pdfjs-options.test.ts` fails if a
`<Document>` or `getDocument()` call does not pass it.

The worker used to load from cdnjs, which the Content-Security-Policy blocks,
so that viewer showed "Failed to load PDF file." It is now served from
`public/vendor/pdfjs/<version>/` (a copy of `pdfjs-dist/build/pdf.worker.min.mjs`;
the Next.js 14 minifier rejects the ES-module worker as a bundled asset). The
same test keeps the copy identical to the installed package. Upgrading pdf.js:
copy the new worker to `public/vendor/pdfjs/<new version>/` and delete the old
directory.

## Next.js 14.2.35 advisories: fixed in 15.5.29, also not reachable

Until 2026-12-23 Docs stayed on Next.js 14.2.35, the last 14.x release; the
fixes exist only in 15.5.x and 16.x (upstream is still on 14.2.35). It now
runs 15.5.29, the first 15.x release outside every advisory below, with React
18.3.1 (Next.js 15 keeps React 18 for the Pages Router; the App Router pages
render with the React build bundled in Next.js, as they did on 14). What the
upgrade changed: `serverExternalPackages`, `outputFileTracingIncludes` and
`outputFileTracingRoot` are top-level options, the instrumentation hook needs
no flag, `cookies()` and page `searchParams` are awaited, and the Vercel-only
`supportsResponseStreaming` route config (rejected by the Next.js 15 type
check, ignored when self-hosted) is gone from the eight routes where it was
the only option.

The analysis below was made for 14.2.35 and still holds: every advisory the
scan reported was read and checked against how this app uses Next.js, and
`tests/unit/next-advisories.test.ts` keeps pinning each fact as defence in
depth (and that the installed release is 15.5.29 or later);
`tests/unit/request-limits.test.ts` and `tests/unit/security-headers.test.ts`
cover the rest.

| Advisory | Why it does not apply | Pinned by |
|---|---|---|
| CVE-2026-75604 (critical, RCE on Windows-hosted servers) | Backslashes in route segments act as path separators only on Windows file systems; the image runs Debian Linux. | `runs on Linux` |
| GHSA-2464-fhr4-w9xw (critical, SVG), GHSA-2xp9-vwfh-vxw4 (critical, AVIF), CVE-2026-96889 (librsvg), CVE-2026-44577, CVE-2025-59471, CVE-2026-27980 | Image Optimization API. `images.unoptimized` is true and `remotePatterns` is empty, so `/_next/image` answers 404 before reading a parameter and never decodes, fetches or caches an image. sharp is 0.35.5 (the advisories' workaround) regardless. | `keeps the image optimizer off` |
| CVE-2026-23864, CVE-2026-23869, CVE-2026-23870 (GHSA-h25m-26qc-wcjf, GHSA-q4gf-8mx6-v5v3, GHSA-8h8q-6873-q5fj), CVE-2026-64641, CVE-2026-94482, CVE-2026-64643, CVE-2026-64646, CVE-2026-64649 | All need an App Router Server Function (Server Action or `use cache`) endpoint. There are none: no `"use server"` module, an empty server reference manifest, and Next.js 14.2 answers not-found to an action request before decoding its body. CVE-2026-64649 also needs a client-controlled Host, which standalone output pins since 14.2. | `has no Server Actions` |
| CVE-2026-44573 | Middleware bypass needs Pages Router i18n; there is none. | `has no i18n routing` |
| CVE-2026-44578 (WebSocket upgrade SSRF) | The production entrypoint loads `docker/refuse-upgrades.cjs`, which answers every HTTP upgrade with 400 before Next.js sees it (the advisory's workaround; the app has no WebSockets). | `starts the server with the upgrade guard`, `refuse-upgrades.test.ts` |
| CVE-2026-29057, CVE-2026-64645 | Need `rewrites()` to an external backend or a destination host built from request input. There are no rewrites; both redirects are same-origin paths. | `has no rewrites and only same-origin redirects` |
| CVE-2026-44580 | Needs `beforeInteractive` scripts with untrusted input; there are none. | `has no beforeInteractive scripts` |
| CVE-2026-44581 | Next.js 14 reads a script nonce from the *request's* `Content-Security-Policy` header when rendering App Router pages; behind a shared cache an attacker's header could poison stored HTML. The middleware drops client-sent `Content-Security-Policy` and `-Report-Only` request headers (the advisory's workaround), and the app's own policy, which Next.js also passes to the renderer, has no nonce. | `never renders with a client-supplied CSP nonce` |
| CVE-2026-64647, CVE-2026-64648, GHSA-pc58-hwjq-p385 (CVE-2026-119348) | Cache confusion and response desync through server-side `fetch` in App Router code (the Pages Router is not affected). Every App Router segment sets `fetchCache = "force-no-store"`, route handlers call no `fetch` themselves and return no fetched response, and no code calls `fetch` with a `Request` plus a different init. | `keeps fetch() out of the App Router data cache` |
| CVE-2025-30218 | Leaks `x-middleware-subrequest-id` to hosts the middleware fetches from; the middleware fetches nothing. Also fixed in 14.2.26. | `makes no requests from middleware` |
| CVE-2026-44572, CVE-2026-44576, CVE-2026-44582 | Cache poisoning of middleware redirects and RSC responses needs a shared cache that stores them without varying on the request headers. The load balancer caches nothing; a CDN in front of this host must not cache HTML, 3xx or `?_rsc=` responses. | deployment requirement |
| CVE-2025-57752 (fixed in 14.2.31), CVE-2025-48068 (14.2.30), CVE-2024-56332 (14.2.21) | Not affected: 14.2.35 is outside the advisories' ranges; the scanner reports them anyway. CVE-2025-57752 also needs the image optimizer and CVE-2025-48068 the development server, which the image never runs. | `is on the last Next.js 14.2 release`, `never runs the development server in the image` |
| Next.js's postcss copy | Loaded at request time only by critters for `experimental.optimizeCss`, which is off, and only for the app's own CSS. Removed by the override anyway. | `does not inline critical CSS at request time` |

## zod 3.25.76 (GHSA-mrhx-c7xc-m3w5, high): bounded, not upgraded

zod 3 validates every element of an array even when the array is longer
than its `.max()`, and keeps one issue object per failing element: a 1 MB
JSON body of short strings is about 260,000 elements and about 100 MB of
heap for one request (measured with 3.25.76). No 3.x release fixes it; zod
4.6.6 does.

**Migration to zod 4: not now.** zod is imported in 53 files. zod 4 changes
behaviour these files rely on: `errorMap`/`required_error` options (6
places), `ZodError.errors` (about 26 places, several of which return the
messages to API clients), single-argument `z.record` (2), the `ZodTypeDef`
generic, stricter `.email()`/`.uuid()`, and how `.default()` and
`.optional()` combine in objects. The peers are ready (`@hookform/resolvers`
5.2.2 supports zod 4; `next-auth` does not use zod; the unused `zod-openapi`,
which required zod 3, is removed), but the request validation of every API
route would change at once with little test coverage, and upstream is on
zod 3, so every future merge would conflict in those files. It should be
done as its own change with tests per endpoint.

**What bounds the risk now:**

- Pages Router API routes accept at most 1 MB of JSON (4 MB on the two
  signed-in preset routes): Next.js's default body parser limit.
- App Router route handlers had no limit; `/api/views`,
  `/api/views-dataroom` (1 MB) and `/api/views/pages` (16 KB) now read
  bodies through `readJsonBody()` (`cx/request-limits.ts`), which answers
  413 above the limit without buffering further. The unused
  `/api/csp-report` sink is removed.
- Every request schema with an array uses `boundedArray()`
  (`cx/bounded-array.ts`), which rejects an over-long array with one issue
  before parsing any element: view page numbers (15; the only array reachable
  without signing in), bulk folders (500), annotation pages (10,000), preset
  custom fields (100) and allow/deny lists (10,000), notification preferences
  (100), multipart upload parts (10,000) and bulk link import (500).
- `tests/unit/request-limits.test.ts` fails if a route handler reads a body
  another way or a request schema uses `z.array`. What remains is records
  and nested objects on signed-in endpoints, bounded by the 1 MB body limit.

## Remaining

| Finding | Why |
|---|---|
| glibc 2.41: CVE-2026-19499 (high, `strfmon`), CVE-2026-5435 (high, deprecated `ns_printrr*` resolver printers), CVE-2026-18374, CVE-2026-19542, CVE-2026-6238, CVE-2026-6791, CVE-2026-77117, CVE-2026-80489, CVE-2026-8674, CVE-2026-86805, CVE-2026-89092 (medium), CVE-2026-6368, CVE-2026-95818, CVE-2026-97399 (low); from the first scan CVE-2026-84243, CVE-2026-115819, CVE-2026-100290 | No fixed package in Debian 13 (trixie, glibc 2.41-12+deb13u4); the tracker marks them `<no-dsa>` (minor) and fixed only in forky/sid. Node.js does not call `strfmon` or the `ns_print*` functions; the container runs one unprivileged Node.js process. |
| dpkg 1.22.22, CVE-2026-91094 (untriaged) | Directory traversal when `dpkg-source` unpacks a 3.0 (quilt) source package. Nothing in the container unpacks source packages; trixie `<no-dsa>`, fixed only in sid. |
| OpenSSL 3.5.9 in the Node.js binary: CVE-2026-107496, CVE-2026-88822, CVE-2026-88823, CVE-2026-95691, CVE-2026-95692 (untriaged, reported from the headers in `/usr/local/include/node`) | Fixed in OpenSSL 3.5.10, which no Node.js 24 release bundles yet: 24.22.3 (2026-11-10) still has 3.5.9 (`nodejs.org/dist/index.json`). Not reachable here: `CMS_encrypt()`, the QUIC stack and AES-GCM-SIV are not used by Node.js's TLS client or by the app (no `node:quic`, no GCM-SIV ciphers). Take the first `node:24-trixie-slim` with 3.5.10. |
| deepmerge 4.3.1, GHSA-gcqx-w48m-w2h4 / CVE-2026-93753 (low; scanner: medium) | No fixed release. sanitize-html 2.18.1 dropped it; the remaining user is react-email's HTML-to-text conversion (`html-to-text`), which merges its own option objects defined in code, never request data. |
| util-linux CVE-2026-78410 (high, first scan) | Fixed only in forky/sid. Needs a local user and privileged mounts from fstab; the container runs one unprivileged process. |
| libgcc/libstdc++ (gcc) CVE-2026-115456 (low, first scan) | No fixed package in Debian 12 or 13. |
