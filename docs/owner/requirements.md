# Owner requirements (Zillions): standing rules

Each item: ID (REQ-###), Status, Proof, Test, Asked, Owner (his words, or recorded wording), Rule, Done when. Add every new owner instruction here before work starts; commit messages name the REQ ids. Rules for every Almash business are also in almashdev/almash docs/owner/requirements.md. REQ ids added Dec 4, 2026 (the first 2 items existed without ids).

### REQ-001 Port the CarmaCars Nov 28 hotfixes
- Status: done on the rebuilt app (re-done Nov 28 on this code; open: the design kit guard waits for CarmaCars)
- Proof: see the checklist below, each item with its file and line
- Test: tests/unit/portal-hotfixes.test.ts, tests/unit/sitemap-guard.test.ts (npm run test:unit, 376 pass)
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Owner, Nov 28 18:52: "For the Almash builds, just copy the relevant code. Don't build from scratch." So copy each item's CarmaCars code (and its tests) and adapt only what must differ here: names, branding, the business's words and data. No CarmaCars name or car wording stays in anything a user sees.
- Checklist (each: CarmaCars commit, what, why):
  - [~] 411ae7e7 settings cache: STRUCK. app.setting() reads the table directly (db/migrations/0006_settings.sql:49); no cached settings row, no program_settings columns.
  - [x] 411ae7e7 mask SQL values in logs. Proof: scripts/mask-sql-errors.sed, scripts/db-lib.sh:9 (every psql call of migrate, test and check scripts passes stderr through it). Test: tests/unit/portal-hotfixes.test.ts 'sql errors in deploy and CI logs'.
  - [~] ddfd7354 raise_task: STRUCK. No app.raise_task in db/migrations (grep); the open-row indexes (order_claims_one_open, quotes_one_open_per_lead, blank_pos_one_open) already stop duplicates, no To do race.
  - [x] ddfd7354 live refresh on an error panel. Proof: src/features/staff/Live.tsx:22 (no refresh while [data-testid="error-panel"] is shown), src/app/error.tsx:10 (the panel carries it). Test: GAP (a client effect; the existing tests/unit/recover.test.ts covers the reload rule only).
  - [~] ddfd7354 deploy SES line: STRUCK. Deploy is the Almash server's forced command (.github/workflows/ci.yml:3); its script lives in the platform repo. Goes to the platform repo list.
  - [x] ee7f4cfc sitemap fails with a reason. Proof: src/lib/sitemap-guard.ts, src/app/sitemap.xml/route.ts:3,7 (503, Retry-After, x-zillions-reason, logged). Test: tests/unit/sitemap-guard.test.ts. One sitemap route, no hub queries to trim.
  - [x] b7ac4b3f phone tiles 3 a row. Proof: src/features/staff/portal.css:18 (Today tiles, three a row under 40rem, lone last tile full width). Test: tests/unit/portal-hotfixes.test.ts 'Today tiles'. Account menu part STRUCK: staff bar shows every page as a link and a visible Sign out (src/app/staff/layout.tsx:40-45).
  - [~] 14892176 top bar direct buttons: STRUCK. The staff top bar has no Alerts or Account icons hiding pages; all pages are always-visible links in a wrapping row (src/app/staff/layout.tsx:40-42).
  - [ ] 2ed6b22f design kit guard: OPEN, waiting. Only on CarmaCars origin/hotfix-design (git branch -r --contains, Nov 28), not on r50-hotfix2; port when it merges.
  - [x] 7d669f9e and 088cdae2 usage notices and Cloudflare wording: no usage banners or digests here. Wording check: no Worker, Cloudflare Email or Resend-limit text in src, emails, scripts, infra or .github (only src/content/deck-updates.json:103 'no Cloudflare Workers'). Test: GAP (YAGNI).
  - [x] 34c6e64d pg_temp last. Proof: db/tests/28_definer_search_path.sql:4 (every definer function in app and public, names failures). Test: that assertion; not run here (no Postgres server in this session), runs in CI.
  - [~] 86471cf3 academy quiz: STRUCK. src/app/staff/academy and src/app/admin/academy have no per-question no-AI note and no 'tries left' text (grep).
  - [x] 40f1160f process: hotfixes, no new release number. Proof: CLAUDE.md:21 (rule 11). Test: not testable, a written rule.
- Not applicable here: insurer rentals, referral credits, partner e-sign, car or field-shift items, WhatsApp group names, ads facts, CarmaCars-only branding.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.

### REQ-002 One infrastructure like CarmaCars; OpenClaw removed (platform REQ-019, REQ-020)
- Status: in progress
- Asked: Nov 28 19:33, 19:39
- Owner: "I won't be using vercel. I'm switching to the same infra as carmacars. Cloudflare and ovh and amazon ses and resend and quo and whatever else I'm forgetting. No supabase or vercel" / "Openclaw is no longer being used." / "Get everything live and get me to the final clicks for everything"
- Rule: this app runs on the Almash OVH server through the platform's deploy-brand workflow (almashdev/almash docs/server/GO-LIVE.md). The Nov 28 port checklist above applies to this code (the rebuilt app), not the old site that was on main.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12 to Nov 14
- Owner (Dec 4 audit): "Don’t use vercel anymore. Switch to the same set up as carmacars." / "Idk vercel, we’re using the same infrastructure as carmacars remember" / "Ur gonna need to do that as well as do all the switches from vercel to cloudflare" / "I was sharing one backend for all of my websites previously ... I own all those businesses with no other business partners, so they can kind of have some commingling."
- Added Rule (Dec 4 audit): Infrastructure: OVH server, Cloudflare DNS, SES, Quo; no Vercel. All brands deploy to the Almash OVH server (one server, a database per business), with DNS on Cloudflare, email on Amazon SES and phones on Quo. No Vercel projects or deploys; every domain's DNS moves from Vercel to Cloudflare, done by Claude in the Almash Chrome.
- Done when: the app answers from the Almash server through Cloudflare, and the port checklist is done on this code.

## Added Dec 4, 2026 (handoff to the Claude Code project)
- Added Done when (Dec 4 audit): no repo has a Vercel deploy hook; every domain's records point at the OVH server in Cloudflare.

### REQ-003 Every CarmaCars upgrade and fix is ported here by copying the code
- Status: in progress
- Proof: docs/almash-port (ledger); the Nov 28 port is the item above
- Test: GAP
- Asked: Nov 20 10:52, Nov 26, Nov 28 18:52
- Owner: "all of this gets done across ALL businesses" / "For the Almash builds, just copy the relevant code. Don't build from scratch."
- Rule: Every CarmaCars upgrade and fix (releases and hotfixes) is ported to Zillions by copying the CarmaCars code and its tests, changing only names, branding, words and data. Only the parts that fit Zillions (see the brand port map, platform repo almashdev/almash REQ-002). No CarmaCars name, data or car wording reaches a user here. The porting work is done, not only written up.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12 and Nov 13
- Owner (Dec 4 audit): "I want you to use what you built with Karma Cars to make everything better and to implement all the cool features that we've done with Karma Cars that are relevant to each business, and not just copy Karma Cars" / "Signals, leads. Just the building and layout of different pages. Usability. Speed. Security. The structure with the server and stuff. And way more." / "Yes, using the code from carmacars is 100% okay." / "It should include all of the processes from start to finish that we have implemented with karmacars.ca, such as the emails, SEO, Search Console, server, sign-ins, notifications, reviews, portals ... the self-healing stuff, the lead stuff, the games. The phone number stuff for salespeople. The integration with the phone software."
- Added Rule (Dec 4 audit): Port CarmaCars features into every build, adapted, by copying code. Each build gets every relevant CarmaCars feature, copied from the CarmaCars code and adapted to the business (not a car rental clone). "Games" means public prize games for leads, not staff games. Keep a feature catalog per business.
- Done when: the latest CarmaCars release and every hotfix since have a ledger line in docs/almash-port, each built here with its tests or struck with a one-line reason.
- Added Done when (Dec 4 audit): each repo has a catalog with each CarmaCars feature marked ported or not relevant, and the ported ones pass tests.

### REQ-004 SEO pages built from the CarmaCars SEO spec as the template
- Status: in progress (pages live, 692,298 in the sitemaps, count in docs/handoff/SEO_PAGES.md; open: Search Console connected with the Almash account)
- Proof: docs/handoff/SEO_PAGES.md section 0 (what is built, counted on Dec 25), src/lib/seo, src/server/sitemap.ts
- Test: tests/unit/seo-localized.test.ts, tests/unit/seo-families.test.ts, tests/unit/seo-shops.test.ts
- Asked: Nov 30 (after the usage reset); earlier: "billions" of pages for every Almash site
- Owner: (recorded wording, Nov 30) give every Almash business its own SEO page multipliers and per-page information, as thorough as the CarmaCars spec, using it as the base template; figure out the relevant multipliers and info for each business
- Rule: Zillions gets programmatic SEO pages with its own multipliers (product x decoration method x industry or occasion x place, plus quantity and colour) and per-page data sections as deep as the CarmaCars vehicle page spec: every service and synonym, every place in the enabled regions, real cited data only, charts and icons, a human-written paragraph on why each section matters, every offering of the business on every page, the design kit look. Bloat pages outside the market are not built. The exact number of pages to submit is reported before submission. SEO, AEO and GEO (FAQ blocks, llms.txt, schema) on every page.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13, Nov 15 and Nov 30
- Owner (Dec 4 audit): "Make sure the SEO is really good across all of the Almash websites, even the almash one itself." / "Make a fuck ton of seo pages for each Almash page, like billions" / "make sure every single seo page and every notification is setup for all of the other pages" / "make sure every single Almash build has a relevant multiplier for the SEO pages for all sorts of different features and information built in for each build. ... Use what I gave you as a base template and add in as many multipliers just the same way that I did but for each other business."
- Added Rule (Dec 4 audit): SEO: very thorough pages and multipliers per business. Each business gets the CarmaCars SEO system (multipliers, page sections as thorough as the CarmaCars vehicle page spec, sitemaps, Search Console) and the full notification set.
- Done when: docs/handoff/SEO_PAGES.md lists the multipliers and sections mapped to the CarmaCars template, the pages are live and indexable with real data, the sitemaps are submitted in Search Console, and the exact page count was reported to the owner.
- Added Done when (Dec 4 audit): each repo lists its multipliers and page sections, pages exist, and a notification registry exists.

### REQ-005 An app launched on the App Store and Google Play, ranking high
- Status: in progress (the app is built for every role; open: the Apple, Google and Firebase accounts, then the store builds)
- Proof: apps/ (store shell, if present); docs/apps
- Test: GAP
- Asked: Nov 13, Nov 28 21:33, Dec 4
- Owner: "Don't forget that we want to launch apps for everything." (Nov 28) / "make sure we rank high on the app store when we launch." / "Yeah, you're supposed to launch that ... And you're supposed to be launching it for each Almash business." (Dec 4)
- Rule: Zillions ships a real iOS and Android app (copied from the CarmaCars store app, not written from scratch, not a bare web wrapper), published under Almash Corp as seller (owner Nov 29: "for Almash builds it's Almash"), with a full store listing (keywords, screenshots, review plan) built to rank high at launch. Push, deep links, camera and account deletion included.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13
- Owner (Dec 4 audit): "Also all are going to be apps"
- Added Rule (Dec 4 audit): Every build is also an app. Each business ships an app as well as a website.
- Done when: the Zillions app is live on the App Store and Google Play with a full listing and opens every portal of the business.
- Added Done when (Dec 4 audit): each repo has an app build.

### REQ-006 Live, with every part of the setup working
- Status: in progress
- Proof: docs/handoff/GO_LIVE.md, docs/handoff/OWNER_STEPS.md
- Test: GAP
- Asked: Nov 24, Nov 28 19:39, Nov 30, Dec 1
- Owner: "Get everything live and get me to the final clicks for everything" (Nov 28) / "Work as fast as possible ... all Almash builds live and functional" (Nov 24)
- Rule: Zillions is live with the full Almash setup checklist (queue doc section 8): domain on Cloudflare (WAF, caching, crawler settings); the Almash server with CI, deploy and backups; subdomains; own database from migrations in GitHub; the server's own AI for chat and auto-replies (Gemini only for image generation); Google Workspace mailbox and aliases; Amazon SES with DKIM, SPF and DMARC (Resend for marketing only); the shared Almash Quo line through the hub; the payment provider; Google Search Console and Bing; analytics with bot filtering and the visitor map. Every owner step is taken to his last click in the Almash Chrome profile.
- Asked (added, recorded Dec 4 from the chat audit): Nov 30
- Owner (Dec 4 audit): "There's a lot you have to do for the Almash builds once they go live ... like Google Search Console setup and doing the QUO setup and the Amazon SES. And Cloudflare and the server. And the Google Workspace emails. And the aliases. And if Supabase is needed, then that too. And Gemini, if that's necessary. And putting an AI into the server for Almash. And the subdomain stuff. And the payment processor."
- Added Rule (Dec 4 audit): Setup checklist when each build goes live. Each build has a go-live checklist covering every item named, done by Claude up to the owner's final clicks.
- Asked (added, recorded Dec 4 from the chat audit): Dec 1
- Owner (Dec 4 audit): "bring every single Almash build live. and every component of them too. All integrations, all connections, and full tests."
- Added Rule (Dec 4 audit): Bring every Almash build live, fully tested. After the CarmaCars work (owner, Nov 29: "do carmacars for now and then we'll do almash builds later once theyre live"), every build goes live with all integrations and full tests.
- Done when: the site answers from the Almash server through Cloudflare, every checklist item is checked live, full tests pass, and the laptop list shows only the final clicks.
- Added Done when (Dec 4 audit): each repo's checklist is complete with proof per item.
- Added Done when (Dec 4 audit): each site is live and its full test suite passes.

### REQ-007 Own branding everywhere; the owner's name never public
- Status: done
- Proof: email theme in emails/ (if present); public repo hygiene in CLAUDE.md; kit 0.2.1 seo privateName: the SEO audit fails any public page or sitemap that names an owner, and every email template is checked
- Test: tests/unit/emails.test.ts (privateName and theme on every template); CI seo job (runAudit fails a public page that names an owner). BIMI needs a paid mark certificate: not bought
- Asked: Nov 20, Nov 29 04:11
- Owner: "It shouldn't be anywhere public at all. That's unacceptable." (owner name, Nov 29) / every email for a business is written in that business's own branding
- Rule: Every page and every email (transactional, marketing, staff, partner, hiring) is in Zillions's own branding, logo shown cleanly on every device (BIMI, Apple Branded Mail). The owner's name appears on no public page, structured data, sitemap, PDF or public repo.
- Done when: a check fails the build when the owner's name reaches a public page, and every email template renders in this brand's theme only.

### REQ-008 Shared staff tools from CarmaCars: central inbox, hottest leads first, PDF signing, tips, call helper
- Status: partly done
- Proof: hottest leads first with the reason, call helper (scripts, notes, call log, follow-up day), live chat, texts with saved replies and prize game are here (migration 0094, src/app/staff/leads, src/features/staff/CallHelper.tsx); PDF signing is here for company documents, proofs and agreements. The central inbox and the call pop-up are in the Almash hub. Tips are not built: the owner has not said what a tip on a merch order is.
- Test: db/tests/93_staff_desk.sql, tests/unit/staff-desk.test.ts
- Asked: Nov 15, Nov 24, Nov 30, Dec 1
- Owner: "Same inbox in every Almash build." (Dec 1) / leads hottest first, "Same for every Almash build." (Nov 30) / PDF filler and signing, "Same tool in every Almash build." (Nov 30) / tips "on CarmaCars and across all Almash builds" (Nov 15)
- Rule: Zillions gets, copied from CarmaCars: one central inbox per staff portal for every channel (DMs, comments, email, texts, live chat, calls, voicemail), filtered by role; leads sorted by a heat score with the reason shown; the PDF filler that finds fields and collects e-signatures with a certificate; tips; the call helper pop-up with scripts, notes and signals; lead-capture prize games; townhall and interviews inside the site.
- Done when: each tool works in this build for a test person in every staff role it applies to.

### REQ-009 Growth: Growth operator role, backlinks, ChatGPT profile, social content calendar, holiday promos
- Status: in progress (waits on the social accounts, platform REQ-008)
- Proof: the Growth role, the backlink tracker, the ChatGPT profile check and the content and promo calendar run in the Almash hub for every brand (platform REQ-047). Here: promo codes with dates, shown on the site and in the app and taken at checkout (db/migrations/0133_promos.sql, src/app/admin/promos/page.tsx, src/features/layout/PromoStrip.tsx)
- Test: db/tests/99_promos.sql, tests/e2e/promos.spec.ts, tests/unit/promo.test.ts
- Asked: Nov 18, Nov 20, Nov 29, Nov 30, Dec 2
- Owner: "This will have to get done across all businesses." (backlinks, Nov 30) / Growth operator: "Roll it out to every Almash business" (Nov 30) / "an auto-generated CONTENT CALENDAR per business, approved by staff before anything goes live" (Nov 20)
- Rule: Zillions gets a Growth operator portal (marketing, ads, SEO, backlinks, promos, campaigns, reviews), a repeatable backlink and listings tracker, a claimed ChatGPT business profile checked weekly, a monthly social content calendar per channel that staff approve before anything posts, and promos scheduled ahead of every holiday and event.
- Asked (added, recorded Dec 4 from the chat audit): Nov 16, Nov 17 and Nov 19
- Owner (Dec 4 audit): "Are all of the businesses, including Karma Cars, generating social media content automatically?" / "Connect all brands to Instagram and TikTok and WhatsApp and Facebook directly" / "Every page is auto generating social content in video, photo, and carousel formats with captions and auto replies and music and everything right?"
- Added Rule (Dec 4 audit): Social content and direct social connections for every brand. Each brand connects to its Instagram, TikTok, WhatsApp and Facebook and auto-generates video, photo and carousel posts with captions, music and auto replies (follow the CarmaCars REQ-615 strategy rules).
- Asked (added, recorded Dec 4 from the chat audit): Dec 2
- Owner (Dec 4 audit): "Make sure that ChatGPT business profile is checked on a regular basis for each business and set up for each business."
- Added Rule (Dec 4 audit): ChatGPT business profile per business, checked regularly. Each business has a ChatGPT business profile that is set up and checked on a regular basis.
- Done when: the role, the tracker, the profile and the calendar exist and are in use.
- Added Done when (Dec 4 audit): each brand has the four connections live and a scheduled job proving posts in three formats.
- Added Done when (Dec 4 audit): each business has a profile and a weekly check log.

### REQ-010 Investor portal and self-healing site
- Status: in progress (self-healing done Dec 4; the investor portal exists since Nov 25, its documents are uploaded by an Admin after deploy)
- Proof: migration 0064_r50_self_heal.sql, /admin/self-healing, src/server/tick.ts (tickWithHeal); migration 0061_investor_portal.sql
- Test: db/tests/35_self_heal.sql (a fix runs, is checked, escalates once), 37_self_heal_wiring.sql
- Asked: Nov 24, Nov 25
- Owner: every business's investor portal holds its business plan, financial forecast, investor pitch deck, feature decks and a what's new feed (Nov 24) / the site heals itself from a database of fixes, not Claude on a schedule (Nov 25)
- Rule: Zillions has an investor portal with its plan, forecast, deck, feature decks and updates feed, and the CarmaCars self-heal (fix database matched to site health, errors and Search Console) is ported.
- Done when: the investor portal shows each document and the self-heal applies a known fix in a test.

### REQ-011 The shared Almash phone line
- Status: built (the hub owns the line and this app reads and texts through it; open: one test call and text)
- Proof: the hub owns Quo (almashdev/almash)
- Test: GAP
- Asked: Nov 20, Oct 21
- Owner: all Almash businesses except TokenRocket share one line; the greeting is just the staff member's name; no call recording notice
- Rule: Calls and texts go through the one shared Almash Quo line owned by the hub. Callers are routed by which business's customer database they are in; staff greet with their own name only; no recording notice; this app never holds a Quo key and sends texts through the hub.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13 and Nov 15
- Owner (Dec 4 audit): "all of my other businesses share one phone number though." / "It's a smart idea to route customers by which database they exist in." / "I don't want a separate personal number for each rep. I never wanted that." / "Don't put this call may be recorded on those calls, because those calls will be through quo" / "[the Quo number] is the correct phone number for quo and for all Almash businesses (except TokenRocket)"
- Added Rule (Dec 4 audit): One shared phone number; no per-rep number; no recording notice. All Almash businesses except TokenRocket share the one Quo line; calls and texts are routed by which business's records hold the caller; no personal number per rep; no "call may be recorded" notice.
- Done when: a call and a text from a test customer of this business reach its pop-up and inbox through the hub.
- Added Done when (Dec 4 audit): the shared number is set in each repo except TokenRocket; a known customer's call routes to the right business.

### REQ-012 Card processor: Stripe and Helcim are out
- Status: in progress (Stripe and Helcim are out, Airwallex is built; open: the Airwallex keys)
- Proof: none yet
- Test: GAP
- Asked: Nov 24, Nov 29
- Owner: all payments go through one processor, nothing on Stripe (Nov 24, after Stripe closed the CarmaCars account); Helcim declined (Nov 25)
- Rule: Zillions takes cards through the processor chosen for the Almash businesses (still to be chosen; CarmaCars chose Airwallex). Until then the payment adapter stays behind a switch with a test mode; no new Stripe account.
- Asked (added, recorded Dec 4 from the chat audit): Dec 4 10:10
- Owner (Dec 4 audit): "Almash will use its own airwallex account"
- Added Rule (Dec 4 audit): Almash uses its own Airwallex account. The Almash businesses take card payments through their own Airwallex account, separate from the CarmaCars account (TokenRocket stays on crypto wallets).
- Done when: payments run through the chosen provider in production, with webhooks, refunds and tests.
- Added Done when (Dec 4 audit): each Almash build that takes cards is set up with the Almash Airwallex account and no CarmaCars keys.

### REQ-013 The master spec and this file hold everything; nothing lives only in chat
- Status: done (standing rule)
- Proof: docs/owner/master-spec.md, this file
- Test: GAP
- Asked: Nov 27, Dec 2
- Owner: "Nothing lives only in chat." / "Every instruction from this chat written into each repo's docs/owner/requirements.md ... committed and pushed." (Dec 2)
- Rule: Every new owner instruction for this business is added here (his words, date, Done when) before work starts, and docs/owner/master-spec.md is kept current.
- Asked (added, recorded Dec 4 from the chat audit): Dec 2
- Owner (Dec 4 audit): "I need an extremely, like, super thorough document, like a master spec doc about each business to be sent to it for reference as to memory."
- Added Rule (Dec 4 audit): A master spec per business. Each business has an extremely thorough master spec document, kept as its reference memory.
- Done when: every owner instruction about this business has a REQ here.
- Added Done when (Dec 4 audit): each business has a master spec in the shared Claude Code project.

### REQ-014 White-label resellers and print shops
- Status: done
- Proof: stores on a free name with the same catalogue (migrations of R4), own-domain plan, print shop and supplier sign-in, blanks to the shop, statements. Zillions discount codes are refused in a store since 0100
- Test: db/tests/14_fulfilment.sql, 15_white_label.sql, 17_statements_partners.sql, 18_store_domain_plan.sql
- Asked: Oct to Nov 15
- Owner: resellers get (brand).zillions.ca free with the same inventory and pricing as Zillions; paying a flat monthly fee upgrades it / Zillions does nothing in house: blanks providers ship blanks to print shops, which ship directly to customers; print shops should be able to get a white-labelled version of the site
- Rule: White-label stores on a free subdomain with the same catalogue, a paid monthly own-domain upgrade, supplier and print shop logins, and the blanks-to-print-shop fulfilment chain.
- Asked (added, recorded Dec 4 from the chat audit): Nov 15
- Owner (Dec 4 audit): "zillions uses blanks providers to order the blanks to print shops to ship to customers directly. And I want subcontractors and print shops to be able to get a white labeled version of those sites." / "The subdomains stuff is also for zillions right"
- Added Rule (Dec 4 audit): Print-shop model with white-label sites and subdomains. Zillions orders blanks from providers to print shops that ship to customers. Each print shop gets a white-label store at name.zillions.ink with a paid monthly custom domain.
- Done when: a test print shop store takes an order that routes blanks to the shop and pays the shop from its statement.
- Added Done when (Dec 4 audit): a print-shop store works on a subdomain and the order chain is in place.

### REQ-015 Domain: zillions.ink now, zillions.ca back if possible
- Status: live on zillions.ink; the buy-back of zillions.ca is open
- Proof: site.origin setting
- Test: GAP
- Asked: Oct 2026
- Owner: lost the zillions.ca domain and wants it back; budget to buy back zillions.ca (or zillions.com) is $500; bought zillions.ink as the fallback
- Rule: Zillions goes live on zillions.ink. Buying back zillions.ca or zillions.com stays open within a $500 budget; a move is a setting change plus 301 redirects.
- Done when: the site is live on zillions.ink, and the buy-back outcome is recorded.

### REQ-016 Rotate the Shopify Admin token before go-live
- Status: not started
- Proof: .gitleaksignore entry
- Test: GAP
- Asked: Nov 20
- Owner: "Ignore that Shopify key for now and just keep building"
- Rule: The Shopify Admin token in branch history is rotated and its ignore line removed before Zillions goes live (platform REQ-010).
- Done when: the token is rotated and the ignore line is gone.

### REQ-017 Guide, academy and investor deck per business
- Status: done
- Proof: staff, Admin, print shop and customer guides (docs/guides/src), nine academy sections (docs/academy/sections) and the investor deck (src/content/deck.ts), made to match the portal again on 2026-12-24 (migration 0103)
- Test: npm run learn:check
- Asked: Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "Make an academy and guide and investor deck for each of those businesses"
- Rule: Every business has its own guide, academy and investor deck, kept accurate per release.
- Done when: each repo has all three and a check that every guide button exists.

### REQ-018 Mobile text fits; What's new and Report a bug on every build
- Status: done
- Proof: What's new and Report a bug are in the staff header and fit at 360, 375, 768 and 1440 (src/app/staff/layout.tsx, src/features/staff/portal.css)
- Test: tests/e2e/staff-header.spec.ts
- Asked: Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "on mobile, there’s a bunch of things that don’t show up properly, like the what’s new and report a bug thing. The text is just going off on the sides. Make sure to implement all of these for all the Elmash builds."
- Rule: Each build has the What's new and Report a bug features, with no text off the screen on phones.
- Done when: an e2e test at 360 px shows both with no overflow on each build.

### REQ-019 Accounting on the sites, no Xero
- Status: done
- Proof: not started
- Test: to be added with the work
- Asked: Nov 16 (recorded Dec 4 from the chat audit)
- Owner: "Fuck xero, do the accounting locally on the sites."
- Rule: No Xero or QuickBooks link; each site keeps its own books.
- Done when: no Xero code in any repo; each site has a books page.

### REQ-020 AI agents per VA role, supervised
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 30 (recorded Dec 4 from the chat audit)
- Owner: "they should exist for every business. But for the Almash businesses, they can probably be shared, or they could be supervised by a Almash master agent maybe, or something."
- Rule: After the builds, VA-role agents exist for the Almash businesses, shared or under an Almash master agent, supervised by an Admin or a full-time VA.
- Done when: the setup is chosen with the owner and a test escalation is handled.

### REQ-021 Shared Almash admin and staff portal
- Status: done (the Almash hub reads this business through its internal API)
- Proof: not started
- Test: to be added with the work
- Asked: Nov 12 (recorded Dec 4 from the chat audit)
- Owner: "there was a shared admin portal and staff portal for Almash to use across all of my businesses. And it actually worked. So each of the businesses will have its own admin and staff access, but Almash will have one for all of them combined all together."
- Rule: Each business has its own Admin and staff access; Almash has one combined portal over all of them. PiggyBank stays separate; Zillions, CleanGuys, AdRunners, TokenRocket, Ajar and Boook sit together under Almash.
- Done when: an Almash admin sees every grouped business from one portal; PiggyBank is separate.

### REQ-022 Rewards, photo editor and other CarmaCars changes go to every site
- Status: done
- Proof: Rewards with tiers and birthday and holiday discounts (src/app/account/(skeleton)/rewards, src/app/admin/rewards); picture tools in the designer: remove background, trim, one ink colour (src/features/editor/PictureTools.tsx, src/lib/artwork-pixels.ts)
- Test: tests/e2e/rewards.spec.ts, tests/unit/artwork-pixels.test.ts, tests/e2e/artwork-tools.spec.ts
- Asked: Nov 15 (recorded Dec 4 from the chat audit)
- Owner: "make sure these changes go across all of the websites too and all of those sites are ready to deploy" / "And did you build this photo editing stuff for all of the websites as well?"
- Rule: Rewards (tiers, birthday and holiday discounts) and the photo editor are ported to every site that sells to the public or shows products; every site stays deploy-ready.
- Done when: each repo has them and passes its checks.

### REQ-023 Read each brand's earlier build before rebuilding
- Status: done (docs/handoff/EXISTING.md)
- Proof: not started
- Test: to be added with the work
- Asked: Nov 15 (recorded Dec 4 from the chat audit)
- Owner: "for zillions and clean guys and buyback program and ad runners and book you looked at the previous things that were built before building and Token Rocket. Like you looked at the GitHub stuff, right?"
- Rule: Before rebuilding a brand, read its earlier GitHub build and keep its features.
- Done when: each repo has an inventory of old features, each marked kept or dropped.

### REQ-024 Ads and listings for print shops and customers
- Status: listings done, paid ads not built
- Proof: one ready-to-post listing per print service for an area, for print shops and for customers, each with a tracked link (migration 0095, src/app/staff/listings). A person posts them. Paid ads need an ad account and a budget from the owner.
- Test: db/tests/94_listing_sets.sql
- Asked: Nov 17 (recorded Dec 4 from the chat audit)
- Owner: "Cleanguys and zillions need ads and marketplace listings for finding contractors for each of their services as well as for finding customers for each of their services."
- Rule: Zillions has ads and marketplace listings for finding print shops and for finding customers, for each of its services.
- Done when: each service has supply and demand listing sets ready to post.

### REQ-025 SanMar Canada catalogue
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 13 (recorded Dec 4 from the chat audit)
- Owner: "Zillions definitely has 900+ products as it uses the sanmarcanada api which hasn’t been connected yet."
- Rule: Zillions's catalogue comes from the SanMar Canada API.
- Done when: the SanMar Canada API is connected and the catalogue shows its products.

### REQ-026 Port the CarmaCars upgrades now, not later (platform REQ-056)
- Status: in progress
- Proof: docs/almash-port/carmacars-port-log.md, 2026-12-04 rounds 5 and 6; kit 0.2.1 (packages/kit/VENDORED_FROM)
- Test: db/tests/34 to 37, tests/unit (377)
- Asked: Dec 4 16:14
- Owner: "there's a lot of stuff to port over to all of the Almash builds, but it doesn't seem like you're working on that either."
- Rule: The CarmaCars upgrades are ported to this build continuously: kit re-vendored from the platform repo, then each CarmaCars round copied and adapted, each item done or struck with a one-line reason.
- Done when: the port log reads through the latest CarmaCars release commit, every item done or struck with a reason, and the checks pass.

### REQ-027 Map every notification and email, then add the missing ones (platform REQ-030, REQ-035)
- Status: done
- Proof: docs/notifications/registry.md: 110 email codes, no Candidate left (checked in the code Dec 24)
- Test: npm run check:registry, a step of CI
- Asked: Dec 5 09:30 Toronto
- Owner: "Make sure all notifications and emails are mapped out for Almash businesses"
- Rule: every event in this business has a registry entry (recipient, channel, template, wired in code). Each Verified gap is built with this business's branding and sender; Candidate gaps are checked against the code first. Email goes through Amazon SES only.
- Done when: the registry has no Candidate left, every Verified gap is built with a test, and a check fails a build that adds an event with no registry entry.

### Better home hero, games and animations (platform REQ-069)
- Status: in progress
- Proof: src/app/page.tsx, src/features/home/LivePrice.tsx (choose a product, a colour and a quantity: the picture and the price change, and the designer opens at that price), packages/kit/src/fx; the game waits for the cookie choice, whose bar covered its buttons (src/features/games/GamePopup.tsx)
- Test: this repo's suite (unit, e2e, Lighthouse where it runs) and the phone and desktop screenshots in the project thread
- Asked: Dec 5 14:27
- Owner: "The hero's on each Almash brand can be more interesting and better laid out and the games can be better built and so can the animations"
- Rule: the home hero has this brand's own look and works on phone and desktop; games are original, smooth, with sound and a mute switch; animations use transform and opacity, never shift the layout and stop with prefers-reduced-motion and the Pause animations control (design kit and style guide). The prize is still drawn by the database.
- Done when: the hero, games and animations are on the default branch, checked on phone and desktop, with the suite green.

### REQ-028 Brand, decoration and placement SEO pages (platform REQ-070)
- Status: done
- Proof: src/lib/seo/ (brands.ts, methods.ts, families.ts), src/app/brands, decoration, placement, compare; sitemap in src/server/sitemap.ts
- Test: tests/unit/seo-families.test.ts
- Asked: Dec 5 15:29 Toronto
- Owner: "for zillions, you should have every single brand of clothing that's ever existed. Well, that's major, I guess. So, for example, like Patagonia, Authentic T-shirt Company, Gildan, Champion, all those brands like that. Also, every single brand that's on Sandmark Canada should be on there and have an SEO page combined with all the methods of decoration and all their synonyms. So, screen printing, DTG, embroidery, vinyl, heat press, stuff like that. Also all the hat brands, all of the hoodie brands, the t-shirt brands, all of the decoration locations. So for example, full sleeve, front, back, left chest, center chest. The comparisons between all the decoration methods, the locations, and I'm sure you can come up with creative things to do the rest of the businesses, but that's a good start."
- Rule: One page per brand, brand x decoration method, brand x product, brand x product x method, method (with its synonyms), method x product, placement, placement x product, and method vs method and placement vs placement comparisons. Every page has its own title, description, price table from the pricing engine, schema and link bands, and is in the sitemap. Brand names are descriptive only, no logos. Methods the price engine does not price (vinyl, heat press, sublimation, patches) show the nearest priced method and say so.
- Done when: every SanMar Canada brand (read from sanmarcanada.com, Dec 5) and the well-known apparel, hat, hoodie, tee, workwear, outdoor, golf, streetwear and blank brands has its pages, the suite is green, and the pages are live. Brands are listed in src/lib/seo/brands.ts (302 on Dec 5, from SanMar Canada, SanMar, Wikidata clothing brands and trade knowledge; luxury houses and footwear-only brands left out on purpose). Vinyl, heat press, sublimation and patches have no engine price: their pages say quote on request and show no price. Open: more brands are one line each; brand x place and audience pages are not built.

REQ-028 addendum, Dec 5 15:49 and 15:49 Toronto. Owner: "How is it that few when I've told you that I want it for every single neighborhood? It doesn't make sense that it's that little. It should be like in the billions, if not trillions of pages." and "I just want to confirm that you're doing all of these different brands of clothing with their items multiplied by a decoration method or one of its synonyms and whatever, multiplied by the decoration location, and multiplied by a neighborhood. And maybe multiply it by a use case."
- Rule: every page address is `<base page>[/for/<use case>][/in/<place>]`, any method name may be one of its synonyms, and a place is any country, state or province, city (and neighbourhood once its data file is loaded). Pages are rendered on demand from data tables. Every page is offered to search (REQ-048 replaced the core scope on Dec 26); a synonym moves to its method. Places outside Canada say shipping is coming soon until it is true.
- Done when: the grammar is live, the sitemap is submitted, and neighbourhoods are loaded (31,010 from GeoNames on Dec 5; OpenStreetMap ones are open).


### REQ-029 Connect the SanMar Canada API: catalogue, price, stock and orders (platform REQ pending)
- Status: in progress
- Proof: src/integrations/sanmar/, db/migrations/0070_sanmar_sync.sql, docs/integrations/sanmar-canada.md
- Test: src/integrations/sanmar/sanmar.test.ts, db/tests/40_sanmar_sync.sql
- Asked: Dec 5 18:12 Toronto
- Owner: "Zillions needs an api from sanmarcanada btw which they approved me for a long time ago but I never integrated"
- Rule: SanMar Canada approved the PromoStandards integration on Apr 2 2026 (account number is the user name, the EDI email on the signed agreement is the password; the guide is ATC_Pstd_IntegrationGuide_2025.pdf). The daily Bulk Data service feeds the catalogue (styles, colours, sizes, pictures), the account's cost and the stock; no secret is in the repo (SANMAR_API_ID and SANMAR_API_PASSWORD in the server's environment file). A product's price is the SanMar cost plus a markup set in Admin; the cost is never shown to a customer and never in a page, per the guide's terms. Brands SanMar bars from sale without decoration (Eddie Bauer, OGIO, New Era, The North Face, Callaway, Original Penguin, Nike) are never sold blank. Orders go to SanMar Canada through the Purchase Order service, checked first in its check-only mode.
- Done when: the daily sync fills `zil.products` and `zil.blank_skus` from the live feed, the Brand SEO pages list every synced brand, a failed or odd feed leaves the last good data and alerts Admin, and a paid order's blanks purchase order can be sent through the API (check-only first), all with tests and live on the server.

### REQ-027 SEO pages for every business to the extent of CarmaCars
- Status: in progress
- Proof: a crawl of the live site on Dec 25: every one of the 1,565 pages of the main sitemap answers from the menu within three clicks, except the two print shop pages, which stay out of the menus on purpose (the Partner programme is in the footer since release 12); gap matrix in the project files (seo/almash-brand-gap-matrix.md); work on branch claude/seo-pages-dec5, one PR per brand
- Test: the brand's SEO audit (almash-seo-audit in CI) and a coverage test over its page list
- Asked: Dec 5 14:24
- Owner: "U haven't built all of the SEO pages for each business to the extent that we built them for CarmaCars, fix that"
- Rule: each brand gets every SEO page type CarmaCars has that fits its business (place pages, service by place pages, entity pages, guides, comparisons, reviews, price pages, languages where the market needs them, sitemaps by family, structured data, internal links, Search Console sync, IndexNow, the quality gate and the copy lint), built from the brand's own real data, with its own branding. No invented facts: a missing fact leaves its sentence out. Page text comes only from the server's own model. No Vercel, no Workers AI, no paid AI API. Nothing from CarmaCars or other brands appears in a brand's pages.
- Done when: the brand's gap matrix row shows every applicable page type built or an owner-input reason it is not, the brand's audit and tests pass, and the PR is merged.

### REQ-030 No business has more than 5 billion SEO pages (platform REQ-084)
- Status: done in code, deploy follows
- Proof: src/lib/seo/places.ts (served set, retiredTo), src/lib/seo/routes.ts (retiredPath, permanent redirect), src/features/shops/ShopsPage.tsx; tests/unit/seo-localized.test.ts, tests/unit/seo-shops.test.ts
- Test: addressable total is between 0.3B and 1B; a retired place redirects to its served parent
- Asked: Dec 6 07:48 Toronto (50 billion), 07:54 (1 billion), 07:55 (strategically), 08:14 (5 billion, supersedes 1 billion)
- Owner: "We need to reduce the SEO pages significantly. I think anything over the 50 billion range is too much. So let's cut it back." Then: "there's no point in having more than 1 billion pages per business". Then: "when you're doing these cuts, do it strategically." Then (08:14): "I think 1 billion pages is too little. Let's keep it at 5 billion pages. And make sure that you're not just wasting all the data that we have collected by having all of these pages. Just merge data, and all of this should actually just result in more thorough SEO pages rather than deleting all of that data and having a ton of thin pages. Compiling all this stuff should result in mega thorough, mega long pages."
- Folded (08:14 "merge data"): a place page lists the nearby towns and neighbourhoods that have no page of their own, with distances.
- Rule (5B): served places are the core, every country, every Canadian city, Canadian neighbourhoods with a census population and the most populated US neighbourhoods, 4,050 places, 3.9B addressable. Other places still answer 301 to the nearest served parent. Earlier cut rule follows.
- Rule: every product, brand, method, synonym and use case stays (they are the searches). Places become the 883 that matter: every country, Canada and the States with their provinces and states, Ontario's municipalities (where the shop's customers are) and the largest US cities. 11,483 base pages x synonyms x use cases x 884 places = 0.845B (was 203B), plus 28M print-shop pages. A neighbourhood, town or foreign region (about 211,600 places) answers a permanent redirect to its nearest served parent: no live address ends in an error. The core sitemap drops from 23.9M to 7.3M addresses; the removed ones are all redirected.
- Done when: the count is measured under 1B, the suite passes, and it is deployed (then resubmit /sitemap.xml in Search Console).

### REQ-031 One notification pill replaces every toast (platform REQ-095, CarmaCars REQ-842)
- Status: done in code
- Proof: package.json pins @almash/kit kit-v0.20.2; the root layout imports @almash/kit/ui/pill.css; the old .as-toast styles are removed. App alerts and the five form messages (react-hot-toast calls in quote, for-print-shops and the editor) show in the pill; the legacy/ folder is not built and keeps its own import.
- Test: GAP (layout and motion only; the kit's pill.test.ts covers the logic, checked by screenshots at 375 and 1440)
- Asked: Dec 7 02:55 Toronto, an Instagram reel link from the owner (a Dynamic Island style toast demo)
- Owner: (link only, no words)
- Rule: one pill at the top of the screen, never a stack; built once in the kit, the brand only imports its CSS.
- Done when: confirmations and app alerts show in the pill at 375 and 1440 on the live site and in the app.

### REQ-032 Every removed page redirects once to its closest live page (platform REQ-101, CarmaCars REQ-858)
- Status: done (already built with REQ-030, recorded here as the standing rule)
- Proof: src/lib/seo/places.ts retiredTo (nearest served parent, country last), src/lib/seo/routes.ts retiredPath and pageFor (every route tree: the place is always the last segment), src/features/shops/ShopsPage.tsx (/shops)
- Test: tests/unit/seo-localized.test.ts (a cut neighbourhood answers its nearest served parent, the target is served so no chain, served and unknown slugs untouched)
- Asked: Dec 11 2026 (owner via the coordinator: "Make sure that's done every single time from now on")
- Owner: "Make sure that's done every single time from now on"
- Rule: a place the 5B cap cut answers one permanent redirect (Next.js sends 308) to the same page on its nearest served parent; 410 only when nothing relevant exists; redirected addresses are never in a sitemap (only served places are listed); no chains. Any later cut ships with its redirect. Zillions keeps its own place index; moving it onto the kit retiredPlaces helper needs a kit bump from 0.27.1 and is not required for the rule.
- Done when: a cut place URL on live answers a permanent redirect (checked after the next deploy).

### REQ-033 Fresh pages for Google's January 2027 core update (platform REQ-110, CarmaCars REQ-1229)
- Status: done
- Proof: db/migrations/0088_content_freshness.sql (note_post date trigger, stale reason, content_dates in gsc_begin); src/app/admin/seo/page.tsx and src/server/mobile/desks/admin.ts (rewriteReasonText); kit 0.44.2
- Test: db/tests/88_content_freshness.sql
- Asked: Dec 21 2026 (owner, via the coordinator: "Follow this everywhere", on a post about Google's January 2027 freshness update)
- Owner: "Follow this everywhere". A date is the day the facts changed, never a stamp; find old pages that still win clicks, fix what changed, answer the next question, then the date moves.
- Rule: a note's updated_at moves only when its title, description or body changes. A note with 3 or more clicks in 28 days and no content change for 180 days is queued for a rewrite with reason stale.
- Done when: merged, deployed, and /admin/seo lists a stale note with the reason "Still clicked, content not changed for 180 days".

### REQ-034 A cookie jar guessing game (almash REQ-111, CarmaCars REQ-1250)
- Status: done
- Proof: db/migrations/0089_cookie_jar_game.sql, src/features/games/games/Jar.tsx, src/features/games/GamePopup.tsx. Live since Dec 21 2026: production deploy and live overflow check passed
- Test: db/tests/07_r1_finish.sql (the jar is drawn), tests/unit/r1-finish.test.ts
- Asked: Dec 16 2026 (owner, relayed Dec 21)
- Owner: "Add in a game about guessing how many cookies are in the cookie jar, and add it to all Almash businesses as well."
- Rule: the jar is one of the discount games; the database still draws the prize; every play wins.
- Done when: deployed and the game pop-up can show the jar on the live site.

### REQ-035 Zillions finished: website, portals and app, tested on every screen
- Status: in progress
- Proof: release 1 (migrations 0094 to 0103): how to pay by e-Transfer shows and can be recorded, order timeline, size lists, shared carts, staff desks, price tools, app screens. docs/security/audit-2026-12.md. Migration 0104: updates without gaps, supplier photos from our own address. All 110 emails looked at on a phone and corrected; guides fold and have a search; game, chat, supplier order and investor signing walked to the end. App (Dec 25, migration 0111): every tool and calculator is a native screen that asks the site for its figures (src/lib/tool-answers.ts, POST /api/m/v1/shop/tool), pages keep headings, lists, tables and links (src/features/mobile/screens.ts), lessons and guides read well, no screen shows an empty value, and every button of all nine kinds of people was pressed in the web preview
- Test: tests/unit/tool-answers.test.ts, app-copies.test.ts, mobile-screens.test.ts, db-message.test.ts, mobile/academy-desk.test.ts; scripts/app-words.mjs in scripts/smoke.mjs (sparse data, academy of each role); scripts/preview/taps.mjs; db/tests/50 to 52, 93, 94, 97, 98, 99_product_search; tests/unit/emails.test.ts (no email with a gap); tests/e2e, flows.spec.ts for home to designer, game, chat, guide search; scripts/e2e.sh runs the overflow, overlap and width checks
- Asked: Dec 24 2026 (owner)
- Owner: "Brainstorm as many things that would make any of the builds better, and do very thorough testing on every single build, and then implement it. And do all of the ideas that I've previously noted, implement them all right now." / "It should be the best version of itself, not just an MVP, and they should all be 100% tested, pen tested as well, and very thoroughly audited in terms of every single button, click, everything working, no text overlapping, just looking like they're 100% complete, and everything functioning."
- Rule: every screen of the site, the portals and the app is looked at on a phone and a computer, every main flow is walked to its end, and every button works. Nothing is done until it is seen working on the live site and app.
- Done when: a full walk of every screen at 375 and 1440 on the live site shows no overlap, no empty picture and no dead button, and each main flow (design, cart, checkout, pay, proof, print, ship, review) runs to its end.

### REQ-036 Pictures of the real product everywhere
- Status: done
- Proof: src/lib/garments (own drawings), src/features/garment, src/app/garment (each drawing as a file), used by the designer, catalogue, cart, home, bundles and app; src/app/media serves supplier photos from our own address; docs/changes/2026-12-24-garments.md. Open: the app is not yet seen on a phone.
- Test: tests/unit/garments.test.ts, tests/unit/designer.test.ts, tests/unit/server.test.ts, apps/zillions-native/src/cart.test.ts, tests/unit/supplier-photo.test.ts, tests/unit/site-content.test.ts (no picture from another site), tests/e2e/designer.spec.ts, tests/e2e/flows.spec.ts
- Asked: Dec 24 2026 (owner: "the best version of itself, not just an MVP"; found in the walk: the designer shows an empty box and outside photos are blocked)
- Owner: "It should be the best version of itself, not just an MVP"
- Rule: the designer, catalogue, cart, home page, bundles and app show the garment, front and back, in the chosen colour, drawn from our own files. No picture is loaded from another site.
- Done when: the design made on each side shows on its own side of the garment on site and app, and no page asks another host for a picture.

### REQ-037 The app is right on iPhone Duo, iPhone and iPad (platform REQ-120)
- Status: in progress
- Proof: app on Expo 58 and React Native 0.88; layouts by window and safe areas (apps/zillions-native/src/frame.ts, stay.tsx, ui.tsx). Every page of every role opened in the web preview at eight sizes, light, dark and larger text (all staff roles included since Dec 25); taps.mjs presses every control and names the dead ones. Simulator pictures looked at: iPad, 209 screens in light, dark and large text (Dec 25). iPhone, 210 screens the same way (Dec 25, docs/releases/app-iphone-dec25.md). iPhone Duo closed, 90 pages (Dec 25, docs/releases/app-duo-dec25.md; one fault, the white clock, fixed). iPhone Duo, 478 pictures closed, open, turned, dark and folding (Dec 26; one fault, the second part of an order page ran off the screen after unfolding, fixed in docs/releases/forms-keep-words-dec26.md, to be proven by the next folding run). One bar on every opened page, 324 pages looked at (Dec 26, docs/releases/app-heavy-pages-dec26.md). iPhone Duo opened, turned and folded were looked at too: staff lists did not open and Back was hidden, both fixed Dec 26 (docs/releases/app-iphone-lists-dec26.md). iPhone, 188 pictures of a real build looked at Dec 26: every staff list opens; cards had lost their space and a drag in the designer moved the page, both fixed (docs/releases/app-iphone-drag-dec26.md), new pictures: iPhone light (run 51965809375) and dark (run 51965811308), 174 pages each, every page looked at Dec 26 with no layout fault, and a photo picked and uploaded; the keyboard, iPad and folding Duo runs wait for a Mac. Live chat in the app since Dec 26 (apps/zillions-native/src/screens/Chat.tsx), seen in the web preview at phone, Duo and iPad size. Open: iPad and folding Duo pictures of the newest build, the keyboard in the chat on a real build. A design stops at the edge of its print, with a warning when it is larger, on the site and in the app (docs/releases/design-edge-dec26.md, tests/unit/garments.test.ts).
- Test: apps/zillions-native/src/frame-size.test.ts; scripts/preview/look.mjs, fold.mjs and taps.mjs in .github/workflows/apps-sim.yml
- Asked: Dec 24 2026 (owner)
- Owner: "These apps shouldn't be spotted by me. Sorry, these bugs in the app. I mean, you should be spotting them out yourself. So please do a thorough audit to actually emulate and simulate all the app builds and website builds in iPhone Duo, iPad, regular iPhone, all of the modes, so that they're all thoroughly tested and working properly. Make sure that every single app is working for iPhone Duo, by the way, because a lot of people filter apps that are optimized for iPhone Duo and they download it simply because of it."
- Rule: a screen takes its size from the window when it is drawn, never from the device's name. Folding, opening, turning or sharing the screen keeps the page, the scroll position and typed text. A pull to refresh starts only at the top of the page.
- Done when: every screen of every role was opened in the Simulator on iPhone Duo (closed, open, turned, half open, beside another app), a regular iPhone and an iPad, in light and dark and with larger text, the pictures were looked at, and every fault is fixed or listed. The website has no sideways scroll at the same sizes.

### REQ-050 An agent for every staff role (platform REQ-050)
- Status: in progress
- Proof: db/migrations/0104_role_agents.sql, db/migrations/0106_agent_guards.sql and 0114_agent_guards_2.sql (stricter rules, one person at a time), docs/agents/ (rules, one brief a role, the tools), src/app/api/agent/route.ts, src/features/agents/AgentsPage.tsx; kit 0.56.0 agents
- Test: db/tests/99_role_agents.sql, tests/unit/mobile/admin-desks.test.ts, tests/e2e/staff.spec.ts, `agents-sql.mjs --check` in CI
- Asked: Dec 24 2026 (owner, via the coordinator)
- Owner: "Make sure you build the agents for every single type of staff, for every single build"
- Rule: one agent for each staff role (admin, sales, support, production, finance), with only the tools listed for it. It never moves money, access, settings or records away. The Admin agent only previews. A change in docs/agents ships with a migration that seeds it.
- Done when: merged and deployed, the server made the keys, each agent passed its academy, and an Admin switched them on.

### REQ-038 One Almash login for customers (platform REQ-114)
- Status: in progress
- Proof: db/migrations/0109_almash_login.sql (app.almash_signin), src/server/almash-login.ts, src/app/account/almash/, src/proxy.ts, src/app/account/login/page.tsx; docs/changes/2026-12-25-0109_almash_login.md
- Test: db/tests/99_almash_login.sql, tests/unit/almash-login.test.ts (each refusal, against the kit's fake hub), scripts/smoke.mjs, tests/e2e/almash-login.spec.ts
- Asked: Dec 24 2026, relayed by the Almash hub thread: these are its words, not a quote of the owner
- Owner: no quote. Hub thread: "Shared customer login: the button on /account/login, shown only when the hub has switched it on."
- Rule: a person is matched only by an email address the hub has proven. A staff address and a print shop's address are never opened by it. The button shows on zillions.ink only, never on a print shop's store, and only while the hub has it on.
- Done when: the hub switched it on for Zillions and a customer signed in with it on the live site.

### REQ-039 Free and Pro plans for print shops (platform REQ-115)
- Status: in progress
- Proof: db/migrations/0110_plans.sql, src/server/plans.ts, src/app/shop/(skeleton)/store/page.tsx, src/app/pay/[token], src/app/staff/stores; docs/changes/2026-12-25-0110_plans.md
- Test: db/tests/99_plans.sql, db/tests/18_store_domain_plan.sql, tests/unit/plans.test.ts, tests/e2e/print-shop.spec.ts
- Asked: Dec 24 2026, relayed by the Almash hub thread: these are its words, not a quote of the owner
- Owner: no quote. Hub thread: "Free and Pro (CA$15 a month, a settings row). Never start a kit card subscription for a shop whose domain_sub_id still runs. What Pro includes must be things that exist in the code today."
- Rule: Pro is the shop's own web address and nothing else until something else exists. The price is one setting an Admin changes; a running plan keeps the price it was bought at. A shop never pays two plans at once: the database refuses it. With cards off no pay button shows, and an Admin can include Pro.
- Done when: cards are on in production and a shop paid for Pro, was renewed or stopped it, on the live site.

### REQ-040 The phone app follows the shared style rules (platform REQ-117)
- Status: done
- Proof: `almash-native-style` runs in .github/workflows/ci.yml and scripts/check-all.sh with no finding
- Test: node node_modules/@almash/kit/bin/native-style-check.mjs
- Asked: Dec 24 2026, relayed by the Almash hub thread: these are its words, not a quote of the owner
- Owner: no quote. Hub thread: "add almash-native-style to CI and fix its findings."
- Rule: no text under the smallest size, brand colours come from the theme, a colour that is data (a garment, a swatch) is marked with its reason, and every movement stops for Reduce Motion.
- Done when: merged and the check is green in CI.

### REQ-041 Own domains are served by the server's router
- Status: live (no shop has its own domain yet)
- Proof: infra/site.caddy has no `https://` block; src/app/internal/tls-allowed/route.ts answers 503, never "not ours", when the list of stores cannot be read
- Test: tests/unit/r48-port.test.ts, tests/unit/white-label.test.ts, scripts/smoke.mjs
- Asked: Dec 24 2026, relayed by the Almash hub thread: these are its words, not a quote of the owner
- Owner: no quote. Hub thread: "Remove the https:// on-demand block in infra/site.caddy: the server's new router serves customers' own domains now."
- Rule: a site file on the server lists only its own names. Deploy this only after the server's `infra` workflow ran with the router, or a shop's own domain has no door for that time.
- Done when: deployed after the router, and a test domain opens its store.

### REQ-042 Every change also reaches the guides, the academy and the investor deck
- Status: done (standing rule)
- Proof: docs/guides/src, docs/academy/sections, src/content/deck.ts, docs/releases, src/features/whats-new/notes.ts, db/migrations/0113_learn_content.sql
- Test: npm run learn:check (a guide names only labels that are on a screen; the content migration is current)
- Asked: Dec 24 2026 22:03 Toronto
- Owner: "make sure all these changes that you're making are reflecting each business's guide and academy and stuff like that. And investor decks."
- Rule: a release that changes what a person does changes, in the same commit, the guide, an academy lesson in a section that exists, the What's new note and a release note for the deck. The deck shows what is built today; a figure names its source.
- Done when: live, and the pages Guides, Academy, What's new and Investor deck show the changes of Dec 24 and 25.

### REQ-043 Every page shows the whole offer, and the words people search have a page (platform REQ-012)
- Status: done
- Proof: src/features/seo/OfferBand.tsx, src/app/rush-orders/page.tsx, src/app/cost/page.tsx, src/lib/site-seo.ts, src/features/layout/menu.ts; docs/releases/offer-pages-dec25.md
- Test: tests/unit/site-content.test.ts, tests/unit/kit-050.test.ts, tests/e2e/public.spec.ts
- Asked: Dec 24 2026, relayed by the platform's search thread: these are its words, not a quote of the owner
- Owner: no quote. Search thread: every page shows all products and services, and the searched words (rush, swag, corporate gifts, fitted hats, no minimum) have an honest answer.
- Rule: a page promises only what the checkout does. No same-day promise. The days, the percentage and the minimum of a rush order are read from the price tables.
- Done when: live, in the sitemap, and read on a phone.

### REQ-045 A form left unfinished becomes a lead
- Status: done
- Proof: db/migrations/0127_unfinished_forms.sql, db/migrations/0212_follow_ups.sql, src/server/unsent.ts, src/features/forms/UnsentForms.tsx, apps/zillions-native/src/unsent.ts, docs/releases/unfinished-forms-dec25.md
- Test: db/tests/99_unfinished_forms.sql, tests/e2e/unfinished-forms.spec.ts
- Asked: Dec 24 and 25 2026 (platform REQ-113 and REQ-123; the second was said about two other brands)
- Owner: "Brainstorm as many things that would make any of the builds better, and do very thorough testing on every single build, and then implement it." and "And the unfinished form stuff should be exactly like karma cars as well, right? They turn into a lead and they get added into that whole system of what a lead is, how to get contacted, stuff like that."
- Rule: only a complete email or phone, and the name, from a field the person has left. Not in a print shop's store, not with "only what is needed" or Global Privacy Control. One email with the link to finish goes out an hour later, only to a person who agreed to news and offers, and behind the switch of Holiday greetings (0205; until then the builder had it off, the owner had not asked for that). Deleted after 90 days when nobody made contact.
- Done when: live, a form left unfinished on the site and in the app shows in Leads with its To do, and sending it later leaves one lead.

### REQ-044 The phone shows what matters outside the app (platform REQ-120)
- Status: in progress
- Proof: db/migrations/0123_glance.sql, db/migrations/0124_phone_events.sql, db/migrations/0126_glance_sign_out.sql, src/features/mobile/glance-view.ts, src/server/glance.ts, apps/zillions-native/src/glance.ts, apps/zillions-native/src/quick.ts, docs/notifications/map.json. Simulator pictures looked at Dec 26 (run 51909943238): widgets small, medium and large, light, dark and empty, Lock Screen, Dynamic Island closed and open. One cut title ("Your..." beside "New job"), fixed in kit 0.109.2; a black garment on the dark card stands on a light plate since kit 0.109.4. Open: a phone with a store build.
- Test: db/tests/99_glance.sql, db/tests/13_apps_push.sql, tests/unit/glance.test.ts, apps/zillions-native/src/quick.test.ts, `npx almash-notification-map`, .github/workflows/widget-shots.yml
- Asked: Dec 24 2026, relayed by the platform's iPhone features thread: these are its words, not a quote of the owner
- Owner: no quote. Platform thread: every brand app gets the widget, the Lock Screen and Dynamic Island card, the icon menu, and an alert that opens its page for every event of every role.
- Rule: a Lock Screen is public, so it shows fixed phrases with an order number, a count or a day, never a name, an amount or an address. A person whose access ended, and a phone nobody is signed in on, show nothing. Alerts that are not urgent wait for the morning.
- Done when: live, the Simulator pictures were looked at, and a phone with a store build showed the widget and the card.

### REQ-046 Bundle prices that hold, and an extra for 2XL and larger
- Status: done
- Proof: db/migrations/0130_bundle_prices.sql, src/lib/sizes.ts, src/lib/pricing/line.ts, src/server/leads.ts, docs/changes/2026-12-25-0130_bundle_prices.md
- Test: tests/unit/big-sizes.test.ts, tests/e2e/big-sizes.spec.ts, db/tests/99_bundle_prices.sql
- Asked: Dec 25 2026, after four questions of this thread. The figures were picked by the project's coordinator, not by the owner.
- Owner: "I need you to think like a founder and make executive decisions."
- Owner (Dec 25 10:09 UTC, on the first new prices): "Well, the whole point of the bundles is that they're a really good deal, right? You can give more of a discount than 10% as long as you're still profitable, right?"
- Rule: a bundle is a really good deal and still makes a profit. Each card shows the saving against the calculator. Sizes 2XL and larger add $3 a piece on new orders, shown before checkout. A quote or an order already given keeps its price. The old prices are in the change record.
- Done when: live, the bundles page, the home page and a request show the new prices, and a cart with 2XL shows the extra on the site and in the app.

### REQ-047 e-Transfers accepted by hand, and the mailing address
- Status: in progress
- Proof: db/migrations/0131_etransfer_by_hand.sql, src/features/checkout/ETransferPanel.tsx, docs/changes/2026-12-25-0131_etransfer_by_hand.md
- Test: db/tests/99_etransfer_by_hand.sql
- Asked: Dec 25 2026.
- Owner (10:09 UTC, is the pay address registered for e-Transfers): "No, it isn't registered for e-transfers, but it's okay. We can manually accept e-transfers."
- Owner (10:09 UTC): "And yes, all of the Almash builds can use the [mailing] address."
- Rule: the order page says which security question and answer to use. Each transfer to accept is a To do with its order. An order is paid only after a person confirms the money is in the bank. The mailing address is a setting on the server, never in this public repository. It allows no marketing email by itself.
- Done when: live, an unpaid order shows the security answer on the site and in the app, Finance gets the To do, and the emails and invoices carry the address.

### REQ-048 A greeting on every holiday, with a small code and points (platform REQ-132)
- Status: in progress
- Proof: db/migrations/0168_holiday_greetings.sql, db/migrations/0169_text_stop.sql (a text STOP also stops marketing email), src/server/email.ts, src/app/admin/promos/page.tsx, docs/changes/2026-12-26-0168_holiday_greetings.md
- Test: db/tests/99_text_stop.sql, db/tests/99_promos.sql, tests/unit/emails.test.ts, tests/unit/greetings.test.ts
- Asked: Dec 25 2026
- Owner: "Send an email blast on every holiday that says Merry Christmas or Happy New Year, stuff like that, and offers them a small discount, as well as points on their profile." Then: "Implement that across all businesses and for all holidays."
- Rule: only customers who agreed to news and offers, once a person and holiday, never late, never to somebody who owes money or has an open problem report. The code follows the rules of Promos (one paid order a person, never added to another discount) and has a cap. The points never count toward a tier and never keep old points alive. A day of remembrance has the words only. Nothing goes out while the mailing address in Settings is not a full one.
- Done when: live, the first holiday after the release greeted the customers who may be greeted, the code works at checkout, and Admin sees the count under Promos, Holiday greetings.

### REQ-049 Every page is offered to search (platform REQ-112, REQ-134)
- Status: in progress
- Proof: src/lib/seo/sitemap-parts.ts, src/lib/seo/titles.ts, src/lib/seo/routes.ts, docs/changes/2026-12-26-every-page-offered.md
- Test: tests/unit/seo-localized.test.ts, tests/unit/seo-shops.test.ts, scripts/smoke.mjs
- Asked: Dec 26 2026.
- Owner (02:44 UTC, for every business): "Make sure [it] is offering every single page, then use the same rules for the other Almash builds."
- Rule: every page that answers at its own address says index, names itself and is in one sitemap file. Nothing is held back for being thin, small or far away. Another name of a page moves to it for good. Private pages, stores of print shops and tools of a person stay out.
- Done when: live, `/sitemap.xml` names every file and random addresses of every kind of file answer, say index and name themselves.

### REQ-051 The searches that found faults on CarmaCars are repeated here
- Status: in progress
- Proof: db/migrations/0180_nothing_silent.sql, 0181_agents_no_promises.sql, src/server/tick.ts (jobs_watch, chat_hold), src/server/pay-watch.ts, src/server/fulfilment.ts (guarded), src/features/layout/PhoneBar.tsx, src/features/forms/known.ts; docs/changes/2026-12-26-0180_nothing_silent.md. Dec 26, second round: db/migrations/0190_mail_watch_once.sql, 0191_todo_ends.sql, tests/unit/mobile/desk-actions.test.ts. Live as b88ab184; the staff screens were walked on a test copy only.
- Test: db/tests/99_zzzzzzzzzzzz_nothing_silent.sql, db/tests/99_role_agents.sql, tests/unit/nothing-silent.test.ts, tests/e2e/customer.spec.ts
- Asked: Dec 26 2026, relayed by the thread that ports changes
- Owner: "any of the work that we did to Karma Cars that resulted in edits that were effective, don't just do the edits, do the work that you did that helped you find those edits as well."
- Done when: each search was done on this site and app (pages side by side, phone widths 320 to 767, every customer who waits, whole jobs by hand, the error log, jobs that say finished with nothing done), and each fault found is fixed and seen live.

### REQ-053 Buy by category: pick "T-shirt" or "Hoodie", we pick the brand (platform REQ-148)
- Status: in progress
- Asked: Dec 31 2026 17:10 UTC (Toronto 12:10 pm), for every business
- Owner: "we need a feature across all Almash builds ... to have a book or purchase by category. So, for example, for Zillions, it would be t-shirt, and you can just pick the cheapest t-shirt. We'll pick it for you. And like hoodie."
- Rule: every kind of garment has one product called our pick, at the lowest price of the kind. It follows the cheapest garment we sell of that kind. The price shows first and never changes because of what we pick. Any garment of the kind in the chosen colour and sizes fills the order, the cheapest in stock first, one style for the whole line. A kind with nothing to sell says so, and staff get one To do.
- Done when: live on the site and in the app, a kind on the home page opens our pick with its price, it can be designed, ordered and paid like any product, and the blanks are picked from the whole kind.
### REQ-052 A price does what the page says: digitizing is paid once
- Status: done
- Proof: db/migrations/0205_setup_once.sql, src/lib/pricing/setup.ts, src/server/checkout.ts, docs/changes/2027-01-01-setup_once.md. Live Jan 1 2027 (b1808c04, schema 0206): the pages say it; the repeat order itself was tried on the built copy, not with a real order
- Test: db/tests/99_setup_once.sql, tests/unit/setup-once.test.ts, tests/e2e/customer.spec.ts
- Asked: Jan 1 2027, found by the search work and decided as founder (the owner, Dec 25: "think like a founder and make executive decisions").
- Done when: live, a repeat order of a stitched design shows no digitizing in the cart, and every page says the same.

### REQ-053 Emails that follow up, each raised by its moment (platform REQ-150)
- Status: in progress
- Proof: db/migrations/0212_follow_ups.sql, emails/templates.ts, src/server/tick.ts, src/app/staff/leads/[id]/page.tsx, src/app/staff/orders/[id]/page.tsx, src/server/mobile/desks/people.ts, src/server/mobile/desks/ops.ts; docs/changes/0212-follow-ups.md
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzz_follow_ups.sql, tests/unit/emails.test.ts
- Asked: platform REQ-150, this brand's share of the emails about leads and orders.
- Rule: an email counts only when something raises it at the right moment, once. Commercial ones (a form left unfinished, order again) go only to a person who agreed to news and offers, with our full mailing address in Settings and the switch of Holiday greetings on. Nothing goes out about a moment that passed long ago.
- Done when: live, each of the eight emails was raised once by its moment, and Finance has its morning list.

### REQ-054 Money above an order, refunds of a part, emails on the record, charges with a number (platform REQ-150)
- Status: in progress
- Proof: db/migrations/0233_gaps_jan1.sql, emails/templates.ts, src/app/staff/orders/[id]/page.tsx, src/app/staff/print-shops/[id]/page.tsx, src/server/mobile/desks/ops.ts, src/server/mobile/desks/finance.ts; docs/changes/2027-01-02-0233_gaps_jan1.md
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzz_gaps_jan1.sql, tests/unit/gaps-jan1.test.ts, tests/e2e/gaps.spec.ts
- Asked: platform REQ-150, the gaps left for this brand on 2027-01-01.
- Rule: a person accepts each e-Transfer. An order is never marked paid before the money is confirmed, and never with more than it owes. What came in above it is one To do until it went back or was credited. Call first is a hint, never a stop.
- Done when: live, a second e-Transfer on a paid order made one To do that closed when the money went back, and the customer got the email.

### REQ-055 Nobody who waits is left alone (platform REQ-157)
- Status: in progress
- Proof: db/migrations/0235_lead_waves.sql, db/migrations/0236_phone_hidden.sql, db/migrations/0237_nobody_waits.sql, db/migrations/0238_staff_digest.sql, src/app/staff/follow-ups/page.tsx, src/app/staff/inbox/aside/page.tsx, src/server/calls.ts, src/server/mobile/desks/inbox.ts; docs/releases/nobody-waits-jan2.md
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_lead_waves.sql, db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_phone_hidden.sql, db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_nobody_waits.sql, db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_staff_digest.sql, tests/unit/nobody-waits.test.ts, tests/e2e/nobody-waits.spec.ts
- Asked: platform REQ-157, this brand's share of the lines about leads, messages and staff.
- Rule: a follow-up to many people goes out only after a person read it and pressed Send. One person answers a lead. A phone number is shown in full only to who needs it, and each look is written down.
- Done when: live, a new lead was held, taken and answered by one seller, one batch of follow-ups went out after its preview, and the morning summary arrived.

### REQ-056 Agreements, fees, documents, outreach and calls of print shops (platform REQ-001)
- Status: in progress
- Proof: db/migrations/0245_agreements_and_fees.sql, db/migrations/0246_shop_documents.sql, db/migrations/0247_shop_prospects.sql, db/migrations/0248_meetings_and_calendar.sql, src/app/admin/agreements/page.tsx, src/app/shop/documents/page.tsx, src/app/staff/prospects/page.tsx, src/app/staff/meetings/page.tsx, src/app/meet/[token]/page.tsx, src/server/mobile/desks/terms.ts; docs/releases/shop-terms-jan2.md
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_agreements.sql, db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzza_shop_documents.sql, db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzb_prospects.sql, db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzc_meetings.sql, tests/unit/shop-terms.test.ts, tests/unit/mobile/terms-desk.test.ts, tests/e2e/shop-terms.spec.ts
- Asked: platform REQ-001, the port of 2027-01-02 (print shops and agreements).
- Rule: what is signed never changes. A shop is told before a term or a fee counts, and no job stops by itself. Outreach is one person writing to one published business address after reading the email, with one follow-up at most. Two people never get the same time.
- Done when: live, an Admin published a version and a shop signed it, a document was approved, and a lead booked, moved and cancelled a call with the calendar entry following.
