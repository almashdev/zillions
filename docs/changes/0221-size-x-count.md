# 0221 A print job says "M x 2"

A job read "front / sizes M 2", which a print shop can misread. It now reads "front / sizes M x 2", as the order page does, in the app, on the site and in the shop's emails (`app.job_item_text`). Lines already in a job's history, and in a shop's final statements, keep their old words.

Test: `db/tests/14_fulfilment.sql`.
