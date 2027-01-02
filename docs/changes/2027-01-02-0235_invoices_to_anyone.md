# 0235 An invoice to any person or company, without an order

Before: an invoice came only from an order. Other work was billed outside the system and nobody was reminded of it.

- `zil.invoices` and `zil.invoice_events`. Finance and Admin write, Sales and Support read (`app.invoice_save`, `app.invoice_act`, `app.invoice_one`).
- The tax is the one of the province in `zil.tax_rules`. No tax needs a reason, and the customer reads it.
- The number (ZI-1001) is given when it is sent. A sent invoice never changes: credit it, or void it with a reason while no money is on it.
- A payment is recorded by a person after it arrived. One reference counts once across orders, extra money, print shop charges and invoices. The bank's email about an e-Transfer suggests an invoice as it suggests an order.
- More than is owed needs its own tick and waits as money to give back, with one Finance To do that opens the invoice.
- Books: 1010 in, 4030 sales by invoice, 2200 and 2210 tax, 2400 money to give back.
- Reminders before and after the due day (setting `invoices`: 14 days to pay; 3 days before; 3, 10 and 21 days after). After the last one Finance gets a To do. Nothing goes out to an address that only a person writes to.
- The customer has one page per invoice at a long secret address: how to pay, print, PDF. With an account they also find it under Orders and as an update.
- Emails: `customer_invoice`, `customer_invoice_reminder`, `customer_invoice_payment`, `customer_invoice_changed`.
- Who owes: every open order and invoice by person and by how late it is, with a CSV.
- Also fixed: the invoice of an order printed "HST 13.0000000000000000%" (`app.tax_label`).

Example: 2 x $210.00 less $20.00 in Ontario is $400.00, tax $52.00, total $452.00. $200.00 arrives: $252.00 is left.

Not here: paying by card (cards are off).

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_invoices.sql`, `tests/unit/written-invoice.test.ts`, `tests/e2e/invoices-expenses.spec.ts`.
