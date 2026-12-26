# The price of a sent quote or a paid order can change

Built 2026-12-25 (almash REQ-112). Schema marker `0155`. Change records: `docs/changes/2026-12-25-0154_price_changes.md`, `docs/changes/2026-12-25-0155_learn_content.md`.

- A sent or approved quote is changed in place: the same link, a new version, the new price everywhere. The old price can no longer be approved or paid.
- An order has a **Price** part for Sales, Support and Admin. A charge that comes after the payment is a balance with a Pay button; money taken off after the payment is one To do for Finance.
- **Still to pay** (site and app) shows what is left of an order, not its full price, and leaves out an unpaid order that was placed again.
- **Tell the customer by email** is on by default. Off sends nothing, the history says so, and staff can send it later.
- An expired, declined or withdrawn quote says what happened and has one button to ask for it again.
- Orders and updates show in the store they belong to, and not in another one.
- App: no new native module. An app version of before this shows the full price of a part paid order in its list until it is updated; its order page has the right amount.
