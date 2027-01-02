# 0246 Documents of a print shop (REQ-055, platform REQ-001)

Before: proof of insurance, a tax form or a licence came by email, and nobody followed the day it ends.

Now:

- `zil.shop_documents`: staff ask for a document, or the owner of the shop sends one. Admin, Production and Finance approve it or send it back with a reason. Each one that waits is one To do for Production that opens that document.
- The file: PDF, PNG or JPEG, 20 MB at most, its kind read from its bytes, its storage key made by the server. It is served through a page that asks the database who reads it, each time: the people of that shop and the three roles above. It has no public address. Each time staff open one is in the audit log.
- A document with an end day: an email 30 and 7 days before and on the day, then a To do for Production. A new file takes the place of the old one when it is approved, so the one that counts never goes missing.
- No job waits for a document. What a missing one means stays a choice of a person.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzza_shop_documents.sql`, `tests/e2e/shop-terms.spec.ts`.
