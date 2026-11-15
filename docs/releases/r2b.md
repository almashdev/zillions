# Release R2b: the iOS and Android apps, and every update by email, in the account, by app alert and (when urgent) by text

Built 2026-11-15. Checked locally (no CI run and no deploy). Schema marker `0029`. Change records: `docs/changes/2026-11-15-0027_channels.md`, `docs/changes/2026-11-15-0028_apps_push.md`.

Investor update: Zillions now has its own iPhone and Android app, ready for the stores, and every customer update reaches people where they look: email, their account, the app and, when it cannot wait, a text.

## For customers
- Every email about an order, a proof or a quote is also saved under **Your updates**, newest first, with the count of new ones on Your orders.
- A short text when something needs you soon: a proof to approve, a payment that did not go through, a quote about to end, a new sign-in. At most three a day; reply STOP and we only email.
- The Zillions app for iPhone and Android: alerts by topic, artwork photos with the camera, Face ID or fingerprint unlock, links in emails open the app, Share on product pages, and **Delete my account**.

## For staff
- Every alert that is not a digest also reaches your phone in the app (staff home, Alerts on this phone). Admin, Sales, Support, Production and Finance all have it.
- Account deletion requests arrive as a Support to-do.
- Admin, Settings, notify: the urgent-text switch, the daily cap, how texts are signed and how long updates are kept.

## Checks
Text, learn, lint, types, unit 185, store app, imports, DB 400, generated types, build, smoke 116, npm audit: all pass. End to end at 375 and 1440: 83 of 84 in the full run; the one miss (staff list shows the paid quote without a reload, desktop, 10 s wait while the machine was busy) passed on its own rerun at both widths. Watch it in the CI run.

## Waiting for the owner
Apple Developer and Google Play app records, the Firebase project and its key, and the app link ids: `docs/apps/publish.md`, listed in `docs/handoff/OWNER_STEPS.md`. Until the Firebase key is set, phone alerts wait in their queue and nothing else changes.
