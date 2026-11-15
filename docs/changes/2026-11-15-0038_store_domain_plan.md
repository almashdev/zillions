# 0038: a print shop store's own domain as a paid monthly add-on

Migration `db/migrations/0038_store_domain_plan.sql`, DB test `db/tests/18_store_domain_plan.sql` (38 assertions), test 15 changed (a verified domain now waits for its plan). Owner rule 2026-11-15: every store keeps its free `<name>.zillions.ink` address; a domain of the shop's own is a paid monthly add-on. Same structure as the reference platform's partner domain add-on, adapted to Zillions stores (0032).

| Part | What changed |
| --- | --- |
| State | `zil.tenants`: `domain_sub_status` (active, canceling, past_due, ended, included), `domain_sub_id`, `domain_customer_id`, `domain_period_end`, `domain_grace_until`, `domain_warned_at`. The old site's hand-set own domains start as included |
| Served | `app.store_domain_live`: proven by DNS and paid (or included), store switched on. `app.tenant_map` (the host map Caddy's on-demand TLS asks through `/internal/tls-allowed`) and `app.tenant_brand` (the store origin in emails and links) use it, so an unpaid domain gets no certificate and no traffic |
| Settings | `white_label.domain_price_cents` 1500 and `white_label.domain_grace_days` 7 (your default, confirm) |
| Plan | `app.store_domain_context` (owner only; DNS first, one plan at a time), `app.store_domain_customer_set`, `app.store_domain_event` (provider events, idempotent, a late event about an ended plan changes nothing, a second subscription is ignored), `app.store_domains_plan_tick` (last-days reminder two days before the grace ends; the end of a plan past its grace or its paid month; failed plans listed for cancel at the provider) |
| Provider | `src/integrations/subscriptions` (Stripe Checkout in subscription mode, read, cancel; in-memory fake paid at once). Webhook: `customer.subscription.*` with metadata purpose `store_domain` go to `store_domain_event` |
| Notices | `shop_domain_on`, `shop_domain_ending`, `shop_domain_payment_failed`, `shop_domain_last_days` (urgent: also a text through the hub line, no business name), `shop_domain_ended`: email in the Zillions brand and the shop's Updates. `shop_store_domain_live` now says the plan switches the domain on |
| Portals | Your store: plan state, price, Switch on my domain (hosted card page), Stop my own domain. Staff Stores: served or not and the plan; Admin Include own domain free and Stop including the domain (`store_set include_domain`) |
| Terms | Partner agreement version 2 adds the store terms (free address, monthly add-on, grace); version 1 signatures stand. Public print shop pages say the own domain is a monthly add-on |
