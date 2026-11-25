# Zillions go-live

> **Owner rule 2026-11-24: cards run on Helcim only; nothing runs on Stripe.** Skip every Stripe step below. Instead: in the Helcim account, make an API token (General permissions) and copy the webhook verifier token; put `PAYMENTS_PROVIDER=helcim`, `HELCIM_API_TOKEN`, `HELCIM_VERIFIER_TOKEN` (and `HELCIM_TERMINAL_ID` if there are several) in the server env file and point Helcim's webhook at `/api/webhooks/helcim`. Until then cards are off and every pay page shows the Interac e-Transfer steps. Payouts are sent by e-Transfer from Admin To dos (no payout accounts).


What it takes to put zillions.ink and the Zillions app live on the Almash server, in order. Only clicks a person must make are owner steps (`OWNER_STEPS.md`, items 30 to 38); everything else is done by API once the sign-in exists. Branch `almash-rebuild`, schema 0055. Nothing has been deployed, no DNS record changed, no money spent.

## State today

- Build: releases 1 to 5 part 1, 7 part 1 and the R48 port (`docs/releases`). The R48 port covers notification choices for every user type, terms and data pop-ups, staff agreement, staff access pause and restore, listings, content calendar, evidence and dispute kit, work chats, lead sources, birthday credit and merch kits, loading skeletons, brand loader and motion kit, BIMI logo, and the native app (`apps/zillions-native`, mobile API `/api/m/v1`).
- Checked locally on this machine: types, unit tests (security audit and mobile contract included), native API tests. Earlier in the port: DB suite (133 assertions for 0053), 341 unit tests, lint, text check, smoke and the five-width browser checks. The combined release check (DB suite, e2e, production build, smoke on it) is listed in "Still to run" below.
- Tips: not built, on purpose. Zillions has no staff who deliver a service to a customer, so the 50/50 tip split has nothing to attach to. It switches on only if a service line is added.
- Service set: before/after quality photos on every print shop job, customer problem reports with photos, reprints and refunds are in since R3. Contractor and shop recruiting uses Listings and the pre-filled referral application.
- Ledger: Zillions already keeps its own double-entry books (0048, same spec as the shared package in the Ajar repository); nothing to port.
- Security audit: **done** 2026-11-20, `docs/security/audit-2026-11.md`: 0 high, 5 medium (all fixed, with tests), 4 low (2 fixed, 2 listed). The bot check key is now `TURNSTILE_SITE_KEY`, read at run time.

## Still to run before the DNS switch

1. Production build and full suite run in GitHub CI, not on the build machine (it is too small): `.github/workflows/ci.yml` job `check` runs on every push and on a manual run from `almash-rebuild` (the `deploy` job only runs from `main` or an `r` tag, so a branch run never deploys). Not run yet for this branch. The check (`scripts/check-all.sh`): text, lint, types, migrations 0001 to 0055, unit, DB suite, one production `next build`, smoke on that build, e2e at 320, 375, 768, 1280 and 1440, dependency audit. Recorded in `docs/almash-port/NEXT.md`.
2. The security audit pass (above): done.
3. One combined CI run from `main` (the deploy job), then `/api/health` must show schema 0055.

## Owner clicks, in order

| # | Area | Exactly what to click | Laptop on | Unblocks |
|---|---|---|---|---|
| 1 | Cloudflare | Sign in when asked. Claude makes every DNS record by API: `@`, `www`, `*` (proxied), `stores` (DNS only), SES DKIM, SPF, DMARC, BIMI, Search Console, SSL Full (strict), Turnstile | Yes | Everything |
| 2 | Hub and hosting | Approve your Zillions Admin membership in the Almash hub; in GitHub, environment `production`, confirm `DEPLOY_HOST`. Claude adds `PUBLIC_HOST` and `DEPLOY_SSH_KEY` | Yes | Staff sign-in, deploys |
| 3 | Stripe | Reveal the live key and add the webhook (OWNER_STEPS 3); turn on Connect Express (24) | Yes | Payments, refunds, shop payouts |
| 4 | Email | Press Submit on the SES production access form; paste the Resend key | Yes | Every email |
| 5 | Shopify | Rotate the Admin token (OWNER_STEPS 1) | Yes | Catalogue sync |
| 6 | Admin, Settings | Approve privacy and terms, add the GST/HST number, confirm the defaults listed in `docs/releases/r48-port.md` | No | Honest copy, invoices |
| 7 | Old data | Say go for the cutover window | No | Existing customers keep accounts |
| 8 | Apps | Items 30 to 38 in OWNER_STEPS (D-U-N-S, Apple, Google Play, Firebase, Expo) | Yes | Store apps, phone alerts |

Then, with no further click: Claude writes `/opt/almash/env/zillions.env`, creates the database and runs migrations, registers Zillions on the hub, installs the Caddy site and minute timer from `infra/`, deploys from `main`, checks `/api/health`, runs the cutover, switches DNS, submits the sitemap and IndexNow, and posts the update.

## Environment variables

Names are in `.env.example`; the server env file holds them, nothing is a build input. Required: `APP_ENV`, `SITE_ORIGIN`, `ROOT_DOMAIN`, `DATABASE_URL`, `SESSION_SECRET`, `VISITOR_SALT`, `TICK_SECRET`, hub keys (`HUB_*`, `INTERNAL_KEY_*`), `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, SES (`AWS_*`, `SES_CONFIGURATION_SET`), `RESEND_API_KEY`, `TURNSTILE_SECRET`, `TURNSTILE_SITE_KEY` (read at run time), storage (`STORAGE_*`). Optional (feature hides or runs on its fake until set): `FCM_SERVICE_ACCOUNT` and `APP_APPLE_TEAM_ID` (apps), `INDEXNOW_KEY`, `GOOGLE_OAUTH_*`, `SHOPIFY_*`, `BLOG_FEED_URL`. Never in production: `PAYMENTS_FAKE`, `EMAIL_FAKE`, `TEXTS_FAKE`, `INDEXNOW_FAKE`, `GSC_FAKE`.

## Not in this build

- Release 5 rest (AI with fakes, live chat, campaigns, reviews, KPIs) and release 6 and 7 rest (`docs/almash-port/progress.md`). None blocks ordering, designing, paying, fulfilment or payouts.
- AI photo editing (skipped by decision), the Rewards public page.
- The local ledger package from the Ajar repository: not needed here.

## Round 4 (2026-11-25)

No new owner step for this build. The weekly staff meeting invites reach this build's staff from the hub once the hub sends email; in-site calls need the shared LiveKit (almash `docs/handoff/GO_LIVE.md`, round 4).
