# 0216 An e-Transfer finds its order (REQ-150)

Before: Finance typed every e-Transfer. A typing mistake could not be put right, and a customer whose e-Transfer failed was told by hand.

Now:

- The bank's email about an e-Transfer to the address in the invoice setting is paired with the order it most likely pays (kit `sql/bank-receipts.sql.tmpl`, without its switch and its AI step). That is a suggestion for Finance. The database refuses to record one without a person.
- `app.order_money_in` is the one way an e-Transfer gets on an order: typed, from the bank's email, or moved. A part payment gets a receipt too.
- `app.order_payment` refuses an amount that a bank email recorded or holds for the order, unless Finance tick Record it anyway.
- `app.order_payment_fix` takes an e-Transfer back, moves it, or changes its amount. The row stays as `taken_back` with who, when and why. The commission of a partner and the books follow. Nothing is deleted and no money is sent.
- `app.order_held`: a paid order whose payment was taken back does not go into production, to a print shop or to a supplier until the rest is in. Then it goes on by itself. An order in production is only flagged to staff.
- `app.order_etransfer_declined` emails the customer why an e-Transfer did not work and what is still to pay. It refuses while a bank email that may be for the order waits.

Emails: `customer_etransfer_declined`, `customer_payment_corrected`. Nothing goes out about older orders.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_etransfer_match.sql`, `tests/unit/etransfers.test.ts`.

## After the review (each with a check in the db test)

- The receipt of the last part says that part. A right amount on the same order sends one email, not two.
- A payment that moves to another order takes the code and its price along, when that order lost the code to this one.
- A cancelled order lets go of a payment that was never its own, and its refund To do closes.
- A commission that changes back and forth is booked each time. A partner already paid becomes a To do for Finance.
- While an order waits, its jobs are not late, not in the shop's weekly email or on its phone card, and its blanks are not sent to the supplier. The customer's phone card and the hub read "new".
- The hub counts a payment on its day and takes it off on the day it was taken back.
- The invoices list says "Part paid" or "Waiting for payment" beside an open balance.
- A move made by mistake can be undone: the code and its price go back with the payment.
- The refund of an order cancelled in production is asked for by its share of what is left.
