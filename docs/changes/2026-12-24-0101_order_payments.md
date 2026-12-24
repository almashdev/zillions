# 0101: e-Transfer payments, lost card webhooks and payments that are not the order's

- The order page (site and app) shows how to pay by Interac e-Transfer again. It read the invoice function, which only answers for a paid order, so with cards off a customer was never told where to send the money. New reader: `app.order_pay_facts`.
- Finance and Admin record an e-Transfer on the order (`staff_do:order_payment`), whole or in parts, and a refund sent by e-Transfer. One reference is recorded once.
- Every card form is kept in `zil.card_forms` until it is paid or closed. The `card_forms` job reads the open ones again every minute (5 minutes for a fresh one, 2 hours after a day, 14 days at most), so a payment whose webhook was lost still pays its order. The form of an order that was paid by e-Transfer, cancelled or repriced is closed at Airwallex, at once after the staff action and by the job otherwise.
- A second card payment, one for a cancelled order or one of the wrong amount goes to `zil.extra_payments` with a To do for Finance. Before, the first two left no trace.
- A paid order that is cancelled gives Finance a To do with what the refund settings give back. A card refund that the bank sends back gives a To do too.
- A code is worth one order: when it is used or given back, it comes off every other unpaid order.
- Paying no longer marks the email address as proven; only a sign-in link does.
- Emails say "the way you paid" in place of "to your card", and the payment reminder opens the order page in place of the cart (a second checkout made a second order).
- Backward compatible: new tables and functions; the previous image runs on this schema.
- Tests: db/tests/50_order_payments.sql, tests/unit/airwallex-orders.test.ts.

## For staff
- On an order, under **Payment**, Finance and Admin have **Record an e-Transfer** and, later, **Record a refund sent**.
