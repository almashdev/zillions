# Old features: kept, dropped or planned (REQ-053)

Source: `docs/handoff/EXISTING.md`, the earlier build read file by file (snapshot `0c4eb08`). Every page, route, form and integration it lists is below. Kept rows name the file that holds the feature today; Dropped rows give the reason from BUILD_PLAN.md, EXISTING.md "Keep or replace" or `docs/knowledge-base.md`; Planned rows name the BUILD_PLAN release that ports them. The old code that is not built yet is parked in `legacy/`. `npm run check:old-features` fails when a Kept path does not exist.

## Storefront pages

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| Home `/` (hero, services, categories, bundles and print-shop teasers) | page | Kept | `src/app/page.tsx` |
| `/catalog` product grid | page | Kept | `src/app/catalog/page.tsx` |
| `/product/<id>` canvas editor with live price | page | Kept | `src/app/product/[id]`, `src/features/editor/CanvasEditor.tsx`, `src/features/editor/PriceBreakdownPanel.tsx` |
| Editor selectors (method, locations, ink colours, stitches, size, sides, speed) and design upload | page part | Kept | `src/features/editor/PrintMethodSelector.tsx`, `src/features/editor/ColorCountSelector.tsx`, `src/features/editor/StitchCountSelector.tsx`, `src/features/editor/PrintSizeSelector.tsx`, `src/features/editor/SideSelector.tsx`, `src/features/editor/SpeedSelector.tsx`, `src/features/editor/DesignUploader.tsx` |
| Upsell of other products | page part | Kept | `src/features/editor/UpsellSection.tsx`, `src/app/api/upsell/route.ts` |
| `/cart` | page | Kept | `src/app/cart/page.tsx`, `src/lib/cart` |
| `/checkout` with Stripe Payment Element | page | Kept | `src/app/checkout/page.tsx`, `src/app/api/checkout/route.ts` |
| `/order/<id>` thank-you page by id | page | Kept | `src/app/order/[token]/page.tsx` |
| `/quote` with live estimate | page | Kept | `src/app/quote/page.tsx` |
| `/contact` | page | Kept | `src/app/contact/page.tsx` |
| `/bundles` (six bundles) | page | Kept | `src/app/bundles/page.tsx` |
| Method pages screen printing, embroidery, DTF, DTG | page | Kept | `src/app/services/screen-printing`, `src/app/services/embroidery`, `src/app/services/dtf`, `src/app/services/dtg` |
| `/for-print-shops` pitch and application form | page | Kept | `src/app/for-print-shops/page.tsx` |
| `/blog` and `/blog/<slug>` from the hub feed | page | Kept | `src/app/blog/page.tsx`, `src/app/blog/[slug]` |
| `robots.ts`, `sitemap.ts` | route | Kept | `src/app/robots.txt`, `src/app/sitemap.xml` |

## Customer account

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| `/account/login` | page | Kept | `src/app/account/login/page.tsx`, `src/app/account/verify` |
| `/account/signup` and `/account/reset-password` (passwords) | page | Dropped | Customer sign-in is an email link with no password (`docs/knowledge-base.md`, decision 5) |
| `/account/orders` and `/account/orders/<id>` | page | Kept | `src/app/account/orders/page.tsx`, `src/app/account/orders/[id]` |
| `/auth/callback` sending people to `almash.ca/confirm` | route | Dropped | Auth emails land on the Zillions domain; email-link sign-in replaces the Supabase callback (EXISTING.md, Bugs and gaps) |

## Print shop (decorator) portal

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| `/decorator/signup` application | form | Kept | `src/app/for-print-shops/page.tsx` |
| `/decorator/login` and `/decorator/dashboard` (orders, quotes, invoices) | portal | Kept | `src/app/shop/jobs`, `src/app/shop/statements` |
| Dashboard branding and custom domain (paid) | feature | Kept | `db/migrations/0038_store_domain_plan.sql`, `src/server/tenant.ts` |
| Dashboard pricing overrides per print shop | feature | Planned | BUILD_PLAN.md "Existing site: rows not in the inventory", R3; the old code is in git history (`git show ccc3203bd:legacy/tenantPricing.ts`) and a store sets one markup over the Zillions price today (`src/server/tenant.ts`) |
| Decorator self sign-up creating a tenant | feature | Kept | `src/server/tenant.ts`, `src/app/staff/print-shops/page.tsx` |
| Stripe Connect Standard onboarding | integration | Planned | BUILD_PLAN.md "Existing site: rows not in the inventory", R3 ("keep Connect, move to kit payments"); shop payouts run through the kit payout queue today (`src/server/fulfilment.ts`) |
| Order routing between print shops | feature | Kept | `db/migrations/0031_fulfilment.sql`, `src/server/fulfilment.ts` |

## Admin

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| `/admin` password sign-in with the `admin_auth=1` cookie | auth | Dropped | Anyone could set the cookie (EXISTING.md security note 2); replaced by hub SSO |
| Decorator applications (approve) | page | Kept | `src/app/staff/print-shops/[id]` |
| Manual orders and quotes | page | Kept | `src/app/staff/orders/page.tsx`, `src/app/staff/quotes/new` |
| `/admin/products` | page | Kept | `src/app/staff/blanks` |
| `/admin/pricing` matrix overrides | page | Kept | `src/lib/pricing/matrices.ts`, `db/migrations/0006_settings.sql` |
| `/admin/invoices` (create, mark paid) | page | Kept | `src/app/staff/invoices/page.tsx` |
| `/admin/customers` with CSV import | page | Kept | `src/app/staff/customers/page.tsx` |
| "Sync SanMar" button calling the cron from the browser | feature | Dropped | Always failed (needs the cron secret); the sync runs from the minute tick (EXISTING.md, Bugs and gaps) |

## API routes

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| `account/orders` | route | Kept | `src/app/account/orders/page.tsx`, `src/app/api/account/me/route.ts` |
| `admin/*` routes with the cookie check | route | Dropped | Replaced by staff actions through the door behind hub SSO; old code in git history (`ccc3203bd:legacy/app`) |
| `canvas-render` and `upload` (open to anyone, SVG accepted) | route | Kept | `src/app/api/upload/route.ts`, `src/features/editor/CanvasEditor.tsx` |
| `checkout/create-payment-intent` (browser-priced) | route | Kept | `src/app/api/checkout/route.ts`, `src/lib/pricing/line.ts` |
| `contact` forwarding to the hub relay | route | Kept | `src/app/api/lead/route.ts` |
| `cron/sync-sanmar` (Vercel cron, stub) | route | Kept | `db/migrations/0070_sanmar_sync.sql`, `src/server/tick.ts` |
| `decorator/*` routes (tenant, invoices, orders, pricing, quotes, Stripe, subscription, branding, domain) | route | Kept | `src/app/shop`, `src/server/tenant.ts` |
| `decorator-applications` | route | Kept | `src/app/for-print-shops/page.tsx` |
| `exchange-rate` and the CAD/USD toggle | route | Kept | `src/lib/currency/context.tsx` |
| `upsell` | route | Kept | `src/app/api/upsell/route.ts` |
| `webhooks/stripe` | route | Kept | `src/app/api/webhooks/stripe` |

## Data, content and integrations

| Old item | Kind | Status | Current path (Kept) or reason |
|---|---|---|---|
| Pricing engine and its 45 tests | code | Kept | `src/lib/pricing/engine.ts`, `src/lib/pricing/matrices.ts`, `tests/unit/pricing.test.ts` |
| Canvas utilities (print-area bounds, PNG export) | code | Kept | `src/features/editor/useDesigner.ts`, `src/lib/garments/index.ts` |
| Print-area definitions per product type and products | data | Kept | `db/migrations/0007_catalogue.sql` |
| Orders, order items, quotes, invoices, customer profiles, imported customers | data | Kept | `db/migrations/0008_orders.sql`, `db/migrations/0017_quotes.sql`, `db/migrations/0018_customers.sql` |
| `chat_sessions` (AI chat never built) | data | Dropped | Unused table; live chat is the kit chat (EXISTING.md, Bugs and gaps) |
| Storage buckets for designs and renders | integration | Kept | `src/app/api/upload/route.ts` |
| Brand colours, fonts Bebas Neue, Barlow Condensed, Barlow | brand | Kept | `src/app/globals.css`, `src/app/fonts/bebas-neue-latin-400-normal.woff2`, `src/app/fonts/barlow-latin-400-normal.woff2` |
| Logo files | brand | Kept | `public/zillions-logo.svg`, `public/zillions-logo-white.png` |
| Hub email relay `almash.ca/api/notify` | integration | Dropped | Replaced by the kit outbox with the Zillions theme (EXISTING.md "Keep or replace") |
| Floating WhatsApp button | integration | Dropped | Replaced by the shared line and live chat (EXISTING.md "Keep or replace") |
| Vercel hosting and cron | integration | Dropped | Hosting rule: the Almash server and the minute tick |
| `Access-Control-Allow-Origin: *` with credentials | config | Dropped | Security note 8 |
| Shopify store (phase 1, outside this repo) | integration | Kept | `scripts/import-shopify.mjs` |
| `PROJECT.md` with a token and personal details | docs | Dropped | Security note 1: never copied |
