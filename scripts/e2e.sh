#!/usr/bin/env bash
# The browser tests of a release (Playwright at 375 and 1440 with axe, and the crawl as every role), against the
# production build and a fresh database. Run after scripts/check-all.sh has built the site.
#   ZIL_PGURL=postgresql://postgres@127.0.0.1:55402/postgres bash scripts/e2e.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
: "${ZIL_PGURL:?Set ZIL_PGURL to a superuser connection string}"
[ -f .next/standalone/server.js ] || { echo "build first: npx next build"; exit 2; }
HOSTPORT="$(echo "$ZIL_PGURL" | sed -E 's#^[a-z]+://([^@]*@)?([^/]+)/.*#\2#')"
PORT="${PORT:-3102}"; WORK="$(mktemp -d)"; SRV=''
trap 'kill $SRV 2>/dev/null || true; rm -rf "$WORK" || true' EXIT
# one run of the tests: its own database, port, copy of the build, files folder and control file
fresh_db() { ZIL_DB="$1" ZIL_RESET=1 bash scripts/migrate.sh >/dev/null; }
settings() { # database, port
  export ZIL_E2E_DB="$1" PORT="$2" DATABASE_URL="postgresql://zil_app:e2e-only@${HOSTPORT}/$1" LOCAL_FILES_DIR="$WORK/$1/files"
  export E2E_APP_DIR="$WORK/$1/app" E2E_CONTROL_FILE="$WORK/$1/control.json"
  mkdir -p "$LOCAL_FILES_DIR"; cp -a .next/standalone "$E2E_APP_DIR"
}
fresh_db zillions_e2e
"$(command -v psql)" -X -q "$ZIL_PGURL" -c "alter role zil_app password 'e2e-only'" >/dev/null
if [ $# -gt 0 ]; then # a chosen test or width: one run
  settings zillions_e2e "$PORT"
  npx playwright test "$@"
else # both widths side by side; each log is printed whole, and either failure fails the script
  fresh_db zillions_e2e_desktop
  (settings zillions_e2e_desktop $((PORT + 1)); exec npx playwright test --project desktop-1440 --output test-results/desktop-1440) > "$WORK/desktop.log" 2>&1 &
  DESKTOP=$!
  settings zillions_e2e "$PORT"
  BAD=0
  npx playwright test --project phone-375 --output test-results/phone-375 > "$WORK/phone.log" 2>&1 || BAD=1
  cat "$WORK/phone.log"
  wait $DESKTOP || BAD=1
  cat "$WORK/desktop.log"
  [ $BAD = 0 ] || exit 1
fi
# SEO pages never run off the side of the screen (kit seo-overflow, REQ-081): measured on the same build, must print 0 problems
node --experimental-strip-types --no-warnings scripts/e2e-server.mjs > /tmp/zillions-overflow-server.log 2>&1 &
SRV=$!
for _ in $(seq 1 60); do curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && break; sleep 1; done
export BASE_URL="http://127.0.0.1:$PORT"
npx almash-seo-overflow --scope ".vz" > "$WORK/overflow.log" 2>&1 &
OVERFLOW=$!
# No page scrolls sideways (kit page-width, REQ-089), beside the one above: must print 0 problems
BAD=0
node node_modules/@almash/kit/bin/page-width.mjs --max 40 || BAD=1
wait $OVERFLOW || BAD=1
cat "$WORK/overflow.log"
# Floating parts never overlap: game popup, chat, help (kit float-overlap, REQ-087), alone because it waits for the popups: must print 0 problems
node node_modules/@almash/kit/bin/float-overlap.mjs --wait 4 || BAD=1
exit $BAD
