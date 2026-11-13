# 0010_accounts_staff: Customer sign-in, staff rows, visitors, staff reads

Release: R1. Migration: `db/migrations/0010_accounts_staff.sql`.

New: customers sign in with a one-time email link (15 minutes, single use, 5 per 15 minutes); sessions are stored as hashes. Staff rows come from the hub sign-in with a fixed role list. Visitor events and the live visitors read with an intent score. Read models for the staff portal.

Tests: db/tests/06_accounts_door.sql.
