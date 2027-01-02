# Edge cache and last-good copies

Public pages carry `CDN-Cache-Control: public, max-age=300, stale-while-revalidate=86400, stale-if-error=604800`
(60 seconds for pages that show prices). The rule is `src/lib/edge-cache.ts`; the proxy sets the header only for GET
requests to public pages from visitors with no session cookie. Browsers ignore this header, so a person always gets a
fresh page from the edge and never a kept copy of a private one.

Cloudflare (free plan, DNS and proxy only) needs one cache rule for the zone, because it does not keep HTML by default:

1. Rules > Cache Rules > Create rule, name "Public pages".
2. When: hostname equals `zillions.ink` (or ends with `.zillions.ink` for storefronts) AND the Cookie header does not
   contain `zil_session` AND does not contain `_staff` AND the path does not start with `/api`, `/internal`, `/sso`,
   `/staff`, `/admin`, `/account`, `/cart`, `/checkout`, `/order`, `/invoice`, `/gift-cards`, `/meet`, `/calendar`, `/files`.
3. Then: Eligible for cache; Edge TTL: use the cache-control header if present, bypass if not; serve stale content
   while revalidating: on.

What it gives: a page is served from the edge for up to 5 minutes, refreshed in the background for a day, and kept as
the last good copy for 7 days when the server answers with an error or not at all. Forms, the cart, checkout, accounts
and the portals always reach the server.

After a deploy that changes public pages, the deploy job purges the zone cache (one API call with the zone token), so
visitors do not wait for the 5 minutes.
