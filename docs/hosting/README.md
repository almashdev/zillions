# Where Zillions runs

Owner rule (2026-11-13): no Vercel and no Cloudflare Workers. Zillions runs on the Almash server.

| Part | How |
|---|---|
| Site | Next.js `output: 'standalone'` (Node 22) in one container, `infra/Dockerfile`, behind Caddy (`infra/site.caddy`). `almash deploy zillions <commit>` loads the image the CI built. |
| Cloudflare | DNS and proxy (cache) only. No Workers, no Workers paid plan, no Cloudflare Email. |
| Database | Its own Postgres database `zillions` on the same server (role prefix `zil_`). Numbered migrations in `db/migrations`, schema marker in every response. The site's role may only execute functions in schema `app`. |
| Files | The server's S3-compatible storage through the kit `storage` module (`STORAGE_*`). Private: served through `/files`. |
| Timed work | One call a minute to `POST /api/tick` from a systemd timer on the server (`infra/zillions-tick.timer`). No Vercel cron. |
| Email | Amazon SES for transactional and staff mail, Resend as the fallback. Marketing mail needs consent and carries one-click unsubscribe. |
| Analytics | The first-party beacon (`/api/track`). No third-party trackers. |
| CI and deploy | `.github/workflows/ci.yml`: one check job (the same steps as `scripts/check-all.sh`), then deploy over SSH with the deploy key. GitHub is the source of truth. |

## What the old site used and where it went (cutover A)

| Old (Vercel + shared Supabase project) | New |
|---|---|
| Vercel hosting, wildcard subdomain | Container behind Caddy; `*.zillions.ink` in `infra/site.caddy`; custom domains through the server's own-domain router (almash `infra/caddy`), which asks `/internal/tls-allowed` |
| `vercel.json` cron `/api/cron/sync-sanmar` daily 06:00 UTC | The minute tick. The SanMar sync itself is a stub until credentials arrive (R3), the old stub is in git history (`ccc3203bd:legacy/sanmar`) |
| `next/font/google`, remote image hosts | Fonts are files in `src/app/fonts`; images are local or from own storage (`images.unoptimized`) |
| Supabase Auth (customers, decorators) | Customers: email sign-in links, own sessions. Staff: Almash hub single sign-on. Decorator sign-in returns with the supplier portal (R3) |
| Tables `tenants`, `products`, `product_print_areas`, `orders`, `order_items`, `quotes`, `decorator_applications`, `customer_profiles`, `design_uploads`, `invoices`, `imported_customers`, `tenant_pricing`, `order_routing`, `chat_sessions` in the shared project | `zil.tenants`, `zil.products`, `zil.product_print_areas`, `zil.orders`, `zil.order_items`, leads in `app.lead` (quotes and applications), `zil.customers`. Invoices, imported customers, tenant pricing and order routing come with R2 to R4 |
| Buckets `design-uploads`, `canvas-renders` (signed links) | Private storage keys `designs/...` and `renders/...`, served through `/files` |
| Email through another site's relay (`/api/notify`) | Own outbox (`app.notification_outbox`) in the Zillions theme, sent on the tick |
| Quote and contact forms posted to another site | `/api/lead` into this database |
| Env: `NEXT_PUBLIC_SUPABASE_*`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD`, `NOTIFY_SECRET`, `CRON_SECRET`, `VERCEL_*` | Gone. The names the site reads are in `.env.example` |

## Cutover B (the data), planned

1. Freeze writes on the old site (maintenance banner on checkout).
2. Export from the shared project: `tenants`, `products`, `product_print_areas`, `orders` + `order_items`, `quotes`, `decorator_applications`, `customer_profiles`, `imported_customers`, `invoices`, `tenant_pricing`, and the two buckets.
3. Load with a one-time script into the new tables: dollars to integer cents; old statuses `pending` to `new`, `confirmed` to `paid`; quotes and applications become leads; customers are matched by lower-case email. Imported people are not marketing consent.
4. Verify counts and totals per table against the export, then point DNS at the server.
5. Keep the old project read-only until one full week of orders has reconciled, then remove its Zillions tables.

Shopify: import products and customers once (after the leaked Admin API token is rotated), keep it read-only until cutover B passes, then cancel it.

## Off the server (fallback)

The build is a plain Node server: `node .next/standalone/server.js` with the variables of `.env.example` runs anywhere Node 22 and Postgres 16 or newer are available. Nothing depends on a hosting vendor's proprietary service.
