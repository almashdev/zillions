# 0225 One reading of a typed amount

The site, the app and the database now read a typed amount the same way, by the rule of the kit (`amountText`, kit 0.121.27). Three digits after a comma are thousands ("1,250" is 1250), except after a leading zero ("0,005" is 0.005, before it was 5). Any other single comma is the point.

- Website: `<Amounts />` in the root layout puts an amount right as a person leaves the field, before the browser checks it.
- App: the field shows the keys as they were pressed and the page gets the number.

Test: `db/tests/36_amount_comma.sql`, `tests/unit/typed-money.test.ts`.
