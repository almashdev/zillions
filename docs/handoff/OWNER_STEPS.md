# Zillions: steps only the owner can do

One line each, the exact button. Nothing below blocks the build; each one switches a finished feature on.

## Before any data moves (security)

1. Shopify admin > Settings > Apps and sales channels > Develop apps > (the app) > API credentials > **Rotate** the Admin API access token. The old one was written in a document of the previous repository and is still in that repository's history.
2. If the old `zillions` repository on GitHub is public: Settings > **Change visibility** > Private. The file with that token and personal details is in its history (and in the first commit of this repository: the history is cleaned before the first push to GitHub).

## Accounts (one click each once the server is up)

3. Stripe (Zillions account) > Developers > API keys > **Reveal live key**, and Developers > Webhooks > **Add endpoint** `https://zillions.ink/api/webhooks/stripe` with events `checkout.session.completed`, `checkout.session.async_payment_failed`, `payment_intent.payment_failed`, `charge.refunded`.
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
