# 0226 One inbox for staff

Platform REQ-150. The shared part is the kit's `sql/inbox.sql.tmpl`; the pages are `@almash/kit/inbox`. It is a view over what we already keep: chats, emails to our desks, leads, quotes, sent texts.

**A conversation** belongs to `customer:<id>` or to nobody yet. An address is never in a key. Sure by itself: an email the mail server vouches for, an answer to our email from the address we wrote to, and a request whose quote became an order. Everything else is suggested, and staff say yes or no.

**Waits**: a quote request or contact message nobody reached, an email, a chat question. An answer, a sent quote or "No answer needed" ends it. Discount games, unfinished forms and applications of print shops and partners do not wait here: they have their own pages. Production and Finance who write from an order do not answer the customer's question.

**Who**: Admin and Support all, Sales their own and unowned leads. Production, Finance and the agents do not open it.

**Doors**: `staff_read:inbox`, `staff_do:inbox`. Mail comes in by `app.inbox_mail_in`. Today reads `app.inbox_waiting`. `app.customer_remove` calls `app.inbox_forget`, which also deletes the emails the person sent us (they stayed before).

**Not here**: texts and calls that come in. They reach the Almash hub, which owns the phone line.

Tests: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzz_inbox.sql`, `tests/unit/mobile/inbox-desk.test.ts`, `tests/e2e/inbox.spec.ts`.
