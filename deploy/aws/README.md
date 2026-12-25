# CyntrolX Docs on AWS (CloudFormation)

`cyntrolx-docs.yaml` deploys CyntrolX Docs into the existing CyntrolX AWS foundation
(account VPC, private/public subnets, KMS key) in **eu-central-1**. It follows the conventions
of `~/cyntrolx/ops/aws/cloudformation/` (01-foundation, 02-data, 04-compute, 11-alarms, 14-sidecars).

> **Change sets only.** Every create and update goes through a change set that is reviewed
> (Replacement column) before it is executed. The owner executes change sets. The commands
> below are for the owner; nothing in this directory runs them.

## What the stack creates

```
Internet ──443/80──► ALB (public subnets, TLS 1.3/1.2 policy, 80 → 301 https)
                       │ :3000 (task SG only)
                       ▼
                ECS Fargate service <prefix>-web (private subnets, 2 tasks)
                 │ 5432 (TLS)     │ 6379 (TLS + AUTH)     │ 443 via NAT
                 ▼                ▼                       ▼
        RDS PostgreSQL 16   ElastiCache Redis 7     S3 documents bucket (SSE-KMS),
        (encrypted, private) (noeviction, BullMQ)    Secrets Manager, ECR, Logs,
                                                     OIDC issuer; SES SMTP on 587
Browsers ──presigned PUT/GET──► S3 documents bucket (CORS: https://<DomainName> only)
```

| Area | Resources |
|---|---|
| Compute | ECS cluster `<prefix>` (or an existing one), service `<prefix>-web`, task definitions `<prefix>-web` and `<prefix>-migrate`, log group `/ecs/<prefix>` (30 days; streams `web/…`, `migrate/…`) |
| Edge | ALB `<prefix>-alb` (HTTPS 443 + HTTP→HTTPS redirect), target group (port 3000, `GET /api/health` = 200, deregistration 30 s), optional access-log bucket, optional CloudFront origin lock (listener rule + secret) |
| Data | RDS PostgreSQL 16 `<prefix>-pg` (gp3 20 GiB, autoscaling to 100 GiB, KMS, TLS forced, 7-day backups, deletion protection, Performance Insights 7 days), ElastiCache Redis 7.1 `<prefix>-redis` (TLS, AUTH, at-rest KMS, `maxmemory-policy=noeviction`, 5 daily snapshots) |
| Storage | S3 `<prefix>-files-<account>`: all public access blocked, BucketOwnerEnforced, SSE-KMS (foundation key, bucket key on), versioning, abort incomplete multipart uploads after 7 days, noncurrent versions expire after 30 days, deny non-TLS, CORS for GET/PUT/POST/HEAD from `https://<DomainName>` exposing `ETag` |
| Secrets | 12 Secrets Manager secrets under `<prefix>/…` (13 in CloudFront mode), all encrypted with the foundation key |
| IAM | execution role `<prefix>-exec` (ECR pull from one repo, write to one log group, read exactly the 12 secrets, `kms:Decrypt` via Secrets Manager only); task role `<prefix>-task` (documents bucket only, plus the KMS data-key calls S3 needs for that bucket) |
| Network | security groups for ALB, tasks, DB, Redis (DB/Redis have no egress; tasks egress only 443, the SMTP port, 5432 to DB, 6379 to Redis) |
| Registry | ECR `cyntrolx-docs` (immutable tags, scan on push, KMS, keep 30 images) |
| Alarms | web down, app 5xx, ALB 5xx, web memory, DB CPU, DB free storage, Redis memory → `cyntrolx-sec-alert-topic` (ALARM and OK) |

**Retained on stack delete:** the RDS instance (final snapshot), the documents bucket, the ECR
repository, the access-log bucket, and the secrets `<prefix>/db-master` and
`<prefix>/document-password-key` (the restored DB still needs both). The ALB and the DB have
deletion protection on, as in 04-compute/02-data; turn it off before deleting the stack.

### Design choices worth knowing

* **Root filesystem: writable by default.** Next.js writes `.next/cache` at runtime, so
  `ReadOnlyRootFilesystem=false` is the default. Setting it to `true` makes the root read-only and
  mounts empty task volumes at `/tmp` and `/app/.next/cache`. On Fargate an empty task volume is
  root-owned with mode 0755 unless the image declares that path as a `VOLUME`; then ECS copies the
  image's directory (owner, mode, contents) into it. So before turning it on, the Dockerfile needs
  `RUN mkdir -p /app/.next/cache && chown <runtime-user> /app/.next/cache` and
  `VOLUME ["/tmp", "/app/.next/cache"]` (WORKDIR `/app`). Try it on a copy of the stack first.
* **All Linux capabilities are dropped** and an init process is enabled (signal forwarding). The
  image must run as a non-root `USER` and must not switch users at start (no `gosu`/`su-exec`).
* **No container health check.** The ALB health check is authoritative (curl may not be in the
  image). `/api/health` runs `SELECT 1`, so a database outage marks every task unhealthy.
* **Migrations are a separate one-shot task**, and the migrate task gets only the DB and Redis
  settings. `MigrateImageUri` lets migrations run on the new image before the web service moves
  (see "Release").
* **DB password:** a generated Secrets Manager secret plus `SecretTargetAttachment`, not RDS
  `ManageMasterUserPassword` as in 02-data. The RDS-managed secret rotates itself on a schedule,
  but ECS injects secrets only at task start, so running tasks would hold a stale password.
* **Redis TLS from day one.** Turning ElastiCache transit encryption on or off later renames the
  primary endpoint and needs two online steps (the trap noted for 02-data/09-dns).
* **KMS:** RDS, Redis, S3, ECR and the secrets use the foundation key (`cyntrolx-kms-arn`), as the
  data buckets in 01-foundation do.
* **Imports, not VPC parameters:** like the other stacks, the template imports
  `<FoundationExportPrefix>-vpc`, `-public-subnets`, `-private-subnets` and `-kms-arn`.

## Image contract (for whoever owns the Dockerfile)

* Entrypoint commands: `web` (default) starts the server on `PORT`/`HOSTNAME`; `migrate` runs
  `prisma migrate deploy` and exits 0 on success.
* The entrypoint builds the connection strings from the parts the stack provides:
  `POSTGRES_PRISMA_URL` / `POSTGRES_PRISMA_URL_NON_POOLING` from `DB_HOST`, `DB_PORT`, `DB_NAME`,
  `DB_USER`, `DB_PASSWORD`, **with `sslmode=require`** (the parameter group sets
  `rds.force_ssl=1`). It builds `REDIS_URL=rediss://:<REDIS_AUTH_TOKEN>@<REDIS_HOST>:<REDIS_PORT>`
  when `REDIS_TLS=true`. All generated secrets are alphanumeric, so they need no URL escaping.
* **Build-time values.** Only `NEXT_PUBLIC_*` variables (`NEXT_PUBLIC_BASE_URL`,
  `NEXT_PUBLIC_SOURCE_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`) are inlined into the browser bundle,
  so they are Docker build arguments. The Content-Security-Policy, including the storage origin
  `https://<bucket>.s3.<region>.amazonaws.com` for presigned URLs, is computed per request from
  the runtime `STORAGE_S3_*` variables (middleware), so one image works with any bucket.
* The app is AGPL-3.0: keep `NEXT_PUBLIC_SOURCE_URL` pointing at the source of the deployed build.

## Parameters

Required (no default): `DomainName`, `CertificateArn`, `ImageUri`, `OidcIssuer`, `OidcClientId`,
`OidcClientSecret`, `SmtpFrom`, `SmtpUsername`, `SmtpPassword`. NoEcho parameters are marked.

| Parameter | Default | Purpose |
|---|---|---|
| `NamePrefix` | `cyntrolx-docs` | Prefix for names (cluster, service, roles, secrets, buckets, alarms). Use another value for a second copy |
| `FoundationExportPrefix` | `cyntrolx` | Foundation exports to import (`-vpc`, `-public-subnets`, `-private-subnets`, `-kms-arn`) |
| `DomainName` | – | Public hostname. Sets `NEXTAUTH_URL`, `NEXT_PUBLIC_BASE_URL` and the S3 CORS origin. **Not `docs.cyntrolx.com`**: that name serves the documentation portal on the platform server |
| `CertificateArn` | – | ACM certificate in eu-central-1 for the ALB (covers `DomainName`, or the origin hostname in CloudFront mode) |
| `ImageUri` | – | Web image (and migrate image when `MigrateImageUri` is empty) |
| `MigrateImageUri` | `''` | Image for the migrate task only (release flow) |
| `CreateEcrRepository` / `EcrRepositoryName` | `true` / `cyntrolx-docs` | Create the repository here; the execution role may pull only from it |
| `ExistingClusterName` | `''` | Empty creates cluster `<prefix>`; e.g. `cyntrolx` puts the service in the shared cluster |
| `WebDesiredCount` | `2` | Web tasks. Use `0` for the very first create |
| `WebCpu` / `WebMemory` | `1024` / `2048` | Fargate size per web task (1 vCPU / 2 GB) |
| `CpuArchitecture` | `X86_64` | `ARM64` if the image is built for linux/arm64 (about 20% cheaper) |
| `ReadOnlyRootFilesystem` | `false` | See "Design choices" |
| `JobsConcurrency` | `4` | `JOBS_CONCURRENCY` (BullMQ worker inside the web process, `RUN_WORKER=true`) |
| `AlbAccess` | `public` | `public`: 80/443 from 0.0.0.0/0 and ::/0. `cloudfront`: 443 only from the CloudFront prefix list, plus a secret header (house origin lock); `TRUSTED_PROXY_HOPS` becomes 2 |
| `CloudFrontOriginPrefixList` | `pl-a3a144ca` | CloudFront origin-facing prefix list (eu-central-1) |
| `OriginVerifyHeaderName` | `X-Cyntrolx-Origin` | Header CloudFront sends with the generated `<prefix>/origin-verify` secret |
| `EnableAlbAccessLogs` | `false` | ALB access logs to `<prefix>-alb-logs-<account>` (SSE-S3, 90 days) |
| `DbInstanceClass` | `db.t4g.small` | RDS instance class |
| `DbEngineVersion` | `16` | Major only: RDS picks the current 16.x minor (minor upgrades stay automatic) |
| `DbAllocatedStorage` / `DbMaxAllocatedStorage` | `20` / `100` | gp3 GiB / autoscaling ceiling |
| `DbMultiAZ` | `false` | Multi-AZ standby |
| `DbBackupRetentionDays` | `7` | Automated backups |
| `DbPerformanceInsights` | `true` | 7-day retention (free tier), foundation key |
| `DbName` / `DbUser` | `cyntrolx_docs` / `cxdocs` | `DB_NAME` / `DB_USER` (master user; password generated) |
| `RedisNodeType` | `cache.t4g.micro` | ElastiCache node type |
| `RedisEngineVersion` | `7.1` | Redis OSS version (house convention) |
| `RedisNumNodes` | `1` | `2`/`3` adds replicas with Multi-AZ failover |
| `OidcIssuer` | – | `OIDC_ISSUER` (https, exactly the `iss` value) |
| `OidcClientId` | – | `OIDC_CLIENT_ID` |
| `OidcClientSecret` | – | Stored as `<prefix>/oidc-client-secret` → `OIDC_CLIENT_SECRET` |
| `OidcProviderName` | `single sign-on` | Sign-in button label |
| `OidcTenantClaim` / `OidcTenantNameClaim` | `tenant` / `tenant_name` | Tenant claims |
| `OidcRequireTenant` | `true` | Refuse sign-in without a tenant claim |
| `OidcRoleClaim` / `OidcAdminValues` | `''` | Optional role claim and comma-separated admin values (omitted from the environment when empty) |
| `SmtpHost` / `SmtpPort` | `email-smtp.eu-central-1.amazonaws.com` / `587` | SES SMTP endpoint; the task SG allows egress on exactly this port |
| `SmtpFrom` / `SmtpFromName` | – / `CyntrolX Docs` | Sender (a verified SES identity) |
| `SmtpUsername` / `SmtpPassword` | – | SES SMTP credentials → `SMTP_USER` / `SMTP_PASSWORD` |
| `TrustProxyGeoHeaders` | `false` | See "CloudFront mode" |
| `SourceUrl` | `https://github.com/0NYXsys/cyntrolx-docs-source` | `NEXT_PUBLIC_SOURCE_URL` (AGPL source offer) |
| `SupportEmail` | `''` | `NEXT_PUBLIC_SUPPORT_EMAIL` (omitted when empty) |
| `AlarmTopicExportName` | `cyntrolx-sec-alert-topic` | SNS topic export for the alarms; empty = no alarms |

Container environment set by the stack: `NODE_ENV`, `PORT`, `HOSTNAME`, `NEXTAUTH_URL`,
`NEXT_PUBLIC_BASE_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `REDIS_HOST`, `REDIS_PORT`,
`REDIS_TLS`, `STORAGE_S3_BUCKET`, `STORAGE_S3_REGION`, `OIDC_*`, `SMTP_HOST`, `SMTP_PORT`,
`SMTP_FROM`, `SMTP_FROM_NAME`, `TRUSTED_PROXY_HOPS`, `TRUST_PROXY_GEO_HEADERS`,
`NEXT_PUBLIC_SOURCE_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `JOBS_CONCURRENCY`, `RUN_WORKER`.
Secrets (injected at task start, never plain env): `DB_PASSWORD`, `REDIS_AUTH_TOKEN`,
`NEXTAUTH_SECRET`, `INTERNAL_API_KEY`, `REVALIDATE_TOKEN`, `NEXT_PRIVATE_DOCUMENT_PASSWORD_KEY`,
`NEXT_PRIVATE_VERIFICATION_SECRET`, `NEXT_PRIVATE_UNSUBSCRIBE_JWT_SECRET`, `CRON_SECRET`,
`OIDC_CLIENT_SECRET`, `SMTP_USER`, `SMTP_PASSWORD`.

## 0. Shell setup

`~/.zshrc` exports `AWS_PROFILE=bamboo` (another organisation). Always set the profile first:

```sh
export AWS_PROFILE=cyntrolx AWS_REGION=eu-central-1
STACK=cyntrolx-docs
ACCT=$(aws sts get-caller-identity --query Account --output text)
REPO=$ACCT.dkr.ecr.eu-central-1.amazonaws.com/cyntrolx-docs
DOMAIN=<public hostname>          # not docs.cyntrolx.com (taken by the docs portal)
cd ~/Projects/CyntrolX/cyntrolx-docs

# Helper: stack output by key
out() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }

# Helper: parameter list for an UPDATE. Every existing parameter keeps its value (NoEcho ones too)
# unless given as Key=Value. An update that omits a parameter would reset it to the default.
cx_params() {
  aws cloudformation describe-stacks --stack-name "$STACK" --query 'Stacks[0].Parameters[].ParameterKey' --output json |
  jq --args '($ARGS.positional | map(split("=") | {(.[0]): (.[1:] | join("="))}) | add // {}) as $o
    | map(if $o[.] != null then {ParameterKey: ., ParameterValue: $o[.]} else {ParameterKey: ., UsePreviousValue: true} end)' "$@"
}

# Helper: review, then execute a change set (owner)
review() {
  aws cloudformation wait change-set-create-complete --stack-name "$STACK" --change-set-name "$1"
  aws cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$1" \
    --query 'Changes[].ResourceChange.{Action:Action,Resource:LogicalResourceId,Type:ResourceType,Replacement:Replacement}' --output table
}
```

Before executing anything, check that `Database`, `Redis`, `DocumentsBucket`, `Alb`, the security
groups and the secrets show `Replacement: False`. Task definitions always show
`Replacement: True` when their image or environment changes; that only registers a new revision.

## 1. Build and push the image

Linux/amd64 matches the default `CpuArchitecture=X86_64`. This Mac builds arm64 natively, so
pass `--platform`. Tags are immutable, so use a new tag for every build.

```sh
TAG=$(date -u +%Y%m%d-%H%M)-$(git rev-parse --short HEAD)
aws ecr get-login-password | docker login --username AWS --password-stdin "$ACCT.dkr.ecr.eu-central-1.amazonaws.com"

docker build --platform linux/amd64 \
  --build-arg NEXT_PUBLIC_BASE_URL="https://$DOMAIN" \
  --build-arg NEXT_PUBLIC_SOURCE_URL="https://github.com/0NYXsys/cyntrolx-docs-source" \
  --build-arg NEXT_PUBLIC_SUPPORT_EMAIL="" \
  --build-arg STORAGE_S3_BUCKET="cyntrolx-docs-files-$ACCT" \
  --build-arg STORAGE_S3_REGION="eu-central-1" \
  -t "$REPO:$TAG" .
docker push "$REPO:$TAG"
```

(The `NEXT_PUBLIC_*` and `STORAGE_S3_*` build args only take effect if the Dockerfile declares
them; see "Image contract".) For ARM64, build with `--platform linux/arm64` and set
`CpuArchitecture=ARM64`.

## 2. First deployment

The ECR repository is part of the stack, so the first create runs with `WebDesiredCount=0`.
Then push the image, migrate, and scale up. That way the web tasks never start against an
empty schema.

**Prerequisites:** ACM certificate for `$DOMAIN` in eu-central-1, a verified SES identity for
`SmtpFrom` plus SES SMTP credentials, and the OIDC client (section 6). The ECR repository
`cyntrolx-docs` and secrets named `cyntrolx-docs/*` must not already exist.

```sh
# Secrets are typed, not echoed, and reach the CLI through stdin (not argv or shell history).
read -rs "OIDC_CLIENT_SECRET?OIDC client secret: " && echo && export OIDC_CLIENT_SECRET
read -rs "SMTP_USERNAME?SES SMTP username: "      && echo && export SMTP_USERNAME
read -rs "SMTP_PASSWORD?SES SMTP password: "      && echo && export SMTP_PASSWORD

jq -n --arg domain "$DOMAIN" --arg image "$REPO:<first tag>" '[
  {ParameterKey:"DomainName",       ParameterValue:$domain},
  {ParameterKey:"CertificateArn",   ParameterValue:"arn:aws:acm:eu-central-1:<acct>:certificate/<id>"},
  {ParameterKey:"ImageUri",         ParameterValue:$image},
  {ParameterKey:"WebDesiredCount",  ParameterValue:"0"},
  {ParameterKey:"OidcIssuer",       ParameterValue:"https://<issuer>"},
  {ParameterKey:"OidcClientId",     ParameterValue:"<client id>"},
  {ParameterKey:"SmtpFrom",         ParameterValue:"<sender>@cyntrolx.com"},
  {ParameterKey:"OidcClientSecret", ParameterValue:env.OIDC_CLIENT_SECRET},
  {ParameterKey:"SmtpUsername",     ParameterValue:env.SMTP_USERNAME},
  {ParameterKey:"SmtpPassword",     ParameterValue:env.SMTP_PASSWORD}
]' | aws cloudformation create-change-set --stack-name "$STACK" --change-set-name create-1 \
  --change-set-type CREATE --template-body file://deploy/aws/cyntrolx-docs.yaml \
  --parameters file:///dev/stdin --capabilities CAPABILITY_NAMED_IAM \
  --tags Key=Project,Value=cyntrolx Key=App,Value=cyntrolx-docs
unset OIDC_CLIENT_SECRET SMTP_USERNAME SMTP_PASSWORD

review create-1
# Owner: --disable-rollback because the DB has deletion protection; a rolled-back create would
# end in ROLLBACK_FAILED. On failure, fix the cause and update, or clean up by hand.
aws cloudformation execute-change-set --stack-name "$STACK" --change-set-name create-1 --disable-rollback
aws cloudformation wait stack-create-complete --stack-name "$STACK"     # RDS + Redis: ~15-20 min
```

The `--tags` stack tags propagate to every taggable resource. The template itself tags
`Project=cyntrolx` per resource, like the other stacks.

Then: push the image with the tag used above (section 1). Run the migration (section 4). Scale
up with `cx_params WebDesiredCount=2` (section 3 shows the pattern). Then point DNS at the ALB
(section 5). Until the scale-up, alarm `<prefix>-web-down` is in ALARM (no healthy targets);
that is expected.

The template is about 50 KB, under the 51,200-byte `--template-body` limit. If it grows past
that, upload it to `s3://cyntrolx-cfn-<acct>/` and use `--template-url`, as the platform stacks do.

## 3. Release (migrate first, then web)

```sh
NEW="$REPO:$TAG"   # pushed in section 1

# a) Point only the migrate task at the new image (expected change: MigrateTaskDef only).
cx_params MigrateImageUri="$NEW" | aws cloudformation create-change-set --stack-name "$STACK" \
  --change-set-name "rel-$TAG-a" --use-previous-template --parameters file:///dev/stdin \
  --capabilities CAPABILITY_NAMED_IAM
review "rel-$TAG-a"
aws cloudformation execute-change-set --stack-name "$STACK" --change-set-name "rel-$TAG-a"   # owner
aws cloudformation wait stack-update-complete --stack-name "$STACK"

# b) Run the migration (section 4) and confirm exit code 0.

# c) Move the web service (and clear the override). Rolling deploy, 100% minimum healthy,
#    circuit breaker rolls back if the new tasks never become healthy.
cx_params ImageUri="$NEW" MigrateImageUri= | aws cloudformation create-change-set --stack-name "$STACK" \
  --change-set-name "rel-$TAG-b" --use-previous-template --parameters file:///dev/stdin \
  --capabilities CAPABILITY_NAMED_IAM
review "rel-$TAG-b"
aws cloudformation execute-change-set --stack-name "$STACK" --change-set-name "rel-$TAG-b"   # owner
aws cloudformation wait stack-update-complete --stack-name "$STACK"
```

For a template change rather than an image change, replace `--use-previous-template` with
`--template-body file://deploy/aws/cyntrolx-docs.yaml`.

Migrations must stay backward compatible with the image that is still serving: expand first,
contract in a later release.

## 4. Run migrations

Output `MigrateRunTaskCommand` contains the complete `aws ecs run-task` command. The same
command, spelled out:

```sh
CLUSTER=$(out ClusterName); TD=$(out MigrateTaskDefinitionArn); SG=$(out TaskSecurityGroupId)
SUBNETS=$(aws cloudformation list-exports --query "Exports[?Name=='cyntrolx-private-subnets'].Value" --output text)

TASK=$(aws ecs run-task --cluster "$CLUSTER" --launch-type FARGATE --task-definition "$TD" \
  --started-by migrate \
  --network-configuration "awsvpcConfiguration={subnets=[$SUBNETS],securityGroups=[$SG],assignPublicIp=DISABLED}" \
  --query 'tasks[0].taskArn' --output text)
aws ecs wait tasks-stopped --cluster "$CLUSTER" --tasks "$TASK"
aws ecs describe-tasks --cluster "$CLUSTER" --tasks "$TASK" \
  --query 'tasks[0].{exitCode:containers[0].exitCode,stopped:stoppedReason,container:containers[0].reason}'
aws logs tail "$(out LogGroupName)" --log-stream-name-prefix "migrate/migrate/${TASK##*/}"
```

Anything other than `exitCode: 0` stops the release; do not run step 3c. Re-running
`migrate` is safe, because `prisma migrate deploy` applies only pending migrations.

## 5. DNS

* **Public mode (default), Cloudflare DNS:** `CNAME $DOMAIN → <AlbDnsName>` (output), **DNS only
  (grey cloud)**. Proxying through Cloudflare adds a second `X-Forwarded-For` hop, which would
  require `TRUSTED_PROXY_HOPS=2`. It would also put Cloudflare's 100 MB upload cap and bot
  challenges in front of the app. (Uploads go straight to S3, but the API calls would not.)
* **Route 53 instead:** an alias A record to `AlbDnsName` with hosted zone `AlbHostedZoneId`.
* **CloudFront mode:** `$DOMAIN → the CloudFront distribution`, and a separate origin hostname
  (for example `docs-origin.cyntrolx.com`) `CNAME → AlbDnsName`. `CertificateArn` must cover that
  origin hostname.

### CloudFront mode (`AlbAccess=cloudfront`)

This is the same lock as the API (04-compute + 06-edge). The ALB accepts 443 only from CloudFront's
origin-facing prefix list, and its default action is `403`. A listener rule forwards only requests
that carry `X-Cyntrolx-Origin` with the value of secret `<prefix>/origin-verify`. The distribution
lives in its own stack, in the style of 06-edge:

* origin: the origin hostname, `https-only`, TLSv1.2, custom header
  `X-Cyntrolx-Origin: {{resolve:secretsmanager:cyntrolx-docs/origin-verify}}`
* behaviour: all methods, `CachingDisabled`, `AllViewerExceptHostHeader`. Keep
  `NEXTAUTH_URL` on the public domain (the stack does this).
* WAF: attach the existing CloudFront WebACL (06-waf).
* viewer-request function: delete client-sent `x-cyntrolx-origin`, as `cyntrolx-api-client-ip`
  does in 06-edge. If `TrustProxyGeoHeaders=true`, also delete client-sent `x-geo-*`
  and `cf-*` headers. The app reads `x-geo-*` before `cloudfront-viewer-*`, so a viewer could
  otherwise forge their location. Add the `CloudFront-Viewer-Country/-City/...` headers through
  an origin request policy.

## 6. OIDC provider settings

| Setting | Value |
|---|---|
| Client type | Confidential (client secret), Authorization Code flow. The app sends PKCE (S256), `state` and `nonce` |
| Redirect URI | `https://<domain>/api/auth/callback/oidc` |
| Post-logout redirect URI | `https://<domain>/login` |
| Web origin | `https://<domain>` |
| Scopes | `openid profile email` |
| Claims **in the ID token** | `sub`, `email` (verified), `name` or `preferred_username`, and `tenant` (string, `^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$`). Optionally `tenant_name`, plus the role claim if `OidcRoleClaim` is used |
| Issuer | `OidcIssuer` must equal the `iss` claim. The app trims a trailing `/`, so an issuer that ends in `/` will not validate |

The app reads the tenant from the ID token claims (NextAuth `idToken: true`), not from userinfo.
In Keycloak that means a mapper (user attribute or group → `tenant`) with "Add to ID token"
switched on. With `OidcRequireTenant=true`, users without a valid `tenant` claim cannot sign in.
The tasks must reach `<issuer>/.well-known/openid-configuration` over 443 (through NAT).

## 7. Secrets: read and rotate without printing them

All secrets live under `<prefix>/` in Secrets Manager. Never `get-secret-value` to the terminal.

```sh
# What exists, when it changed (no values)
aws secretsmanager list-secrets --filters Key=name,Values=cyntrolx-docs/ \
  --query 'SecretList[].{Name:Name,Changed:LastChangedDate}' --output table
# Sanity check without revealing: length only
aws secretsmanager get-secret-value --secret-id cyntrolx-docs/nextauth-secret --query 'length(SecretString)'
```

**Generated app secrets** (`nextauth-secret`, `internal-api-key`, `revalidate-token`,
`verification-secret`, `unsubscribe-jwt-secret`, `cron-secret`, `redis-auth-token`¹):

```sh
aws secretsmanager get-random-password --password-length 48 --exclude-punctuation \
    --query RandomPassword --output text | tr -d '\n' |
  aws secretsmanager put-secret-value --secret-id cyntrolx-docs/nextauth-secret --secret-string file:///dev/stdin \
    --query VersionId
aws ecs update-service --cluster "$(out ClusterName)" --service "$(out ServiceName)" --force-new-deployment \
  --query 'service.deployments[0].rolloutState'
```

Effects: `nextauth-secret` signs everyone out. `verification-secret` and `unsubscribe-jwt-secret`
invalidate links that are already out. **Never rotate `document-password-key`**: it encrypts the
stored link passwords, and those become unreadable without the old key.

¹ Redis AUTH must change on the cluster first: `modify-replication-group --auth-token-update-strategy ROTATE`
(old and new tokens both valid), then update the secret and redeploy, then `SET`. Pass the
request with `--cli-input-json file:///dev/stdin` so the token never appears in argv.

**DB master password:**

```sh
NEWPW=$(aws secretsmanager get-random-password --password-length 32 --exclude-punctuation --query RandomPassword --output text)
aws secretsmanager get-secret-value --secret-id cyntrolx-docs/db-master --query SecretString --output text |
  NEWPW="$NEWPW" jq -c '.password = env.NEWPW' |
  aws secretsmanager put-secret-value --secret-id cyntrolx-docs/db-master --secret-string file:///dev/stdin --query VersionId
unset NEWPW
aws secretsmanager get-secret-value --secret-id cyntrolx-docs/db-master --query SecretString --output text |
  jq -c '{DBInstanceIdentifier: .dbInstanceIdentifier, MasterUserPassword: .password, ApplyImmediately: true}' |
  aws rds modify-db-instance --cli-input-json file:///dev/stdin --query DBInstance.DBInstanceStatus
aws ecs update-service --cluster "$(out ClusterName)" --service "$(out ServiceName)" --force-new-deployment \
  --query 'service.deployments[0].rolloutState'
```

Running tasks keep their open connections, but new ones fail until the redeploy finishes, so do
this in a quiet window.

**Operator secrets** (OIDC client secret, SES SMTP credentials) come from NoEcho parameters.
Rotate them with an update change set that passes the new value, entered with `read -rs` and
piped through `jq ... env.X` as in section 2. A `put-secret-value` on these is overwritten the
next time that parameter changes. Then force a new deployment.

## 8. Monthly cost estimate (eu-central-1)

**Rough on-demand list prices, from memory of the AWS price lists, not looked up for this
document.** Excludes tax, credits, Savings Plans and free-tier effects except where noted.
Check the AWS Pricing Calculator before budgeting. Defaults assumed: 2 × (1 vCPU, 2 GB) x86 tasks
around the clock, Single-AZ RDS, 1 Redis node, light traffic.

| Item | Basis | ≈ USD / month |
|---|---|---|
| Fargate web tasks | 2 × (1 vCPU × $0.0466/h + 2 GB × $0.0051/h) × 730 h | 83 |
| ALB | $0.027/h + ~0.5 LCU × $0.008/h | 22 |
| ALB public IPv4 | 2 addresses × $0.005/h | 7 |
| RDS PostgreSQL db.t4g.small Single-AZ | ~$0.037/h + 20 GB gp3 × ~$0.13 (backups ≤ DB size free, PI 7 days free) | 30 |
| ElastiCache cache.t4g.micro (Redis OSS) | ~$0.018/h, 1 node (1 snapshot free) | 13 |
| NAT gateway | Shared foundation NAT already paid (~$38 + IPv4). Here only data processing $0.052/GB: image pulls, S3 reads by tasks, OIDC, SES | 1–5 |
| S3 | $0.0245/GB-month (100 GB ≈ $2.5) + requests; presigned downloads are internet egress at ~$0.09/GB beyond the account's free 100 GB/month | 3–10 |
| CloudWatch | Logs ingestion ~$0.63/GB (3–5 GB), Container Insights, 7 alarms × $0.10 | 5–10 |
| Secrets Manager | 12 secrets × $0.40 (13 in CloudFront mode) | 5 |
| ECR + KMS requests | ≤ 30 images × ~0.5 GB × $0.10, bucket-key KMS calls | 1–2 |
| Migrate task, SES | minutes per release; $0.10 per 1,000 mails | < 1 |
| **Total (defaults)** | | **≈ 170–190** |

Variants:

| Variant | Effect |
|---|---|
| `DbMultiAZ=true` | +≈ 30 |
| `RedisNumNodes=2` | +≈ 13 |
| `CpuArchitecture=ARM64` | −≈ 17 |
| `WebDesiredCount=1` | −≈ 41 (no redundancy during deploys or AZ loss) |
| ElastiCache Valkey instead of Redis OSS | node price about 20% lower (not used: house runs Redis 7.1) |
| CloudFront mode | CloudFront's always-free 1 TB/month usually covers it. Rules on the existing WebACL ≈ +1–2 |
| Deployed into a VPC without the shared NAT gateway | +≈ 42 (NAT hours plus its IPv4 address) |

The main cost drivers are the two always-on Fargate tasks (about half the bill), then the ALB
plus its IPv4 addresses, then RDS.

## Operations notes

* Logs: `aws logs tail /ecs/cyntrolx-docs --follow --log-stream-name-prefix web/`.
* Deleting: retained resources (above) survive. A re-create with the same `NamePrefix`
  fails on the retained secrets and bucket names until they are removed or restored.
* Recommended in the foundation, not here: an S3 **gateway** VPC endpoint. It is free and moves
  S3 and ECR-layer traffic off the NAT gateway.
* The DB user is the master user. A separate least-privilege app role, created by a migration,
  is a possible hardening step.
