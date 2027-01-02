#!/usr/bin/env bash
# The one combined check of a release, the same steps as the CI `check` job, run locally:
# text, lint, types, migration names and schema marker, unit tests, database tests on a fresh database, production
# build, then the node smoke (contract test, sign-in through the fake hub, checkout with the test adapter, SEO audit).
#   ZIL_PGURL=postgresql://postgres@127.0.0.1:55402/postgres bash scripts/check-all.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
: "${ZIL_PGURL:?Set ZIL_PGURL to a superuser connection string}"
PORT="${PORT:-3102}"
step() { echo; echo "=== $1"; }
step "text";        bash scripts/check-text.sh
step "check-in wording"; node node_modules/@almash/kit/bin/check-checkin-wording.mjs
step "learn";       npm run -s learn:check
step "agents";      node node_modules/@almash/kit/bin/agents-sql.mjs --check
step "old features"; npm run -s check:old-features
step "lint";        npm run -s lint
step "types";       npm run -s typecheck
step "unit";        npm run -s test:unit
step "emails";      npm run -s emails:preview -- "$(mktemp -d)"
step "store app";   node apps/zillions/scripts/check-app.mjs
step "native app";  npm run -s test:native
step "native style"; node node_modules/@almash/kit/bin/native-style-check.mjs
step "native parity"; node node_modules/@almash/kit/bin/native-parity-check.mjs zillions
step "notification map"; npx almash-notification-map
step "imports";     node scripts/import-shopify.mjs --file tests/fixtures/shopify-export.json | grep -E "to import|left out" && node scripts/import-blog.mjs --file tests/fixtures/blog-feed.json | grep -E "to import"
step "database";    bash scripts/test-db.sh
step "db types";    node scripts/db-types.mjs --check
step "build";       npm run -s build
step "smoke";       ZIL_DB=zillions_smoke ZIL_RESET=1 bash scripts/migrate.sh >/dev/null
                    "$(command -v psql)" -X -q "$ZIL_PGURL" -c "alter role zil_app password 'smoke-only'" >/dev/null
                    HOSTPORT="$(echo "$ZIL_PGURL" | sed -E 's#^[a-z]+://([^@]*@)?([^/]+)/.*#\2#')"
                    LOCAL_FILES_DIR="$(mktemp -d)" DATABASE_URL="postgresql://zil_app:smoke-only@${HOSTPORT}/zillions_smoke" PORT="$PORT" node --experimental-strip-types --no-warnings scripts/smoke.mjs | grep -E "^FAIL|^     |passed,"
step "audit";       npm audit --omit=dev --audit-level=high
echo; echo "ALL CHECKS PASSED"
