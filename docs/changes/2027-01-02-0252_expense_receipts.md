# 0252 Expenses: the receipt, who paid, and bills that come back

- An expense keeps its receipt: PDF, PNG or JPEG by its bytes, up to 15 MB, opened by Finance and Admin only. "There is none" says so for good. Wages and bank fees need none.
- Who paid: the company, or a person of the staff. What a person paid is owed to them (new account 2100) until Finance records the pay back with its reference. Nothing is sent from here. A pay back can be taken off when it was not sent.
- A bill that comes back (`zil.expense_repeats`, each month or year) is added with one press, skipped or stopped. It is never added by itself. When its month is final it goes in today, and its note says which month it was for.
- Once a month one To do for Finance says which bills and receipts are missing. It closes by itself.
- Accounting lists what is owed to staff (2100) with the other payouts, by name.
- Forms with a file (receipts, company documents, the card payout file, both CSV imports, a store's logo) go to `/api/form/[name]`. They were server actions, which Next.js stops at 1 MB.
- The expenses CSV has the tax, who paid, when it was paid back and if there is a receipt.

Example: Alex pays $45.20 for tape: 5200 up, 2100 up. Paid back: 2100 down, 1010 down.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_expenses.sql`, `tests/unit/written-invoice.test.ts`, `tests/e2e/invoices-expenses.spec.ts`.
