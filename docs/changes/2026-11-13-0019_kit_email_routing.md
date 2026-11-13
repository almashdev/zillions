# 0019_kit_email_routing: Kit 0.1.2, email routed by category

Release: R2. Migration: `db/migrations/0019_kit_email_routing.sql` (from the kit's `upgrade-email-routing.sql.tmpl`).

Transactional and staff mail goes through Amazon SES; marketing goes through Resend only and waits when there is no Resend key (it never moves to SES). The outbox takes the kit's categories, refuses a marketing row with no unsubscribe link, and marks queued mail to a bounced or complained address as suppressed. `app.email_suppress` is now the kit's (it also clears queued mail and returns how many). Every Zillions template already declares its category.

Kit vendored at 0.1.2 (`packages/kit/VENDORED_FROM`). Not used yet from 0.1.2: payments beyond Checkout, e-sign and signed storage links (they arrive with refunds and artwork sign-off in R2).

Tests: the kit's own tests; db/tests (outbox and suppression assertions keep passing).
