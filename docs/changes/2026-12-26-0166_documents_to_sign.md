# 0166 Documents to sign: any PDF, one or more people, one signed copy (almash REQ-112)

From the reference platform (REQ-1339) through kit 0.93.0 (`sign-docs`). Artwork proofs and the agreements of print shops and investors stay as they are.

- **Staff, Documents to sign** (Customers in the menu): upload a PDF, check the places to fill in, name 1 to 10 people, send. Each person gets a private link by email, reads, fills in and signs, typed or drawn, on a phone or a computer. When everyone has signed, each person and the sender get the PDF with its certificate.
- The link is `/document/<key>`: `/sign/<key>` belongs to artwork proofs, and the phone app opens those.
- Who sees what: Sales, Support, Production and Finance have their own desk, an Admin sees all. Customers and print shops are offered to every desk, partners to Sales, Finance and Admin, leads to Sales (the ones they may open) and Admin.
- What was sent never changes. A signature is append only, with the time of the database. A signed document is never withdrawn or replaced: a new one for a longer period stands beside it. A withdrawal after one signature needs a reason, and those who signed are told.
- The link is only in the email: no notice in the account, no alert on a phone, no job row with it, and the outbox forgets it once the email is sent (`app.outbox_result`). An address that bounced gets nothing, and staff see it at once.
- Merged leads: the document follows (`app.lead_merge`). A customer account that is removed: what nobody signed is withdrawn and its PDF goes; what somebody else signed waits for the desk with a To-do; what is signed stays.
- Settings, Documents to sign: `link_days` 14, `daily_emails` 60 for each staff member; an Admin has no limit.
- Emails: `document_to_sign`, `document_reminder`, `document_signed`, `document_withdrawn`, `staff_document_signed` (with an alert that opens the document, for the person who made it). Jobs: `sign_copies` every minute, `sign_files` every hour, `sign_check` once a day.
- The phone app has the list and the page of each document, with a reminder, a withdrawal and the signed PDF; the upload and the places are on the website. A signer's link opens in the browser.
- pdf.js is served from the site itself (`public/vendor/pdfjs`, made before each build), with `worker-src 'self'` in the security policy.
- A file over 10 MB passes the proxy whole (`proxyClientMaxBodySize`).
- Test: `db/tests/99_zzzzzzzzz_documents_to_sign.sql`, `tests/e2e/documents.spec.ts`, `tests/unit/mobile/documents-desk.test.ts`, `scripts/smoke.mjs`; the rules and the PDFs in the kit.
- Undo: put the previous site version back; it does not use these tables. Signed documents stay in the database and the storage. Migration 0167 brings the guide text.
