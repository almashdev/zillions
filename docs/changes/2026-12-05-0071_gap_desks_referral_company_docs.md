# 0071 Invoices desk, friend referral, company documents (REQ-068 rows 26 to 28)

- Invoices desk `/staff/invoices` (Admin, Finance, Sales, Support): every invoice, owing first filter, search, PDF per row. Door read `staff_read:invoices`.
- Friend referral: each customer has a code `ZF` + 8 characters (`zil.customer_referral_codes`). A friend types it as the discount code; `app.promo_check` gives the set amount off a first order (setting `referral`: friend_cents 1000, min_subtotal_cents 5000, points 500) and refuses the owner, a returning customer and a small order. `app.promo_use` records the referral once per order; delivery pays the referrer Rewards points and sends `customer_rewards_referral`. Shown on `/account/rewards`.
- Company documents `/admin/company-documents` (Admin): versioned PDF or image files in private storage, optional end date, daily job `company_documents_job` (tick 07:05) emails `staff_company_document_due` and alerts every Admin at 30, 7 and 0 days. Download goes through an Admin only route.
- Tests: `db/tests/40_gap_desks.sql`; catalogue list in `db/tests/26_r48_port.sql`.
