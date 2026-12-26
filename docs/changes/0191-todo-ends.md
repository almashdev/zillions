# 0191: every To do goes to somebody who can finish it (REQ-037, REQ-051)

- `app.customer_remove` (Support, Admin) removes an account its owner asked to delete, once `app.customer_remove_waits` is empty: no order under way, no open problem, no money to give back, no kit to mail. Name, contact details, birthday, notes, sessions, phones, requests, chats, mail, points and unused codes go. Paid orders keep their name, address and artwork for the tax records, with a new private link; unpaid ones lose them. What came by phone number alone goes only when nobody else gave that number. The address stays on the "no news" list, and its consent is withdrawn. New email `account_deleted`.
- The To do "Account deletion asked" opens the person. The address of the customer is no longer in that link.
- A rewards kit To do has a Done button that marks the kit as sent. It opened an Admin page before.
- The To do of a payout by e-Transfer goes to an Admin (`app.todo_rule`).
- `app.leads_list` takes `unowned` and `due`, and `app.staff_today` links to them.

After a rollback the older image still works: the new door action is not called, and the two lead filters fall back to the open list.
