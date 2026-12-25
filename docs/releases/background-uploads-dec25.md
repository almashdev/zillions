# Many photos at once, sent in the background

Built 2026-12-25 (almash REQ-112). Schema marker `0141`. Change records: `docs/changes/2026-12-25-0140_uploads.md`, `docs/changes/2026-12-25-0141_learn_content.md`.

- Problem report (website and app): up to 6 photos from one pick. The report goes when they have arrived, also when the customer has left the page.
- Print shop quality check (website and app): **Add the missing photos** takes them all from one pick, in the order of the list. A step marked before the photos are here is saved when they arrive; the server still refuses a step without its photos.
- Proof by staff, artwork on an order and artwork in the designer: still one file each, sent in the background. The designer shows the file at once and the cart waits for it.
- One line at the bottom of the page says what is on its way or was refused. Signing out removes files that were still waiting on the device.
- Still one at a time, on purpose: a store logo, CSV imports, company documents and investor PDFs.
- App: no new native module, so the version stays and the change goes out with the next build. Older app versions keep working.
