# ZILLIONS PLATFORM — MASTER PROJECT DOCUMENT
## Complete Reference for Claude Code
### Last Updated: March 2026

---

## 1. WHO IS BUILDING THIS

**the owner Al-Mashita**
- 25 years old, Iraqi-Canadian, based in Toronto
- Has been running businesses since age 15
- Dropped out after first year of university, finished a general arts degree while continuing to operate
- Systems-first mindset: inputs, pipelines, outputs, dashboards, exceptions, escalations, SOPs, automation
- Strongly prefers control, durability, and repeatability over quick hacks
- Low tolerance for architectural drift or vendor lock-in
- Tech-savvy — expects technical instructions to be real and testable
- Contact: info@zillions.ca / +1 647-575-3377 / instagram.com/zillions.ca

---

## 2. WHAT WE ARE BUILDING

Two interconnected businesses on one platform:

### Business 1 — Zillions.ca
A custom merch production house based in Toronto. Customers are brands, businesses, and creators who need custom decorated apparel and promotional products. the owner takes orders online, outsources fulfillment to local print shops, keeps the margin.

### Business 2 — The Decorator Platform
A white-label SaaS platform where local print shops (who have no website) get their own branded storefront running on Zillions infrastructure. They pay a monthly fee to remove Zillions branding. the owner takes a platform fee on every order.

---

## 3. WHAT WENT INTO THIS DECISION (HISTORY OF OPTIONS EXPLORED)

### Why not Shopify + Inkybay?
Inkybay was the first tool explored. It is the most purpose-built Shopify app for print shops — it has dynamic pricing by color count (screen print), stitch count (embroidery), print size, location, and quantity. It has a live visual mockup editor.

**Why Inkybay was rejected:**
- Inkybay has one pricing configuration per account. For the decorator platform, each decorator needs their own pricing. This is architecturally impossible on a single Inkybay account.
- Inkybay charges $5 per product setup beyond the first 3 free products. The SanMar Canada catalog has 700+ products. That would cost thousands in setup fees.
- Inkybay requires you to strip Shopify variants from products and manage them entirely inside Inkybay — this breaks the multi-tenant model.
- Inkybay Professional plan is $99/month — manageable for one store but not scalable for a multi-tenant platform.
- Support confirmed: no bulk CSV import, no API for product setup, every product must be configured manually one by one in the UI.

### Why not Zakeke?
- Charges 1.9% transaction fee per customized order on top of monthly fee — at volume this becomes expensive
- Does not natively support per-storefront pricing for a multi-tenant model
- Could not confirm stitch count pricing for embroidery specifically

### Why not Riverr?
- Only 4 active Shopify installs, installs decreasing 20% quarter over quarter
- Effectively abandoned — last meaningful activity was 2022

### Why not DecoNetwork?
- Purpose-built for exactly this use case — Fulfillment Center + Affiliate Stores model, per-affiliate pricing, SanMar catalog integration, live mockup editor
- Starts at $199/month Standard, $299/month Premium
- Too expensive for the current stage

### Why not ImprintNext?
- One-time license fee (not monthly) — good model
- Has all the print-shop pricing features
- Supports multi-store/white-label reseller setups
- Cost: approximately $4,000 one-time — too expensive for current stage

### Why not Apippa?
- Great formula-based pricing calculator
- No live visual mockup — rejected because live mockup is non-negotiable

### Why not CPB (Custom Product Builder)?
- Built for jewelry/hardware/complex configurators
- No print-shop-specific pricing logic (color count, stitch count)

### Why not build just a pricing calculator (like Garment Decor)?
- garmentdecor.com was referenced as an example of a well-built custom Next.js print shop site
- They collect order specs and pricing without a live canvas mockup — they email a mockup after checkout
- the owner rejected this — the live editor with the customer's design on the product is non-negotiable
- Customers need to see their logo on the product in real time before ordering

### The conclusion
No existing affordable tool solves the combination of:
1. Live 2D canvas editor (customer sees their logo on the product)
2. Dynamic pricing by color count, stitch count, print size, location, quantity
3. Per-decorator pricing (each storefront has its own rates)
4. Multi-tenant (700+ products, unlimited storefronts, zero per-product config)

**The only solution is a custom-built platform.** Fabric.js handles the canvas. Next.js handles the multi-tenant routing. Supabase handles the data. Stripe Connect handles payments.

---

## 4. THE FULL PLATFORM SPECIFICATION

### 4.1 Customer Experience (on any storefront — Zillions or decorator)

1. Land on storefront homepage
2. Browse catalog — full SanMar Canada product catalog plus promotional products (pens, lanyards, flags, keychains, and everything else available — NOT restricted to apparel)
3. Select a product → select color → select size
4. Product page opens with the live 2D canvas editor
5. Customer uploads their logo or design file (accepted formats: .ai .eps .pdf .png .svg .jpg .jpeg .psd)
6. Design appears immediately composited onto the product photo on the canvas
7. Customer can:
   - Drag the design to reposition it
   - Resize using handles or a slider
   - Switch between sides (Front / Back / Left Chest / Right Sleeve / Left Sleeve / etc.) — each side has its own canvas with defined print area boundaries, each side shows the corresponding product photo angle
8. Customer selects:
   - Print method: Screen Print / Embroidery / DTF / DTG
   - Print locations: Front / Back / Left Chest / Right Sleeve / Left Sleeve (can select multiple — each adds cost)
   - For Screen Print: number of ink colors (1-6) — price updates live
   - For Embroidery: stitch count (5,000 / 6,000 / 7,000 / 8,000 / 9,000 / 10,000) — price updates live
   - For DTF/DTG: price is per side × locations
   - Print size: small / medium / large / custom (price varies by size — price updates live)
9. Production speed selector with date range:
   - Economy: delivery in 15-20 business days — 10% discount
   - Standard: delivery in 7-12 business days — base price
   - Rush: delivery in 3-5 business days — 25% premium
   - Customer selects a target delivery date or speed tier — system shows expected delivery date range
10. Live price breakdown panel (updates on every input change):
    - Garment base cost × quantity
    - Decoration cost per location (varies by method, color count/stitch count, size)
    - Setup fees (screen print: $50/color/location, embroidery: $90 digitizing up to 8k stitches + $7/1k above)
    - Speed modifier
    - Subtotal
    - Free shipping threshold indicator
11. Quantity tier nudge: "Add X more units to reach [next tier] — save $Y per unit"
12. Free shipping progress bar: "Spend $X more for free shipping" (threshold: $500 CAD)
13. After design is complete, cross-sell upsell section:
    - Shows 3-4 other product types with the customer's uploaded logo already rendered on them using canvas compositing
    - "Your logo also looks great on these" with product names and starting prices
    - Clicking any upsell product opens that product's editor with the customer's design pre-loaded
14. Add to cart — all specs saved:
    - Print method
    - Location(s)
    - Color count (screen print) or stitch count (embroidery)
    - Print size
    - Quantity
    - Production speed + expected delivery date
    - Design file (uploaded and stored)
    - Canvas render PNG (the mockup showing their logo on the product)
    - Unit price breakdown
    - Total price
    - Setup fees as separate line items
15. Checkout via Stripe

### 4.2 Live Chat Bot
Every storefront has a live chat widget powered by an AI assistant. The assistant:
- Answers questions about products, pricing, production times, file requirements
- Can generate a live price quote based on what the customer types ("I need 100 black hoodies with a 3-color screen print front and back, rush order")
- Pulls from the same pricing engine as the main calculator
- Escalates to email (info@zillions.ca or the decorator's email) if it can't answer
- Available 24/7

### 4.3 Request a Quote / Get a Quote Page
A standalone page separate from the product customizer. Customer can:
- Describe their order in a form (product type, qty, method, locations, colors, stitch count, size, speed)
- See a live price estimate updating in real time as they fill in the form (same pricing engine)
- Price shown as a range (±15%) to account for variables
- Submit the form → they receive an automated email confirmation → the owner/decorator receives the full spec
- Quote form also accepts file uploads

### 4.4 For Print Shops Tab (on Zillions.ca only)
A dedicated section/page on Zillions.ca explaining:
- "We have overflow work" — Zillions gets more orders than it can fulfill and routes to partner print shops
- Details on the free tier (what they get, what you take)
- Details on the paid tier ($100/month, what they get, what you take)
- A signup form: business name, email, decoration types they offer, equipment, location, monthly capacity
- Automated email sent to applicants upon submission:
  - Confirms receipt
  - Explains free tier in detail
  - Explains paid tier in detail
  - Next steps to get onboarded

---

## 5. THE DECORATOR PLATFORM

### 5.1 Free Tier ($0/month)

What the decorator gets:
- Branded storefront at `theirname.zillions.ca`
- Their logo, colors, and business name on the storefront
- "Powered by Zillions" badge in the footer
- Full product catalog (SanMar + promo products)
- Same live canvas editor as Zillions.ca
- Their own pricing configuration — they set their rates, customers see their prices, Zillions base rates are never exposed
- Dashboard:
  - View all orders
  - Update branding (logo, colors, business name)
  - Set their pricing
  - View payout history
- They fulfill their own orders
- Zillions takes 5% platform fee (deducted automatically by Stripe before payout)

### 5.2 Paid Tier ($100/month)

Everything in free tier plus:
- Custom domain (`theirshop.com`) — zero Zillions branding anywhere, fully white-labeled
- Ability to route overflow orders to other decorators in the network
- Zillions takes 3% platform fee
- Priority support

### 5.3 Payments Architecture

- Each decorator connects their own Stripe account via **Stripe Connect Standard**
- Stripe Connect Standard setup takes ~2 minutes for the decorator — they click a button, get redirected to Stripe, enter their business name + bank account + ID verification
- When a customer pays on a decorator's storefront:
  - Payment goes directly to the decorator's Stripe account
  - Zillions platform fee (5% or 3%) is deducted automatically by Stripe at the application fee level before the decorator receives anything
  - The decorator cannot remove or bypass the fee from their Stripe dashboard — it is set at the charge level by the platform
  - Refunds and chargebacks are entirely the decorator's responsibility
  - Zillions never holds decorator money

### 5.4 Per-Decorator Pricing

Each decorator has their own pricing configuration stored in Supabase. The pricing engine reads the current tenant's pricing config and calculates prices accordingly. Their customers see their prices. Zillions base rates are never transmitted to the frontend of a decorator storefront.

### 5.5 Order Routing (Paid Tier)

Paid tier decorators can:
- Accept an order and fulfill themselves
- Route an order to another decorator in the Zillions network
- The receiving decorator sees the order in their dashboard and can accept or reject it
- Routing does not change the payment flow — the originating decorator still owns the customer relationship and payment

---

## 6. PRICING MATRIX

### 6.1 Raw Supplier Costs (Qraft Works — our primary subcontractor)

**Screen Printing (per piece per location):**

| Colors | 12-23 pcs | 25-49 pcs | 50-99 pcs | 100-249 pcs | 250-499 pcs | 500-999 pcs |
|--------|-----------|-----------|-----------|-------------|-------------|-------------|
| 1 color | $1.95 | $1.75 | $1.50 | $1.25 | $1.00 | $0.75 |
| 2 colors | $2.45 | $2.00 | $1.75 | $1.50 | $1.25 | $0.90 |
| 3 colors | $2.95 | $2.25 | $2.00 | $1.75 | $1.50 | $1.05 |
| 4 colors | $3.45 | $2.50 | $2.25 | $2.00 | $1.75 | $1.20 |
| 5 colors | $3.95 | $2.75 | $2.50 | $2.25 | $2.00 | $1.35 |
| 6 colors | $4.45 | $3.00 | $2.75 | $2.50 | $2.25 | $1.50 |

Screen Print Setup Fees (Qraft Works):
- Setup per color: $25.00
- Color change: $12.00
- Repeat setup per color: $15.00
- Pantone color matching per color: $10.00
- For Polyester: Add one more setup + one-color printing charge
- For Fleece: Add one more color printing charge
- Under-base (dark garments): Add one more setup + one-color printing charge

**Embroidery (per piece per location):**

| Stitches | 12-98 pcs | 99-499 pcs | 500+ pcs |
|----------|-----------|------------|----------|
| 5,000 | $4.50 | $4.00 | $3.50 |
| 6,000 | $5.00 | $4.50 | $4.00 |
| 7,000 | $5.50 | $5.00 | $4.50 |
| 8,000 | $6.00 | $5.50 | $5.00 |
| 9,000 | $6.50 | $6.00 | $5.50 |
| 10,000 | $7.00 | $6.50 | $6.00 |
| 10,000+ | Add $0.60 per 1,000 stitches |

Embroidery fees (Qraft Works):
- Digitizing fee up to 8,000 stitches: $45.00
- Digitizing per 1,000 stitches above 8,000: $3.50 each
- For quantities less than 12: charged as 12 pieces

### 6.2 Zillions Customer Pricing (2x supplier cost)

**Screen Printing (customer-facing, per piece per location):**

| Colors | 1-23 pcs | 24-49 pcs | 50-99 pcs | 100-249 pcs | 250-499 pcs | 500+ pcs |
|--------|----------|-----------|-----------|-------------|-------------|----------|
| 1 color | $3.90 | $3.50 | $3.00 | $2.50 | $2.00 | $1.50 |
| 2 colors | $4.90 | $4.00 | $3.50 | $3.00 | $2.50 | $1.80 |
| 3 colors | $5.90 | $4.50 | $4.00 | $3.50 | $3.00 | $2.10 |
| 4 colors | $6.90 | $5.00 | $4.50 | $4.00 | $3.50 | $2.40 |
| 5 colors | $7.90 | $5.50 | $5.00 | $4.50 | $4.00 | $2.70 |
| 6 colors | $8.90 | $6.00 | $5.50 | $5.00 | $4.50 | $3.00 |

Setup fees (customer-facing):
- Setup per color: $50.00
- Color change: $24.00
- Repeat setup per color: $30.00
- Pantone color matching: $20.00

**Embroidery (customer-facing, per piece per location):**

| Stitches | 1-98 pcs | 99-499 pcs | 500+ pcs |
|----------|----------|------------|----------|
| 5,000 | $9.00 | $8.00 | $7.00 |
| 6,000 | $10.00 | $9.00 | $8.00 |
| 7,000 | $11.00 | $10.00 | $9.00 |
| 8,000 | $12.00 | $11.00 | $10.00 |
| 9,000 | $13.00 | $12.00 | $11.00 |
| 10,000 | $14.00 | $13.00 | $12.00 |

Embroidery fees (customer-facing):
- Digitizing: $90.00 (up to 8,000 stitches)
- Digitizing per 1,000 stitches above 8,000: $7.00

**DTF (customer-facing, per side per piece):**
| Qty | Price/side |
|-----|-----------|
| 1-23 | $8.00 |
| 24-49 | $6.50 |
| 50-99 | $5.50 |
| 100-249 | $4.50 |
| 250-499 | $3.50 |
| 500+ | $2.50 |

**DTG (customer-facing, per side per piece):**
| Qty | Price/side |
|-----|-----------|
| 1-23 | $10.00 |
| 24-49 | $8.00 |
| 50-99 | $6.50 |
| 100-249 | $5.50 |
| 250-499 | $4.50 |
| 500+ | $3.50 |

**Garment base costs (placeholder — update when SanMar API connected):**
- T-Shirt: $8.00
- Hoodie: $22.00
- Crewneck: $18.00
- Hat (Snapback): $12.00
- Hat (Fitted): $14.00
- Hat (Dad Hat): $10.00
- Tote Bag: $8.00
- Long Sleeve: $14.00
- Polo: $20.00
- Jacket: $45.00

**Production speed modifiers:**
- Economy (15-20 business days): -10%
- Standard (7-12 business days): base price
- Rush (3-5 business days): +25%

**Free shipping threshold:** $500 CAD

### 6.3 Decorator Pricing Model
Each decorator configures their own pricing in their dashboard. The pricing engine is the same — they set their own rates per method/color count/stitch count/qty tier. Their customers see their rates. Zillions base rates are never exposed to decorator storefronts.

---

## 7. PRODUCT CATALOG

### 7.1 SanMar Canada
- Full catalog available via PromoStandards API (access request sent to edi@sanmarcanada.com)
- Provides: product data, inventory, pricing, images — updated nightly
- Build a nightly sync script that pulls SanMar catalog and upserts products in the platform database
- 700+ products — NOT configured per-product for the customizer
- The customizer works universally: customer selects product, product photo loads as canvas background, they design on top of it
- Product type (t-shirt, hoodie, hat, etc.) determines available print areas and methods

### 7.2 Promotional Products
Beyond apparel, the platform should support:
- Pens
- Lanyards
- Flags
- Keychains
- Mugs
- Notebooks
- USB drives
- Bags
- Phone accessories
- And anything else available from SanMar or other suppliers

### 7.3 Print Area Definitions Per Product Type
Print areas are defined by product type (not per SKU):
- T-Shirt: Front (max 14"×16"), Back (max 14"×16"), Left Chest (max 4"×4"), Right Chest (max 4"×4"), Left Sleeve, Right Sleeve
- Hoodie: Front, Back, Left Chest, Right Chest, Hood, Left Sleeve, Right Sleeve
- Crewneck: Front, Back, Left Chest, Right Chest, Left Sleeve, Right Sleeve
- Hat (all types): Front (main), Left Side, Right Side, Back, Under Brim
- Tote Bag: Front, Back
- Long Sleeve: Front, Back, Left Chest, Left Sleeve, Right Sleeve
- Polo: Front (left chest), Back, Right Chest
- Jacket: Front (left chest), Back, Right Chest, Left Sleeve, Right Sleeve
- Promo products: varies by product type

---

## 8. TECH STACK

### Core
- **Next.js 14** (App Router) — frontend + API routes
- **TypeScript** — entire codebase
- **Tailwind CSS** — styling
- **Vercel** — hosting and deployment (one deployment, all storefronts)

### Canvas Editor
- **Fabric.js** — live 2D canvas editor for the product customizer
- Customer uploads design → appears on product photo immediately
- Drag, resize, reposition
- Multiple sides — each side is a separate canvas with defined print area boundaries
- Canvas renders export as PNG for order confirmation and upsell renders

### Database & Auth
- **Supabase** — PostgreSQL database + authentication
- Stores: tenant configs, orders, products, pricing, decorator accounts, customer accounts

### Payments
- **Stripe Connect Standard** — payment splitting
- Each decorator connects their own Stripe account
- Platform fee deducted at application fee level — cannot be bypassed by decorator
- Refunds/chargebacks are decorator's responsibility

### Product Catalog
- **SanMar Canada PromoStandards API** — nightly sync
- Local database cache of full catalog

### Email
- **Resend** — transactional emails (order confirmations, quote auto-replies, decorator onboarding)

### Live Chat
- Custom AI chat widget using Claude API (Anthropic)
- Can generate live price quotes from natural language input
- Escalates to email when needed

---

## 9. MULTI-TENANT ARCHITECTURE

One Next.js app on Vercel handles all storefronts. Subdomain routing:
- `zillions.ca` → Zillions main storefront
- `theirname.zillions.ca` → decorator storefront (free tier)
- `theirshop.com` → decorator custom domain (paid tier, CNAME to Vercel)

Tenant detection: middleware reads the request hostname, looks up tenant in Supabase, injects tenant config (branding, pricing, active status) into the request context. Every page and component reads from this context to render the correct branding and pricing.

Adding a new decorator = inserting one row into the Supabase tenants table. Zero new deployments, zero new code.

---

## 10. EXISTING SHOPIFY STORE (PHASE 1)

While the full platform is being built, there is an existing Shopify store at zillionsofficial.myshopify.com (zillions.ca) that was built as Phase 1. It has:

- Theme: Parallax 3.3.2 (theme ID: 13635420203)
- Admin API token: shpat_REMOVED_FROM_HISTORY
- Custom theme with sections: header, hero, story, services, categories, upsell, footer
- 8 custom page templates: start-order, get-a-quote, our-story, screen-printing, embroidery, dtf-printing, dtg-printing, print-on-demand
- 5 collections: t-shirts, hoodies, hats, tote-bags, accessories
- 10 dummy products
- Free shipping $500 CAD automatic discount
- Klaviyo connected (flows need to be built in Klaviyo UI)
- PRICING.js in the theme root — the single source of truth for pricing
- Start Your Order page and Get a Quote page both have live pricing calculators built in Liquid/JS
- Navigation: Home, Shop (dropdown), Services (dropdown), Our Story, Get a Quote, Start Your Order

The Shopify store was built as an interim solution. The full Next.js platform described in this document eventually replaces it or runs alongside it.

---

## 11. BRAND

**Zillions**
- Colors: Red (#cc0000), Black (#0a0a0a), White (#ffffff), Light grey (#f5f5f5)
- Fonts: Bebas Neue (display/headlines), Barlow Condensed (subheadings/UI), Barlow (body)
- Tone: High-end merch production house, corporate-friendly, story-driven
- Instagram: instagram.com/zillions.ca
- Email: info@zillions.ca
- Phone: +1 (647) 575-3377
- Address: Toronto, Canada

---

## 12. HOW CLAUDE CODE SHOULD WORK ON THIS PROJECT

1. Read this entire document before writing a single line of code
2. Generate your own detailed build plan — list every component, page, API route, database table, and integration you will build
3. Ask the owner to confirm the build plan before starting
4. Build incrementally — complete one feature fully before moving to the next
5. Commit to GitHub after every meaningful feature is complete
6. Never leave half-built features — if you start something, finish it
7. Use TypeScript strictly — no any types
8. Every pricing calculation must be tested with real numbers from section 6
9. The canvas editor is the most critical feature — get it right before building everything else around it
10. Never negotiate or remove features — if something is hard to build, figure out how to build it correctly
11. When you encounter a blocker, state it clearly with the specific technical issue and your proposed solution — do not silently skip features

---

## 13. WHAT SUCCESS LOOKS LIKE

**Phase 1 complete when:**
- Customer can browse SanMar catalog
- Customer can open a product and see the live canvas editor
- Customer can upload their logo, drag/resize it on the product photo
- Customer can switch between sides
- Customer can select print method, locations, colors/stitches
- Price updates live with correct math from the pricing matrix
- Qty nudge, free shipping bar, and speed selector all work
- Cross-sell upsell shows customer's logo rendered on other products
- Customer can check out via Stripe
- Order is saved with all specs and design file
- Live chat bot works and can generate price quotes
- Quote form works with live pricing

**Phase 2 complete when:**
- Decorator can sign up and connect their Stripe account
- Decorator gets their own subdomain storefront with their branding
- Decorator can set their own pricing
- Payments split correctly via Stripe Connect
- Decorator dashboard shows their orders and payouts
- Paid tier white-labeling works with custom domain

**Phase 3 complete when:**
- SanMar Canada API sync runs nightly
- Full 700+ product catalog is live
- Order routing between decorators works (paid tier)
- Platform is stable enough to onboard real decorators
