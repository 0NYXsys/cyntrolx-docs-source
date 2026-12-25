#!/bin/sh
# CyntrolX Docs container entrypoint.
#   web      start the server (default); the job worker runs in-process
#   migrate  apply database migrations and exit
#   *        run the given command
#
# Connection URLs can be passed whole (POSTGRES_PRISMA_URL, REDIS_URL) or as
# parts (DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD; REDIS_HOST,
# REDIS_PORT, REDIS_AUTH_TOKEN, REDIS_TLS). Parts let secrets be injected one
# value at a time; they are URL-encoded here and never printed.
set -eu

# Never phone home, whatever the task definition sets: no Next.js telemetry,
# no Prisma CLI update check (checkpoint.prisma.io) on `migrate`.
export NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1

urlencode() {
  node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"
}

if [ -z "${POSTGRES_PRISMA_URL:-}" ] && [ -n "${DB_HOST:-}" ]; then
  db_user=$(urlencode "${DB_USER:-postgres}")
  db_pass=$(urlencode "${DB_PASSWORD:-}")
  db_base="postgresql://${db_user}:${db_pass}@${DB_HOST}:${DB_PORT:-5432}/${DB_NAME:-cyntrolx_docs}?sslmode=${DB_SSLMODE:-require}"
  export POSTGRES_PRISMA_URL="${db_base}&connection_limit=${DB_CONNECTION_LIMIT:-10}"
  export POSTGRES_PRISMA_URL_NON_POOLING="${db_base}"
fi
if [ -z "${POSTGRES_PRISMA_URL_NON_POOLING:-}" ] && [ -n "${POSTGRES_PRISMA_URL:-}" ]; then
  export POSTGRES_PRISMA_URL_NON_POOLING="${POSTGRES_PRISMA_URL}"
fi

if [ -z "${REDIS_URL:-}" ] && [ -n "${REDIS_HOST:-}" ]; then
  scheme=redis
  [ "${REDIS_TLS:-false}" = "true" ] && scheme=rediss
  auth=""
  [ -n "${REDIS_AUTH_TOKEN:-}" ] && auth=":$(urlencode "${REDIS_AUTH_TOKEN}")@"
  export REDIS_URL="${scheme}://${auth}${REDIS_HOST}:${REDIS_PORT:-6379}"
fi

case "${1:-web}" in
  web)
    # The guard refuses HTTP upgrade requests (see docker/refuse-upgrades.cjs).
    exec node --require /usr/local/lib/cyntrolx-docs/refuse-upgrades.cjs server.js
    ;;
  migrate)
    exec node node_modules/prisma/build/index.js migrate deploy --schema prisma/schema
    ;;
  *)
    exec "$@"
    ;;
esac
