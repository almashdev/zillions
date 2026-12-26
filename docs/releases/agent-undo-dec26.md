# See what an agent changed and undo it, and pages people found stay in search

Built 2026-12-26 (almash REQ-112, REQ-050). Change record: `docs/changes/2026-12-26-0156_agent_undo_earned_pages.md`.

- Admins, site and app: **What the agents changed** on the Agents page shows each change with its record and what it was before. **Undo** puts it back, once.
- Search: a page that people already found on Google stays in search, even when it is one of the thin pages we otherwise keep out.
- Storage: artwork and previews that nothing uses are deleted after 8 days, and 60 days after a cart with them was last opened (0158).
- Town pages show people, income, languages and weather again: the live build did not carry those facts.

Guide: none, the clean-up has no screen.

Roles: undo is for Admins. Staff see their own agent's work as before.
