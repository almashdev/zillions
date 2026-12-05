# Parity gaps: Zillions vs CarmaCars (REQ-068, Dec 5 2026)

Owner words: "Make sure every Almash build is just as nice if not nicer than the CarmaCars build in terms of features and processes and flows and interactive aspects and layout and pages and search-ability" and "There's a lot of gaps, not just that. Fill them".

Method: every CarmaCars route and flow named in the Almash parity matrix, checked against this repo's `src/app` and `db/migrations` (file-level, Dec 5). Status: done (this PR), exists (already here), waits-kit (built once in the kit by the parity-kit thread, wired here when its tag lands), n/a (reason), open (to build next in this thread). A 375px and 1440px visual pass of each new page is still to do (see the end).

| # | CarmaCars behaviour | Zillions today | Fix | Status |
|---|---|---|---|---|
| 1 | Alerts desk: every alert, read and unread, mark all read | Alerts only on Today, unread, 50 | `/staff/alerts` (0066 `alerts_desk`, `alert_read_all`), nav link, live update | done |
| 2 | Reports desk | none | `/staff/reports` (0066 `reports_desk`): paid orders by week, orders by status, leads by source; money only for Finance and Admin | done |
| 3 | Review page for a finished rental | "Reply to this email" in the delivered email | `/review/[token]` (order token), `zil.order_reviews`, staff alert (urgent for 1 or 2 stars) to Admin, Sales, Support, `/staff/reviews` to publish or hide, delivered email button | done |
| 4 | Public reviews page | none | `/reviews` lists published reviews, in sitemap. No star markup in structured data on purpose (self-serving rating of a business on its own site) | done |
| 5 | How it works page | none | `/how-it-works`, in sitemap and guides index | done |
| 6 | Guides index | `/cost`, `/shipping`, `/services` only reachable from nav | `/guides` hub linking every guide and method page | done |
| 7 | Cancellation policy page | wording inside terms and FAQ | `/cancellations` | done |
| 8 | Link expired page | 404 | `/link-expired` (noindex, robots closed) | done |
| 9 | Account profile | none | `/account/profile` (0066 `customer_profile`, `customer_profile_set`), account links row | done |
| 10 | Account guide | guide only for print shops and staff | `/account/guide` from `docs/guides/content/customer.json` | done |
| 11 | Audit log | `/admin/audit` | | exists |
| 12 | Bug reports desk | `/staff/bug-reports` | | exists |
| 13 | Lead intent score desk | score per visitor on `/staff/visitors` (0010), leads carry source | Desk is the visitors page | exists |
| 14 | Notifications page in account | `/account/notifications`, `/account/updates` | | exists |
| 15 | Rewards in account | `/account/rewards` | | exists |
| 16 | Unanswered / not-opened alerts desk | leads unassigned alert only | common desk page from the kit | waits-kit |
| 17 | Live (now) desk | `/staff/visitors` is the list | kit live page | waits-kit |
| 18 | Messages inbox | work chats only | kit messages page | waits-kit |
| 19 | Tasks / To do desk | `app.todo` rows exist and reach the hub, no page | kit tasks page | waits-kit |
| 20 | On-site search, desk-wide search | none | kit 0.4.1 vendored (also moves all email to SES, migration 0067); public search in the header (`/api/search/index`), staff search for the role's desks (`/api/search/staff`) | done (own-records search stays open) |
| 21 | Live chat with AI and hand-back | none | migration 0068, `src/features/chat/brand.ts` (estimate tool on the live pricing, facts, lead hook), `/api/chat`, `/api/staff/chat`, widget on the public site, `/staff/chat` inbox, hand-over alert to Admin, Sales and Support, 5 minute auto close. Needs `LLM_URL` on the server (without it every chat goes to a person) | done |
| 22 | Visitor map and pulse | list only | kit module | waits-kit |
| 23 | Portal sounds, What's new | none | kit modules | waits-kit |
| 24 | Gift cards and wallet stamp card | none | kit pieces, then pages `/gift-cards`, `/account/gift-cards` | waits-kit |
| 25 | Lighthouse and axe CI template | Lighthouse 1, axe in e2e | kit CI template | waits-kit |
| 26 | Customer referral (invite a friend) | print shop referrals and club partners only | friend code `ZF…` at checkout (setting `referral`), referrer earns Rewards points on delivery, shown on `/account/rewards` (0069) | done |
| 27 | Invoices desk | order invoice per order only | `/staff/invoices`: owing, paid, search, PDF per row (0069 `invoices_desk`) | done |
| 28 | Company documents desk | none | `/admin/company-documents`: versions, end date, 30/7/0 day alerts and email (0069). E-signing of company papers is not built: Zillions has no shareholder papers to sign in Admin, the investor portal signs agreements | done |
| 29 | Unsubscribe page | `/unsubscribe` | | exists |
| 30 | Two-step page | staff two-step is done in the hub | | n/a: sign-in and two-step live in the Almash hub |
| 31 | Hiring desk | `/careers` syncs from the hub | | n/a: hiring is central in the hub |
| 32 | Town hall deck | `/admin/deck` | | exists |
| 33 | Deposit reviews | | | n/a: no deposits in print orders |
| 34 | Staff timesheets, schedules, payroll | | | n/a: staff pay is handled in the hub |
| 35 | Check-ins and incidents | production QC and claims (`/staff/claims`) | | exists |

## Not yet done
- Visual check of every new page at 375px and 1440px, and the axe run in e2e.
- The kit rows when their tags land.
