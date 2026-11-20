# Zillions progress (helper, updated 2026-11-16)

Repo /home/claude/almash/work/zillions, branch almash-rebuild, remote gh (head 10c2347). Local Postgres: the zil-r5
cluster was stopped and its data dir deleted at the end of the session. Make a fresh one as user postgres:
`/usr/lib/postgresql/16/bin/initdb -D /var/lib/postgresql/zil-r5/data -U postgres --auth=trust`, start `postgres -D
.../data -p 55402 -c listen_addresses=127.0.0.1 -k /var/lib/postgresql/zil-r5 -c fsync=off -c shared_buffers=64MB
-c max_connections=80 -c timezone=UTC` in the background (ZIL_PGURL=postgresql://postgres@127.0.0.1:55402/postgres).
Full check: `ZIL_PGURL=... PORT=3112 bash scripts/check-all.sh`, then `bash scripts/e2e.sh` with ZIL_PGURL and
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers exported (no install needed). After a new migration: `npm run learn:build &&
npm run learn:migration` (learn:migration writes a NEW numbered file each run: delete the stale one), then
`node scripts/db-types.mjs` after scripts/test-db.sh. A new docs/releases file also needs learn:build (deck-updates.json).

## Pushed 2026-11-16
- a83fd32 R4 part 10 (0048/0049): own books. Ledger zil.journal/journal_lines (balanced at commit, frozen), chart grown
  from zil.gl_accounts (6400 kept), sweep app.ledger_sweep via tick `ledger` every 5 min (app.ledger_job, with the
  monthly Finance email staff_ledger_statement), backfill in the migration, /staff/accounting (+ export CSV/PDF), expense
  GST/HST field. Also the quote "(paid)" fix: the real cause was the staff quote page following only the `quotes` live
  topic while payment bumps `orders`; and an axe definition-list fix on the customer quote page.
- 10c2347 R5 part 1 (0050/0051) Zillions Rewards with the birthday and holiday rule; R7 part 1 (0052) fee audit
  (Fee check on Money, /api/ops/fee-audit, scripts/deploy/fee-audit.sh, CI step after the live check).
  Checks at push: DB 868 assertions, smoke 181, e2e 92/92 clean (one full run before had 2 failures in the new rewards
  spec: test assertions after the form re-renders, fixed).

## Still open (owner request queue)
1) R5: the other ~80 rows (AI with fakes, live chat, campaigns, reviews, How did you hear about us, sales credit and
   commissions, KPIs, Stuck? help). Skip AI photo editing. Rewards public page and the "follow us" earn rows not built.
2) R6 (62 rows), R7 rest (usage guard, data health, retention purge, outbox stale release, client errors, load guards,
   VPS health, SSRF guard), then the R4 acceptance row (one combined CI run) for the release owner.
3) Owner steps: add repository secret TICK_SECRET (same value as the server) for the deploy fee annotation; Stripe
   webhook customer.subscription.* (from part 5).

## Defaults set (confirm)
- Ledger: setting `ledger` on, statement on the 1st. Card payments to 1000, payout file lines move net to bank 1010 with
  fee on 6400; other money via 1010. PO cost on the day sent; shop payout owed when queued, paid when sent; referral
  reward a cost when approved/due. PST/QST on 2210, outside the GST/HST return. Ended investment paid back on its end
  date once that month has ended.
- Rewards: 1 point/$ of products, 100 points = $1, min 500, codes 90 days, expiry 12 months (email 30 days before),
  Gold 1,000 / Platinum 5,000 (10%) / Black 20,000 (20%), birthday window 7 days, holiday window = Ontario statutory
  holiday +/- 3 days, first order and birthday 100 points, store orders excluded.
- Fee audit: card fee flagged above 4% + 30 cents, 1 cent rounding.

## Coordinator note (2026-11-16)
- No TICK_SECRET GitHub secret will be added; the owner can't set secrets from here. Make the deploy read TICK_SECRET from the server's env file over the existing SSH deploy key, so it can print the fee check without a new secret.
