#!/usr/bin/env bash
# Fee audit at deploy: after the live check, ask the site for the fee check of last month and this month and print it
# as one annotation on the run: counts only, never an order reference (the run's log is public). It never fails the deploy: a mismatch is for staff to fix on Money (Fee check).
#   PUBLIC_HOST=zillions.ink TICK_SECRET=... bash scripts/deploy/fee-audit.sh
set -uo pipefail
if [ -z "${TICK_SECRET:-}" ] || [ -z "${PUBLIC_HOST:-}" ]; then echo "::notice title=Fee check::skipped (TICK_SECRET is not set for the workflow)"; exit 0; fi
body="$(curl -fsS -m 20 -H "Authorization: Bearer ${TICK_SECRET}" "https://${PUBLIC_HOST}/api/ops/fee-audit" 2>/dev/null)" \
  || { echo "::warning title=Fee check::the site did not answer"; exit 0; }
line="$(printf '%s' "$body" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write((String(JSON.parse(s).line??"").match(/\d{4}-\d{2}: \d+ orders checked, (?:every fee matches its rule|\d+ to check)/g)??[]).join("; "))}catch{process.stdout.write("")}})')"
case "$line" in
  *"to check"*) echo "::warning title=Fee check::${line}" ;;
  "") echo "::warning title=Fee check::no answer" ;;
  *) echo "::notice title=Fee check::${line}" ;;
esac
exit 0
