# 0104 Updates without gaps, product photos on our own address (Dec 24 2026)

- `app.fill`: a sentence whose value is missing is left out while another sentence stays. "Your order is being printed. Expected between and ." is now "Your order is being printed.". Updates already saved with that gap are corrected.
- `app.product_json` gives a page `/media/<product>/<md5>` in place of the supplier's address. `app.product_photo` turns it back into the one stored address, and only for a product of ours and a listed host. `src/server/supplier-photo.ts` fetches it once, reads the type from the bytes, refuses anything over 6 MB or that is not a PNG, JPEG or WebP, and keeps the copy in our file storage.
- `app.home_products`: one product of each kind for the home page's live price (`src/features/home/LivePrice.tsx`).
- The email footer and the invoice say Ontario without a city, where the first wording was still in Settings.
- Tests: `db/tests/12_channels.sql`, `db/tests/40_sanmar_sync.sql`, `tests/unit/supplier-photo.test.ts`.
