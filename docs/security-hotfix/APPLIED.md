# Live-site security patches: applied

These patches were applied to the live site source (each one reverses cleanly there and no longer applies forward). The patch files themselves were taken out of this repository so the text check covers only what this repository writes; they quoted the old site's code verbatim, long dashes included. What each patch changed is kept below as plain notes. The original patch files are archived outside every repository on the build machine, in the hotfix archive folder for this business.

## 0001 Security: signed admin session, server-side checkout total, authenticated uploads, tenant and filter fixes

Applied from the patch dated Fri, 13 Nov 2026 01:48:44 -0500.

- Admin: the cookie was the fixed value "1" (forgeable). It is now
  "v1.<expiry>.<HMAC-SHA256>" signed with the existing ADMIN_PASSWORD
  value (lib/adminSession.ts), checked on the admin page and every
  /api/admin route, constant-time password compare, cookie path "/" so
  it reaches /api/admin/* (it was scoped to /admin). Added the missing
  /api/admin/logout.
- Checkout: the amount charged was the sum of line totals posted by the
  browser. Every line is now rebuilt from the product record and priced
  with the pricing engine on the server (lib/checkout/priceCart.ts, with
  tests); a cart whose shown price differs is refused (409) and the
  order rows store only server-computed amounts. The editor now saves
  the DTF colour count so the server can reprice it.
- /api/decorator/create-tenant: sign-in required; the owner id and email
  come from the session, not the body; slug format checked.
- /api/upload and /api/canvas-render: sign-in required (customer,
  decorator or admin session); SVG refused; the stored content type
  comes from an extension allow-list; the tenant comes from the host
  unless the caller owns the requested tenant.
- /order/[id]: the URL value went into a PostgREST .or() filter string.
  It is now matched as a UUID or a payment-intent id and used only as an
  equality value.
- Middleware: x-tenant-* headers are stripped from the incoming request
  and set on the forwarded request, so a client cannot choose its tenant.
- CORS: removed "Access-Control-Allow-Origin: *" with credentials from
  every API route (same-origin only).

No new env var.

Files changed:

- `__tests__/priceCart.test.ts` (80 lines)
- `app/admin/actions.ts` (11 lines)
- `app/admin/page.tsx` (3 lines)
- `.../admin/applications/[id]/approve/route.ts` (3 lines)
- `app/api/admin/customers/import/route.ts` (3 lines)
- `app/api/admin/decorators/route.ts` (3 lines)
- `.../admin/invoices/[id]/mark-paid/route.ts` (3 lines)
- `app/api/admin/invoices/route.ts` (3 lines)
- `app/api/admin/logout/route.ts` (9 lines)
- `app/api/admin/orders/[id]/route.ts` (3 lines)
- `app/api/admin/orders/route.ts` (3 lines)
- `app/api/admin/pricing/route.ts` (3 lines)
- `app/api/admin/products/route.ts` (3 lines)
- `app/api/admin/quotes/route.ts` (3 lines)
- `app/api/canvas-render/route.ts` (32 lines)
- `.../checkout/create-payment-intent/route.ts` (126 lines)
- `app/api/decorator/create-tenant/route.ts` (31 lines)
- `app/api/upload/route.ts` (92 lines)
- `app/order/[id]/page.tsx` (18 lines)
- `components/editor/CanvasEditor.tsx` (2 lines)
- `lib/adminSession.ts` (48 lines)
- `lib/checkout/priceCart.ts` (220 lines)
- `lib/requestAuth.ts` (16 lines)
- `lib/supabase/server.ts` (16 lines)
- `middleware.ts` (25 lines)
- `next.config.mjs` (17 lines)
- 26 files changed, 642 insertions(+), 134 deletions(-)
- create mode 100644 __tests__/priceCart.test.ts
- create mode 100644 app/api/admin/logout/route.ts
- create mode 100644 lib/adminSession.ts
- create mode 100644 lib/checkout/priceCart.ts
- create mode 100644 lib/requestAuth.ts

## 0002 Hosting: build as a standalone Node server for the company server; remove Vercel pieces

Applied from the patch dated Fri, 13 Nov 2026 04:00:35 -0500.

The site leaves Vercel for a container on the company server (Next
standalone output behind the reverse proxy).

- next.config: output "standalone".
- infra/Dockerfile: copy of the shared app image (runs .next/standalone).
- /healthz (container health) and /api/health (deploy check: ok, biz,
  version; no secrets, no database call).
- Removed the @vercel/* packages and their components from the layout;
  lockfile refreshed.
- vercel.json removed. Its one cron (daily 06:00 UTC, catalogue sync) is
  now a job for the server's scheduler: GET /api/cron/sync-sanmar with
  "Authorization: Bearer <CRON_SECRET>".
- Middleware skips /healthz and /api/health.

Files changed:

- `app/api/cron/sync-sanmar/route.ts` (7 lines)
- `app/api/health/route.ts` (15 lines)
- `app/healthz/route.ts` (6 lines)
- `infra/Dockerfile` (19 lines)
- `middleware.ts` (2 lines)
- `next.config.mjs` (3 lines)
- `vercel.json` (8 lines)
- 7 files changed, 47 insertions(+), 13 deletions(-)
- create mode 100644 app/api/health/route.ts
- create mode 100644 app/healthz/route.ts
- create mode 100644 infra/Dockerfile
- delete mode 100644 vercel.json

## 0003 Docs: remove the hard-coded Shopify Admin API token from PROJECT.md

Applied from the patch dated Fri, 13 Nov 2026 04:00:35 -0500.

The token stays in git history. It must be revoked in Shopify; the new
one belongs only in the hosting secrets.

Files changed:

- `PROJECT.md` (2 lines)
- 1 file changed, 1 insertion(+), 1 deletion(-)
