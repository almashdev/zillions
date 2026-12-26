# 0190: the mail watch says one outage once (REQ-051)

An email that fails is tried again later, so mail that kept failing never counted as waiting, and an outage was seen late. After a failure the watch also called the problem over when an hour had gone by, whether mail went out or not, and the next failure alerted every Admin again. Now three tries without success in half an hour count as waiting, and the problem ends when an email has gone out after it began.

Changes `app.site_watch` only. After a rollback the older image still works.
