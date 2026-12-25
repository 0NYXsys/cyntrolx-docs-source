# syntax=docker/dockerfile:1.7
# CyntrolX Docs - production image.
#
#   docker build \
#     --build-arg NEXT_PUBLIC_BASE_URL=https://docs.example.com \
#     --build-arg NEXT_PUBLIC_SOURCE_URL=https://git.example.com/cyntrolx-docs \
#     -t cyntrolx-docs:latest .
#
# NEXT_PUBLIC_* values are compiled into the browser bundle, so they are build
# arguments. Everything else is read at runtime (see docs/ENVIRONMENT.md).
# Pin the base image by digest in your registry mirror for reproducible builds.
# Debian 13 (trixie): bookworm has no fixed packages for the pam, util-linux
# and zlib findings that trixie and trixie-security fix. apt-get upgrade picks
# up security updates published after the base image was built.
ARG NODE_IMAGE=node:24-trixie-slim

FROM ${NODE_IMAGE} AS base
# No Next.js telemetry and no Prisma CLI update check (checkpoint.prisma.io)
# in any stage, including `docker run IMAGE migrate`.
ENV NEXT_TELEMETRY_DISABLED=1 \
    CHECKPOINT_DISABLE=1
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# ---- dependencies ---------------------------------------------------------
FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
# Install scripts are not needed: the Prisma client and engines are generated
# explicitly in the build stage.
RUN npm ci --ignore-scripts --no-audit --no-fund

# ---- build ----------------------------------------------------------------
FROM base AS build
ARG NEXT_PUBLIC_BASE_URL=http://localhost:3000
ARG NEXT_PUBLIC_SOURCE_URL=https://github.com/0NYXsys/cyntrolx-docs-source
ARG NEXT_PUBLIC_SUPPORT_EMAIL=
ENV NEXT_PUBLIC_BASE_URL=${NEXT_PUBLIC_BASE_URL} \
    NEXT_PUBLIC_SOURCE_URL=${NEXT_PUBLIC_SOURCE_URL} \
    NEXT_PUBLIC_SUPPORT_EMAIL=${NEXT_PUBLIC_SUPPORT_EMAIL} \
    NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate \
 && npx prisma version \
 && npx next build \
 && rm -rf .next/cache

# ---- runtime --------------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN groupadd --system --gid 1001 app \
 && useradd --system --uid 1001 --gid app --home-dir /app --no-create-home app
# The server and the entrypoint only run node. The package managers of the base
# image (and the libraries bundled in npm, e.g. undici and brace-expansion) are
# not needed at runtime.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
      /opt/yarn-v* /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app

# Next.js standalone server with only the traced dependencies.
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
# Schema, migrations and the Prisma CLI for `migrate`.
COPY --from=build --chown=app:app /app/prisma ./prisma
COPY --from=build --chown=app:app /app/node_modules/prisma ./node_modules/prisma
COPY --from=build --chown=app:app /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=build --chown=app:app /app/node_modules/.prisma ./node_modules/.prisma
# Licence and modification notices travel with the binary distribution.
COPY --from=build --chown=app:app /app/LICENSE /app/NOTICE /app/CHANGES.md ./
COPY --chown=app:app docker/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
# Loaded by the entrypoint; root-owned so the app user cannot change it.
COPY docker/refuse-upgrades.cjs /usr/local/lib/cyntrolx-docs/refuse-upgrades.cjs

USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["web"]
