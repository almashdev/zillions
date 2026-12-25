# Alerts that go away once opened, and a card form that opens again

Built 2026-12-25. Schema marker `0139`. Change records: `docs/changes/2026-12-25-0138_alert_seen.md`, `docs/changes/2026-12-25-0139_learn_content.md`.

- An alert is read once its person opens it or the page it is about, on the site and in the app.
- One staff member opens a live chat: its alerts are read for everybody until the visitor writes again. The chat still waits until somebody answers.
- Order page and the payment link of the Pro plan: a card form that is too old or stays empty says so and has one button that loads it again. A form that ran out is opened again by the server, the old payment is closed first, and a payment that went through is never followed by a second one.
- Admins and Finance get one alert and one To do for an order or a plan when the card form did not open for the buyer.
- Kit 0.72.0 on the site and the phone app.
