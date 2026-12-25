import type { Deck } from "@almash/kit/learn";

// The investor deck's slides (kit learn). Every figure names its source in this repository; values the repository does
// not hold are written as "to confirm". Never a number, review or price that cannot be traced.
export const deck: Deck = {
  business: "Zillions",
  title: "Zillions: investor deck",
  asOf: "2026-12-25",
  slides: [
    { kind: "title", title: "Zillions", subtitle: "Custom merch, designed online and printed to order: screen printing, embroidery, DTG and DTF." },
    { kind: "points", title: "The problem", points: [
      "Ordering custom shirts, hoodies or hats for a team or a brand means emails back and forth, unclear prices and no proof before printing.",
      "One person collects everybody's sizes by hand, and another has to approve the cost.",
      "Print shops have capacity but no steady flow of ready-to-print orders."
    ] },
    { kind: "points", title: "Our answer", points: [
      "A designer that draws the real garment in every colour, with a price that follows each choice.",
      "One link collects the sizes of a team, and one link lets the person who pays approve the cart.",
      "A proof the customer signs before anything is printed, and a timeline until delivery."
    ] },
    { kind: "points", title: "The product today", points: [
      "Website: catalogue, designer, bundles, rush orders, cart, checkout, quotes, proofs, rewards, guides and free tools.",
      "Portals for customers, print shops and staff (Sales, Support, Production, Finance, Admin).",
      "A phone app for customers, print shops and staff, with layouts for iPhone, iPhone Duo, iPad and Android, a Home Screen widget and a Lock Screen card.",
      "Orders go to partner print shops with a job board, quality check photos, payouts and statements."
    ], note: "The phone app is built. It is not in the App Store or on Google Play yet." },
    { kind: "figures", title: "Catalogue and reach", figures: [
      { label: "Products available from the supplier catalogue", value: "Counted live once the supplier feed is connected", source: "docs/integrations/sanmar-canada.md" },
      { label: "Clothing and hat brands with their own pages", value: "302", source: "src/lib/seo/brands.ts" },
      { label: "Ontario municipalities behind the place pages", value: "444", source: "docs/releases/r2.md, part 3 (the province's official list)" }
    ] },
    { kind: "points", title: "How it makes money", points: [
      "Customers pay per order: the product, the print method and locations, setup fees and the production speed, from the pricing engine.",
      "Quotes carry agreed prices for bulk and special orders.",
      "Print shops pay for Pro: their own store on their own web address.",
      "Margins per order: to confirm."
    ] },
    { kind: "figures", title: "Prices today", figures: [
      { label: "Free shipping from", value: "$500", source: "db/migrations/0006_settings.sql (shipping.free_threshold_cents)" },
      { label: "Flat shipping below that", value: "$25", source: "db/migrations/0006_settings.sql (shipping.flat_cents)" },
      { label: "Pro for a print shop, a month", value: "$15", source: "db/migrations/0110_plans.sql (white_label.domain_price_cents)" }
    ], note: "All are Admin settings and can change without a release." },
    { kind: "text", title: "The market", body: "Teams, schools, events, small brands and companies across Canada that need custom apparel and promo products, starting in Ontario. Market size: to confirm." },
    { kind: "points", title: "What is built", points: [
      "Store, designer, quotes, proofs and customer accounts.",
      "Print shop portal, production, payouts, accounting and white-label stores.",
      "Rewards, leads desk, live visitor map, hiring, academy and an agent for every staff role.",
      "The phone app. Orders, customers and revenue to date: to confirm."
    ], note: "Sources: docs/releases." },
    { kind: "points", title: "Team and operations", points: [
      "Staff roles: Admin, Sales, Support, Production and Finance, each with its own academy path and agent.",
      "Partner print shops take and fulfil orders through their own portal.",
      "Two-step sign-in for every staff member, an audit log of every change, nightly backups with a weekly restore test."
    ] },
    { kind: "points", title: "What comes next", points: [
      "Card payments: the integration is built and waits for its account keys. Interac e-Transfer works today.",
      "The supplier's live catalogue, stock and cost: built, waits for its access details.",
      "The phone app in the App Store and on Google Play.",
      "More partner print shops, and marketing across Canada."
    ] },
    { kind: "text", title: "The ask", body: "Amount, terms and use of funds: to confirm with the owner. Funds would go to connecting the full supplier catalogue, partner print shops and marketing across Canada." },
    { kind: "updates", title: "Latest updates", count: 3 }
  ]
};
