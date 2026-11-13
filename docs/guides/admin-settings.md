# Settings and audit log (Admin)

## Change a setting

1. Open **Settings**. Each group (shipping, pricing, bundles, game, email, lead, order, site, currency, careers) is a box of values.
2. Edit the value and press **Save** under that group. Money is in cents: 2500 is $25.00.
3. The site uses the new value within a minute. If the text is not valid, the message beside Save says so and nothing changes.

Examples: free shipping from $600 is `"free_threshold_cents": 60000` in **shipping**; switch the discount game off with `"enabled": false` in **game**.

## Audit log

**Audit log** lists every sign-in and every change made through the portal, newest first, with who and when. It cannot be edited.
