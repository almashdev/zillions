# 0223 "12,50" is twelve and a half in the database too

Every amount staff type was read by taking its commas out, so a decimal comma (a French keyboard, or a phone set to such a region) turned 12,50 into 1,250. `app.amount_text` now reads a typed amount for recorded payments, their corrections, added charges, the price of Pro and the smallest order of a promo. "1,250" is still 1,250.
The site's own forms now read taxes, journal lines and percentages the same way (`src/lib/typed-money.ts`).

Test: `db/tests/36_amount_comma.sql`, and `99_zzzzzzzz_owed.sql` adds a charge of "100,00".
