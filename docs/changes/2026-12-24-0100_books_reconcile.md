# 0100: the books agree with the money (REQ-019)

- A partner commission is a share of the products less the discount. The base counted setup fees twice. Commissions still waiting are computed again; approved and paid ones stay as they were promised.
- The ledger follows a commission that a refund made smaller or took back; account 2300 kept the first amount.
- A print shop payout sent by hand leaves the bank account (1010), not the card balance (1000).
- Account 2400 holds customer money to give back (0098).
- The fee check counts a charge taken from a payout. The money summary tells card from e-Transfer.
- The price settings lose `QTY_TIER_BOUNDARIES`: the breaks are read from each print method's own table.
- Test: db/tests/52_books_reconcile.sql takes one order of each kind from payment to refund and finds every cent in the ledger.
- 0102 is the staff and customer guide text of these changes (`npm run learn:migration`).
