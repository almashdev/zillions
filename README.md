# Zillions

The Zillions site (zillions.ink): the storefront, the product designer, checkout, customer accounts, the staff portal and
the internal API the Almash hub reads. One Next.js app, its own Postgres database, built on `@almash/kit`.

Start with `CLAUDE.md` (the rules) and `docs/knowledge-base.md` (what exists and where).

## Run it locally

```
npm ci
export ZIL_PGURL=postgresql://postgres@127.0.0.1:5432/postgres   # a superuser on a local Postgres 16 or 17
npm run db:migrate          # makes the roles and the `zillions` database, applies db/migrations
cp .env.example .env.local  # fill in DATABASE_URL and the secrets; PAYMENTS_FAKE=1 and EMAIL_FAKE=1 for local work
npm run dev                 # http://localhost:3102
```

## Checks (all must pass before a release)

```
bash scripts/check-all.sh
```

Text check, lint, types, unit tests, database tests on a fresh database, production build, then the smoke run against the
build: sign-in through a fake hub, checkout with the test payment adapter, the internal API contract test and the SEO audit.

## Layout

| Path | What |
|---|---|
| `src/app` | Public site, `/account`, `/staff`, `/admin`, `/api`, `/internal/v1`, `/sso` |
| `src/features` | UI by feature (editor, checkout, staff, games, seo) |
| `src/server` | Server modules: database calls, sessions, checkout, email, tick, internal API |
| `src/lib` | Pricing engine, page registry, programmatic page facts |
| `db/migrations`, `db/tests` | Numbered migrations and their SQL tests |
| `emails` | The Zillions email theme and catalogue |
| `packages/kit` | `@almash/kit`, vendored (see `packages/kit/VENDORED_FROM`) |
| `infra` | Dockerfile, Caddy site, tick timer |
| `legacy` | Parts of the previous site kept for later releases (not built) |
| `docs` | Knowledge base, change records, release notes, guides, hosting |
