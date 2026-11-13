# Zillions knowledge base

Read this at the start of every session. It says what the business is, what is built, where things live and what is next.
Updated at the end of each release. Last update: 2026-11-13, R1 in progress (core shipped locally, see "R1 status").

## The business

Zillions (zillions.ink) is a custom merch production house. Customers pick a product, add artwork in the designer, see a
live price and pay online, or send a quote request for bulk and custom work. Print shops can apply to run a storefront
of their own on the platform (free on a subdomain, paid on their own domain). Roles: Admin; staff Sales, Support,
Production, Finance; Supplier; White-label brand owner; Customer.

## Stack

- Next.js 16.4 (App Router, React 19, TypeScript), `output: 'standalone'`, one container on the Almash server behind Caddy. See `docs/hosting/README.md`.
- Postgres (16 locally, 17 on the server): database `zillions`. Schema `app` holds the platform tables and every function; schema `zil` holds the business tables. The site connects as `zil_app`, which may only execute functions in `app`: no table access, no raw SQL from the app.
- `@almash/kit` vendored in `packages/kit` (commit in `packages/kit/VENDORED_FROM`): sso, internal, db patterns, platform (tick), email, payments, storage, security, seo, guides.
- Tailwind 3 with the brand tokens (`tailwind.config.ts`), fonts as files in `src/app/fonts`.
- Tests: Vitest (`tests/unit`), SQL tests (`db/tests`), node smoke on the production build (`scripts/smoke.mjs`). One command: `bash scripts/check-all.sh`.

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
| Emails | `emails/theme.ts` (the Zillions layout), `emails/templates.ts` (catalogue), `src/server/email.ts` (render jobs, outbox) |
| Timed work | `src/server/tick.ts` (jobs), `POST /api/tick` with `TICK_SECRET` |
| Internal API for the hub | `src/server/internal.ts`, `/internal/v1/*`, read models in `db/migrations/0012_internal_api.sql` |
| SEO | `src/lib/pages.ts` (fixed pages), `src/lib/seo-pages.ts` (programmatic facts and the quality gate), `src/server/sitemap.ts`, `/robots.txt`, `/llms.txt`, `/og` |
| Settings an Admin may change | `zil.settings` (Admin > Settings): site, shipping, currency, lead, email, order, careers, game, bundles, pricing |
| Parked code of the old site | `legacy/` (decorator portal, admin pages with the cookie sign-in, their API routes, SanMar stub, old migrations). Not built. Each part returns in the release named in BUILD_PLAN |

## Public pages

`/`, `/catalog` (type, method, search), `/product/<slug>` (designer), `/cart`, `/checkout`, `/order/<token>`, `/quote`,
`/contact`, `/bundles`, `/services` and four method pages, `/for-print-shops`, `/blog`, `/careers` (from the hub feed),
`/cost` and `/cost/custom-<product>/<method>/<qty>` (189 pages), `/custom`, `/custom/<product>`, `/custom/<product>/<place>`
and `/shipping`, `/shipping/<place>` (place pages are noindex until carrier rates exist), `/account/login`, `/account/orders`.

## Staff portal

`/staff` (today, alerts), `/staff/orders`, `/staff/orders/<id>`, `/staff/leads`, `/staff/leads/<id>`, `/staff/visitors`
for every staff role; `/admin/settings`, `/admin/audit` for Admin. Lists are newest first and refresh live
(`src/features/staff/Live.tsx` polls `/api/live`). Production and Admin move orders along the flow; payments and refunds
come only from the payment provider.

## Defaults in force (each is a setting or a one-line change)

1. Domain zillions.ink (`site.origin` setting, `SITE_ORIGIN`).
2. Own database is the source of truth; Shopify is imported once, then retired.
3. Canada only; GST or HST by ship-to province; provincial sales tax off until registered.
4. Shipping CA$25 flat, free from CA$500 (the old site's numbers).
5. Customer sign-in is an email link (no passwords). Password and Google sign-in can be added with the Auth service later.
6. Checkout is the hosted Stripe Checkout page (the old site used the embedded Payment Element with browser totals).
7. Discount game: on, after 3 page views, prizes 5% (70), 10% (25), 15% (4), CA$50 off CA$500 or more (1), capped at CA$75, valid 7 days.
8. Unassigned lead alert after 10 minutes, team email after 24 hours.
9. White-label storefronts are never indexed (shared catalogue).

## R1 status (BUILD_PLAN "R1. Storefront MVP on the new platform", 376 inventory rows)

Done and checked locally (163 database assertions, 110 unit tests, 81 smoke checks, contract test, SEO audit of 207 pages):

- Import of the existing site into the new layout; security items 1 to 9 of EXISTING.md fixed (token file removed, admin cookie gone, server pricing, order token, uploads, tenant headers, no open CORS, tenant map cached).
- Sections 1, 2, 4 (base): standalone build, 14 numbered migrations (kit templates first, kit 0.1.1 upgrade last), RLS and grants with tests, schema marker and `/api/health`, minute tick, CI workflow file, env documentation, hosting note.
- Section 5 and 6 (core): nonce CSP and headers, cross-site write guard, rate limits on every visitor write, upload byte checks, webhook signature checks, audit log, hub SSO (start, callback, logout, revoke, suspension), customer email-link sign-in.
- Section 7 and 8 (core): one staff portal with role checks in the database, live lists, form problem lists that keep what was typed.
- Section 9: outbox with SES and Resend fallback, Zillions theme, 16 templates, suppression webhook, consent per business, one-click unsubscribe.
- Section 10: customer lookup by phone for the shared line, telephony tables. Sending texts through the hub gateway is not wired yet (needs the hub gateway).
- Section 12: beacon, live visitors with intent score, leads from every form, unassigned alerts, discount game (three games).
- Section 13 and 14: kit SEO wired, fixed pages, product pages, cost pages, place and shipping pages behind the quality gate, careers from the hub feed, blog from own database.
- Section 16 and 17 (R1 part): quote request, checkout with tax and shipping, payment webhook with stored event ids, receipts.
- Internal API v1 passing the contract test.

Not done in R1 yet (carry into the next session, in this order):

1. Playwright end to end at 375 and 1440 with axe, and the crawl-as-every-role test (the smoke run covers the flows over HTTP, not in a browser).
2. Section 3 (backups, self-heal, usage): server-side scripts and watchdogs beyond the site watch.
3. Search Console and IndexNow (kit `gsc.sql.tmpl` needs the vault on the server), edge page cache and last-good copies for public pages, Lighthouse in CI.
4. The shared UI kit (`@almash/kit/ui`) in the staff portal (pages use the brand Tailwind tokens today), guides renderer in the portal, activity view per person.
5. Texts through the hub (`comms/text`), the call pop-up data beyond lookup, web push.
6. Break-glass local admin sign-in, money step-up, generated database types.
7. Shopify import script and the blog import (both need the live sources), the full 444 Ontario municipality set (needs the shared place set) and carrier rates.
8. The remaining rows of sections 5, 7, 8, 12, 13, 14, 26, 28 not named above (see BUILD_PLAN R1 table; each row's Status column).

## Release log

| Release | Date | State | Notes |
|---|---|---|---|
| R1 | 2026-11-13 | Core built and checked locally; not deployed (no server or GitHub connection yet) | `docs/releases/r1.md` |
