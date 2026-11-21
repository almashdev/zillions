# Zillions port: where it stands (kept current by the helper)

Branch `almash-rebuild`. Local Postgres for tests: any throwaway cluster, `ZIL_PGURL=postgresql://postgres@127.0.0.1:<port>/postgres bash scripts/test-db.sh`.

## Done
- `db/migrations/0053_r48_port.sql` + `db/tests/26_r48_port.sql` (133 assertions pass; test 17 adjusted for the evidence rule): notification choices
  (topic by channel, quiet hours, digest), terms pop-up, text fallbacks, phone alerts stopped, staff suspension and restore, staff agreement,
  academy reminders, work chats, lead sources and merge, listings, content calendar, evidence for shop charges, dispute kit, data checks,
  birthday credit and merch kits.
- Emails: 14 new templates in `emails/templates.ts`, the choices link in the footer (`emails/theme.ts`, `src/server/email.ts`).
- Ledger: Zillions already keeps its own books (0048, same spec as the shared package); nothing to port.

- Server and pages for 0053: `src/server/r48-actions.ts`, `src/features/r48/*`, pages `/notifications/[token]`, `/account/notifications`,
  `/staff/{notifications,listings,social,evidence,disputes,data-checks,work-chats,agreement}`, `/admin/{staff-access,terms}`, `/staff-restore`,
  the dispute kit PDF, pop-ups in the account, shop, partner, investor and staff frames, tick jobs, types at 0053.
- Speed and motion: `src/features/loader`, `src/features/motion`, portal `loading.tsx`, hero mark, design rules in `globals.css`,
  the design lint in `tests/unit/r48-port.test.ts`. Types, lint, text check and 341 unit tests pass.

- Done since: smoke and e2e for the new pages, guides, academy, release note, change records, 0054 (security audit part 1), 0055 (learn content),
  BIMI logo and DNS record, native app `apps/zillions-native` on `/api/m/v1` with its contract tests and smoke, `docs/handoff/GO_LIVE.md`,
  OWNER_STEPS 30 to 38. WIP ef0e9a6 (email link guard `safeHref`, security unit test) verified: types and its tests pass.
- Tips: not applicable (no staff who deliver a service). Ledger: already own books (0048); the Ajar package is not needed.

## Pending
1. SECURITY AUDIT: separate Opus pass against `security-checklist-reel.md`; write `docs/security/audit-2026-11.md` (referenced by the release note and change record, file does not exist yet).
2. Production build, smoke and e2e: NOT run locally (machine rule: they run in the GitHub CI `check` job, which never deploys from a branch). Trigger one CI run on `almash-rebuild`, read it, then the release run from `main`.
3. Release 5 rest, 6, 7 rest per `progress.md`.
