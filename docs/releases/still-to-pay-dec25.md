# Still to pay at the top of Your orders, an alarm for phone alerts that cannot go out

Built 2026-12-25 (almash REQ-112, REQ-120). Schema marker `0153`. Change record: `docs/changes/2026-12-25-0151_learn_content.md`.

- Customers, site and app: **Still to pay** lists each order that waits for payment, with its own **Pay** button, and the total when there are two or more.
- Admins: when Apple or Firebase refuses our keys, the minute job for phone alerts fails with the reason. Self-healing turns that into one alert and one To do, which close with the first alert that goes. The job runs by itself, so nothing else stops.
- App: a page that is read while the site starts again asks once more before it says it could not load (kit 0.82.0).
