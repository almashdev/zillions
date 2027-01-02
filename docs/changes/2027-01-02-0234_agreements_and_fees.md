# 0234 The text of an agreement, and a fee that is told before it counts (REQ-055, platform REQ-001)

Before: the texts that print shops, customers and investors sign were set by a migration only. A new platform fee or payout wait in Settings counted at once, and no shop was told.

Now:

- `app.agreement_kind` lists the three agreements with the fields each one carries. `app.agreement_act` (Admin) saves a draft as typed, and publishes it only when every field stands in it, no unknown field does, and the draft is the one that was read (`seal`). A signed document keeps its own version.
- A new partner agreement asks each shop that signed one before to sign again (`zil.shop_resign`), by a day at least `fulfilment.notice_days` (14) ahead. Emails: at once, 7 days and 1 day before, and 1, 8 and 15 days after. From the day after, Production has one To do to call; ticked, it comes back after a week at the earliest. The signed one holds until they sign. No job stops.
- A fee is planned (`zil.shop_fee_change`, `app.shop_fee_act`, Admin): the platform fee of one store, or of each store on the standard fee, or the days to a payout. Each shop it is about is emailed once with the old value, the new one and the day. A higher fee or a longer wait needs the notice days; a lower one may start today. The tick `shop_fees` starts it on its day. Called off, the shops are told that nothing changes.
- A sale keeps the platform fee of the day it was paid, also when its job is routed again later (`app.shop_fee_at`). On the day of a change the shop gets the lower of the two. A longer wait for a payout counts for a shop only once it signed the agreement that says so (`app.shop_hold_days`): the shorter of the two applies until then.
- Settings refuses these two values and says where they are changed.

Example: a store pays 10%. On January 2 the Admin plans 12%: the first day possible is January 16. A job of $100.00 routed on January 15 pays $10.00, one routed on January 16 pays $12.00.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_agreements.sql`, `tests/unit/shop-terms.test.ts`, `tests/unit/mobile/terms-desk.test.ts`, `tests/e2e/shop-terms.spec.ts`.
