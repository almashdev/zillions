# Print files from the app, and card messages proven

Built 2026-12-25. Schema marker `0117`. Change records: `docs/changes/2026-12-25-0116_new_artwork.md`, `docs/changes/2026-12-25-0117_learn_content.md`.

## For everyone
- Words and clip art designed in the phone app reach the print shop as a print picture, as from the site.
- An order with new artwork no longer shows the picture of the old design.

## Under the hood
- The release smoke switches cards on against a fake Airwallex: a payment, a refund and a dispute message each leave their row.
- The app's walk through every screen runs in parts side by side.
- Cloudflare rewrote the email address in every page before it reached the browser, so each page was drawn twice at start. The pages now carry Cloudflare's own marks that leave addresses as written (`EmailsAsWritten` in `src/app/layout.tsx`). Found on the live site, tested in `tests/e2e/public.spec.ts`.
