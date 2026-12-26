# Only the visitor who started a form can change that lead

Built 2026-12-26 (almash REQ-112). Change record: `docs/changes/2026-12-26-0163_lead_guard.md`.

- Leads, Unfinished form: a person who types somebody else's address leaves a note marked "not checked". The lead itself stays as it was.
- A form that was sent stays when the visitor chooses "only what is needed" afterwards.
- At most ten new unfinished leads a day from one visitor, and 300 in all.

Roles: Sales and Admins see it on the lead. Nothing to do.
