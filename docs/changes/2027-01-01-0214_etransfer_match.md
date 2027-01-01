# 0214 An e-Transfer finds its order (REQ-150)

Before: Finance typed every e-Transfer. A typing mistake could not be put right, and a customer whose e-Transfer failed was told by hand.

Now:

- The bank's email about an e-Transfer to the address in the invoice setting is paired with the order it pays (kit 0.120.6 `sql/bank-receipts.sql.tmpl`): by code, then the site's AI names one and the database checks it, then Finance. It is recorded by itself only when an owner switched that on. It ships off.
- `app.order_money_in` is the one way an e-Transfer gets on an order: typed, from the bank's email, or moved. A part payment gets a receipt too.
- `app.order_payment` refuses an amount that a bank email recorded or holds for the order, unless Finance tick Record it anyway.
- `app.order_payment_fix` takes an e-Transfer back, moves it, or changes its amount. The row stays as `taken_back` with who, when and why. The commission of a partner and the books follow. Nothing is deleted and no money is sent.
- `app.order_held`: a paid order whose payment was taken back does not go into production, to a print shop or to a supplier until the rest is in. Then it goes on by itself. An order in production is only flagged to staff.
- `app.order_etransfer_declined` emails the customer why an e-Transfer did not work and what is still to pay. It refuses while a bank email that may be for the order waits.

Emails: `customer_etransfer_declined`, `customer_payment_corrected`. Nothing goes out about older orders.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_etransfer_match.sql`, `tests/unit/etransfers.test.ts`.
