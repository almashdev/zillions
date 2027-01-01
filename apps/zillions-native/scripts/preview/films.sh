#!/usr/bin/env bash
# The films of real jobs, from an empty database: fills it, starts the site as it is today (e-Transfer, no cards), signs the made-up people in and plays
# films.steps.mjs. On a Mac with --ios <udid> it films the app; without it, it plays the same steps on the web preview in .walk/web.
#   ZIL_PGURL=... PORT=3102 LOCAL_FILES_DIR=/tmp/files bash apps/zillions-native/scripts/preview/films.sh <out> [--ios <udid>] [--only name,name]
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../../.."
W="$PWD/.walk"; P=apps/zillions-native/scripts/preview; OUT="$1"; shift; mkdir -p "$W/web" "$LOCAL_FILES_DIR"
HOSTPORT="$(echo "$ZIL_PGURL" | sed -E 's#^[a-z]+://([^@]*@)?([^/]+)/.*#\2#')"; SITE="http://127.0.0.1:$PORT"; export FILM_PGURL="${ZIL_PGURL%/*}/zillions_walk"
bash $P/fill.sh
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
PAYMENTS_FAKE=0 DATABASE_URL="postgresql://zil_app:walk-only@$HOSTPORT/zillions_walk" node --experimental-strip-types --no-warnings scripts/e2e-server.mjs > "$W/site.log" 2>&1 &
for _ in $(seq 1 60); do curl -fsS "$SITE/api/health" >/dev/null 2>&1 && break; sleep 1; done
node --experimental-strip-types --no-warnings $P/people.mjs --db "$FILM_PGURL" --site "$SITE" --out "$W/screens.json"
node $P/server.mjs --site "$SITE" --web "$W/web" > "$W/server.log" 2>&1 &
sleep 2
node $P/films.mjs --screens "$W/screens.json" --out "$OUT" "$@"
