# 0131 e-Transfers accepted by hand (REQ-047, Dec 25 2026)

The pay address has no auto-deposit, so a buyer's bank asks for a security question and we need its answer.

- `app.order_answer`: each order has its own answer, made from its secret link. It is not stored and not in any email. `app.order_pay_facts` gives it to the order page.
- `app.order_etransfer_sent(token, answer)`: a buyer whose bank kept another answer types it. It is kept on the order until the money is recorded.
- `app.order_etransfer_todo`: one open To do for Finance per order, when the buyer says it was sent, or when nothing was seen after the set days. It closes when money is recorded or the order ends.
- `app.order_detail` gives the answer to Finance and Admin only. The staff agents never get it.
- Nothing marks an order paid by itself: a person records the money.
- The invoice and email address settings say Toronto. The street address is set on the server.
- Test: `db/tests/99_etransfer_by_hand.sql`.
- Rollback: the previous build works with this schema (the new argument has a default).
