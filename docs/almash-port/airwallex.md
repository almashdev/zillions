# Airwallex in Zillions (REQ-064)

Cards run on Airwallex (one joint Almash account), through kit 0.4.9. Stripe and Helcim are not card options here.

## Where it is
- `src/server/airwallex.ts`: the adapter (descriptor `ZILLIONS`, customer prefix `ZL`), the order's one payment, settle, refund and dispute events.
- `POST /api/payments/airwallex/confirm`: reads the payment again from Airwallex; rate limited; cross-site posts are refused by `src/proxy.ts`.
- `POST /api/webhooks/airwallex`: signature checked on the raw body (fails closed, 503 without the secret); payments settle through `app.stripe_event_apply` once per event id; a refund event sets the order's refunded total once per refund; a dispute event is kept for the Disputes desk (`app.dispute_event`).
- `src/features/checkout/AirwallexCard.tsx`: the card box on the order page (card, Apple Pay, Google Pay in Airwallex's frames).
- `src/proxy.ts`: the CSP allows `https://*.airwallex.com` and `https://pay.google.com` on `/order/` pages only.

## Owner steps (the owner)
1. Airwallex dashboard: a scoped API key (payments read and write, refunds, disputes read) with the server IP allowed.
2. GitHub secrets for this repo: `AIRWALLEX_CLIENT_ID`, `AIRWALLEX_API_KEY`, `AIRWALLEX_WEBHOOK_SECRET`. `AIRWALLEX_ENV=demo` uses the sandbox.
3. Webhook URL: `https://zillions.ink/api/webhooks/airwallex`, events `payment_intent.*`, `refund.*`, `payment_dispute.*`.
4. Apple Pay domain file after the first deploy.
Until the keys exist cards are off and the order page shows the Interac e-Transfer steps.
