# Zillions keyword report and offer check (almash REQ-012)

Date: Dec 25 2026. Code read at origin/main (ab70d3b).

Volumes: none are stated here. They come once Search Console is connected.
Rankings: "seen ranking" means the page came up in a web search run on Dec 25 2026. The search tool is US based, so this is not a Canadian Google rank or order.
Live site: not checked. This session could not reach zillions.ink. Facts below are from the code; settings in the live database can override prices and days.

## 1. Keywords by intent

States: has page, weak (a page exists but does not answer the search well), missing.

### Buy (head and product terms)

| Keyword | Intent | Our page | State | Seen ranking |
|---|---|---|---|---|
| custom t-shirts Toronto, no minimum | buy | /custom/t-shirts, /custom/t-shirts/<place> | weak: "no minimum" is not in the title or h1 | [Custom Ink no minimum](https://www.customink.com/products/t-shirts/no-minimum-t-shirts/198), [Printful](https://www.printful.com/ca/t-shirt-printing), [blogTO list](https://www.blogto.com/fashion/toronto-tees/) |
| custom hoodies Canada, bulk | buy | /custom/hoodies | has page | [Vistaprint](https://www.vistaprint.ca/clothing-bags/sweatshirts), [Artik](https://artik.com/hoodies_lpa), [Printful bulk](https://www.printful.com/ca/hoodies-in-bulk) |
| custom hats, hat embroidery Toronto | buy | /custom/snapback-hats, /custom/dad-hats, /services/embroidery | weak: no fitted hat page | [Vistaprint](https://www.vistaprint.ca/clothing-bags/hats), [Gift A Feeling](https://www.giftafeeling.com/collections/custom-hats-toronto-hat-embroidery-toronto) |
| custom embroidery near me, logo polos | buy, local | /services/embroidery, /custom/polos | has page | [Artik](https://artik.com/embroidery), [BBB list](https://www.bbb.org/ca/on/brampton/category/embroidery) |
| screen printing [city] | buy, local | /services/screen-printing, /decoration/screen-printing/in/<place> | has page | [T-Shirt Elephant](https://www.tshirtelephant.com/screen-printing-oshawa) |
| custom [brand] printing | buy | /brands/<brand>/... | has page | not searched |
| custom patches Canada | buy | /decoration/patches | weak: quote only page | [Printful](https://www.printful.com/ca/custom-patches), [embroideredpatch.ca](https://www.embroideredpatch.ca/hat-patches) |
| promotional products Toronto | buy | /catalog?type=promo | missing: no SEO page | [Vistaprint](https://www.vistaprint.ca/promotional-products/), [Artik](https://artik.com/promotional-products), [Custom Ink](https://www.customink.com/products/promotional-products/218) |
| company swag, corporate merch supplier Canada | buy, business | /for/corporate-merch, /bundles | weak: one use case page, not titled for swag or gifts | [Custom Ink business](https://www.customink.com/ink/business/corporate-swag-branded-merchandise), [Printful list](https://printful.com/ca/blog/company-swag-ideas), [Gift A Feeling](https://giftafeeling.com/pages/corporate-gifts) |
| rush t-shirt printing Toronto, same day | buy, urgent | none (rush is named in FAQ and bundles) | missing | [T-Shirt Elephant rush guide](https://www.tshirtelephant.com/resource-guide/how-to-get-custom-tshirts-fast-canada), [Custom Ink same day](https://www.customink.com/blog/print-custom-shirts-same-day-at-custom-ink-stores/), [Rush Order Tees](https://www.rushordertees.com/custom/next-day-t-shirts/) |
| team shirts, fundraiser, event shirts | buy, use | /for/<use case> | has page | not searched |

### Price

| Keyword | Our page | State | Seen ranking |
|---|---|---|---|
| custom t-shirt printing cost Canada | /cost/custom-t-shirts/<method>/<qty>, /tools/price-calculator | has page; weak as one overview answer | [T-Shirt Elephant guide](https://www.tshirtelephant.com/resource-guide/custom-t-shirt-pricing-canada-2026) |
| how much does one custom shirt cost | /tools/price-calculator | weak: no cost page at 1 piece (bands start at 12) | same guide |
| embroidery cost Canada | /services/embroidery price tables | has page | same guide |
| rush order extra cost | /bundles note, /faq | weak | same guide |

### Compare

| Keyword | Our page | State | Seen ranking |
|---|---|---|---|
| screen printing vs DTG, DTG vs DTF, DTF vs screen | /compare/<a>-vs-<b>, /services | has page | [Shopify](https://www.shopify.com/blog/dtg-vs-screen-printing), [Printful](https://www.printful.com/ca/blog/dtg-vs-screen-printing), [Gelato](https://www.gelato.com/connect/article/dtf-vs-dtg-vs-screen-printing), [Printify](https://printify.com/blog/dtf-vs-screen-printing/) |
| Custom Ink alternative, Vistaprint alternative | none | missing | [Printful alternatives](https://www.printful.com/ca/blog/custom-ink-alternatives), [ecommerce-platforms](https://ecommerce-platforms.com/articles/best-custom-ink-alternatives) |

### Brand stores

| Keyword | Our page | State | Seen ranking |
|---|---|---|---|
| merch store for my brand, white label merch store Canada | none on the customer side | missing | [Printful](https://www.printful.com/ca/print-on-demand-canada), [Printify](https://printify.com/print-on-demand/canada/), [Retail Insider list](https://retail-insider.com/?p=174049) |
| club or school merch partner | /partners | has page | not seen |

Note: the code keeps white label and print shop words off customer pages (src/features/notes/config.ts:2, 9). A brand store page needs an owner decision first.

### Supply side

| Keyword | Our page | State | Seen ranking |
|---|---|---|---|
| print shop storefront, sell through a platform | /for-print-shops | has page | [DecoNetwork](https://www.deconetwork.com/home/regions/business-management-software-for-canadian-print-shops/) |
| contract screen printing jobs, overflow decorating work | /print-shops, /shops/<method>/<angle> | has page | [Printify provider](https://printify.com/become-a-print-provider/), [Newprint reseller](https://www.newprint.ca/reseller-program) |

## 2. Questions people ask

| Question (source) | Where we answer it |
|---|---|
| How much is one shirt, and 50 shirts? (T-Shirt Elephant) | /services/<method> FAQ, /custom/<product> FAQ, calculator |
| Is screen printing cheaper than DTF, and from what quantity? | /services/screen-printing FAQ, /compare |
| Are there setup fees? | /faq, price tables, /cost pages |
| Is there a minimum order? | /faq (src/features/site/faq.ts:8) |
| What does a rush order cost? | /bundles list only for the percent; /faq says rush exists, with no price |
| How long does it take? | /faq, /shipping/<place>, /custom/<product> |
| Which method for photos or detailed art? | /tools/method-picker, /services/dtg |
| Can I get it same day or next day? | nowhere |
| Where do these prices come from? | price tables say they are the checkout prices (ServicePage) |

## 3. Offers and where they show

Offers read from code:
- 4 priced methods: screen printing, embroidery, DTF, DTG (src/lib/site-seo.ts).
- 4 quote only methods: vinyl, heat press, sublimation, patches (src/lib/seo/methods.ts).
- 11 product types in the catalogue: t-shirts, hoodies, crewnecks, long sleeves, polos, jackets, snapback, fitted and dad hats, tote bags, promo products (src/lib/catalog-filters.ts). SEO pages cover 9 (no fitted hats, no promo) (src/lib/site-seo.ts:13).
- 6 fixed price bundles (src/app/bundles/page.tsx:33).
- Speeds: economy, standard, rush. Online design and quotes.
- Partner link for clubs (/partners), print shop storefront (/for-print-shops), decorating jobs for shops (/print-shops).

Every storefront page has the header and footer menus (src/features/layout/menu.ts). They show: 4 priced methods, bundles, the glossary, and 4 (footer) or 5 (header) product types. They do not show long sleeves, polos, jackets, dad hats, fitted hats or promo products, the quote only methods by name, or the 3 partner pages.

| Page family | Methods | Products | Bundles in body | Where |
|---|---|---|---|---|
| / | 4 priced | 5 types plus "All" | not seen | src/app/page.tsx:50-80 |
| /services, /services/<method> | 4 compared, or 1 plus chart | per method | no | src/app/services/page.tsx, src/features/services/content.ts:10-31 |
| /custom | price per card | 9 of 11 | no | src/app/custom/page.tsx |
| /custom/<product> | that product's methods | 1, no links to others | no | src/app/custom/[product]/page.tsx:71-73 |
| /cost/.../<qty> | that product's methods | 1 | no | src/app/cost/[product]/[decoration]/[qty]/page.tsx:86-88 |
| /shipping/<place> | none | 9 of 11 when the place passes the gate | no | src/app/shipping/[place]/page.tsx:52 |
| /in/<place> | 4 priced | t-shirts, hoodies only | no | src/lib/seo/localized.ts:101, 114 |
| /brands/... | methods that fit the brand | brand's products | no | src/lib/seo/families.ts |
| /decoration, /placement, /compare | related ones | related ones | no | src/lib/seo/families.ts |
| /for/<use case> | suited ones | suited ones | no | src/lib/seo/localized.ts:61 |

No SEO family body links to /bundles, as far as the files above show.

## 4. Facts to fix (read in code)

1. WRONG: the All-In bundle says "Best per-piece rate on the entire site" and "Lowest Per-Piece" (src/app/bundles/page.tsx:102, 110). At the default prices (db/migrations/0006_settings.sql:46) it is 2499 / 150 = 16.66 a piece. Event Pack is 999 / 100 = 9.99, Starter 12.98, Merch Drop 15.99, Full Team 16.65. Check the live setting, then move the claim.
2. The home category "Hats from $10" links to snapback hats (src/app/page.tsx:78). $10 is the dad hat base price; snapback is $12 (src/lib/pricing/matrices.ts:253-265). These are blank prices with no decoration.
3. Bundle delivery days and the rush percent are typed text (src/app/bundles/page.tsx:119-120). They match the code defaults today and will not follow a settings change.

## 5. Gaps, ranked

1. False price claim on the bundle page: src/app/bundles/page.tsx:102, 110.
2. Fitted hats and promo products are sold but have no SEO page. Add them to PRODUCT_TYPES (src/lib/site-seo.ts:13) once price and method rules are confirmed.
3. Offers missing from menus: add all product types to the shared lists (src/features/layout/menu.ts:4-6 and :31).
4. SEO page bodies do not carry all offers. Add one shared "All products, methods and bundles" band in src/features/seo/FamilyPage.tsx (links section at the end), src/app/custom/[product]/page.tsx:71, and widen topBases at src/lib/seo/localized.ts:101.
5. No rush or same day page. State only the real rush days and surcharge from settings. New entry beside src/lib/pages.ts:11; do not promise same day.
6. "No minimum" is answered only in the FAQ. Put it in the product page title or lead: src/app/custom/[product]/page.tsx (generateMetadata).
7. Corporate swag and gifts: retitle or extend the corporate use case (src/lib/seo/usecases.ts:11) and link the Corporate Gift Set bundle.
8. No one page cost overview per product, and no 1 piece price page. Add to /cost (src/app/cost/page.tsx).
9. No Custom Ink or Vistaprint alternative page. Only with facts that are cited.
10. Brand store search (white label): no customer page. Owner decision needed (src/features/notes/config.ts:9).
