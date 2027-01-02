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

## 3. Offers and where they show (read from code Jan 2 2027)

Offers: 4 priced methods and 4 quote only methods (src/lib/seo/methods.ts), 10 product types (src/lib/site-seo.ts) plus promo products by quote, 6 bundles (src/lib/bundles.ts), 3 speeds, online design, quotes.

| Where | What shows |
|---|---|
| Header and footer | all 10 product types, 4 priced methods, glossary, bundles (src/features/layout/menu.ts) |
| Brand, method, placement, compare, use case and place pages | the full list (src/features/seo/FamilyPage.tsx) |
| Hubs and guides | the full list (src/features/seo/HubPage.tsx) |
| Method services, tools | the full list (src/features/services/ServicePage.tsx, src/features/tools/ToolPage.tsx) |
| Cost, shipping, product, product in a place, rush, bundles, blog | the full list (each page) |
| Catalogue item pages on Zillions | the full list (src/app/product/[id]/page.tsx) |
| Answers, FAQ, how it works, about, reviews | the full list (src/features/site/ContentPage.tsx, `offers`) |
| Print shop pages | the other angles of the method and the other methods of the angle, shop side only, REQ-082 (src/lib/seo/shops.ts) |

Test: tests/unit/seo-offers.test.ts.

## 4. Facts fixed

1. Bundle price claim: only the bundle with the lowest price a piece says so (src/lib/bundles.ts).
2. Home categories read their names and prices from the catalogue (src/app/page.tsx).
3. Bundle delivery days follow the settings (src/app/bundles/page.tsx).

## 5. Gaps

| Gap | State |
|---|---|
| False price claim on bundles | built: src/lib/bundles.ts |
| Fitted hats page | built: src/lib/site-seo.ts |
| Promo products | linked by quote: src/features/seo/OfferBand.tsx. A page of its own waits for facts on which items are sold and their prices |
| All product types in menus | built: src/features/layout/menu.ts |
| Offer list on the search page families | built: src/features/seo/OfferBand.tsx and the frames above |
| Rush page | built: src/app/rush-orders/page.tsx |
| "No minimum" in title and lead | built: src/app/custom/[product]/page.tsx |
| Corporate swag and gifts | built: src/lib/seo/usecases.ts, linked to /bundles in src/lib/seo/localized.ts |
| Price overview and one piece price | built: src/app/cost/page.tsx |
| Bundles that hold a product | built: src/app/custom/[product]/page.tsx |
| Other platforms' alternative pages | open: needs cited facts |
| Brand store search (white label) | open: owner decision (src/features/notes/config.ts) |
| French | open: owner decision |

The keyword tables in section 1 are the state of Dec 25; this table is what changed since.
