# Zillions channel API for resellers

Read only. It gives a reseller partner the Zillions catalogue with from-prices, and a link for every product that goes through the partner's own link, so an order placed from it credits the partner (the same rules as the partner link: the click is remembered for the days in the `partners` setting, and the share is paid by Finance).

## Keys

Finance or Admin makes a key on the partner's page in the staff portal (**Make a key**). The key starts with `zch_`, is shown once on that screen, and only its hash is kept. A partner has at most 5 active keys. **Revoke** ends a key at once. The partner gets an email when a key is made (never the key itself).

## Calls

Send the key as a bearer token. At most 120 reads a minute per caller.

```
GET https://zillions.ink/api/channel/v1/products
Authorization: Bearer zch_...
```

Answer: `{ "ok": true, "partner": "<code>", "count": 42, "products": [ ... ] }`. Each product: `slug`, `name`, `type`, `brand`, `description`, `image` (or null), `colors`, `methods` (screen_print, embroidery, dtf, dtg), `from_price_cents`, `currency` (CAD), `url` (the partner link that opens the product).

```
GET https://zillions.ink/api/channel/v1/products/<slug>
```

Answer: `{ "ok": true, "product": { ... } }`, or 404 when no active product has that slug.

Errors: 401 with no key, a malformed key, a revoked key or a partner that is not active; 429 when over the limit (wait the seconds in `Retry-After`).

## Without a key

- Product feed (JSON, cached 5 minutes, readable from any site): `https://zillions.ink/partner-feed/<code>`.
- Widget for the partner's own site (no scripts, opens Zillions in a new tab):

```
<iframe src="https://zillions.ink/partner-widget/<code>" title="Custom merch by Zillions" width="100%" height="520" style="border:0" loading="lazy"></iframe>
```

Both answer 404 while the partner is not active or Finance has turned its feed off.
