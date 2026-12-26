# 0154 A greeting on every holiday (REQ-048, platform REQ-132, Dec 25 2026)

- The tables, the 25 holidays with their days to 2036 and the sending rules are the kit's (`sql/holiday-greetings.sql.tmpl`, 0.85.0), copied as they are. Off until a STOP text reaches this business; then an Admin or a later migration turns it on.
- The code is a promo (`zil.promos`, 0133), so its rules hold: one paid order a person, one code an order, the bigger of a code and a Rewards discount. New columns: `max_discount_cents` (the cap) and `by_email` (the site does not show it). `percent` takes fractions; Admin still plans 5 to 25.
- The points are the new kind `gift` in `zil.reward_ledger`. `app.rewards_points_12m` (tiers) does not count it. `app.rewards_job` does not see it as activity; a gift of the last 12 months is not taken when older points end, and ends on its own day later (its date is in the key of the expiry).
- `app.greeting_people`: one address a person, with consent, not switched off under Notifications. Left out: staff, test print shops, customers of a print shop's own store, a part-paid order, a plan past due, an open problem report, a card dispute.
- `app.greeting_room`: how many may be written this minute. None until `email.footer_address` holds a postal code (the address in the migrations names the city only). Never the last fifth of `email.daily_cap`, so orders keep their emails. Who is not reached on the day is skipped.
- `app.greeting_start` runs every minute, also at night, with the switch off, with no room and without the address: a greeting that was held back is taken out of the outbox once its day is over. The mailing address is read from the database when the email is written, not from the copy the site keeps for a minute.
- `app.outbox_due`: marketing email goes last. Fixed in `src/server/email.ts`: the quiet hours were given in minutes where the kit reads hours, so a marketing email would never have left.
- Admin: Promos, Holiday greetings, on the site and in the app. `admin_read:greetings`, `admin_do:greeting_save`, with the audit log.
- Test: `db/tests/99_promos.sql`, `tests/unit/emails.test.ts`, `tests/unit/greetings.test.ts`.
- Rollback: the previous build works with this schema. It sends no greetings; a code already sent still works. To stop at once: Promos, Holiday greetings, Change the gift, switch off.
