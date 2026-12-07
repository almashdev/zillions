# 0074 Print shop payouts through Airwallex (REQ-088)

The kit's `sql/airwallex-payout.sql.tmpl` (kit 0.16, ported from the reference platform's payouts) as it is: `app.payout_bank` (a payee's Canadian bank account, the number encrypted by the server with the kit's field-crypto), `app.payout_approve`, the claim under a row lock with the payout's own request id, `app.payout_awx_result` and a switch. The kit's table grants to the server role are taken back (the site reaches tables only through functions).

Zillions parts:
- `shop_bank`, `shop_bank_save`: the shop owner gives the bank account on the shop's Payments page; the Admins get a To do to verify it. It clears the "payout details" block in `data_checks` and counts as the payments step on the shop home (`bank_added`), which a shop could not complete before (processor payout accounts are not offered).
- Admin door: `payout_approvals` and `payout_desk_do` (verify, approve, switch), page `/admin/payouts`.
- Guards on the kit template: a payout with an open hand-payment To do is never claimed; an approval retires the open hand To do without recording a hand payment; a new bank account clears the approval of payouts tied to the old one; with no Airwallex key the tick turns the switch off (`payout_awx_no_key`) so approved payouts get their hand To do.

A shop with no verified account, or the switch off, keeps the manual e-Transfer To do (0058). Owner step: none for the key (`almash up zillions` makes `FIELD_KEY_1`); the Airwallex key must also have Payouts permissions.
