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
LOCAL_FILES_DIR="$(mktemp -d)" DATABASE_URL="postgresql://zil_app:e2e-only@${HOSTPORT}/zillions_e2e" PORT="${PORT:-3102}" npx playwright test "$@"
