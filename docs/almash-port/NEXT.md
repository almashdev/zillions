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

## Next, in order
1. Smoke (`scripts/smoke.mjs`) and e2e (`tests/e2e/r48-port.spec.ts`, screenshots at 320, 375, 768, 1280, 1440) for the new pages; guides, academy,
   release note `docs/releases/r48-port.md`, change record `docs/changes/`, then `npm run learn:build && npm run learn:migration` (new 0054).
2. Native app (Expo) in `apps/zillions-native` with `/api/m/v1`, BIMI SVG, security audit doc, `docs/handoff/GO_LIVE.md`, OWNER_STEPS.
3. One production build at the very end, then smoke and e2e on it.
