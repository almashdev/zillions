# 0078: A paused staff member asks for access back from the app (REQ-094)

Adds app.staff_app_paused(token_hash) and app.staff_app_restore_ask(token_hash, note). The site's /staff-restore knows the person from the web session cookie; the app has none, so the app staff token the person already holds names them. The token opens nothing else (0077 refuses a paused person at once). The request is the same app.staff_restore_request the site uses. The app route is POST /api/m/v1/staff/restore. Test: db/tests/45_staff_app_restore.sql.
