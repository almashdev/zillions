# Owner requirements

### Port the CarmaCars Nov 28 hotfixes
- Status: done on the rebuilt app (re-done Nov 28 on this code; open: the design kit guard waits for CarmaCars)
- Proof: see the checklist below, each item with its file and line
- Test: tests/unit/portal-hotfixes.test.ts, tests/unit/sitemap-guard.test.ts (npm run test:unit, 376 pass)
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Owner, Nov 28 18:52: "For the Almash builds, just copy the relevant code. Don't build from scratch." So copy each item's CarmaCars code (and its tests) and adapt only what must differ here: names, branding, the business's words and data. No CarmaCars name or car wording stays in anything a user sees.
- Checklist (each: CarmaCars commit, what, why):
  - [~] 411ae7e7 settings cache: STRUCK. app.setting() reads the table directly (db/migrations/0006_settings.sql:49); no cached settings row, no program_settings columns.
  - [x] 411ae7e7 mask SQL values in logs. Proof: scripts/mask-sql-errors.sed, scripts/db-lib.sh:9 (every psql call of migrate, test and check scripts passes stderr through it). Test: tests/unit/portal-hotfixes.test.ts 'sql errors in deploy and CI logs'.
  - [~] ddfd7354 raise_task: STRUCK. No app.raise_task in db/migrations (grep); the open-row indexes (order_claims_one_open, quotes_one_open_per_lead, blank_pos_one_open) already stop duplicates, no To do race.
  - [x] ddfd7354 live refresh on an error panel. Proof: src/features/staff/Live.tsx:22 (no refresh while [data-testid="error-panel"] is shown), src/app/error.tsx:10 (the panel carries it). Test: GAP (a client effect; the existing tests/unit/recover.test.ts covers the reload rule only).
  - [~] ddfd7354 deploy SES line: STRUCK. Deploy is the Almash server's forced command (.github/workflows/ci.yml:3); its script lives in the platform repo. Goes to the platform repo list.
  - [x] ee7f4cfc sitemap fails with a reason. Proof: src/lib/sitemap-guard.ts, src/app/sitemap.xml/route.ts:3,7 (503, Retry-After, x-zillions-reason, logged). Test: tests/unit/sitemap-guard.test.ts. One sitemap route, no hub queries to trim.
  - [x] b7ac4b3f phone tiles 3 a row. Proof: src/features/staff/portal.css:18 (Today tiles, three a row under 40rem, lone last tile full width). Test: tests/unit/portal-hotfixes.test.ts 'Today tiles'. Account menu part STRUCK: staff bar shows every page as a link and a visible Sign out (src/app/staff/layout.tsx:40-45).
  - [~] 14892176 top bar direct buttons: STRUCK. The staff top bar has no Alerts or Account icons hiding pages; all pages are always-visible links in a wrapping row (src/app/staff/layout.tsx:40-42).
  - [ ] 2ed6b22f design kit guard: OPEN, waiting. Only on CarmaCars origin/hotfix-design (git branch -r --contains, Nov 28), not on r50-hotfix2; port when it merges.
  - [x] 7d669f9e and 088cdae2 usage notices and Cloudflare wording: no usage banners or digests here. Wording check: no Worker, Cloudflare Email or Resend-limit text in src, emails, scripts, infra or .github (only src/content/deck-updates.json:103 'no Cloudflare Workers'). Test: GAP (YAGNI).
  - [x] 34c6e64d pg_temp last. Proof: db/tests/28_definer_search_path.sql:4 (every definer function in app and public, names failures). Test: that assertion; not run here (no Postgres server in this session), runs in CI.
  - [~] 86471cf3 academy quiz: STRUCK. src/app/staff/academy and src/app/admin/academy have no per-question no-AI note and no 'tries left' text (grep).
  - [x] 40f1160f process: hotfixes, no new release number. Proof: CLAUDE.md:21 (rule 11). Test: not testable, a written rule.
- Not applicable here: insurer rentals, referral credits, partner e-sign, car or field-shift items, WhatsApp group names, ads facts, CarmaCars-only branding.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.

### One infrastructure like CarmaCars; OpenClaw removed (platform REQ-019, REQ-020)
- Status: in progress
- Asked: Nov 28 19:33, 19:39
- Owner: "I won't be using vercel. I'm switching to the same infra as carmacars. Cloudflare and ovh and amazon ses and resend and quo and whatever else I'm forgetting. No supabase or vercel" / "Openclaw is no longer being used." / "Get everything live and get me to the final clicks for everything"
- Rule: this app runs on the Almash OVH server through the platform's deploy-brand workflow (almashdev/almash docs/server/GO-LIVE.md). The Nov 28 port checklist above applies to this code (the rebuilt app), not the old site that was on main.
- Done when: the app answers from the Almash server through Cloudflare, and the port checklist is done on this code.
