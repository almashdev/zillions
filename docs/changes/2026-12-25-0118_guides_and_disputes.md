# 0118 Blog guides and card disputes (REQ-042, REQ-012, Dec 25 2026)

- Card disputes: Airwallex says `REQUIRES_RESPONSE`, the desk and its reminders know `needs_response`. A dispute was listed, but nobody got the To do and the email 7, 3 and 1 day before the answer is due. The kit's `airwallexRecordCalls` (0.61.1) translates it.
- `app.dispute_event`: a dispute of a payment that no order or plan here has is left alone (the Airwallex account is shared). `app.payment_order` finds the order of a payment wherever it was kept, a second or refused-for-the-order payment too, so its dispute reaches the desk with the order. Disputes kept earlier get the desk's words.
- Tests: `scripts/smoke-cards.mjs` (signed messages through the real route, then the tick), `db/tests/`.

- Four guides in `zil.posts`: artwork, how many and which sizes, an event date, screen printing or DTF. The blog was in the menu and empty.
- They name no price and no number of days, because those are settings: each guide links to the page that shows today's.
- `on conflict do nothing`: a post an Admin changed or unpublished stays as it is.
- Tests: `tests/e2e/public.spec.ts` (the blog lists them, one opens).
