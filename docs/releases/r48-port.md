# Release 48 port and security audit

Built 2026-11-20. Checked locally (no CI run and no deploy). Schema marker `0055`. Change records: `docs/changes/2026-11-20-0053_r48_port.md`, `docs/changes/2026-11-20-0054_security_audit.md`, `docs/changes/2026-11-20-0055_learn_content.md`.

## For customers
- **Notifications** in your account: every topic by channel, quiet hours, at once or as a daily or weekly digest. Sign-in, receipts and terms are always sent.
- A $25 birthday code, and merch kits for points with one button.
- One-click terms updates and pop-ups that say what is missing on your account.

## For print shops
- Notification choices, pop-ups for missing details, and evidence on every charge.

## For staff
- New pages: Notifications, Staff agreement, Work chats, Listings, Content calendar, Evidence, Card disputes with the dispute kit PDF, Data checks.
- Admin: Staff access (pause and restore) and Terms updates.
- Faster portals: loading skeletons, the brand loader and the motion kit.

## Security
- The 20-point audit (`docs/security/audit-2026-11.md`): one way to read email addresses (look-alikes refused), break-glass codes work once, only Cloudflare's client address is believed, form fields cannot reach an object's prototype. Full pass: the lead forms and checkout now send the bot check (site key read at run time), and break-glass tries are limited across every address too.

## Defaults to confirm
- Staff access paused after 5 days away; academy reminders on days 2, 5 and 9.
- Social plan on the 20th: Instagram 3, TikTok 2, Facebook 2, LinkedIn 1 posts a week.
- Birthday credit $25 for 30 days. Merch kits: stickers 500, tee 2,500, hoodie kit 6,000 points.
