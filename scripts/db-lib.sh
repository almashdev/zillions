#!/usr/bin/env bash
# Shared by migrate.sh and test-db.sh: make the roles and a database the way the server makes them, then apply every
# migration in number order, each in one transaction, as zil_owner. Needs a superuser URL in ZIL_PGURL
# (for example postgresql://postgres@127.0.0.1:55402/postgres).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PSQL="$(command -v psql || ls /usr/lib/postgresql/*/bin/psql | tail -1)"
: "${ZIL_PGURL:?Set ZIL_PGURL to a superuser connection string}"
# psql's own error lines can carry table values (DETAIL, literal): the log shows them hidden (scripts/mask-sql-errors.sed).
run() { "$PSQL" -X -q -v ON_ERROR_STOP=1 "$@" 2> >(sed -E -f "$ROOT/scripts/mask-sql-errors.sed" >&2); }
db_url() { echo "${ZIL_PGURL%/*}/$1"; }

make_db() { # name, drop first (1/0)
  local db="$1"
  [ "${2:-0}" = "1" ] && run "$ZIL_PGURL" -c "drop database if exists $db with (force)"
  run "$ZIL_PGURL" <<SQL
do \$\$ declare r text; begin
  foreach r in array array['zil_owner', 'anon', 'authenticated', 'service_role'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
  if not exists (select 1 from pg_roles where rolname = 'zil_app') then create role zil_app login in role service_role; end if;
end \$\$;
SQL
  if [ -z "$("$PSQL" -X -At "$ZIL_PGURL" -c "select 1 from pg_database where datname = '$db'")" ]; then
    run "$ZIL_PGURL" -c "create database $db owner zil_owner" -c "revoke all on database $db from public" -c "grant connect on database $db to zil_app"
    local u; u="$(db_url "$db")"
    run "$u" -c "alter database $db set timezone to 'UTC'" -c "revoke create on schema public from public" -c "grant usage on schema public to zil_owner, service_role"
    while read -r ext; do [ -n "$ext" ] && run "$u" -c "create extension if not exists \"$ext\" schema public"; done < "$ROOT/db/extensions.txt"
    run "$u" -c "create schema app authorization zil_owner" -c "grant usage on schema app to service_role"
  fi
}

migrate() { # name
  local u; u="$(db_url "$1")"
  local have; have="$("$PSQL" -X -At "$u" -c "select coalesce(max(number), 0) from app.schema_migrations" 2>/dev/null || echo 0)"
  for f in "$ROOT"/db/migrations/[0-9][0-9][0-9][0-9]_*.sql; do
    local b n sha; b="$(basename "$f")"; n="${b%%_*}"; sha="$(sha256sum "$f" | cut -d' ' -f1)"
    [ "$((10#$n))" -le "$have" ] && continue
    echo "   $b"
    run "$u" -1 -c "set role zil_owner" -f "$f" \
      -c "insert into app.schema_migrations (number, name, sha256, applied_by) values ($((10#$n)), '${b%.sql}', '$sha', 'migrate')" >/dev/null
  done
}
