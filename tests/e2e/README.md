# End-to-end test (local)

`run.mjs` drives a real browser through the core flow against a running
stack and checks the database and e-mails:

1. OIDC sign-in through `mock-oidc.mjs`; the `tenant` claim creates the
   team; a second user of the same tenant joins it; a user without a tenant
   is refused.
2. PDF upload (`fixtures/assessment-summary.pdf`); the job worker renders the
   pages.
3. A link with e-mail gate, password, 7-day expiry, allow and block lists,
   downloads and a watermark, created in the link sheet.
4. Wrong password, blocked and non-allowed visitors are refused.
5. An allowed visitor verifies the e-mail code from the SMTP sink, reads all
   pages and downloads a watermarked PDF.
6. Per-page time, the visit and the download are in Postgres; the dashboard
   API returns the per-page analytics; the owner gets a view e-mail.
7. After expiry the link stops serving.
8. A CSV is uploaded and shared; the visitor's grid loads Handsontable from
   this origin, with no request to another host and no CSP violation.
9. `/login`, a viewer page, an embed and `/api/health` carry the security
   headers (Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy,
   X-Content-Type-Options, no HSTS) and the framing rules.

## Services

| Service | Local stand-in | Port used in the reference run |
|---|---|---|
| Postgres 16 | `initdb` + `pg_ctl` | 55433 |
| Redis | `redis-server` | 56380 |
| S3 | `moto_server` (pip `moto[server]`) or MinIO | 59000 |
| SMTP | `python -I tests/e2e/smtp-sink.py 51025 <dir>` (pip `aiosmtpd`) | 51025 |
| OIDC | `node tests/e2e/mock-oidc.mjs` | 59100 |

Create the bucket with CORS for the app origin, run `npm run db:migrate`,
build with `NEXT_PUBLIC_BASE_URL` set, start `.next/standalone/server.js`
(copy `public/` and `.next/static/` next to it) with the environment from
`docs/ENVIRONMENT.md`, then:

```sh
E2E_BASE_URL=http://localhost:3210 \
E2E_MAIL_DIR=/path/to/mail \
E2E_REDIS_URL=redis://127.0.0.1:56380 \
POSTGRES_PRISMA_URL=postgresql://postgres@127.0.0.1:55433/cxdocs \
npm run test:e2e
```

`E2E_SHOTS_DIR` saves screenshots and the watermarked PDF. The mock identity
provider and SMTP sink are for local tests only.
