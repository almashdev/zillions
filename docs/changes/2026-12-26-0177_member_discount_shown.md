# 0177: a rewards member sees the birthday or holiday discount before paying (platform REQ-135, REQ-035)

Before: Platinum and Black got 10 or 20 percent off by themselves, but only the order knew. Checkout showed the full price, the order asked less, and its line said only "Discount". Anybody who ordered with a member's email got it too, and so learned when the birthday is.

Now it counts for a member who is signed in and orders with the email of the account. Checkout (site and app) shows it with its tier, percent and reason before the order is placed, and the order takes the same amount from the same function (`app.member_discount`). A code that takes off less says that it stays unused. Somebody who is not signed in reads one line, the same for every email: sign in first. On the order it reads "Discount (Zillions Rewards)".

The same cart sent twice opens the unpaid order only when that order has the price checkout shows now.

Test: `db/tests/24_rewards.sql`. Rollback: the older site sends no member, so orders have no birthday or holiday discount until the new one is back.

Migration 0178 publishes the guide pages with these words.
