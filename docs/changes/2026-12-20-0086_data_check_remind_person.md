# 0086 Data check reminders: one a day per customer

REQ-029, review fix on 0085.

- `app.data_check_remind` kept the 20 hour limit per record kind, so a customer could get a reminder for an order and another for their account on the same day. The limit is now on the customer, whichever path staff use: a reminder through any of their orders or through the customer holds both back for 20 hours.
- A bad id is refused in plain words ("That record was not found.") instead of a database cast error.

Test: `db/tests/85_data_checks.sql` (the customer path waits a day after the order path and the other way round, one email only, a bad id is refused).
