# Emergency sign-in (Admin)

Staff sign in through the Almash hub. If the hub cannot be reached, one administrator can still get in with the break-glass account. It is off until someone sets it up on the server.

## Set it up (once, on the server)

1. Run `node --experimental-strip-types scripts/break-glass.mjs set` as the database owner. Type a password of at least 16 characters.
2. Add the line it prints to an authenticator app. It is shown once.
3. Store the password in the password manager, not in a file.

## Use it

1. Set `BREAK_GLASS=1` in the site's environment on the server and restart the site.
2. Open `/staff/break-glass`. Enter the password and the 6 digit code.
3. The session lasts one hour. The team gets an email, and every try is in the audit log.
4. When the hub is back, set `BREAK_GLASS=0` and restart. Change the password if anyone else saw it.

It refuses to sign in while the hub is answering, and locks for 15 minutes after five wrong tries.
