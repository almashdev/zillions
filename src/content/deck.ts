import type { Deck } from "@almash/kit/learn";

// The investor deck's slides (kit learn). Every figure names its source in this repository; values the repository does
// not hold are written as "to confirm". Never a number, review or price that cannot be traced.
export const deck: Deck = {
  business: "Zillions",
  title: "Zillions: investor deck",
  asOf: "2026-11-14",
  slides: [
    { kind: "title", title: "Zillions", subtitle: "Custom merch, designed online and printed to order: screen printing, embroidery, DTG and DTF." },
    { kind: "points", title: "The problem", points: [
      "Ordering custom shirts, hoodies or hats for a team or a brand means emails back and forth, unclear prices and no proof before printing.",
      "Small orders are hard to price and slow to quote; large ones need a real quote with setup fees.",
      "Print shops have capacity but no steady flow of ready-to-print orders."
    ] },
    { kind: "points", title: "Our answer", points: [
      "A designer on the site: pick a product, add your artwork, see the price change as you choose the method, the locations and the quantity.",
      "Real quotes for bulk and special orders, approved and paid from one link.",
      "An artwork proof the customer signs before anything is printed."
    ] },
    { kind: "points", title: "The product", points: [
      "Storefront and catalogue with the online designer, cart and secure checkout.",
      "Quotes from leads, with reminders and approval with payment.",
      "Artwork proofs with e-signature; orders moved from production to shipped and delivered.",
      "Customer account with every order; staff portal for leads, quotes, orders, customers and visitors."
    ] },
    { kind: "figures", title: "Catalogue and reach", figures: [
      { label: "Products available from the supplier catalogue", value: "900+ (live count once the supplier feed is connected)", source: "docs/handoff/START_HERE.md (SanMar Canada catalogue)" },
      { label: "Ontario municipalities behind the place pages", value: "444", source: "docs/releases/r2.md, part 3 (the province's official list)" }
    ] },
    { kind: "points", title: "How it makes money", points: [
      "Customers pay per order: the product, the print method and locations, setup fees and the production speed, from the pricing engine.",
      "Quotes carry agreed prices for bulk and special orders.",
      "Later: a white-label site for brands and partner print shops (build plan R4).",
      "Margins per order: to confirm."
    ] },
    { kind: "figures", title: "Pricing settings today", figures: [
      { label: "Free shipping from", value: "$500", source: "db/migrations/0006_settings.sql (shipping.free_threshold_cents)" },
      { label: "Flat shipping below that", value: "$25", source: "db/migrations/0006_settings.sql (shipping.flat_cents)" }
    ], note: "Both are Admin settings and can change without a release." },
    { kind: "text", title: "The market", body: "Teams, schools, events, small brands and companies across Canada that need custom apparel and promo products, starting in Ontario. Market size: to confirm." },
    { kind: "points", title: "Traction", points: [
      "Release 1: the storefront on the new platform with the designer, cart and checkout.",
      "Release 2: quotes, customers, the official Ontario place list and artwork proofs with sign-off.",
      "Orders, customers and revenue to date: to confirm."
    ], note: "Sources: docs/releases/r1.md and r2.md." },
    { kind: "points", title: "Team and operations", points: [
      "Staff roles: Admin, Sales, Support, Production and Finance, each with its own academy path.",
      "Suppliers (print shops) take and fulfil orders through their own portal (build plan R3).",
      "Two-step sign-in for every staff member, an audit log of every change, nightly backups with a weekly restore test."
    ] },
    { kind: "points", title: "Roadmap", points: [
      "R2b: iOS and Android apps.",
      "R3: suppliers and production.",
      "R4: finance, white label and partners.",
      "R5: growth: AI, marketing and sales depth. R6: hiring, training and pay. R7: hardening and a security audit."
    ], note: "Source: docs/handoff/BUILD_PLAN.md, Releases at a glance." },
    { kind: "text", title: "The ask", body: "Amount, terms and use of funds: to confirm with the owner. Funds would go to connecting the full supplier catalogue, partner print shops and marketing across Canada." },
    { kind: "updates", title: "Latest updates", count: 3 }
  ]
};
