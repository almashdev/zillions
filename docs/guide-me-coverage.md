# Guide me coverage

Guide me (kit `guide-me`, migration `0060_bug_reports_guide_me.sql`) is in the staff header and on the customer's orders page. Step files are `src/features/guide-me/flows/*.json`; `tests/unit/guide-me-flows.test.ts` checks each one with the kit's `checkFlows` (every `data-guide` name it points at is on a live screen). Runs are kept per person (`app.guide_me_run`); an Admin reads completions and drop-off with `app.guide_me_report`.

| Who | Workflow | Step file |
|---|---|---|
| Admin, Production, Support | Move an order along (note, next status) | `zil-move-order.json` |
| Admin, Sales | Send a quote | `zil-send-quote.json` |
| Every staff role | Report a bug | `zil-report-bug.json` |
| Admin | Triage a bug report | `zil-triage-bug.json` |
| Customer | Find your order and its invoice | `zil-track-order.json` |

Not covered yet: print shop (supplier) portal workflows (QC photos, job pickup) and white-label store owners; they need their portals' `data-guide` anchors next.
