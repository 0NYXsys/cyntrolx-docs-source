# CyntrolX Docs

Share documents and data rooms through controlled links, and see who viewed
what, page by page. Self-hosted: your Postgres, Redis, S3-compatible bucket,
SMTP relay and OpenID Connect identity provider.

CyntrolX Docs is a **modified version of [Papermark](https://github.com/mfts/papermark)**
(AGPL-3.0). See [NOTICE](NOTICE), [CHANGES.md](CHANGES.md) and [LICENSE](LICENSE).
The upstream commercial `ee/` code is not included.

## What it does

- Upload PDFs (rendered to page images by a background worker), images,
  spreadsheets, videos and other files; Office files are offered as downloads.
- Share links with e-mail gate (optionally verified by a one-time code),
  password, expiry, allow and block lists, download toggle, dynamic
  watermark, screenshot protection, click-through agreements, custom form
  fields and link previews.
- Data rooms with folders, viewer groups and per-group access.
- Analytics per link, per visitor and per page (time spent), stored in your
  Postgres; CSV export; e-mail notifications on views.
- Teams mapped from the identity provider's `tenant` claim.

## Run it

| Need | Use |
|---|---|
| Node.js 24, Postgres 16, Redis 7 (`noeviction`) | |
| S3-compatible storage | AWS S3, MinIO, Ceph |
| SMTP | Amazon SES SMTP or any relay |
| OpenID Connect provider | redirect URI `https://<host>/api/auth/callback/oidc`, scopes `openid profile email`, a `tenant` claim in the ID token |

```sh
npm ci
cp .env.example .env            # fill in, see docs/ENVIRONMENT.md
npm run db:migrate
npm run build && npm start      # the job worker starts with the server
```

Container image: see the [Dockerfile](Dockerfile); `docker run IMAGE migrate`
applies migrations, the default command serves on port 3000, health at
`/api/health`. AWS: [deploy/aws](deploy/aws/README.md) (CloudFormation for
Fargate, ALB, RDS, ElastiCache, S3, Secrets Manager, SES SMTP).

## Develop and test

```sh
npm run dev
npm test                 # unit tests; set TEST_DATABASE_URL / TEST_REDIS_URL for integration tests
npm run test:e2e         # full flow against a running stack, see tests/e2e/README.md
npm run check:brand      # no upstream names in user-visible output
```

First-party modules written for CyntrolX Docs live in [`cx/`](cx/README.md).

## Licence

AGPL-3.0. If you run a modified version for users over a network, offer them
its source: set `NEXT_PUBLIC_SOURCE_URL` to where your deployed source lives;
the app links to it from the sign-in page, the account menu and visitor pages.
