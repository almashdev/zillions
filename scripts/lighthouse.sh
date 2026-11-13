#!/usr/bin/env bash
# Lighthouse on the production build (speed budgets of CLAUDE.md: LCP under 2.5 s, no layout shift), run in CI after
# the browser tests against the same test server. Budgets are in .lighthouserc.json.
#   ZIL_PGURL=postgresql://postgres@127.0.0.1:55402/postgres bash scripts/lighthouse.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
: "${ZIL_PGURL:?Set ZIL_PGURL to a superuser connection string}"
HOSTPORT="$(echo "$ZIL_PGURL" | sed -E 's#^[a-z]+://([^@]*@)?([^/]+)/.*#\2#')"
ZIL_DB=zillions_e2e bash scripts/migrate.sh >/dev/null
"$(command -v psql)" -X -q "$ZIL_PGURL" -c "alter role zil_app password 'e2e-only'" >/dev/null
DATABASE_URL="postgresql://zil_app:e2e-only@${HOSTPORT}/zillions_e2e" PORT=3102 node --experimental-strip-types --no-warnings scripts/e2e-server.mjs &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -fsS -m 2 http://127.0.0.1:3102/api/health >/dev/null 2>&1 && break; sleep 1; done
npx --yes @lhci/cli@0.15 autorun --config=.lighthouserc.json
