# Quotes ending soon opens those quotes (REQ-120 of the platform)

- "Quotes ending soon" on Today opened every sent quote. It opens the sent quotes that close within three days now, on the website and in the app, and the list has a button for it.
- The audit log hides the id of an investor, as it does every other id.
- A data check no longer shows the address of a page between brackets.

Test: `db/tests/99_quotes_ending.sql`, `tests/unit/audit-words.test.ts`.
