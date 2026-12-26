# 0160 Find, filter and sort every staff list; late and unpaid orders on Today (almash REQ-112, Dec 25 2026)

- Every staff and admin list of 8 rows or more has a box to find a row, filters such as Kind, Owner, Shop or Status, and a sort. The sort is kept per person (`app.list_sort`), the filters on the device. Shared part: kit 0.88.0 `list`, put around a table or a list by `src/features/staff/Listed.tsx`.
- Reports, accounting, the company statement and server usage keep their rows as they are. Customers and Invoices keep their own search, which looks at every record. Orders by step, Alerts and the content calendar keep their own groups.
- `app.order_late` and `app.order_unpaid` are the one rule for each. Today counts them (`app.staff_today`), Orders lists them (`?status=late`, `?status=unpaid`), and the board uses the same late rule. Late: Sales, Support, Production, Admin. Unpaid: Sales, Support, Finance, Admin. A card checkout somebody left is not counted: it stays under Waiting for payment.
- The steps for several rows at once only touch rows that are on the screen.
- Calm pages: the line under 40 headings is one short sentence; `density-rules` in the lint keeps it so.
- The jobs of every N minutes no longer all start in the same minute, and a crash says which part of the site failed.
- Test: `db/tests/99_zzzzzzzz_list_sorts.sql`, `tests/e2e/lists.spec.ts`.
- Rollback: put the previous site version back; the table and the functions may stay.
