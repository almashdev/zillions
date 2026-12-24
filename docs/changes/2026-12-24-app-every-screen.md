# The phone app: every screen again, and search by the words people type (Dec 24)

- The app has the site's look (black, white, red, the site's letters), stays clear of the notch, and turns with the phone. Tablets and split view get wider lists.
- Back goes back, a tab keeps its place, a link opens the right screen, and sign-in is on the More tab. A pasted sign-in link works when the email is on another device.
- Without a connection: the last orders, updates and rewards stay readable, a bar says so, and Try again brings the page back.
- Account deletion has its own screen (`POST /account/deletion`); the person can take the request back.
- Careers shows every open Almash role in the app. A role of another company opens almash.ca to apply, because the hub takes only a business's own roles from that business.
- The Admin imports customers and a provider's catalogue from a CSV file in the app. The site's forms and the app share `src/server/csv-imports.ts`.
- 0105: product search needs each word in the name, the brand, the kind of product or its everyday name (`app.product_found`). "hoodie" and "t-shirts" found nothing before. Site and app share it.
- The store pack (words, privacy answers, graphics, screenshots) is in `apps/zillions-native/store`.

Tests: `db/tests/99_product_search.sql`, `tests/unit/mobile/csv-imports.test.ts`, `apps/zillions-native/src/net.test.ts`, `nav-plan.test.ts`.
