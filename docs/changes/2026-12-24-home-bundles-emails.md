# Home, bundles, guides, emails and the walked flows (Dec 24 2026, REQ-035, REQ-036)

- Home: choose a product, a colour and a quantity and see the garment and the price. The price comes from `priceLine`, with the choices the designer opens with (`DESIGN_START`, `startSize` in `src/lib/pricing/line.ts`), and the button opens the designer with the same choices and the same total. Before, a stitched design opened in the designer at 12,000 stitches while every published price is for 8,000: it now opens at the medium logo those stitches are for. No rate changed.
- Bundles: contents from `src/lib/bundles.ts`, pictures from our own drawings, and what the same items cost bought one by one. The prices are the ones in Settings, unchanged. The badges "Most Popular" and "Best Value" are gone: nothing in the data supported them.
- Pictures: `/garment/<product>.<side>.<colour>.svg` serves each drawing as a file (`GarmentFile`). A list of products no longer carries every drawing and every colour in the page: the hoodies page went from 478 KB to 116 KB and the catalogue from 841 KB to 131 KB.
- Guides: staff, customer and print shop guides fold and have a search (`src/features/learn/GuideReader.tsx`); the public guides page folds its groups.
- `/admin/lens`, staff chat and visitors: React error 418 on a slow device. The kit's motion runtime puts its sliding mark into a tab list before React has taken the page over. These panels are now drawn in the browser (`src/features/staff/ClientPanels.tsx`).
- Emails: long values wrap on a phone, steps are a list, the receipt has an invoice button, no city and no production floor in the wording, and a test fails on any gap in any of the 110.
- The discount game waits until the cookie choice is made, so the cookie bar no longer covers its buttons.
- Print shop stores answer 404 for the Zillions pages that still opened there: tools, how it works, reviews, comparisons, places, brands, uses and the shop directory.
- Tests: `tests/e2e/flows.spec.ts`, `tests/unit/emails.test.ts`, `tests/unit/guide-find.test.ts`, `tests/unit/white-label.test.ts`, `tests/unit/site-content.test.ts`.
