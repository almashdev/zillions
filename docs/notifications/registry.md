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
| `account_email_confirm` | account | transactional | A customer asks to change the sign-in email of the account | yes |
| `account_email_changed` | account | transactional | A customer confirmed a new sign-in email. It goes to the old address | yes |
| `account_merge_confirm` | account | transactional | Support or an Admin ask to join two accounts of one person. It goes to the address of the account that closes | yes |
| `account_merged` | account | transactional | Support or an Admin join two accounts of one person. It goes to both addresses | yes |
| `account_security_notice` | account | transactional | A sign-in to an existing customer account | yes |
| `applicant_application_received` | applicant | transactional | Someone applies for a Zillions role in the app | yes |
| `customer_account_created` | customer | transactional | First sign-in of a new customer | yes |
| `customer_continue_order` | customer | transactional | A checkout was started and left unpaid for an hour | yes |
| `customer_etransfer_steps` | customer | transactional | An order is placed while cards are off: how to pay by Interac e-Transfer | yes |
| `customer_etransfer_reminder` | customer | transactional | An e-Transfer order is still unpaid after the set days and the customer has not said it was sent | yes |
| `customer_cart_approved` | customer | transactional | The person a cart was shared with approves it | yes |
| `customer_cart_changes` | customer | transactional | The person a cart was shared with asks for a change | yes |
| `customer_message_received` | customer | transactional | A new email arrives at our address, or a visitor leaves an email address in the chat (once a day for an address) | yes |
| `customer_finish_request` | customer | marketing | An hour after a form was left unfinished, once, to a person who agreed to news and offers | yes |
| `customer_request_declined` | customer | transactional | Staff press Decline on a request | yes |
| `customer_request_needs_info` | customer | transactional | Staff press Ask for details on a request | yes |
| `customer_invoice` | customer | transactional | Finance presses Send on an invoice without an order | yes |
| `customer_invoice_reminder` | customer | transactional | Before the due day of an open invoice and on the set days after it, or Finance presses Send a reminder now | yes |
| `customer_invoice_payment` | customer | transactional | Finance records a payment on an invoice without an order | yes |
| `customer_invoice_changed` | customer | transactional | An invoice without an order is made void or credited, money goes back on it, or a payment is taken off | yes |
| `customer_payment_due` | customer | transactional | On the set days (5, 10, 20 and 30 to start with) while money is owed; an order never paid gets the first one only | yes |
| `customer_order_again` | customer | marketing | The set number of days after a delivery (60 to start with), once, to a person who agreed to news and offers | yes |
| `staff_owed_digest` | staff | staff | Every morning while money is owed on orders for more than two days | yes |
| `shop_job_week` | shop | transactional | Monday morning, to a print shop with open jobs or jobs shipped in the last week | yes |
| `customer_request_received` | customer | transactional | A quote request, contact message, print shop application or partner application is sent | yes |
| `customer_payment_receipt` | customer | transactional | A payment succeeds | yes |
| `customer_etransfer_declined` | customer | transactional | Finance press The e-Transfer did not work on an order | yes |
| `customer_payment_extra` | customer | transactional | Money arrived that the order did not owe: paid twice, too much, or on a cancelled order | yes |
| `customer_payment_refunded` | customer | transactional | A part of a payment, or money paid above the order, went back to the customer | yes |
| `customer_payment_corrected` | customer | transactional | Finance put an e-Transfer on an order right: taken back, moved, another amount, or money above the order that never arrived | yes |
| `customer_order_price_changed` | customer | transactional | Staff change the price of an order (or its quote) after the customer approved or paid it, with Tell the customer by email on | yes |
| `customer_order_change_asked` | customer | transactional | Sales, Support or an Admin suggest a change to a confirmed order | yes |
| `customer_order_change_reminder` | customer | transactional | A change we suggested waits for the customer for a day (Settings, order, change_remind_days). Once | yes |
| `customer_order_change_result` | customer | transactional | A change to a confirmed order is accepted at the same price, declined, taken back, or ends without an answer | yes |
| `customer_payment_failed` | customer | transactional | A payment fails | yes |
| `customer_order_confirmed` | customer | transactional | An order is paid | yes |
| `customer_order_in_production` | customer | transactional | Staff start production on an order | yes |
| `customer_order_shipped` | customer | transactional | Staff mark an order shipped | yes |
| `customer_chat_waiting` | customer | transactional | A live chat waited two hours for a person and the visitor left the page and an email (once per question, 8:00 to 21:00) | yes |
| `customer_chat_reply` | customer | transactional | Staff answer a live chat after the visitor left the page and left an email (once per ten minutes) | yes |
| `customer_message` | customer | transactional | The team writes to a customer about an order or a request | yes |
| `customer_order_delivered` | customer | transactional | Staff mark an order delivered | yes |
| `customer_order_cancelled` | customer | transactional | Staff cancel an order | yes |
| `customer_order_refunded` | customer | transactional | The payment provider records a full refund of an order | yes |
| `customer_game_code` | customer | transactional | A discount game prize is claimed | yes |
| `customer_gift_card_pay` | customer | transactional | A person asks for a gift card: how to pay it | yes |
| `customer_gift_card_paid` | customer | transactional | Finance record the money of a gift card | yes |
| `customer_gift_card` | customer | transactional | A paid gift card on its day, or again with a new code | yes |
| `customer_new_products` | customer | marketing | An Admin presses Send on the New products page, to customers who agreed to news and offers | yes |
| `holiday_greeting` | customer, print shop | marketing | The day of a holiday, to customers who agreed to news and offers, and to the print shops that work with us (the words only) | yes |
| `customer_quote_ready` | customer | transactional | Staff send a quote | yes |
| `customer_quote_changed` | customer | transactional | Staff change a quote the customer already has, with Tell the customer by email on | yes |
| `customer_quote_reminder` | customer | transactional | A sent quote is close to its last day and has no answer | yes |
| `customer_quote_expired` | customer | transactional | A sent quote passes its last day with no answer | yes |
| `customer_follow_up` | customer | transactional | Staff press Send on the Follow-ups page, after they read it: at most one in seven days | yes |
| `customer_quote_withdrawn` | customer | transactional | Staff withdraw a sent quote | yes |
| `staff_quote_approved` | staff | staff | A customer approves a quote | yes |
| `staff_quote_declined` | staff | staff | A customer declines a quote | yes |
| `staff_quote_request_new` | staff | staff | A new lead from any public form | yes |
| `staff_request_waiting` | staff | staff | A lead has no owner after the set hours | yes |
| `customer_proof_ready` | customer | transactional | Staff send an artwork proof | yes |
| `customer_proof_reminder` | customer | transactional | A sent proof has no answer after the set days | yes |
| `customer_proof_due` | customer | transactional | A proof is not approved near the day printing must start, and on that day | yes |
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
| `shop_job_changed` | shop | transactional | An accepted change to an order changes the pieces, the address or the day of a job | yes |
| `shop_job_cancelled` | shop | transactional | The order of a job is cancelled or refunded | yes |
| `shop_job_late` | shop | transactional | A job is past its ship-by date | yes |
| `shop_payout_queued` | shop | transactional | A print shop ships a job | yes |
| `shop_payout_sent` | shop | transactional | A payout to a print shop is sent | yes |
| `customer_order_delayed` | customer | transactional | A job of the order is past its ship-by date | yes |
| `staff_fulfilment_issue` | staff | staff | A job gets a problem (stock, shop, misprint, late, damaged) | yes |
| `shop_store_domain_live` | shop | transactional | A print shop store's own domain is verified by its DNS record | yes |
| `shop_domain_on` | shop | transactional | A print shop store's Pro plan is paid (first payment, or a late payment that went through) | yes |
| `shop_domain_renewed` | shop | transactional | A month of a print shop's Pro plan is paid, or the shop keeps a plan it had stopped | yes |
| `shop_domain_included` | shop | transactional | An Admin includes the Pro plan for a print shop at no charge | yes |
| `shop_domain_ending` | shop | transactional | A print shop stops its Pro plan | yes |
| `shop_domain_payment_failed` | shop | transactional | The monthly payment of a print shop's Pro plan fails | yes |
| `shop_domain_last_days` | shop | transactional | Two days before the grace of a failed own domain payment ends | yes |
| `shop_domain_ended` | shop | transactional | A print shop store's Pro plan ends (stopped month ran out, or a failed payment past its grace) | yes |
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
| `shop_step_reminder` | shop | transactional | A step of joining waits for the print shop: after 2, 5 and 10 days, or when staff press Email a reminder | yes |
| `document_to_sign` | signer | transactional | Staff send a document to be signed: each signer gets a private link | yes |
| `document_reminder` | signer | transactional | By itself 2, 5 and 10 days after the first email to a person who has not signed yet, or when staff press Send a reminder, once a day at most | yes |
| `document_signed` | signer | transactional | Everyone has signed and the signed PDF is ready | yes |
| `document_withdrawn` | signer | transactional | Staff withdraw a document that somebody had signed: sent to the people who signed | yes |
| `staff_document_signed` | staff | staff | Everyone has signed and the signed PDF is ready: sent to the staff member who made it | yes |
| `staff_claim_new` | staff | staff | A customer reports a problem with an order | yes |
| `shop_charge_added` | shop | transactional | A charge to a print shop is made, once its evidence is there | yes |
| `shop_charge_paid` | shop | transactional | A charge to a print shop is paid, from a payout or by its own e-Transfer | yes |
| `shop_charge_late` | shop | transactional | A charge to a print shop is still open after a month | yes |
| `shop_charge_void` | shop | transactional | Finance voids a charge to a print shop | yes |
| `shop_agreement_new` | shop | transactional | The partner agreement has a new version: an active shop is asked to sign again, with up to three reminders | yes |
| `shop_fee_change` | shop | transactional | An Admin plans a new fee or payout wait, calls one off, or a lower one starts at once | yes |
| `shop_document_asked` | shop | transactional | Staff ask a print shop for a document, such as proof of insurance | yes |
| `shop_document_approved` | shop | transactional | Staff approve a document of a print shop | yes |
| `shop_document_returned` | shop | transactional | Staff send a document back to a print shop with a reason | yes |
| `shop_document_ending` | shop | transactional | A document of a print shop ends in 30 or 7 days, or has ended | yes |
| `shop_recruit` | print shop we write to | marketing | A person in Sales sends one email, or one follow-up, to one print shop they chose, after the preview | yes |
| `meeting_invite` | lead or print shop | transactional | A person on our team sends a link to pick a time for a call | yes |
| `meeting_confirmed` | lead or print shop | transactional | Someone picks a time for a call, or moves it | yes |
| `meeting_reminder` | lead or print shop | transactional | The day before a booked call, unless it was booked less than 12 hours ago | yes |
| `meeting_cancelled` | lead or print shop | transactional | A booked call is cancelled, by the visitor or by our team | yes |
| `staff_meeting_booked` | staff | staff | Someone picks a time for a call with a staff member, or moves it | yes |
| `staff_meeting_cancelled` | staff | staff | A booked call of a staff member is cancelled, or a colleague takes it over | yes |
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
| `account_deleted` | account | transactional | Support removes an account its owner asked to delete | yes |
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
| `staff_digest` | staff | staff | Monday to Friday at the set hours: what waits for that role in the morning and in the evening, and the numbers of the week on Monday | yes |
| `admin_digest` | admin | staff | From 07:00, when staff emails were held for an Admin since the last summary | yes |
| `investor_sign_in` | investor | account | An investor asks to sign in | yes (kit investor/email.ts) |
| `investor_invite` | investor | account | Staff invite an investor | yes (kit investor/email.ts) |
| `investor_document_updated` | investor | transactional | An investor document is updated | yes (kit investor/email.ts) |

## Checked against the reference standard

- Checked Dec 24 (code): no Candidate is left. The review request is the delivered email's button (`customer_order_delivered`, `/review/[token]`). An unpaid order first gets `customer_continue_order` (card) or `customer_etransfer_steps` and `customer_etransfer_reminder` (e-Transfer), then `customer_payment_due` on the set days while money is owed. A contact message and a quote request are acknowledged by `customer_request_received`. A live chat answered after the visitor left goes to `customer_chat_reply`.
- Every email leaves through Amazon SES. Texts leave through the hub gateway on the shared line; the line needs its key from the owner (REQ-065), so texts do not reach phones yet.
- Staff alerts: the rule table is `app.alert_rule`, the matrix is `app.notify_class`. `etransfer_sent`, `order_artwork` and `quote_sizes` are alerts in the portal, without an email.
- Investor sign-in, invite and document emails are the kit's and are listed above.
- An email in the catalogue with no row here fails the build (`npm run check:registry` in CI), and `db/tests/86_notification_matrix.sql` fails when an email has no recipient, topic or channel.
