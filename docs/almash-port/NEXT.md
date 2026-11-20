# Zillions port: where it stands (kept current by the helper)

Branch `almash-rebuild`. Local Postgres for tests: any throwaway cluster, `ZIL_PGURL=postgresql://postgres@127.0.0.1:<port>/postgres bash scripts/test-db.sh`.

## Done
- `db/migrations/0053_r48_port.sql` + `db/tests/26_r48_port.sql` (133 assertions pass; test 17 adjusted for the evidence rule): notification choices
  (topic by channel, quiet hours, digest), terms pop-up, text fallbacks, phone alerts stopped, staff suspension and restore, staff agreement,
  academy reminders, work chats, lead sources and merge, listings, content calendar, evidence for shop charges, dispute kit, data checks,
  birthday credit and merch kits.
- Emails: 14 new templates in `emails/templates.ts`, the choices link in the footer (`emails/theme.ts`, `src/server/email.ts`).
- Ledger: Zillions already keeps its own books (0048, same spec as the shared package); nothing to port.

## Next, in order
1. `node scripts/db-types.mjs` after `scripts/test-db.sh` (types still at 0052), schema marker `0053` in `src/lib/schema-marker.ts`.
2. Server and pages for 0053 (none written yet): actions in `src/server/r48-actions.ts`; door names to add to `ALLOWED` in
   `src/server/staff-actions.ts` (listing_act, social_act, lead_merge, fee_evidence_act, data_check_remind, chat_confirm, staff_access_do,
   terms_publish); tick jobs (notify_digest_job, staff_idle_job, academy_nudge_job, disputes_tick, social_job); pages `/notifications/[token]`,
   `/account/notifications`, `/staff/{notifications,listings,social,evidence,disputes,data-checks,work-chats,agreement}`,
   `/admin/{staff-access,terms}`, `/staff-restore`; terms and data-check pop-ups in the account, shop, partner, investor and staff layouts;
   the suspended flag from `staff_state` in `src/server/session.ts`; lead source and merge on the lead page; kits on the rewards page.
3. Speed and motion: loading skeletons per route, route progress bar, brand loader, motion tokens, hero line-draw, the design lint.
4. Unit test `tests/unit/r48-port.test.ts` (the catalogue list in DB test 26 equals `TEMPLATE_CODES`), smoke and e2e additions, guides, release note,
   change record, learn:build + learn:migration.
5. Native app (Expo) in `apps/zillions-native` with `/api/m/v1`, BIMI SVG, security audit doc, `docs/handoff/GO_LIVE.md`, OWNER_STEPS.
6. One production build at the very end, then smoke and e2e on it.
