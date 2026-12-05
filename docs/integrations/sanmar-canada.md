# SanMar Canada integration (REQ-029)

Source: SanMar Canada PromoStandards guide ATC_Pstd_IntegrationGuide_2025 (approved Apr 2 2026). Code: `src/integrations/sanmar/`, migration `0070`, tick jobs `sanmar` and `sanmar_orders`.

## Setup (owner)
1. On the server, in `/etc/almash/zillions.env`: `SANMAR_API_ID` = the account number, `SANMAR_API_PASSWORD` = the EDI email on the signed agreement. Restart the site.
2. The guide asks for the static IP of the system that calls SanMar (the Almash server). Joga Bassi said it is only needed outside North America; if the first call answers 104 or 105, send the server IP to edi@sanmarcanada.com.
3. The first sync starts within 30 minutes of the restart. Check Admin > Settings > `sanmar` for `last_result`.

## What it does
- Bulk Data (once a day, SanMar's limit): every part with its colour, size, picture, brand, cost and stock. Fills `zil.products` (one per style) and `zil.blank_skus` (stock and cost per part). A failed or small feed changes nothing and alerts Admin.
- Price on the site = SanMar regular price plus `markup_pct` (60), rounded up to 5 cents. Hand-priced products are never repriced. A move over `max_move_pct` (35) is held and Admin is alerted.
- SanMar's cost is never in a page, and its data is used only to do business with SanMar (guide terms).
- Colours with no hex in the feed get a light grey (light names) or dark grey (all others), so DTG is priced as a coloured garment, never cheaper.
- Purchase orders (`po_mode` in the `sanmar` setting): `off` (default, the provider email goes as before), `check` (each sent order is checked with SanMar's check-only mode and nothing is ordered), `live` (the order is placed, SanMar's order number is kept, a refusal becomes a problem on the job). The order contact (name, phone, email registered with SanMar) must be set in `po_contact` first. SanMar prices and invoices the order on the account's own terms; carriers are limited to the guide's list (`po_carrier`, default PURO).

## Go live order
1. Set the login, wait for the first sync, spot-check 10 products against sanmarcanada.com.
2. Set `po_contact`, then `po_mode` to `check`, route one test order, read the job log for "passed the SanMar Canada check".
3. Set `po_mode` to `live`.

## Not covered by the API (guide)
Order status, shipment notices and invoices come only through EDI, not the daily API: tracking still arrives by SanMar's emails and the provider link. Brands SanMar bars from sale without decoration (Eddie Bauer, OGIO, New Era, The North Face, Callaway, Original Penguin, Nike) are only ever sold decorated here.

## Brand SEO pages
`scripts/sanmar-brands.mts` prints the brand lines the feed has that `src/lib/seo/brands.ts` lacks.
