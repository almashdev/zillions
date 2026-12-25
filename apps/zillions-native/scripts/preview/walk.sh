#!/usr/bin/env bash
# One part of the walk through every page of the app's web preview (apps-sim.yml runs the parts side by side, each on its own machine).
#   ZIL_PGURL=... PORT=3102 bash apps/zillions-native/scripts/preview/walk.sh <part>      with the site built, the database filled and the preview in .walk/web
# Parts: kept (one look at every page; its answers are what the phones are shown), light-visitor, light-people, dark, large, fold, taps-visitor, taps-people, taps-staff.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../../.."
W="$PWD/.walk"; P=apps/zillions-native/scripts/preview; S="$W/screens.json"; PART="$1"
HOSTPORT="$(echo "$ZIL_PGURL" | sed -E 's#^[a-z]+://([^@]*@)?([^/]+)/.*#\2#')"; SITE="http://127.0.0.1:$PORT"
DATABASE_URL="postgresql://zil_app:walk-only@$HOSTPORT/zillions_walk" nohup node --experimental-strip-types --no-warnings scripts/e2e-server.mjs > "$W/site.log" 2>&1 &
for _ in $(seq 1 60); do curl -fsS "$SITE/api/health" >/dev/null 2>&1 && break; sleep 1; done
node --experimental-strip-types --no-warnings $P/people.mjs --db "${ZIL_PGURL%/*}/zillions_walk" --site "$SITE" --out "$S"
nohup node $P/server.mjs --site "$SITE" --web "$W/web" --record "$W/kept" > "$W/server.log" 2>&1 &
sleep 2
look() { node $P/look.mjs --screens "$S" --out "$W/look/$PART" "$@"; }
taps() { node $P/taps.mjs --screens "$S" --out "$W/look/$PART" "$@"; }   # really presses every control
STAFF=admin,sales,support,production,finance
case "$PART" in
  kept) look --size phone ;;
  light-visitor) look --who visitor,customer,shop,investor ;;
  light-people) look --who $STAFF ;;
  dark) look --dark --size closed,open --who visitor,customer,shop,investor,admin ;;
  large) look --grow 1.5 --size closed,open,phone ;;
  fold) node $P/fold.mjs --screens "$S" --out "$W/look/$PART" ;;
  taps-visitor) taps --who visitor --size closed ;;
  taps-people) taps --who customer,shop,investor,admin ;;
  taps-staff) taps --who sales,support,production,finance ;;
  *) echo "no such part: $PART"; exit 2 ;;
esac
