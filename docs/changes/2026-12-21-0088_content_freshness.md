# 0088: content freshness (almash REQ-110, CarmaCars REQ-1229)

- Note dates: trigger `note_post_content_touch` (kit `app.content_touch`, kit 0.44.2). `updated_at` moves only when title, description or body changes; a hand-edited date, or `note_save` with the same text, keeps the old date.
- Stale winners: a note with 3 or more Search Console clicks in 28 days and no content change for 180 days joins `app.gsc_rewrite_queue` with reason `stale`. `app.gsc_begin` returns `content_dates`; `app.gsc_finish` accepts the reason; `/admin/seo` and the app's Search desk say why in words (`rewriteReasonText`).
- Backward compatible: the old image never sends reason `stale` and ignores `content_dates`.
- Test: db/tests/88_content_freshness.sql. Schema marker 0088.
