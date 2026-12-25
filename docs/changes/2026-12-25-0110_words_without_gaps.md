# 0110 A job's words without gaps (Dec 25 2026)

- An item made from a quote has no colour. Its job read "3 x Team hoodie (), dtf" and its problem "No provider lists Team hoodie in . Add it to a provider's catalogue.". Both sentences now leave the colour out (`app.job_item_text`, `app.job_route`), and the ones already saved on jobs and To-dos are put right.
- The last step of `scripts/smoke.mjs` empties every optional column and reads each screen of the app for each role: it fails on "null", "undefined", "[]", "NaN", empty brackets, a double space or a space before a full stop (`scripts/app-words.mjs`).
- No change for the previous build: the functions keep their names, arguments and answers.
