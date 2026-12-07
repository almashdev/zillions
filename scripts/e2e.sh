#!/usr/bin/env bash
# The browser tests of a release (Playwright at 375 and 1440 with axe, and the crawl as every role), against the
# production build and a fresh database. Run after scripts/check-all.sh has built the site.
#   ZIL_PGURL=postgresql://postgres@127.0.0.1:55402/postgres bash scripts/e2e.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
: "${ZIL_PGURL:?Set ZIL_PGURL to a superuser connection string}"
[ -f .next/standalone/server.js ] || { echo "build first: npx next build"; exit 2; }
ZIL_DB=zillions_e2e ZIL_RESET=1 bash scripts/migrate.sh >/dev/null
"$(command -v psql)" -X -q "$ZIL_PGURL" -c "alter role zil_app password 'e2e-only'" >/dev/null
HOSTPORT="$(echo "$ZIL_PGURL" | sed -E 's#^[a-z]+://([^@]*@)?([^/]+)/.*#\2#')"
export LOCAL_FILES_DIR="$(mktemp -d)" DATABASE_URL="postgresql://zil_app:e2e-only@${HOSTPORT}/zillions_e2e" PORT="${PORT:-3102}"
npx playwright test "$@"
# SEO pages never run off the side of the screen (kit seo-overflow, REQ-081): measured on the same build, must print 0 problems
node --experimental-strip-types --no-warnings scripts/e2e-server.mjs > /tmp/zillions-overflow-server.log 2>&1 &
SRV=$!; trap 'kill $SRV 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && break; sleep 1; done
BASE_URL="http://127.0.0.1:$PORT" npx almash-seo-overflow --scope ".vz"
# Floating parts never overlap: game popup, chat, help (kit float-overlap, REQ-087): must print 0 problems
BASE_URL="http://127.0.0.1:$PORT" node node_modules/@almash/kit/bin/float-overlap.mjs --wait 4
# No page scrolls sideways (kit page-width, REQ-089): must print 0 problems
BASE_URL="http://127.0.0.1:$PORT" node node_modules/@almash/kit/bin/page-width.mjs --max 40
