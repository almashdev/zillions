# 0247 Print shops we would like to work with (REQ-056, platform REQ-001)

Now:

- `zil.shop_prospects` (Sales and Admin): a shop, the business address it publishes, the page it is published on, and why our email is about its work. Canada's anti-spam law allows such an email when the address is published without a note against it: the person who adds it confirms that.
- A person writes to one shop: a text from Settings is filled in, they read the preview, and send exactly that text (`seal`). Nothing leaves by itself. One follow-up at most, 7 days later or more, never after an answer, an application or a stop. 20 a day for everyone together.
- Each email names us, carries the full mailing address and a link to stop. While the mailing address in Settings has no street and postal code, no such email can be sent, and the page says so.
- A stop, a bounce or a complaint closes it for good, and takes back what has not left yet, also an email that waits for the morning. The rule is asked again before each run of the sender. Somebody who answered stays answered, also when the entry is closed and opened again. An application or a shop with that address closes it too.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzb_prospects.sql`, `tests/e2e/shop-terms.spec.ts`.
