# What a customer owes, and a price that can change

Built 2026-12-25 (almash REQ-112). Schema marker `0148`. Change records: `docs/changes/2026-12-25-0147_still_to_pay.md`, `docs/changes/2026-12-25-0148_learn_content.md`.

- Your orders (website and app) starts with **Still to pay**: each open amount with its words and its own Pay button, and the total when there are two or more. With cards off, or with an e-Transfer on its way, the row says so in place of the button.
- A sent or approved quote is changed in place: the same link, a new version, the new price everywhere. The old price can no longer be approved or paid.
- An order has a **Price** part for Sales, Support and Admin. A charge that comes after the payment is a balance with a Pay button; money taken off after the payment is one To do for Finance.
- **Tell the customer by email** is on by default. Off sends nothing, the history says so, and staff can send it later.
- An expired, declined or withdrawn quote says what happened and has one button to ask for it again.
- App: no new native module. Older app versions keep working.
