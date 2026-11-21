# 0054: security audit

Migration `db/migrations/0054_security_audit.sql`, DB test `db/tests/27_security_audit.sql`. The database part of the audit in `docs/security/audit-2026-11.md` (checklist `docs/almash-port/security-checklist-reel.md`). New, not in the reference inventory.

| Item | What changed |
| --- | --- |
| 20, 2 | `app.email_norm`: NFKC, lower case, trimmed; non-ASCII and over 254 characters refused. Used by `customer_upsert`, `signin_request`, `lead_create`, and a guard trigger on `zil.customers` and `zil.sign_in_tokens` |
| 6 | `app.local_admin.last_totp_step` and `app.local_admin_step`: a break-glass code is accepted once |
| 12, 13, 15 | Tests: every view is `security_invoker`, no definer function callable by a browser role, no `random()` for tokens, no CBC cipher |
