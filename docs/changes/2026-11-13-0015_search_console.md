# 0015_search_console: Google Search Console

Release: R1. Migration: `db/migrations/0015_search_console.sql`.

The kit's Search Console tables (connection, page totals, page and query rows, URL inspections, pages worth rewriting), with the staff table as the users table. The refresh token lives in the database vault only. New functions: connect, disconnect, the daily sync's begin and finish, and the overview Admin > Search reads. A new setting `seo` (daily sync on, inspections a day, IndexNow on). The site's role reaches the tables only through these functions.

Tests: db/tests/07_r1_finish.sql (due rules, stored figures, rewrite queue, reconnect, disconnect), tests/unit/r1-finish.test.ts (sync against the fake Google).
