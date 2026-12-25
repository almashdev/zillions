# 0104: the Live map, and a way out for a payout that does not go (REQ-112, REQ-088)

- Kit 0.54.0. Visitors opens with a street map of who is on the site now, today and in the last 7 days, with leads and paid orders, for every staff role (each already reads Visitors). The hub reads it at `GET /internal/v1/live-map`. New: `app.visit_live`, `visit_seen`, `live_map_pins`, `live_map_data`, `live_map`, `visit_live_purge` (tick job `live_map`, 8 days).
- Privacy: a place is rounded to about 1 km, an order stands in the middle of its town, no name or address leaves the database, private links and staff browsers are never a visit. Sales gets no link to a lead that belongs to someone else.
- A town with an accent is stored right (Montréal), in the old visitor list too.
- Payouts to banks lists each payout that did not go. An Admin releases or cancels it: a tried one only after a look in Airwallex under its request id, one Airwallex did not approve only after it was cancelled there. Both are in the audit log. A cancel takes back what the books had as paid.
- The To do "Pay out by e-Transfer" had no button that ends it: the page has Paid by e-Transfer. Closing the To do never settles a tried payout, and a payout held and then released is asked for again.
- `infra/site.caddy` takes the server's shared snippet `almash_common` (compression, `/internal/` closed, forged visitor headers dropped, map tiles). The shared Caddyfile with that snippet must be on the server first.
- The app shows Now, Today, 7 days and the leads and orders of the week; the street map in it waits for a newer Expo.

Test: db/tests/99_zzzzz_live_map.sql, db/tests/99_payouts_way_out.sql, tests/unit/live-map.test.ts.
