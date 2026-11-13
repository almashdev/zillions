# 0014_kit_upgrade_grants: kit 0.1.1 security upgrade

Release: R1. Migration: `db/migrations/0014_kit_upgrade_grants.sql`.

From the kit template `upgrade-grants.sql.tmpl` (kit 0.1.1): the kit's functions get a fixed search_path with pg_temp last, the audit trigger function is closed to browser roles, the audit log refuses TRUNCATE, and the missing foreign key indexes are added. The template also grants the server role direct table access; Zillions takes that away again in the same migration, because this site reaches every table through functions in schema app only.

Tests: db/tests/01_rls.sql (no table grants to any site role), 02_security.sql (search_path, no browser execute, the audit log refuses truncate).
