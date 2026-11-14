---
title: Zillions admin guide
blurb: Settings, the server and emergency sign-in.
audience: admin
sort: 2
---
## Settings and audit log {#settings}
### Change a setting

1. Open **Settings**. Each group (shipping, pricing, bundles, game, email, lead, order, site, currency, careers) is a box of values.
2. Edit the value and press **Save** under that group. Money is in cents: 2500 is $25.00.
3. The site uses the new value within a minute. If the text is not valid, the message beside Save says so and nothing changes.

Examples: free shipping from $600 is `"free_threshold_cents": 60000` in **shipping**; switch the discount game off with `"enabled": false` in **game**.

### Audit log

**Audit log** lists every sign-in and every change made through the portal, newest first, with who and when. It cannot be edited.

## Server and Search {#server}
### Server

**Server** shows what the server reports every 5 minutes: the nightly backup, the weekly restore test, disk space and the watchdog, plus daily usage and any timed job that failed.

- A report that fails, is too old or is missing emails the team once, and again when it recovers.
- The limits are in **Settings** (the ops settings) (backup age in hours, restore test age in days, disk percent).
- If the site stops answering, the server restarts it by itself after three failed checks.

### Search

**Search** shows what Google shows and what people click, read once a day.

1. Press **Connect Google Search Console** and choose the Google account that owns the zillions.ink property. Leave the Search Console box ticked.
2. The first figures arrive within a day. **Pages worth rewriting** lists pages close to page one, or shown often and rarely clicked.
3. **Disconnect** removes the connection and the stored token.

Published posts and changed products are announced to Bing and the other IndexNow search engines within 10 minutes.

## Emergency sign-in {#break-glass}
Staff sign in through the Almash hub. If the hub cannot be reached, one administrator can still get in with the break-glass account. It is off until someone sets it up on the server.

### Set it up (once, on the server)

1. Run `node --experimental-strip-types scripts/break-glass.mjs set` as the database owner. Type a password of at least 16 characters.
2. Add the line it prints to an authenticator app. It is shown once.
3. Store the password in the password manager, not in a file.

### Use it

1. Set `BREAK_GLASS=1` in the site's environment on the server and restart the site.
2. Open `/staff/break-glass`. Enter the password and the 6 digit code.
3. The session lasts one hour. The team gets an email, and every try is in the audit log.
4. When the hub is back, set `BREAK_GLASS=0` and restart. Change the password if anyone else saw it.

It refuses to sign in while the hub is answering, and locks for 15 minutes after five wrong tries.
