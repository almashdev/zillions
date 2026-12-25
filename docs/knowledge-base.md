# Zillions knowledge base

Read this at the start of every session. It says what the business is, what is built, where things live and what is next.
Updated at the end of each release. Last update: 2026-11-13, R1 built, R2 part 1 (staff quotes) built; next is the rest of R2 (see "R2 status").

## The business

Zillions (zillions.ink) is a custom merch production house. Customers pick a product, add artwork in the designer, see a
live price and pay online, or send a quote request for bulk and custom work. Print shops can apply to run a storefront
of their own on the platform (free on a zillions.ink address; their own domain comes with the Pro plan, CA$15 a month by default). Roles: Admin; staff Sales, Support,
Production, Finance; Supplier; White-label brand owner; Customer.

## Stack

- Next.js 16.4 (App Router, React 19, TypeScript), `output: 'standalone'`, one container on the Almash server behind Caddy. See `docs/hosting/README.md`.
- Postgres (16 locally, 17 on the server): database `zillions`. Schema `app` holds the platform tables and every function; schema `zil` holds the business tables. The site connects as `zil_app`, which may only execute functions in `app`: no table access, no raw SQL from the app.
- `@almash/kit` vendored in `packages/kit` (commit in `packages/kit/VENDORED_FROM`): sso, internal, db patterns, platform (tick), email, payments, storage, security, seo, guides.
- Tailwind 3 with the brand tokens (`tailwind.config.ts`), fonts as files in `src/app/fonts`.
- Tests: Vitest (`tests/unit`), SQL tests (`db/tests`), node smoke on the production build (`scripts/smoke.mjs`), Playwright (`tests/e2e`, `bash scripts/e2e.sh`). One command for everything but the browser tests: `bash scripts/check-all.sh`.

## Where things live

| Thing | Where |
|---|---|
| Rules of the repo | `CLAUDE.md` |
| The plan, row by row | `docs/handoff/BUILD_PLAN.md`; what the old site did: `docs/handoff/EXISTING.md` |
| Owner clicks still open | `docs/handoff/OWNER_STEPS.md` |
| Database calls | `src/server/db.ts` (`call('fn', ...args)`: every read and write is a function in schema `app`) |
| Staff door | `app.door` (allow-list in `db/migrations/0013_staff_door.sql`); server action `src/server/staff-actions.ts` |
| Sessions | `src/server/session.ts`: customers (email link, cookie `zil_session`), staff (hub SSO, kit session cookie) |
| Pricing engine | `src/lib/pricing/` (engine, matrices as defaults, `line.ts` = a cart line in cents). Price tables are the `pricing` setting |
| Checkout | `src/server/checkout.ts` (server pricing), `/api/checkout`, `/api/checkout/quote`, `/api/webhooks/stripe`, `app.order_create`, `app.stripe_event_apply` |
| Quotes | `db/migrations/0017_quotes.sql`, `src/server/quotes.ts`, `src/server/quote-actions.ts`, `src/features/quotes/`, `/q/<token>`, `/api/quote/{totals,approve,decline}`, `/staff/quotes` |
| Emails | `emails/theme.ts` (the Zillions layout), `emails/templates.ts` (catalogue), `src/server/email.ts` (render jobs, outbox) |
| Timed work | `src/server/tick.ts` (jobs), `POST /api/tick` with `TICK_SECRET` |
| Internal API for the hub | `src/server/internal.ts`, `/internal/v1/*`, read models in `db/migrations/0012_internal_api.sql` |
| SEO | `src/lib/pages.ts` (fixed pages), `src/lib/seo-pages.ts` (programmatic facts and the quality gate), `src/server/sitemap.ts`, `/robots.txt`, `/llms.txt`, `/og` |
| Settings an Admin may change | `zil.settings` (Admin > Settings): site, shipping, currency, lead, email, order, careers, game, bundles, pricing |
| Code of the old site | Git history, `ccc3203bd:legacy/` (decorator portal, admin pages with the cookie sign-in, their API routes, SanMar stub, old migrations). Not built. Each part returns in the release named in BUILD_PLAN |

## Public pages

`/`, `/catalog` (type, method, search), `/product/<slug>` (designer), `/cart`, `/checkout`, `/order/<token>`, `/quote`,
`/contact`, `/bundles`, `/services` and four method pages, `/for-print-shops`, `/blog`, `/careers` (from the hub feed),
`/cost` and `/cost/custom-<product>/<method>/<qty>` (189 pages), `/custom`, `/custom/<product>`, `/custom/<product>/<place>`
and `/shipping`, `/shipping/<place>` (place pages are noindex until carrier rates exist), `/account/login`, `/account/orders`,
`/q/<token>` (a customer's quote, by link only, noindex).

## Staff portal

`/staff` (today, alerts), `/staff/orders`, `/staff/orders/<id>`, `/staff/leads`, `/staff/leads/<id>`, `/staff/quotes`, `/staff/quotes/new?lead=`, `/staff/quotes/<id>`, `/staff/customers`, `/staff/visitors`, `/staff/fulfilment`, `/staff/claims`, `/staff/guides`
for every staff role; `/admin/settings`, `/admin/seo`, `/admin/ops`, `/admin/audit` for Admin. Lists are newest first and refresh live
(`src/features/staff/Live.tsx` polls `/api/live`). Production and Admin move orders along the flow; payments and refunds
come only from the payment provider.

## Defaults in force (each is a setting or a one-line change)

1. Domain zillions.ink (`site.origin` setting, `SITE_ORIGIN`).
2. Own database is the source of truth; Shopify is imported once, then retired.
3. Canada only; GST or HST by ship-to province; provincial sales tax off until registered.
4. Shipping CA$25 flat, free from CA$500 (the old site's numbers).
5. Customer sign-in is an email link (no passwords). Password and Google sign-in can be added with the Auth service later.
6. Checkout is the hosted Stripe Checkout page (the old site used the embedded Payment Element with browser totals).
7. Discount game: on (five games), after 3 page views, prizes 5% (70), 10% (25), 15% (4), CA$50 off CA$500 or more (1), capped at CA$75, valid 7 days.
8. Unassigned lead alert after 10 minutes, team email after 24 hours.
9. White-label storefronts are never indexed (shared catalogue).
10. Fulfilment (setting `fulfilment`): every paid line is routed at once; blanks are ordered when the order is paid; a shop's payout is sent 7 days after the job ships; an unconfirmed purchase order makes a To-do after 24 hours; a shop gets no new job past 10 days of its capacity; a job is late one day past its ship-by date.
11. Print shop stores (setting `white_label`): 10% platform fee on each line sold in a store (on top of the blanks cost), markup 25% by default and at most 200%, own domains point a CNAME at `stores.zillions.ink` and are served only while the store has the Pro plan (`domain_price_cents` 1500, `domain_grace_days` 7; Admin can include Pro free).
12. A print shop is paid its own per-piece rates plus the line's share of the shipping charged (it ships). Zillions keeps the rest after blanks.
14. Statements (setting `statements`) on the 2nd for the month before. Partners (setting `partners`): 10% of the order before tax and shipping, link remembered 30 days, approved 30 days after delivery, paid from CA$25; store orders earn none.
13. Quality check (setting `qc`): whole piece and print close-up before printed, packed with the label before shipped, four checks at printed. Problem reports (setting `claims`): 30 days after delivery, photo needed for a print problem, damage or wrong item; a shop at fault reprints at no pay with blanks charged at cost.

## R1 status (BUILD_PLAN "R1. Storefront MVP on the new platform", 376 inventory rows)

Done and checked locally (`bash scripts/check-all.sh`: text check, lint, types, 146 unit tests, both import dry runs, 292 database assertions on a fresh database, generated types compared, production build, 113 smoke checks on the build, `npm audit --omit=dev`):

- Import of the existing site into the new layout; security items 1 to 9 of EXISTING.md fixed (token file removed from the whole history, admin cookie gone, server pricing, order token, uploads, tenant headers, no open CORS, tenant map cached).
- Sections 1, 2, 4: standalone build, 20 numbered migrations, RLS and grants with tests, schema marker and `/api/health`, minute tick, CI workflow file, env documentation, hosting note, generated database types (`npm run db:types`, compared in the combined check; `call()` only takes a function of that list).
- Section 3: server reports (backup age, restore test, disk, watchdog with self-heal restart) through `infra/zillions-ops.sh` to `/api/ops/heartbeat`; `app.ops_watch` emails the team on a failed, old or missing report and on recovery; daily usage; Admin > Server. The Almash platform makes the backups and restore tests themselves.
- Section 5 and 6: nonce CSP and headers, cross-site write guard, rate limits on every visitor write, upload byte checks, webhook signature checks, audit log, hub SSO, customer email-link sign-in, break-glass admin (`/staff/break-glass`, off unless `BREAK_GLASS=1`; set with `scripts/break-glass.mjs`).
- Section 7 and 8: one staff portal on the shared UI kit (`src/features/staff/kit.ts`, `portal.css`), role checks in the database, live lists, guides in the portal (`/staff/guides` renders `docs/guides/*.md`; `admin-*.md` for Admin only).
- Section 9: outbox with SES and Resend fallback, Zillions theme, 16 templates, suppression webhook, consent per business, one-click unsubscribe.
- Section 10: customer lookup by phone for the shared line; staff text the person of an open lead or order through the hub gateway (`zil.text_outbox`, tick job `texts`, `src/integrations/hub-text`). The site holds no phone key.
- Section 12: beacon, live visitors with intent score, leads from every form, unassigned alerts, discount game (five games: wheel, scratch card, cups, coin flip, dice roll).
- Section 13 and 14: kit SEO wired, fixed pages, product pages, cost pages, place and shipping pages behind the quality gate (the 444 Ontario municipalities of the official list, from the kit's place set; a place page also needs the place's facts), careers from the hub feed, blog from own database, Search Console daily sync (Admin > Search, `src/integrations/gsc`), IndexNow (`/indexnow.txt`, queue filled by triggers), edge cache header with last-good copy (`src/lib/edge-cache.ts`, `infra/edge-cache.md`).
- Section 16 and 17 (R1 part): quote request, checkout with tax and shipping, payment webhook with stored event ids, receipts.
- Internal API v1 passing the contract test.
- Imports: `scripts/import-shopify.mjs` and `scripts/import-blog.mjs`, dry run unless `--apply`, from a file unless `--live`.
- Browser tests written: `tests/e2e` (Playwright at 375 and 1440 with axe, crawl as every role), `scripts/e2e.sh`, Lighthouse budgets (`.lighthouserc.json`). They run in CI; they have not run yet because this machine has no browser.

Left from R1 (needs a live server, a live source or another team):

1. First CI run of the browser tests and Lighthouse; fix what they find.
2. The live Shopify and blog imports (after the token is rotated), carrier rates for the place pages.
3. Web push and the call pop-up data beyond lookup (with the hub phone gateway), money step-up (arrives with refunds in R2).
4. Population and coordinates for the 444 places from a named source (2021 census), and carrier rates: until both exist every place page stays noindex.
5. The kit style sheet covers only part of the portal classes; `src/features/staff/portal.css` fills the rest and should move into the kit.

## R2 status (BUILD_PLAN "R2. Quotes, order flow and customer portal", 189 inventory rows)

Built and checked locally, part 1 (staff quotes):

- Quote request > one staff quote > the customer approves with a shipping address and pays on the hosted payment page; decline with a reason; withdraw; send again.
- Reminder before the last days; expiry tells the customer and returns the lead to the list as new with its history (tick job `quotes`).
- An order made from a quote has lines with no product and no colour (`product_id` null); it follows the same payment webhook and status flow as a cart order.
- `payForOrder` in `src/server/checkout.ts` is the one way to open the payment page of an unpaid order.

Part 2: `/staff/customers` (search for every role, CSV import for Admin through `admin_do:customers_import`, `src/lib/csv.ts`); a quote for someone who is not a lead (`/staff/quotes/new` with no lead). Kit 0.1.2 vendored: email routed by category (migration 0019). Kit 0.1.3 vendored: the ship-to places are the 444 official municipalities (`app.place`, migration 0020).

Next in R2, in this order:

1. Order page in sections (items, artwork, proof, payment, shipping, messages) and artwork approval sign-off with the document store.
2. Refunds with role limits and no self-approval (with the money step-up), pay links, manual payments, disputes, overdue chase.
3. Customer portal: proofs, reorder, documents, profile, delete my account.
4. Manual orders without a quote (today a manual order is a quote the customer approves).
5. Change requests and cancellations, staff digests, the reminders engine, the remaining emails of the R2 list.

## Adapters and their test doubles

| Outside service | Adapter | Test double (env, refused in production) |
|---|---|---|
| Payments | kit payments | `PAYMENTS_FAKE=1` |
| Email | kit email (SES, Resend) | `EMAIL_FAKE=1` |
| Texts (hub gateway) | `src/integrations/hub-text` | `TEXTS_FAKE=1` |
| IndexNow | `src/integrations/indexnow` | `INDEXNOW_FAKE=1` |
| Search Console | `src/integrations/gsc` | `GSC_FAKE=1` |
| Hub sign-in | kit sso | the kit's fake hub (smoke, e2e) |
| Shop payouts (Stripe Connect Express) | kit payments (`src/server/fulfilment.ts`) | the kit's in-memory provider unless a test key is set |
| Blanks providers | purchase order email with a provider link (`/po/<token>`), CSV catalogue import | none needed (email goes through the email fake) |
| Store domain check | `src/server/stores.ts` (DNS) | a resolver passed in (unit test) |
| Pro plan of a store | `src/server/plans.ts` on the kit's plans and the card adapter (Airwallex) | the fake card payments; the payment page has Pay and Decline |
| First version of the own domain plan (runs out, never starts) | `src/integrations/subscriptions` | the in-memory provider unless a key is set |

## R4 status (first part: the fulfilment chain and print shop stores)

Built: blanks providers and catalogue import, print shops (application, approval, agreement, portal at `/shop`, rates, capacity, area), routing of every paid line, blanks purchase orders with the provider's link, job steps with tracking, problems as To-dos, shop payouts through the kit payout queue, the print shop's own branded store (subdomain or verified own domain, markup over the Zillions price, platform fee, store-branded email), the public `/print-shops` page, guides for print shops, staff and Admin. Part 4 added shop statements, charges taken from payouts and referral partners (`/staff/partners`, `/r/<code>`, `/partner/<key>`). Part 6 (0040) added **Money** at `/staff/money` (company statement by ledger account, expenses, checks that tie orders to payments, CSV and PDF, drafted on the 1st, finalised by Admin), cancellation refund tiers as the `refunds` setting (shown on the staff order page), and the public partner page `/partners` with its application form. Part 5 made a store's own domain a paid monthly add-on (0038): free address always, own domain served (and given a certificate) only while paid, 7 days of grace, notices by email, Updates and an urgent text. Part 7 (0042) added the customer invoice PDF (`/order/<token>/invoice`, staff copy, payment block from the `invoice` setting), test print shops (emails to the test inbox, never texted) and print shops referring print shops (`/shop/referrals`, reward paid by Finance). Part 8 (0044) added the provider's payout files on **Money** (tied to payments, fees on 6400) and the reseller channel: `/partner-feed/<code>`, `/partner-widget/<code>` (the only framable page) and the keyed `/api/channel/v1/products` (`docs/channel-api.md`). Part 9 (0046) added investors behind the `investors.enabled` switch (off by default): the register at `/staff/investors`, the agreement signed by typed name (kit e-sign, `/investor/sign/<token>`), money received, monthly Returns, the investor page `/investor/<key>` with yearly PDF statements, the live model, search traction and the return calculator (also on `/admin/deck`), and the company model at `/staff/money/model` with its Excel. Part 10 (0048) added Zillions' own books (owner rule: no outside accounting app): a double-entry ledger (`zil.journal`, balanced at commit, never changed) that posts every money event once from the `ledger` tick every 5 minutes, and **Accounting** at `/staff/accounting` (trial balance, P&L, balance sheet, general ledger, GST/HST return with the CRA lines, payouts owed, manual and reversing entries, month close, CSV and PDF, a monthly email to Finance). R5 part 1 (0050) added Zillions Rewards (`/account/rewards`, `/admin/rewards`): points on delivered Zillions orders, tiers by 12 months, codes bound to the customer's email, and the birthday and holiday discount for Platinum (10%) and Black (20%), the bigger of it and a promo code, never both. R7 part 1 (0052) added the fee audit: Fee check on Money and one annotation per deploy (`scripts/deploy/fee-audit.sh`, `/api/ops/fee-audit`). Not yet: a provider API feed (the adapter slot `api_kind` is there; catalogues come by CSV today). Release note: `docs/releases/r4.md`.

## R3 status (suppliers and production)

Built: everything in R4 part 1 above, plus the quality check with photos on every job, customer problem reports with photos, reprints of the reported pieces, refunds prepared for Finance, **Problems** at `/staff/claims`, Admin's "Ask for more" on applications, shop emails in the account updates. Car-only and field-crew rows are marked "Does not apply" in BUILD_PLAN R3. Open: SSRF guard (R7), clock in and out and staff address (R6), listing channels and photo tools (R5, SanMar connection), shop statements and deductions (R4). Release note: `docs/releases/r3.md`.

## Role agents (REQ-050)

One agent for each staff role: `docs/agents/` holds the rules, the briefs and the tools; after a change there, add a migration with the output of `node node_modules/@almash/kit/bin/agents-sql.mjs` (CI compares them). What waits for a role is `app._agent_work`, tools the door does not have are in `app._agent_own` (0104). `app._agent_price` holds the same sums as `src/lib/pricing/engine.ts`: change both together. The stricter rules are in 0106: `app._agent_theirs` (an item from a visitor, a lead or a problem report opens only the records of that contact), `app._agent_may_write` (no follow-up to somebody who opted out), `app._agent_guard` (the limits of each door write), `app._agent_quote_line` (the site writes a quote line). One person at a time is in 0114: `app._agent_people` (whose record is it: a new kind of record needs a line there), `app._agent_view` (what an agent sees of a record), a live chat opens no record, and an amount in a message must be one a record of the run shows. A new read tool that shows customers must be added to `app._agent_door`, or it is refused in such an item. A read that opens a record takes its id as `id` or `..._id`; a list opens nothing. The runner lives in the platform repository and calls `POST /api/agent`. Agent accounts end in `agents.invalid` and `app._agent_is` keeps them out of alerts, emails, lists and assignment.

## Release log

| Release | Date | State | Notes |
|---|---|---|---|
| R1 | 2026-11-13 | Built and checked locally; browser tests written for CI; not deployed (no server or GitHub connection yet) | `docs/releases/r1.md` |
| R2 | 2026-11-13 | Part 1 (staff quotes) built and checked locally; the rest is listed under "R2 status" | `docs/releases/r2.md` |
| R4 (part 1) | 2026-11-15 | Fulfilment chain and print shop stores built and checked locally; pushed, not deployed | `docs/releases/r4.md` |
| R4 (part 4) | 2026-11-15 | Print shop statements, charges off payouts, referral partners built and checked locally; pushed, not deployed | `docs/releases/r4.md` |
| R4 (part 5) | 2026-11-15 | Own domain of a print shop store as a paid monthly add-on, built and checked locally; pushed, not deployed | `docs/releases/r4.md` |
| R4 (part 6) | 2026-11-15 | Company statement, expenses, checks, refund tiers, partner applications built and checked locally; pushed, not deployed | `docs/releases/r4.md` |
| R4 (part 7) | 2026-11-15 | Customer invoices, test print shops, print shop referrals built and checked locally; pushed, not deployed | `docs/releases/r4.md` |
| R4 (part 8) | 2026-11-15 | Payout files in the reconciliation, reseller feed, widget and channel API built and checked locally; pushed, not deployed | `docs/releases/r4.md` |
| R4 (part 9) | 2026-11-15 | Investors behind a switch and the company model built and checked locally; pushed, not deployed | `docs/releases/r4.md` |
| R3 | 2026-11-15 | Quality check, problem reports and reprints built and checked locally; pushed, not deployed | `docs/releases/r3.md` |
