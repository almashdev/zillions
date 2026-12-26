# 0156 Undo for what an agent changed, and pages people found stay in search (almash REQ-112, Dec 26 2026)

- Before: an Admin saw that an agent did something, not what the record said before, and had to put it back by hand.
- Now: the Agents page lists the newest 60 changes with the record, what it was before, and **Undo**, on the site and in the app. An undo works once, for an Admin only. It is refused when somebody changed the record since, and it never writes to a customer.
- With undo: a lead marked lost or spam (its follow-up and its To do come back too), a review put on the site, a plain To do closed. Without: messages, notes, quotes, print jobs and order steps; the line says why.
- `app.lead_todo_over` keeps a follow-up that is set in the same step as the state.
- Pages people found: `app.seo_earned` remembers every page with a click on Google, or 5 showings at average place 20 or better. Such a page stays in search and in the sitemap even when the quality gate would keep it out (`src/server/earned.ts`). The list is empty until Search Console is connected. Print shops' pages stay in their own sitemap.
- SQL: the kit's `agent-undo.sql.tmpl` (0.87.0) and `seo-earned.sql.tmpl` (0.86.0). Here the server role gets no right on the new tables and helpers.
- Test: `db/tests/99_role_agents.sql`, `db/tests/99_zzzzzzz_seo_earned.sql`, `tests/e2e/staff.spec.ts`.
- Rollback: put the previous site version back; the tables, columns and functions may stay.
