# The phone app: widget, Lock Screen card, icon menu and every alert

Built 2026-12-25. Schema marker `0125`. Change records: `docs/changes/2026-12-25-0123_glance.md`, `docs/changes/2026-12-25-0124_phone_events.md`, `docs/changes/2026-12-25-0125_learn_content.md`.

- Widget for the Home Screen and Lock Screen: a customer sees what needs them first, a print shop its late and next jobs, staff the queues of their role.
- A card on the Lock Screen and in the Dynamic Island on the day a shipped order is expected, and on the day a print shop must ship a job.
- Hold the app icon for a short menu. Each role has its own.
- 20 events that were only an email are phone alerts as well, and a tap opens the right page.
- Staff alerts that are not urgent wait from 9 pm to 8 am.
- The phone shows no name, price or address outside the app.
- App version 1.1.0. It is not in the stores yet.
- Checks: 19 database checks on who sees what, a check that every notice has its phone alert and page, and pictures from the iPhone Simulator.
