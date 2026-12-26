#!/usr/bin/env bash
# Fill a throwaway database for the test walk: the release's own smoke and database tests leave made-up orders, print shop
# jobs, quotes, investors and staff behind. Needs ZIL_PGURL (a superuser of a throwaway Postgres in UTF8) and a built site.
#   ZIL_PGURL=... PORT=3102 LOCAL_FILES_DIR=/tmp/files bash apps/zillions-native/scripts/preview/fill.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../../.."
: "${ZIL_PGURL:?}"; DB="${ZIL_DB:-zillions_walk}"; U="${ZIL_PGURL%/*}/$DB"
HOSTPORT="$(echo "$ZIL_PGURL" | sed -E 's#^[a-z]+://([^@]*@)?([^/]+)/.*#\2#')"
ZIL_DB="$DB" ZIL_RESET=1 bash scripts/migrate.sh >/dev/null 2>&1
psql -X -q "$ZIL_PGURL" -c "alter role zil_app password 'walk-only'"
DATABASE_URL="postgresql://zil_app:walk-only@${HOSTPORT}/$DB" SMOKE_SPARSE=0 node --experimental-strip-types --no-warnings scripts/smoke.mjs | grep -E "^FAIL|passed,"
psql -X -q "$U" -f node_modules/@almash/kit/src/sql/test-helpers.sql >/dev/null
# each file on its own: a later one may expect an empty database, and what it made before it stopped is rolled back
for f in 08_quotes 10_proofs 15_white_label 17_statements_partners 20_invoices_referrals 22_investors 24_rewards 33_investor_portal 50_order_payments 98_size_lists 98_shared_carts 39_live_chat 93_staff_desk; do
  psql -X -q "$U" -f "db/tests/$f.sql" >/dev/null 2>&1 || echo "left out: $f"
done
# one person opens more pages in a minute here than anybody does: no limit in this database
psql -X -q "$U" -c "create or replace function app.rate_check(p_key text, p_max integer, p_window text) returns boolean language sql security definer set search_path = app as 'select true'"
psql -X -At "$U" -c "select 'orders ' || (select count(*) from zil.orders) || ', jobs ' || (select count(*) from zil.fulfilment_jobs) || ', quotes ' || (select count(*) from zil.quotes)"
