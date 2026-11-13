#!/usr/bin/env bash
# Apply new migrations to the working database (default name: zillions). ZIL_PGURL is a superuser URL.
source "$(dirname "${BASH_SOURCE[0]}")/db-lib.sh"
DB="${ZIL_DB:-zillions}"
make_db "$DB" "${ZIL_RESET:-0}"
echo "== migrations on $DB"; migrate "$DB"
echo "schema: $("$PSQL" -X -At "$(db_url "$DB")" -c "select version from app.schema_marker")"
