# 0126 The card goes with the sign-in (REQ-044, Dec 25 2026)

- `app.glance_due` gives a phone whose sign-in ended or ran out to nobody, and looks at it at once. The card that runs on it is taken away and no other is started. Before (0123) the phone was forgotten and its card stayed until the app was opened, 8 hours at most.
- Test: `db/tests/99_glance.sql`.
- Rollback: patch the function back; no data changes.
