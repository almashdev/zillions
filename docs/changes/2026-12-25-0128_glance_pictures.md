# 0128 The widget shows the garment (REQ-044, Dec 25 2026)

- `app.glance_garment` (new) and `app.glance_facts`: the kind and the colour of the largest line of an order, or of a job, such as `t-shirt.cc0000`. Never the customer's artwork.
- The site serves the same drawing as a small picture: `/garment/t-shirt.front.cc0000.png`.
- Test: `db/tests/99_glance.sql`, `tests/unit/glance.test.ts`.
- Rollback: patch the function back; no data changes.
