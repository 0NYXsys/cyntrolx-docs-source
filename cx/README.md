# cx/ - CyntrolX-owned modules

Everything in this directory was written from scratch for CyntrolX Docs and is
licensed under AGPL-3.0 with the rest of the tree. Nothing here is derived from
the upstream commercial `ee/` code, which is not part of this repository.

| Module | Purpose |
|---|---|
| `plan.ts` | Plan names. A self-hosted install has one plan with everything enabled. |
| `limits/` | Team limits (env-driven, unlimited by default). |
| `storage/` | S3-compatible storage configuration and the resumable-upload store. |
| `redis.ts` | Redis client (ioredis) with the small command surface core uses. |
| `ratelimit.ts` | Sliding-window rate limiter on Redis. |
| `jobs/` | Background jobs on BullMQ. |
| `analytics/` | View tracking and analytics queries on Postgres. |
| `mail.ts` | SMTP mail transport. |
| `auth/` | OIDC sign-in and tenant-to-team mapping. |
| `brand.ts` | Product name, source link and brand constants. |
