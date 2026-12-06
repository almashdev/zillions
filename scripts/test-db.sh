#!/usr/bin/env bash
# One command: a fresh database, every migration, every SQL test. A failed assertion is listed in the summary.
source "$(dirname "${BASH_SOURCE[0]}")/db-lib.sh"
DB="${ZIL_TEST_DB:-zillions_test}"
make_db "$DB" 1
echo "== migrations"; migrate "$DB"
U="$(db_url "$DB")"
echo "== tests"
run "$U" -f "$ROOT/node_modules/@almash/kit/src/sql/test-helpers.sql" >/dev/null
for f in "$ROOT"/db/tests/[0-9]*.sql; do echo "   $(basename "$f")"; run "$U" -f "$f" >/dev/null; done
echo "== summary"
"$PSQL" -X -q -At "$U" -c "select suite || ': ' || count(*) filter (where passed) || ' passed, ' || count(*) filter (where not passed) || ' failed' from test.results group by suite order by suite"
"$PSQL" -X -q -At "$U" -c "select 'FAIL ' || suite || ' / ' || name || ' ' || coalesce(detail, '') from test.results where not passed"
FAILED="$("$PSQL" -X -q -At "$U" -c "select count(*) from test.results where not passed")"
TOTAL="$("$PSQL" -X -q -At "$U" -c "select count(*) from test.results")"
[ "$FAILED" = "0" ] || { echo "FAILED: $FAILED assertion(s)"; exit 1; }
echo "ALL $TOTAL DB ASSERTIONS PASSED"
