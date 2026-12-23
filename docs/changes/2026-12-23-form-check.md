# The quote form and checkout work without the Turnstile key (Dec 23)

The live server has no Turnstile key yet, and in production a missing key refused every send: no visitor could ask for a quote or check out.
Until the key is set, a send passes when it comes from a browser on the site's own page (`src/lib/own-page.ts`), on top of the hidden field and the
rate limit. Once TURNSTILE_SECRET is on the server, Turnstile decides as before. No database change. Test: `tests/unit/own-page.test.ts`.
