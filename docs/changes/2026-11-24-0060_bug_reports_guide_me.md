# 0060 Report a bug and Guide me

- What: the kit's `sql/bug-report.sql.tmpl` and `sql/guide-me.sql.tmpl` as they are (staff table `app.staff`, Admin `s.owner or s.role = 'admin'`), no table grant to the server role; new bug reports listed in the hub's Admin inbox (`app.internal_approvals`, kind `bug_report`; approve = triaged, decline = won't fix in `app.internal_approval_decide`).
- Screens: Report a bug and Guide me in the staff header (`features/guide-me/StaffHelp.tsx`; the button is copied above an open pop-up and is a left-edge tab under 48rem), `/staff/bug-reports` (Admins triage, staff see their own), `/api/bug-report` (pictures in kit storage under `bug-reports/<id>/`), `/api/guide-me` (staff, or `?as=customer`), Guide me on the customer's orders page.
- Step files: `src/features/guide-me/flows/*.json`, checked by `tests/unit/guide-me-flows.test.ts`; coverage in `docs/guide-me-coverage.md`.
- Tests: `db/tests/31_bug_report.sql`, `db/tests/32_guide_me.sql` (the kit's tests, browser roles checked by their grants).
