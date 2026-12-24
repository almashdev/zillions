# Zillions: notification registry (generated Dec 5 2026)

Source: this repo's email catalogue plus the kit investor emails. Reference: the CarmaCars alert matrix. Email goes through the notification outbox (Amazon SES).

- Portals: storefront, customer account, partner/print-shop portals, staff, admin, investor, native app
- Push: FCM (src/server/push.ts)
- SMS: text_enqueue through the hub gateway (src/integrations/hub-text)
- In-app: notifications page; no rule table

## Emails

| Code | Goes to | Category | Moment | Wired in code |
| --- | --- | --- | --- | --- |
| `account_sign_in_link` | account | transactional | A customer asks to sign in | yes |
| `account_security_notice` | account | transactional | A sign-in to an existing customer account | yes |
| `applicant_application_received` | applicant | transactional | Someone applies for a Zillions role in the app | yes |
| `customer_account_created` | customer | transactional | First sign-in of a new customer | yes |
| `customer_continue_order` | customer | transactional | A checkout was started and left unpaid for an hour | yes |
| `customer_request_received` | customer | transactional | A quote request, contact message, print shop application or partner application is sent | yes |
| `customer_payment_receipt` | customer | transactional | A payment succeeds | yes |
| `customer_payment_failed` | customer | transactional | A payment fails | yes |
| `customer_order_confirmed` | customer | transactional | An order is paid | yes |
| `customer_order_in_production` | customer | transactional | Staff start production on an order | yes |
| `customer_order_shipped` | customer | transactional | Staff mark an order shipped | yes |
| `customer_chat_reply` | customer | transactional | Staff answer a live chat after the visitor left the page and left an email (once per ten minutes) | yes |
| `customer_message` | customer | transactional | The team writes to a customer about an order or a request | yes |
| `customer_order_delivered` | customer | transactional | Staff mark an order delivered | yes |
| `customer_order_cancelled` | customer | transactional | Staff cancel an order | yes |
| `customer_order_refunded` | customer | transactional | The payment provider records a full refund of an order | yes |
| `customer_game_code` | customer | transactional | A discount game prize is claimed | yes |
| `customer_quote_ready` | customer | transactional | Staff send a quote | yes |
| `customer_quote_reminder` | customer | transactional | A sent quote is close to its last day and has no answer | yes |
| `customer_quote_expired` | customer | transactional | A sent quote passes its last day with no answer | yes |
| `customer_quote_withdrawn` | customer | transactional | Staff withdraw a sent quote | yes |
| `staff_quote_approved` | staff | staff | A customer approves a quote | yes |
| `staff_quote_declined` | staff | staff | A customer declines a quote | yes |
| `staff_quote_request_new` | staff | staff | A new lead from any public form | yes |
| `staff_request_waiting` | staff | staff | A lead has no owner after the set hours | yes |
| `customer_proof_ready` | customer | transactional | Staff send an artwork proof | yes |
| `customer_proof_reminder` | customer | transactional | A sent proof has no answer after the set days | yes |
| `staff_proof_approved` | staff | staff | A customer signs a proof | yes |
| `staff_proof_changes` | staff | staff | A customer asks for changes to a proof | yes |
| `staff_order_paid` | staff | staff | An order is paid | yes |
| `staff_payment_failed` | staff | staff | A payment fails or does not match the order | yes |
| `staff_site_alert` | staff | staff | The site finds a problem with its email queue or jobs | yes |
| `staff_site_recovered` | staff | staff | The problem of a site alert has cleared | yes |
| `staff_job_failed` | staff | staff | A scheduled job fails (once a day per job) | yes |
| `provider_purchase_order` | provider | transactional | A blanks purchase order is sent to a provider | yes |
| `shop_approved` | shop | transactional | Admin approves a print shop application | yes |
| `shop_declined` | shop | transactional | Admin declines a print shop application | yes |
| `shop_activated` | shop | transactional | A print shop becomes active | yes |
| `shop_agreement_signed` | shop | transactional | A print shop signs the partner agreement | yes |
| `shop_job_new` | shop | transactional | A job is routed to a print shop | yes |
| `shop_blanks_shipped` | shop | transactional | A provider ships the blanks of a job | yes |
| `shop_job_ready` | shop | transactional | The customer approves the artwork of a job | yes |
| `shop_job_cancelled` | shop | transactional | The order of a job is cancelled or refunded | yes |
| `shop_job_late` | shop | transactional | A job is past its ship-by date | yes |
| `shop_payout_queued` | shop | transactional | A print shop ships a job | yes |
| `shop_payout_sent` | shop | transactional | A payout to a print shop is sent | yes |
| `customer_order_delayed` | customer | transactional | A job of the order is past its ship-by date | yes |
| `staff_fulfilment_issue` | staff | staff | A job gets a problem (stock, shop, misprint, late, damaged) | yes |
| `shop_store_domain_live` | shop | transactional | A print shop store's own domain is verified by its DNS record | yes |
| `shop_domain_on` | shop | transactional | A print shop store's own domain plan is paid (first payment, or a late payment that went through) | yes |
| `shop_domain_ending` | shop | transactional | A print shop stops its own domain plan | yes |
| `shop_domain_payment_failed` | shop | transactional | The monthly payment of a print shop's own domain plan fails | yes |
| `shop_domain_last_days` | shop | transactional | Two days before the grace of a failed own domain payment ends | yes |
| `shop_domain_ended` | shop | transactional | A print shop store's own domain plan ends (stopped month ran out, or a failed payment past its grace) | yes |
| `staff_shop_agreement_signed` | staff | staff | A print shop signs the partner agreement | yes |
| `shop_job_delivered` | shop | transactional | A print shop job is marked delivered | yes |
| `shop_reprint_new` | shop | transactional | Staff approve a reprint for a customer problem | yes |
| `shop_message` | shop | transactional | The team writes to a print shop about a job or its details | yes |
| `shop_info_requested` | shop | transactional | Admin asks a print shop applicant for more | yes |
| `customer_claim_received` | customer | transactional | A customer reports a problem with an order | yes |
| `customer_claim_reprint` | customer | transactional | Staff approve a reprint for a customer report | yes |
| `customer_claim_reprint_shipped` | customer | transactional | The reprint for a customer report ships | yes |
| `customer_claim_refund` | customer | transactional | Staff approve a refund for a customer report | yes |
| `customer_claim_declined` | customer | transactional | Staff close a customer report without a reprint or refund | yes |
| `staff_claim_new` | staff | staff | A customer reports a problem with an order | yes |
| `shop_statement_ready` | shop | transactional | The monthly statement of a print shop is made | yes |
| `staff_shop_statements_ready` | staff | staff | The monthly print shop statements are made | yes |
| `partner_welcome` | partner | transactional | Finance adds a referral partner or sends a new private link | yes |
| `partner_commission_paid` | partner | transactional | Finance records a payment to a referral partner | yes |
| `staff_company_statement_ready` | staff | staff | The company statement of last month is drafted (the set day of the month) | yes |
| `shop_referral_joined` | shop | transactional | A print shop applies through another shop's referral link | yes |
| `shop_referral_earned` | shop | transactional | A referred print shop ships the set number of jobs | yes |
| `shop_referral_paid` | shop | transactional | Finance records the payment of a print shop referral reward | yes |
| `staff_shop_referral_due` | staff | staff | A print shop referral reward becomes due | yes |
| `partner_channel_key` | partner | transactional | Finance makes a channel API key for a reseller partner | yes |
| `investor_welcome` | investor | transactional | An Admin adds an investor or sends a new private page link | yes |
| `investor_agreement` | investor | transactional | An Admin sends an investment agreement to sign | yes |
| `investor_agreement_signed` | investor | transactional | An investor signs the investment agreement | yes |
| `investor_investment_received` | investor | transactional | Finance records the money of an investment as received | yes |
| `investor_return_paid` | investor | transactional | Finance records a paid Return | yes |
| `investor_year_statement` | investor | transactional | January 2: each investor with an investment in the year before | yes |
| `staff_investment_signed` | staff | staff | An investor signs an investment agreement | yes |
| `staff_investor_returns_due` | staff | staff | Daily: investor Returns due to pay in the next 3 days | yes |
| `staff_commissions_due` | staff | staff | Partner commissions are approved and ready to pay (weekly) | yes |
| `customer_rewards_earned` | customer | transactional | A Zillions order is delivered and earns Rewards points | yes |
| `customer_rewards_tier_up` | customer | transactional | A customer reaches a higher Rewards tier | yes |
| `customer_rewards_code` | customer | transactional | A customer turns points into a code | yes |
| `customer_rewards_birthday` | customer | transactional | Daily: a customer's birthday | yes |
| `customer_rewards_expiring` | customer | transactional | Daily: a customer's points end in 30 days | yes |
| `staff_ledger_statement` | staff | staff | Monthly (the day in Settings, ledger): last month's statement from the books, to each Finance person | yes |
| `account_alerts_stopped` | account | transactional | A person's last phone stopped taking alerts | yes |
| `account_terms_updated` | account | transactional | An Admin publishes new terms for one kind of person | yes |
| `notify_digest` | notify | transactional | Daily or weekly, for a person who chose a digest: the emails held since the last one | yes |
| `customer_rewards_referral` | customer | transactional | A friend a customer invited gets their first order delivered | yes |
| `staff_company_document_due` | staff | staff | Daily: a company document ends in 30, 7 or 0 days | yes |
| `customer_rewards_kit` | customer | transactional | A customer redeems points for a merch kit | yes |
| `shop_data_check` | shop | transactional | Staff remind a print shop of open account details | yes |
| `customer_data_check` | customer | transactional | Staff remind a customer of details to check on an order or their account (data checks, once a day at most) | yes (db/migrations/0085_data_checks.sql) |
| `staff_suspended` | staff | staff | A staff member is suspended (days without the portal, or by an Admin) | yes |
| `staff_restore_requested` | staff | staff | A suspended staff member asks for access back | yes |
| `staff_restored` | staff | staff | An Admin restores a suspended staff member | yes |
| `staff_agreement_signed` | staff | staff | A staff member signs the staff agreement | yes |
| `staff_academy_reminder` | staff | staff | Daily: a staff member with an unfinished academy path (or an unsigned agreement) on a reminder day | yes |
| `staff_social_plan_ready` | staff | staff | Monthly (the plan day in Settings, social): next month's content plan was written | yes |
| `staff_dispute_due` | staff | staff | A card dispute needs an answer in 7, 3 or 1 days | yes |
| `staff_fee_evidence_needed` | staff | staff | A charge to a print shop has no photo evidence | yes |
| `staff_text_line_paused` | staff | staff | The shared text line is out of credits | yes |
| `admin_digest` | admin | staff | From 07:00, when staff emails were held for an Admin since the last summary | yes |
| `investor_sign_in` | investor | account | An investor asks to sign in | yes (kit investor/email.ts) |
| `investor_invite` | investor | account | Staff invite an investor | yes (kit investor/email.ts) |
| `investor_document_updated` | investor | transactional | An investor document is updated | yes (kit investor/email.ts) |

## Gaps against the CarmaCars standard

- Checked Dec 5 (code): the review request is the delivered email's button (emails/templates.ts customer_order_delivered, /review/[token]); balance_overdue does not apply (orders are paid at checkout, and quotes carry no balance); a contact message and a quote request are acknowledged by customer_request_received; the live chat is answered in the chat itself
- Verified: Every brand vendors kit 0.2.1 (cleanguys 0.1.7). Kit 0.3.0 (almash packages/kit, SES for every category, no Resend) is not in any brand. PiggyBank still sends marketing through Resend only (piggybank/src/integrations/mail/index.ts:17). Fix: re-vendor 0.3.0 and apply sql/upgrade-email-ses-only.sql.tmpl per brand.
- Verified: Texts leave through the hub gateway on the shared line in six brands (AdRunners, BuyBack, CleanGuys, Boook, Ajar, Zillions). TokenRocket and PiggyBank have no text queue. The shared Quo/Twilio line itself is REQ-065, not started: it needs the Quo key and a Twilio account from the owner, so texts cannot reach phones yet.
- Verified: No brand has the CarmaCars staff alert rule table (who, tier, topic, enabled) or per-role routing; staff mail goes to a generic staff list.
- Verified: Investor portal emails (sign_in, invite, document_updated, kit investor/email.ts) are sent in every brand but are in no brand catalogue, so no registry lists them.
- Done Dec 20: CI runs almash-check-notification-registry (REQ-030, kit 0.42.0): an email in the catalogue with no row here fails the build.
