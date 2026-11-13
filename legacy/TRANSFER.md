# TRANSFER.md — Zillions System Architecture & Replication Guide

## Purpose

This document is for Claude Code sessions working on **other Almash-branded sites** in other GitHub repos. It captures everything needed to understand and replicate the Zillions system: architecture, patterns, bugs fixed, and lessons learned. Read this entire document before touching any code.

---

## System Overview

Zillions is a **multi-tenant SaaS platform** for custom merch production (screen printing, embroidery, DTF, DTG). Based in Toronto. Three user tiers:

1. **Zillions admin** — manages all tenants, products, orders globally
2. **Decorators** — B2B users with their own branded storefronts (subdomains or custom domains)
3. **Customers** — end users who buy from decorator storefronts

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 App Router (NOT Pages Router) |
| Database | Supabase (Postgres + RLS + Auth + Storage) |
| Payments | Stripe Connect (decorator payouts) + Stripe Checkout (subscriptions) |
| Canvas editor | Fabric.js |
| Cart state | Zustand with localStorage persistence |
| Styling | Tailwind CSS |
| Hosting | Vercel (with cron) |
| Merch catalog | SanMar PromoStandards API (stubbed — awaiting credentials) |
| Email | Posts to `almash.ca/api/notify` (NOT Resend directly) |

---

## Multi-Tenant Architecture

### How it works

```
Request → middleware.ts → resolves tenant from hostname → injects headers → server components read headers
```

### Middleware (`middleware.ts`)

Reads `request.headers.get("host")`, strips port, matches against:
1. Exact `custom_domain` match in tenants table
2. Subdomain match: `slug.zillions.ca` → match by slug

Injects headers:
- `x-tenant-id` — UUID
- `x-tenant-slug` — string
- `x-is-zillions` — "true" or "false"
- `x-tenant-plan` — "free" or "paid"

**CRITICAL**: Middleware EXCLUDES `/api/webhooks` and `/api/cron` from tenant resolution. These routes must handle auth themselves.

### Reading tenant in server components (`lib/tenant.ts`)

```typescript
import { getTenantFromHeaders } from "@/lib/tenant";
const tenant = await getTenantFromHeaders();
// tenant.id, tenant.slug, tenant.name, tenant.is_zillions, tenant.plan, tenant.logo_url, tenant.brand_colors
```

Helper functions: `getTenantIdFromHeaders()`, `isZillionsTenant()`.

### Subdomain DNS Requirements

**Wildcard subdomain `*.zillions.ca` REQUIRES Vercel to control DNS nameservers.**

- Transfer nameservers to Vercel: `ns1.vercel-dns.com`, `ns2.vercel-dns.com`
- After transfer, re-add in Vercel DNS panel ONLY: MX records, SPF TXT, DKIM TXT, Resend CNAMEs
- Do NOT re-add A records or www CNAME — Vercel handles these automatically
- CNAME-based approach CANNOT support wildcard subdomains — nameserver transfer is the only solution

---

## Database Schema

### `tenants`
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| slug | text | unique, used for subdomain |
| name | text | display name |
| custom_domain | text | nullable |
| logo_url | text | nullable |
| brand_colors | jsonb | nullable |
| plan | text | "free" or "paid" |
| platform_fee_pct | integer | default 7 (NOT 5) |
| stripe_account_id | text | nullable, for Connect |
| is_zillions | boolean | default false — ADDED IN MIGRATION 007 |

### `products`
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| tenant_id | uuid | FK tenants |
| name | text | |
| base_price_cad | numeric | |
| category | text | |
| sizes | text[] | |
| colors | text[] | |
| active | boolean | |
| sanmar_style | text | nullable |

### `orders`
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| tenant_id | uuid | FK tenants |
| customer_email | text | |
| status | text | enum |
| total_cad | numeric | |
| shipping_address | jsonb | |
| stripe_payment_intent_id | text | nullable |
| decoration_type | text | screen_print/embroidery/dtf/dtg |
| platform_fee_pct | integer | snapshot at time of order |

### `order_items`
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| order_id | uuid | FK orders |
| product_id | uuid | **NULLABLE since migration 008** |
| quantity | integer | |
| unit_price_cad | numeric | |
| specs | jsonb | includes print_size |

### `quotes`
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| tenant_id | uuid | FK tenants |
| customer_email | text | |
| status | text | |
| items | jsonb | |
| decoration_type | text | |
| color_count | integer | |
| stitch_count | integer | |
| speed_tier | text | |
| file_url | text | |

### `tenant_pricing`
Custom pricing overrides per decorator. Overrides Zillions base rates.

### `invoices`
Added in migration 006. Per-tenant invoices with `customer_email`, `amount_cad`, `status`, `line_items`, `due_date`.

### `imported_customers`
Added in migration 006. `email`, `name`, `phone`, `notes` per tenant.

### `decorator_applications`
Public submissions. `business_name`, `contact_email`, `status`.

---

## Migrations (Run in Order)

| File | What it does |
|---|---|
| 001_initial_schema.sql | Core tables, enums, indexes, triggers |
| 002_rls_policies.sql | All RLS policies |
| 003–005 | Additional schema/indexes (check files) |
| 006_invoices_and_customers.sql | invoices + imported_customers tables with RLS |
| 007_add_is_zillions.sql | `ALTER TABLE tenants ADD COLUMN is_zillions BOOLEAN NOT NULL DEFAULT false` — **WAS MISSING, caused all decorator signups to fail** |
| 008_manual_orders.sql | Makes `order_items.product_id` nullable; sets default `platform_fee_pct` to 7 |

---

## Auth Systems — TWO SEPARATE SYSTEMS

This is the most critical thing to get right. There are **two completely different auth systems** and they must never be mixed.

### System 1: Admin auth (cookie-based)

- Cookie name: `admin_auth`, value: `"1"`, httpOnly, 7 days, path `/admin`
- Set by `adminLogin` server action in `app/admin/actions.ts`
- **All `/api/admin/*` routes check this cookie — NOT Supabase auth**

```typescript
const cookieStore = cookies();
if (cookieStore.get("admin_auth")?.value !== "1") {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
```

Admin routes: products, invoices, invoices/[id]/mark-paid, customers/import, pricing, applications/[id]/approve, orders, quotes, decorators.

### System 2: Decorator/Customer auth (Supabase email auth)

- Magic link / email OTP
- Used in all `/api/decorator/*` routes

```typescript
const supabase = createClient();
const { data: { user } } = await supabase.auth.getUser();
if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
```

### Auth confirmation email flow

1. User clicks magic link → goes to `zillions.ca/auth/callback`
2. `app/auth/callback/route.ts` exchanges PKCE code with Supabase
3. Redirects to `almash.ca/confirm?confirmed=true`

---

## Pricing Engine

- **All prices are in CAD internally** — convert for display only
- Pure functions, no side effects
- `lib/pricing/matrices.ts` — base rate tables (screen print, embroidery, DTF, DTG, garment prices, speed multipliers, shipping)
- `lib/pricing/engine.ts` — calculation functions
- `lib/pricing/types.ts` — `DecorationConfig`, `PriceBreakdown`, `TenantPricingRow` interfaces
- `lib/pricing/tenantPricing.ts` — `getTenantPricingRows(tenantId)` fetches decorator custom overrides

Decoration types: `screen_print`, `embroidery`, `dtf`, `dtg`
Speed tiers: `standard`, `rush`, `super_rush`

---

## Currency System

- CAD/USD toggle — all internal prices CAD, convert for display only
- `CurrencyProvider` in `lib/currency/context.tsx`
- `useCurrency()` hook returns `{ currency, rate, toggleCurrency, formatPrice }`
- Exchange rate from `open.er-api.com` with **2.5% markup**, 1h cache via `/api/exchange-rate`
- Fallback rate: 0.73

---

## Design System

### Colors (tailwind.config.ts)
```
brand-red:   #cc0000
brand-black: #0a0a0a
brand-grey:  #f5f5f5
```

### Fonts
| Variable | Font | Usage |
|---|---|---|
| `--font-bebas` | Bebas Neue | `font-display` — headings |
| `--font-barlow-condensed` | Barlow Condensed | `font-subheading` |
| `--font-barlow` | Barlow | `font-body` — body text |

All three loaded in `app/layout.tsx` via `next/font/google`.

---

## Stripe Integration

### Stripe Connect (decorator payouts)
- `POST /api/decorator/stripe/connect` — creates Connect account + account link
- `GET /api/decorator/stripe/callback` — saves `stripe_account_id` to tenant after onboarding
- Platform fee applied at PaymentIntent creation using tenant's `platform_fee_pct`

### Stripe Checkout (subscription upgrade)
- `POST /api/decorator/subscription` — creates Checkout session
- **Requires `STRIPE_PAID_PLAN_PRICE_ID` env var** — if missing, uses placeholder and breaks silently
- Fix: create price in Stripe dashboard → add env var to Vercel

### Webhooks (`/api/webhooks/stripe`)
- Handles: `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.refunded`, `customer.subscription.updated`, `customer.subscription.deleted`
- **Excluded from middleware** (hardcoded in middleware matcher config)
- Verified by Stripe webhook signature (`STRIPE_WEBHOOK_SECRET`)

---

## Email

Does NOT use Resend directly. Posts JSON to `https://almash.ca/api/notify`.

```typescript
await fetch("https://almash.ca/api/notify", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ type: "order_confirmation", ...data }),
});
```

Almash repo (`almash.ca`) handles Resend configuration and email templates.

---

## File Storage (Supabase Storage)

| Bucket | Purpose | Max size | URL TTL |
|---|---|---|---|
| `design-uploads` | Uploaded design files | 50MB | 24 hours |
| `canvas-renders` | Fabric.js canvas PNG exports | — | 7 days |

Routes: `POST /api/upload` (design files), `POST /api/canvas-render` (canvas PNG).

---

## Supabase Client Usage

```typescript
// Server-side, respects RLS (use for user-facing operations)
import { createClient } from "@/lib/supabase/server";
const supabase = createClient();

// Server-side, bypasses RLS (use for admin operations and server-side writes)
import { createServiceClient } from "@/lib/supabase/server";
const supabase = createServiceClient();

// Browser only, anon key
import { createBrowserClient } from "@/lib/supabase/client";
```

---

## Environment Variables

| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Never expose to client |
| `STRIPE_SECRET_KEY` | Yes | |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Yes | |
| `STRIPE_WEBHOOK_SECRET` | Yes | |
| `STRIPE_PAID_PLAN_PRICE_ID` | Yes | Create in Stripe dashboard; upgrade button broken without this |
| `CRON_SECRET` | Yes | Random string; protects cron routes |
| `ADMIN_EMAIL` | Yes | Zillions admin login email |
| `ADMIN_PASSWORD` | Yes | Zillions admin login password |
| `NEXT_PUBLIC_APP_URL` | Yes | e.g. `https://zillions.ca` |
| `SANMAR_USERNAME` | Stubbed | Not active yet |
| `SANMAR_PASSWORD` | Stubbed | Not active yet |

---

## Vercel Configuration

`vercel.json`:
```json
{
  "crons": [
    {
      "path": "/api/cron/sync-sanmar",
      "schedule": "0 6 * * *"
    }
  ]
}
```

Cron route protected by `Authorization: Bearer ${CRON_SECRET}` header check.

---

## SanMar Integration

Stubbed. Daily cron sync at 6am UTC via `/api/cron/sync-sanmar`. PromoStandards SOAP API. Awaiting credentials (`SANMAR_USERNAME`, `SANMAR_PASSWORD`).

---

## Key Code Patterns

### Next.js 14 metadata + viewport (REQUIRED pattern)

```typescript
import type { Metadata, Viewport } from "next";

// MUST be separate export — do NOT nest inside metadata
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata(): Promise<Metadata> {
  // ...
}
```

### Server→Client boundary rule

**Never pass functions (callbacks, event handlers) as props from Server Components to Client Components.**

```typescript
// WRONG — crashes with digest error
<ClientModal onAdded={() => router.refresh()} />

// RIGHT — handle reload inside the Client Component
// Inside ClientModal:
window.location.reload(); // or router.refresh()
```

### Manual order/quote (no product)

When creating orders without a real product:
```typescript
product_id: null as unknown as string, // workaround until migration 008 applied
specs: { print_size: "medium" as const }, // print_size is required
```

Shipping address for manual orders:
```typescript
shipping_address: {
  line1: "Manual Order",
  city: "N/A",
  province: "N/A",
  postal_code: "N/A",
  country: "CA",
}
```

Quote insert — all four fields required:
```typescript
{
  color_count: 1,
  stitch_count: 0,
  speed_tier: "standard",
  file_url: "",
  // ...other fields
}
```

### Tenant-aware component

```typescript
// Server Component
import { getTenantFromHeaders } from "@/lib/tenant";
const tenant = await getTenantFromHeaders();

// Use in JSX
<Header tenant={tenant} />
```

### Logo display (use image, not text)

```tsx
import Image from "next/image";
// WRONG — shows styled text, not actual logo
<span className="font-display text-2xl">ZILLIONS</span>

// RIGHT
<Image src="/zillions-logo-white.png" alt="Zillions" width={120} height={32} />
```

---

## Bugs Fixed This Session

### 1. Admin portal crash (digest 269802589)
**Cause**: `onAdded: () => void` prop passed from Server Component to `AddDecoratorButton` Client Component. Event handlers cannot cross Server→Client boundary.
**Fix**: Remove prop, use `window.location.reload()` inside Client Component.
**Files**: `app/admin/AddDecoratorModal.tsx`

### 2. Admin API routes returning 401 / 0 products shown
**Cause**: All 6 admin routes checked `user.email !== ADMIN_EMAIL` (Supabase auth) but admin portal uses cookie auth. Admin never has a Supabase session so all returned 401.
**Fix**: Replace with `cookieStore.get("admin_auth")?.value === "1"` check.
**Files**: All `app/api/admin/*/route.ts` files

### 3. `is_zillions` column missing from DB
**Cause**: Column defined in TypeScript types and used in code, but never added to Postgres schema.
**Symptom**: All decorator signups failed with "column is_zillions does not exist".
**Fix**: Migration 007: `ALTER TABLE tenants ADD COLUMN is_zillions BOOLEAN NOT NULL DEFAULT false`

### 4. `product_id` not nullable for manual orders
**Cause**: `order_items.product_id` had NOT NULL constraint. Manual orders have no product.
**Workaround**: `null as unknown as string` in TypeScript.
**Fix**: Migration 008 drops NOT NULL constraint.

### 5. `ShippingAddress` type error
**Cause**: `{}` not assignable to `ShippingAddress` interface.
**Fix**: Use explicit object with all required fields (see pattern above).

### 6. `OrderItemSpecs` type error
**Cause**: `print_size` required field not provided.
**Fix**: `{ print_size: "medium" as const }`

### 7. `QuoteInsert` type error
**Cause**: Missing `color_count`, `stitch_count`, `speed_tier`, `file_url` fields.
**Fix**: Include all four fields explicitly.

### 8. "Unsupported metadata view" warnings
**Cause**: `viewport` nested inside `metadata` object — deprecated in Next.js 14+.
**Fix**: Move to separate `export const viewport: Viewport = {...}`. Import `Viewport` from `"next"`.
**Files**: `app/layout.tsx`

### 9. Logo CDN issues (space in filename)
**Cause**: `/zillions logo white.png` has a space in the filename. Vercel edge CDN shows `-` status for files with spaces in URL path.
**Fix**: Renamed to `/zillions-logo-white.png`. Updated all 12 references.
**Rule**: Never use spaces in filenames in `public/`.

### 10. Zillions wordmark showing as styled text
**Cause**: Decorator dashboard and onboarding page used `<span className="font-display">ZILLIONS</span>` instead of the actual logo image.
**Fix**: Replace with `<Image src="/zillions-logo-white.png" ...>` in both locations. Add `Image` import.
**Files**: `app/decorator/dashboard/DecoratorDashboardClient.tsx`, `app/decorator/onboarding/page.tsx`

### 11. Default platform fee 5% instead of 7%
**Cause**: `AddDecoratorModal` default form state had `platform_fee_pct: 5`. Create-tenant route also used 5.
**Fix**: Changed to 7 in modal default state, create-tenant route, and migration 008 default.
**Files**: `app/admin/AddDecoratorModal.tsx`, `app/api/decorator/create-tenant/route.ts`

### 12. Wildcard subdomain not resolving
**Cause**: Registrar (Netfirms) had DNS control. Vercel cannot issue wildcard TLS certs or serve `*.zillions.ca` without DNS control.
**Fix**: Transfer nameservers to `ns1.vercel-dns.com` + `ns2.vercel-dns.com`. Re-add in Vercel: MX, SPF, DKIM, Resend CNAMEs only. Vercel auto-handles A and www.
**Note**: CNAME approach cannot work for wildcards — NS transfer is the only solution.

### 13. Footer showing Zillions-specific copy on decorator storefronts
**Cause**: Footer hardcoded "Toronto's custom merch house" for all tenants.
**Fix**: Check `tenant.is_zillions` — show generic copy for decorators. Show "Powered by Zillions" badge on free tier.
**Files**: `components/layout/Footer.tsx`

---

## Pending Issues (Not Yet Fixed)

| Issue | Fix needed |
|---|---|
| "Upgrade to Pro" button broken | Create price in Stripe dashboard → set `STRIPE_PAID_PLAN_PRICE_ID` in Vercel env vars |
| SanMar sync stubbed | Receive credentials → implement PromoStandards SOAP calls |

---

## What to Replicate for Other Almash Sites

1. Copy the middleware tenant resolution pattern (`middleware.ts`)
2. Copy `lib/tenant.ts`, `lib/supabase/server.ts`, `lib/supabase/client.ts`
3. Set up Supabase project with same schema — run all 8 migrations in order
4. Implement two separate auth systems: cookie for admin, Supabase for users
5. Set up Vercel project with wildcard domain (requires NS transfer to Vercel)
6. Set all env vars (especially `STRIPE_PAID_PLAN_PRICE_ID`)
7. Route email through the central Almash API, not Resend directly
8. **Never** put `viewport` inside `metadata` object
9. **Never** pass event handlers across Server→Client component boundary
10. **Always** use cookie auth for admin routes, Supabase auth for decorator routes
11. Default `platform_fee_pct` should be **7**, not 5
12. **Never** use spaces in filenames in `public/` directory
13. When showing brand logo: use `<Image>` component, not styled text
