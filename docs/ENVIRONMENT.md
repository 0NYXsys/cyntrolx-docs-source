# CyntrolX Docs - environment reference

All configuration is read from environment variables. Values marked *secret*
must come from a secret store (the CloudFormation stack uses Secrets Manager)
and must never be logged. `NEXT_PUBLIC_*` values are compiled into the browser
bundle, so they are **build arguments** of the image; everything else is read
at runtime.

## Required

| Variable | Example | Notes |
|---|---|---|
| `NEXTAUTH_URL` | `https://docs.example.com` | Public URL of the app. `https://` enables secure cookies. |
| `NEXT_PUBLIC_BASE_URL` | `https://docs.example.com` | Build argument. Used for share links and e-mail links. |
| `NEXTAUTH_SECRET` | *secret* | 32+ random characters. Signs sessions and progress tokens. |
| `POSTGRES_PRISMA_URL` | `postgresql://user:pw@host:5432/db?sslmode=require&connection_limit=10` | Or set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` (*secret*) and the entrypoint builds it. |
| `POSTGRES_PRISMA_URL_NON_POOLING` | same without `connection_limit` | Used by migrations. Defaults to `POSTGRES_PRISMA_URL`. |
| `REDIS_URL` | `rediss://:token@host:6379` | Or `REDIS_HOST`, `REDIS_PORT`, `REDIS_AUTH_TOKEN` (*secret*), `REDIS_TLS=true`. The Redis must use `maxmemory-policy noeviction` (BullMQ). |
| `STORAGE_S3_BUCKET` | `cyntrolx-docs-files-123456789012` | Private bucket; objects are keyed by team id. |
| `STORAGE_S3_REGION` | `eu-central-1` | |
| `OIDC_ISSUER` | `https://login.example.com/realms/acme` | Exactly as the provider states it. `https` required (loopback excepted). |
| `OIDC_CLIENT_ID` | `cyntrolx-docs` | |
| `OIDC_CLIENT_SECRET` | *secret* | Confidential client. |
| `SMTP_HOST` | `email-smtp.eu-central-1.amazonaws.com` | Without it, no e-mail is sent (visitor e-mail verification then fails). |
| `SMTP_FROM` | `docs@example.com` or `CyntrolX Docs <docs@example.com>` | Must be a verified SES identity on SES. |
| `INTERNAL_API_KEY` | *secret* | Authorises the app's calls to its own internal endpoints. |
| `REVALIDATE_TOKEN` | *secret* | Authorises page revalidation after processing. |
| `NEXT_PRIVATE_DOCUMENT_PASSWORD_KEY` | *secret* | Encrypts link passwords. Changing it invalidates existing link passwords. |
| `NEXT_PRIVATE_VERIFICATION_SECRET` | *secret* | Signs e-mail verification tokens. |
| `NEXT_PRIVATE_UNSUBSCRIBE_JWT_SECRET` | *secret* | Signs unsubscribe links. |

## Optional

| Variable | Default | Notes |
|---|---|---|
| `PORT` / `HOSTNAME` | `3000` / `0.0.0.0` | Listener. |
| `STORAGE_S3_ENDPOINT` | AWS | S3-compatible endpoint (MinIO, Ceph, R2). Turns on path-style unless `STORAGE_S3_FORCE_PATH_STYLE=false`. |
| `STORAGE_S3_PUBLIC_ENDPOINT` | `STORAGE_S3_ENDPOINT` | Endpoint the browser uses for presigned URLs, if it differs. |
| `STORAGE_S3_ACCESS_KEY_ID` / `STORAGE_S3_SECRET_ACCESS_KEY` | default AWS credential chain | Set both or neither. On ECS use the task role instead. |
| `STORAGE_S3_ADVANCED_BUCKET` | `STORAGE_S3_BUCKET` | Not used by this build (upstream copied spreadsheets there for the removed Office Online viewer). |
| `STORAGE_CDN_HOST`, `STORAGE_CDN_KEY_ID`, `STORAGE_CDN_PRIVATE_KEY` | none | CloudFront signed URLs in front of the bucket (*secret* key). |
| `OIDC_PROVIDER_NAME` | `single sign-on` | Text on the sign-in button. |
| `OIDC_SCOPE` | `openid profile email` | |
| `OIDC_TENANT_CLAIM` | `tenant` | ID-token claim (dotted path allowed) that selects the team. |
| `OIDC_TENANT_NAME_CLAIM` | `tenant_name` | Display name for a new team. |
| `OIDC_REQUIRE_TENANT` | `true` | `false` lets users without the claim in (they get a personal team). |
| `OIDC_ROLE_CLAIM`, `OIDC_ADMIN_VALUES` | none | e.g. `roles` and `docs-admin`: members with that value become team admins. |
| `SMTP_PORT` | `587` | `465` implies TLS. |
| `SMTP_USER` / `SMTP_PASSWORD` | none | *secret*. SES SMTP credentials. |
| `SMTP_SECURE`, `SMTP_REQUIRE_TLS` | by port / `true` | STARTTLS is required unless `SMTP_REQUIRE_TLS=false` (local relays only). |
| `SMTP_FROM_NAME`, `SMTP_REPLY_TO` | `CyntrolX Docs` | |
| `NEXT_PUBLIC_SOURCE_URL` | `https://github.com/0NYXsys/cyntrolx-docs-source` | Build argument. The in-app Source link (AGPL-3.0 section 13). Point it at the source of the deployed build. |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | none | Build argument. Shown as "Contact support". |
| `NEXT_PUBLIC_PRIVACY_URL` | none | Build argument. Privacy notice linked on the visitor access form. |
| `TRUSTED_PROXY_HOPS` | `1` | Proxies in front of the app that append to `X-Forwarded-For` (ALB = 1, CloudFront + ALB = 2, none = 0). Used for rate limits and watermarks. |
| `TRUST_PROXY_GEO_HEADERS` | `false` | `true` only behind a proxy that sets geo headers (CloudFront viewer headers, Cloudflare, `x-geo-*`). Otherwise visit locations are "Unknown". No IP lookup service is used. |
| `RUN_WORKER` | `true` | Run the job worker in the server process. |
| `JOBS_CONCURRENCY` | `4` | Parallel jobs per process. |
| `CRON_SECRET` | none | *secret*, 16+ chars. Bearer token for the manual digest endpoints `/api/cron/dataroom-digest/{daily,weekly}`. The worker already runs digests on schedule. |
| `RATE_LIMIT_FAIL_OPEN` | `false` | If Redis is unreachable, limits fail closed unless this is `true`. |
| `ALLOW_TEAM_CREATION` | `false` | Let users create extra teams by hand (teams normally come from the tenant claim). |
| `FEATURE_FLAGS` | `inDocumentLinks,roomChangeNotifications` | Comma list from: `inDocumentLinks`, `roomChangeNotifications`, `dataroomIndex`, `annotations`, `textSelection`. Replaces the defaults. |
| `LIMIT_USERS_PER_TEAM`, `LIMIT_LINKS_PER_TEAM`, `LIMIT_DOCUMENTS_PER_TEAM`, `LIMIT_DATAROOMS_PER_TEAM`, `LIMIT_DOMAINS_PER_TEAM` | unlimited | Operator caps. |
| `LIMIT_DOCUMENT_MB`, `LIMIT_IMAGE_MB`, `LIMIT_VIDEO_MB`, `LIMIT_SPREADSHEET_MB`, `LIMIT_FILES_PER_UPLOAD`, `LIMIT_PAGES_PER_DOCUMENT` | built-in defaults | Upload caps. |
| `BLOCKED_EMAIL_PATTERNS` | none | Regex fragments; matching visitor e-mails are refused. |
| `EMBEDDABLE_DOMAINS` | none | Hosts whose pages may be embedded as link documents (`.example.com` matches subdomains). |
| `BLOCKED_LINK_KEYWORDS`, `TRUSTED_TEAM_IDS` | none | Keyword screen for link documents and teams exempt from it. |
| `INTERNAL_BASE_URL` | `http://127.0.0.1:$PORT` | Where background jobs reach the app's own endpoints. |

## Commands

| Task | Command |
|---|---|
| Apply migrations | `npm run db:migrate` (image: `docker run IMAGE migrate`) |
| Migration status | `npm run db:status` |
| Health check | `GET /api/health` returns 200 when Postgres and Redis answer, 503 otherwise |
| Unit tests | `npm test` (`TEST_DATABASE_URL`, `TEST_REDIS_URL` add integration tests) |
| End-to-end test | `npm run test:e2e` (see `tests/e2e/README.md`) |
| Brand check | `npm run check:brand` (`-- --built` also scans the build output) |

## Outbound connections

CyntrolX Docs contacts no upstream or vendor service: no Papermark, Vercel or
other hosted-SaaS endpoint, no telemetry, no licence or update check. Every
connection it can make is listed below; anything else is a bug, and
`tests/unit/outbound.test.ts` fails on vendor endpoints in the code, vendor
SDKs in the dependency tree, and (after `npm run build`) vendor endpoints in
the browser bundles and compiled server code.

### Server, at run time

| Destination | When | Set by |
|---|---|---|
| Postgres | always | `POSTGRES_PRISMA_URL` or `DB_*` |
| Redis | always (job queue, rate limits, locks) | `REDIS_URL` or `REDIS_*` |
| S3-compatible storage | uploads, page rendering, downloads, spreadsheet and HTML documents (read through signed URLs) | `STORAGE_S3_*` |
| AWS credential endpoint | only without `STORAGE_S3_ACCESS_KEY_ID`: the AWS SDK's default credential chain (on ECS the task-role endpoint 169.254.170.2) | the platform |
| OpenID Connect provider | sign-in (discovery, JWKS, token, userinfo) and sign-out (discovery of `end_session_endpoint`) | `OIDC_ISSUER` |
| SMTP relay | e-mail | `SMTP_*` |
| The app itself | background jobs and page revalidation call the app's own endpoints | `INTERNAL_BASE_URL` (default loopback), `NEXTAUTH_URL` |
| Notion (`app.notion.com`, `<space>.notion.site`) | only when a team member adds a public Notion page as a document, and when such a document is opened | content a user chose |

CloudFront signed URLs (`STORAGE_CDN_*`) are signed locally; the server does
not connect to CloudFront. Visitor locations come only from proxy headers
(`TRUST_PROXY_GEO_HEADERS`); no IP lookup service is called.

### Browser

The Content-Security-Policy (`cx/csp.ts`) allows scripts, styles, fonts,
images, media and `fetch` only from the app's origin and the storage origin,
plus CyntrolX Analytics (the operator's own first-party analytics) when
`NEXT_PUBLIC_CX_ANALYTICS_ORIGIN` is set: that origin is added to `script-src`
and `connect-src`, and dashboard pages (never viewer pages under `/view/`) load
`<origin>/a.js` and post batches to `<origin>/api/event` (text/plain, no
cookies). For a signed-in user, `GET /api/cx-analytics-identity` returns a
ten-minute identity token (`docs-<user id>`) signed with `CX_ANALYTICS_IDENT_KEY`;
the server itself makes no request to the collector. Code: `cx/analytics-tag.tsx`,
`pages/api/cx-analytics-identity.ts`, `cx/csp.ts`.
Fonts, the PDF worker and the spreadsheet grid (Handsontable 6.2.2, MIT) are
served from the app (`public/fonts`, `public/vendor`). Avatars are initials,
browser and system icons and country flags are bundled.

Beyond the app and the storage origin, a browser goes only where a user
sends it: to the identity provider for sign-in and sign-out, to a link
document's own site (shown in a frame), to a YouTube video a team member
embedded in a data room introduction (`youtube-nocookie.com`), to embeds
inside a shared Notion page, and to the source link (`NEXT_PUBLIC_SOURCE_URL`)
when someone clicks it. The Notion renderer (react-notion-x) warms
connections to YouTube and Google hosts when a visitor points at a YouTube
video inside a Notion page; nothing else in the bundles contacts a third
party (the remaining third-party URLs in them are documentation links and
unused library defaults, see `tests/unit/outbound.test.ts`).

### Mail clients

E-mails (`components/emails`) carry one remote resource: the CyntrolX logo,
`https://platform.cyntrolx.com/media/email/cyntrolx-logo-light-v1-2x.png`,
served by the CyntrolX platform with a year of immutable cache. The
recipient's mail client (or its image proxy) loads it when the message is
opened; the app never fetches it. No tracking pixel, no web font.

### Build time

`npm ci` reaches the npm registry and `cdn.sheetjs.com` (the `xlsx` tarball
pinned with its checksum in `package-lock.json`); `prisma generate` and
`prisma version` download the Prisma engines from `binaries.prisma.sh`; the
image build pulls the base image and Debian packages. `next build` fetches
nothing (fonts are local, no `next/font/google`).

### Switched off for good

| What | How |
|---|---|
| Next.js telemetry (`telemetry.nextjs.org`) for `next build`, `next dev`, `next lint` | `next.config.mjs` sets `NEXT_TELEMETRY_DISABLED=1` itself, so no environment value turns it back on; the image sets it too. The production server has no telemetry. |
| Prisma CLI update check and usage report (`checkpoint.prisma.io`) | `CHECKPOINT_DISABLE=1` in every image stage, forced again by `docker/docker-entrypoint.sh` before `migrate`, and in the `npm run db:*` and `postinstall` scripts |
| Product analytics, marketing audience, hosted job queues, hosted rate limits, hosted analytics store, hosted key-value settings, hosted e-mail API, Slack, webhooks, billing, passkeys, SAML and the other upstream integrations | removed in the first release (see CHANGES.md); `lib/analytics` and the marketing audience calls are no-ops |
| Fallback avatars from `avatar.vercel.sh`, country flags from `flag.vercel.app`, browser and system icons from `faisalman.github.io` | replaced by bundled icons and flags |
| Gravatar (`gravatar.com`), which received a hash of every team member's and visitor's e-mail address | removed; avatars show initials |
| Handsontable from `cdnjs.cloudflare.com` | loaded from `/vendor/handsontable/` (byte-identical copy) |
| Advanced Excel mode: Microsoft Office Online (`view.officeapps.live.com`) framed in the viewer, fetching the workbook from storage through a signed URL | removed; the endpoints that switched it on answer 400, and spreadsheets are always parsed by the app and shown in the built-in grid |
| `VERCEL_BLOB_HOST` (accepted document URLs on a hosted blob store) and `VERCEL=1` (gated visitor geography) | no longer read |
