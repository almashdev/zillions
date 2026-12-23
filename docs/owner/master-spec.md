# Zillions master spec

What Zillions is, what it sells, pricing and fees, roles and portals, workflows, integrations and accounts, the owner's rules, what is done, what is open and known bugs. Written Dec 4, 2026 (sections 8 to 10 updated Dec 23) for the move to the Claude Code project (one project for all businesses, one repo each).

How to use it: this file summarises. The rules with the owner's words, dates and Done when lines are in `docs/owner/requirements.md` (REQ ids below). Build detail: `CLAUDE.md`, `docs/handoff/` (BUILD_PLAN, OPEN_QUESTIONS, SEO_PAGES, GO_LIVE, OWNER_STEPS), the knowledge base and `docs/releases/`. Rules for every Almash business: almashdev/almash `docs/owner/requirements.md` and its master spec. Never write account, card or ID numbers, keys or personal details here.

## 1. What it is

A custom merch platform. Customers design products, see a live price and pay, or request quotes for bulk and custom work. Zillions does nothing in house: blanks providers ship blanks to print shops, which print and ship to customers. Print shops and brands can run white-label stores. Domain: zillions.ink.

## 2. Offerings

- Custom merch from a 900+ product catalogue (SanMar Canada and ATC PromoStandards APIs)
- Live designer with a 2D mockup and live price
- Quotes for bulk and custom orders
- White-label stores: free <brand> address, paid own domain
- Referral partners

## 3. Pricing and fees

Every price and fee is a setting an Admin can change, never a constant in code. Values marked OPEN_QUESTIONS are working defaults the owner has not confirmed.

- Shipping CA$25 flat, free from CA$500; Canada only, GST or HST by province (knowledge base defaults)
- White-label stores: 10% platform fee per line, default markup 25% (max 200%), own domain CA$15 a month
- Print shops paid their per-piece rates plus their share of shipping, 7 days after shipping; partners 10% of the order before tax and shipping
- Discount game: 5%, 10%, 15% or CA$50 off CA$500, valid 7 days

## 4. Roles and portals

| Role | Does |
|---|---|
| Admin | Everything |
| Sales | Quotes, leads |
| Support | Customers, claims |
| Production | Fulfilment chain, QC |
| Finance | Statements, payouts |
| Supplier / print shop | Jobs, store, statements |
| White-label brand owner | Own store |
| Customer | Design, order, pay |

Staff sign in through the Almash hub (single sign-on). Every Admin upgrade also goes to each relevant staff portal. Hiring pages feed the central Almash careers page.

## 5. Workflows

- Design or quote request > quote > paid > blanks ordered > print shop job > QC photos > shipped > delivered > claims window 30 days
- Print shop statements monthly; payouts after shipping

## 6. Integrations and accounts

| Service | Use |
|---|---|
| Almash OVH server | App container behind Caddy, Postgres from migrations, storage, scheduler |
| Cloudflare | DNS, proxy, WAF, Turnstile |
| GitHub | Source of truth for code and database; CI |
| Amazon SES | All transactional and staff email; Resend for marketing only |
| Phone | the shared Almash Quo line through the hub |
| Payments | Processor still to be chosen; Stripe and Helcim are out |
| Google | Workspace mailbox and aliases, Search Console |
| Server AI | Live chat and auto-replies; Gemini only for image generation |
| App stores | Almash Corp Apple and Google developer accounts |
| Almash hub | Single sign-on, shared phone line, lead inbox, internal API `/internal/v1` |

## 7. The owner's rules (summary; full wording in the REQs)

- REQ-001 Port the CarmaCars Nov 28 hotfixes (done on the rebuilt app; design kit guard open)
- REQ-002 One infrastructure like CarmaCars; OpenClaw removed (in progress)
- REQ-003 Every CarmaCars upgrade and fix is ported here by copying the code (in progress)
- REQ-004 SEO pages built from the CarmaCars SEO spec as the template (not started)
- REQ-005 An app launched on the App Store and Google Play, ranking high (not started)
- REQ-006 Live, with every part of the setup working (in progress)
- REQ-007 Own branding everywhere; the owner's name never public (in progress)
- REQ-008 Shared staff tools from CarmaCars: central inbox, hottest leads first, PDF signing, tips, call helper (not started)
- REQ-009 Growth: Growth operator role, backlinks, ChatGPT profile, social content calendar, holiday promos (not started)
- REQ-010 Investor portal and self-healing site (not started)
- REQ-011 The shared Almash phone line (in progress)
- REQ-012 Card processor: Stripe and Helcim are out (not started)
- REQ-013 The master spec and this file hold everything; nothing lives only in chat (in progress)
- REQ-014 White-label resellers and print shops (in progress)
- REQ-015 Domain: zillions.ink now, zillions.ca back if possible (in progress)
- REQ-016 Rotate the Shopify Admin token before go-live (not started)

Also from the shared working rules (CLAUDE.md): output is final; answer, next steps, validation, edge cases; one combined CI run per release; fixes to a live site ship as hotfixes; push finished work without asking; plain short English, no em dashes; never guess a value.

## 8. What is done (Dec 23, 2026)

Live on zillions.ink on the Almash server (first deploy December 2026), every deploy checked live and rolled back on failure.

- Website, portals and phone app on one code base; database migrations up to 0092.
- Search pages on the shared visual board with real local data, sitemaps and share images.
- Lead dashboard, live chat in plain code, grouped alerts, spend guard on AI calls, growth tools (offers, first-call wins, email look).
- The mark, app icon and store art are the real double Z.
- Phone app for iPhone and Android in apps/zillions-native; the store accounts and submission are owner steps.

Status of each instruction, with proof: `docs/owner/requirements.md`.

## 9. What is open

1. The old Shopify Admin token sits in branch history: rotate it in Shopify.
2. Shop location (Waterloo or Toronto) waits for the owner.
3. The app on the App Store and Google Play (owner accounts).
4. Open questions and their defaults: `docs/handoff/OPEN_QUESTIONS.md`.

## 10. Known bugs and gaps

- None known beyond section 9. New ones go to `docs/owner/requirements.md` the same day.
