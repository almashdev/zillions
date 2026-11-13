#!/usr/bin/env bash
# The server's reports for Zillions, run every 5 minutes by zillions-ops.timer. The Almash platform makes the backups
# and the restore tests (almash backup); this script only looks at their results and tells the site, which alerts staff
# when a report is missing, old or failed (Admin > Server). It also checks the site itself and restarts the container
# after three failed health checks in a row (self-heal), and reports disk space.
#
# Environment (from /etc/almash/zillions.env): TICK_SECRET, ZILLIONS_PORT. Optional: ZILLIONS_BACKUP_DIR (where the
# nightly dumps of the zillions database land), ZILLIONS_RESTORE_RESULT (the JSON the restore test writes),
# ZILLIONS_CONTAINER (default zillions), ZILLIONS_STATE (default /var/lib/almash/zillions-ops).
set -uo pipefail
: "${TICK_SECRET:?}" "${ZILLIONS_PORT:?}"
BASE="http://127.0.0.1:${ZILLIONS_PORT}"
STATE="${ZILLIONS_STATE:-/var/lib/almash/zillions-ops}"; mkdir -p "$STATE"
BACKUP_DIR="${ZILLIONS_BACKUP_DIR:-/var/backups/almash/zillions}"
RESTORE_RESULT="${ZILLIONS_RESTORE_RESULT:-/var/backups/almash/restore-test/zillions.json}"
CONTAINER="${ZILLIONS_CONTAINER:-zillions}"

report() { # name ok detail-json
  curl -fsS -m 10 -X POST -H "Authorization: Bearer ${TICK_SECRET}" -H 'Content-Type: application/json' \
    -d "{\"name\":\"$1\",\"ok\":$2,\"detail\":$3}" "$BASE/api/ops/heartbeat" >/dev/null 2>&1 || true
}

# 1. the site: three failed health checks in a row restart the container, once per fault
if curl -fsS -m 8 "$BASE/api/health" >/dev/null 2>&1; then
  echo 0 > "$STATE/fails"; rm -f "$STATE/restarted"
else
  n=$(( $(cat "$STATE/fails" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$STATE/fails"
  if [ "$n" -ge 3 ] && [ ! -f "$STATE/restarted" ]; then
    docker restart "$CONTAINER" >/dev/null 2>&1 && touch "$STATE/restarted"
    logger -t zillions-ops "health failed $n times: restarted $CONTAINER"
    sleep 20
  fi
fi

# 2. the newest nightly dump: the age of the file is its report time, so an old dump is reported as old
if [ -d "$BACKUP_DIR" ]; then
  newest="$(find "$BACKUP_DIR" -maxdepth 2 -type f -size +1k -printf '%T@ %s %f\n' 2>/dev/null | sort -rn | head -1)"
  if [ -n "$newest" ]; then
    at="${newest%% *}"; rest="${newest#* }"; bytes="${rest%% *}"
    age_h=$(( ( $(date +%s) - ${at%.*} ) / 3600 ))
    [ "$age_h" -le 26 ] && report backup true "{\"age_hours\":$age_h,\"bytes\":$bytes}" || report backup false "{\"age_hours\":$age_h,\"error\":\"the newest backup is too old\"}"
  else
    report backup false '{"error":"no backup file found"}'
  fi
fi

# 3. the weekly restore test result written by the platform ({"ok": true|false, "at": "..."})
if [ -f "$RESTORE_RESULT" ] && command -v jq >/dev/null 2>&1; then
  ok="$(jq -r 'if .ok == true then "true" else "false" end' "$RESTORE_RESULT" 2>/dev/null || echo false)"
  age_d=$(( ( $(date +%s) - $(stat -c %Y "$RESTORE_RESULT") ) / 86400 ))
  [ "$age_d" -le 8 ] && report restore_test "$ok" "{\"age_days\":$age_d}" || report restore_test false "{\"age_days\":$age_d,\"error\":\"the last restore test is too old\"}"
fi

# 4. disk space of the data volume, and this script's own sign of life
used="$(df -P /var/lib 2>/dev/null | awk 'NR==2 { gsub("%", "", $5); print $5 }')"
[ -n "${used:-}" ] && report disk true "{\"used_pct\":$used}"
report watchdog true "{\"health_fails\":$(cat "$STATE/fails" 2>/dev/null || echo 0)}"
exit 0
