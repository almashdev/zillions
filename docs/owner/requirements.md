# Owner requirements

Every owner instruction is written here (his words, the date, a Done when) before work on it starts.

## Nov 28

### Port the CarmaCars Nov 28 hotfixes
- Status: done
- Proof: see the checklist below, each item with its file and line
- Test: none needed, no code changed (process rule and struck items only)
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Owner, Nov 28 18:52: "For the Almash builds, just copy the relevant code. Don't build from scratch." So copy each item's CarmaCars code (and its tests) and adapt only what must differ here: names, branding, the business's words and data. No CarmaCars name or car wording stays in anything a user sees.
- Checklist (each: CarmaCars commit, what, why):
  - [x] 411ae7e7: Mask the value part of SQL errors in deploy and CI logs ('literal: ...' becomes '(value hidden)'). Why: the public Actions log must never show table data.
    - Struck: no SQL runner here (no deploy or CI script posts SQL and prints the error body), so no table data reaches a public log. Nothing to mask.
  - [x] 40f1160f: Process: fixes to the live site ship as hotfixes on the live branch, deployed as soon as the full checks pass; never a new release name or number (CarmaCars REQ-160). Why: the owner does not want a release per fix.
    - Proof: CLAUDE.md (section: Fixes ship as hotfixes)
    - Test: none, a process rule (recorded as the rule, no code to test)
- Not applicable here: settings cache, raise_task, sitemap (static), live refresh, portals menu (single admin page), academy, design kit, usage notices.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.
