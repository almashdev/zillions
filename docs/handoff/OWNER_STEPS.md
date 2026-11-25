# Zillions: steps only the owner can do

> **Owner rule 2026-11-24: cards run on Helcim only; nothing runs on Stripe.** Skip every Stripe step below. Instead: in the Helcim account, make an API token (General permissions) and copy the webhook verifier token; put `PAYMENTS_PROVIDER=helcim`, `HELCIM_API_TOKEN`, `HELCIM_VERIFIER_TOKEN` (and `HELCIM_TERMINAL_ID` if there are several) in the server env file and point Helcim's webhook at `/api/webhooks/helcim`. Until then cards are off and every pay page shows the Interac e-Transfer steps. Payouts are sent by e-Transfer from Admin To dos (no payout accounts).


One line each, the exact button. Nothing below blocks the build; each one switches a finished feature on.

## Before any data moves (security)

1. Shopify admin > Settings > Apps and sales channels > Develop apps > (the app) > API credentials > **Rotate** the Admin API access token. The old one was written in a document of the previous repository and is still in that repository's history.
2. If the old `zillions` repository on GitHub is public: Settings > **Change visibility** > Private. The file with that token and personal details is in its history (and in the first commit of this repository: the history is cleaned before the first push to GitHub).

## Accounts (one click each once the server is up)

3. Stripe (Zillions account) > Developers > API keys > **Reveal live key**, and Developers > Webhooks > **Add endpoint** `https://zillions.ink/api/webhooks/stripe` with events `checkout.session.completed`, `checkout.session.async_payment_failed`, `payment_intent.payment_failed`, `charge.refunded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` (the last three: print shops' own domain plans).
4. Amazon SES > Verified identities > **Create identity** `zillions.ink`, then **Request production access**. Add the DNS records it shows in Cloudflare.
5. Cloudflare > Turnstile > **Add site** `zillions.ink` (Managed). Copy the site key and secret.
6. Cloudflare > DNS > zillions.ink: point `@`, `www` and `*` at the Almash server (proxied).
7. Google Search Console > **Add property** `zillions.ink` > verify by DNS, then Sitemaps > **Submit** `https://zillions.ink/sitemap.xml`.
8. Almash hub > Businesses > Zillions > **Create keys** (hub to Zillions, Zillions to hub) and add your staff with a Zillions role (admin, sales, support, production, finance).
9. GitHub > new `almashdev/zillions` repository > Settings > Environments > **New environment** `production` with `DEPLOY_SSH_KEY`, and variables `DEPLOY_HOST`, `PUBLIC_HOST`.

## Decisions to confirm (defaults are live and are settings)

10. Location wording: the home page says Waterloo, the footer and page titles say Toronto. Tell us which is right.
11. Sales tax: the site charges GST or HST by ship-to province. Provincial sales tax (BC, SK, MB, QC) is off until you confirm Zillions is registered there (Admin > Settings is not enough for this one; it is a row in the tax table).
12. Home page figures "Since 2017", "seven years", "hundreds of thousands of pieces": confirm or tell us the right ones. The "900+ products" line was removed because the catalogue holds 14 products today.
13. Carrier rates: send the carrier and transit days by province (or a rate card). City pages stay out of search results until real delivery times exist.
14. Prices: the old price tests (written from the price list in the removed project file) expected half of what the live site charges. The site keeps charging the live prices. Check the 5 samples in `docs/releases/r1.md` ("Prices to confirm") and tell us if the live prices are right. Either way it is one setting (Admin > Settings > pricing).

## Added with the rest of R1

15. Cloudflare > zillions.ink > Rules > Cache Rules > **Create rule** "Public pages" as written in `infra/edge-cache.md` (one rule; it lets the edge keep public pages and serve the last good copy if the server is down).
16. Google Cloud console > APIs and Services > Credentials > **Create OAuth client** (Web application), redirect address `https://zillions.ink/admin/seo/callback`, and enable the Search Console API. Then in the site: Admin > Search > **Connect Google Search Console**.
17. Shopify import: after step 1 (new token), Shopify admin > Products > **Export** is not needed; we read the store once with the new token. Tell us when the token is rotated and we run the import (a dry run first, you see the counts).
18. Break-glass admin: nothing to click. On the first deploy we set it up and hand you the password and the authenticator line (see `docs/guides/admin-break-glass.md`).

## Added with R2b (apps)

19. App Store Connect: **New App** "Zillions", bundle id `ink.zillions.app`; Play Console: **Create app** "Zillions: custom merch", package `ink.zillions.app`. Then add the keys as GitHub secrets: the list is in `docs/apps/publish.md` sections 1, 2 and 4 (laptop needed).
20. Firebase: create the project Zillions, add both apps, upload the APNs key, and put the service account JSON in the server env file as `FCM_SERVICE_ACCOUNT` (`docs/apps/publish.md` section 3). Until then phone alerts wait in their queue.
21. Server env file: `APP_APPLE_TEAM_ID` (Apple Team ID) and `APP_ANDROID_CERT_SHA256` (Play signing fingerprints) turn on links that open the app.
22. Urgent texts to customers: nothing to click. On by default (Admin > Settings > notify); they leave through the hub once the shared line is connected there.

## Added with R4 part 1 (fulfilment and print shop stores)

23. Cloudflare > DNS > zillions.ink > **Add record**: `A`, name `stores`, the Almash server address, Proxy status **DNS only** (grey cloud). Print shops point their own domains here; the certificate is issued by the server once the domain is verified.
24. Stripe (Zillions account) > Connect > **Get started** > Express, platform in Canada. Until then shop payouts wait in their queue (Finance sees them on Payouts).
25. Send us each blanks provider's purchase order email and catalogue file (CSV: style, color, size, cost, stock). We enter them on Blanks; nothing to click.

## Added with R4 part 5 (own domain plan)

26. Nothing to click for the plan itself: it uses the Zillions Stripe account (step 3, with the three subscription events added). Confirm the price, CA$15 a month, and the 7 days of grace (Admin > Settings > white label), or tell us other numbers.

## Added with R4 part 6 (company statement)

27. Confirm the cancellation refund shares (all before production, half during production, nothing once shipped) in Admin > Settings > refunds, or tell us other numbers.

## Added with R4 part 7 (invoices and shop referrals)

28. Add the Zillions GST/HST number in Admin > Settings > invoice so it prints on invoices, and confirm e-Transfers go to hello@zillions.ink.
29. Confirm the print shop referral reward (CA$100 once the new shop ships 3 jobs) in Admin > Settings > shop_referral, or tell us other numbers.

## Added with the R48 port and the native app (apps track)

30. D-U-N-S: apply for Almash Corp at dnb.com/duns (free, about 30 days). Apple and Google both ask for it for an organisation account.
31. Apple Developer Program > **Enroll** as Almash Corp (separate from any other company's account, USD 99 a year, you pay). Then App Store Connect > Users > **Invite** the build key; Claude does the rest.
32. Google Play Console > **Create developer account** as an organisation (USD 25 once, you pay), verify the identity it asks for.
33. Firebase console > **Add project** `Zillions`, then Project settings > Add the iOS app `ink.zillions.app` and the Android app `ink.zillions.app`, and download `GoogleService-Info.plist` and `google-services.json` into `apps/zillions-native` (never committed). Project settings > Service accounts > **Generate new private key** and paste it as `FCM_SERVICE_ACCOUNT` on the server.
34. Expo (expo.dev) > **Sign up** an Almash Corp account and **Create access token**; Claude runs the store builds with it.
35. Apple Developer > Certificates, Identifiers & Profiles > Keys > **Create** an APNs key, upload it in Firebase > Cloud Messaging.
36. Apple Business Connect > **Add business** Zillions with the logo, so the mail shows the brand. Claude supplies the text. The BIMI logo and its DNS record are already made in the repository.
37. In Admin, Settings: paste the two WhatsApp group invite links for staff Work chats, and confirm the staff agreement text (a lawyer's read is advised before real signatures).
38. Defaults to confirm or change (Admin, Settings): staff access paused after 5 days away; academy reminders on days 2, 5, 9; social plan on the 20th (Instagram 3, TikTok 2, Facebook 2, LinkedIn 1 a week); birthday credit $25 for 30 days; merch kits 500, 2,500 and 6,000 points.
