# Kjoser API

The back end: a Cloudflare Worker (`kjoser-api`) with a D1 database, for passkey accounts and
activity reviews. One file, `src/index.js`, with no dependencies and no build step.

The front end is `site/` in this repository. The two share nothing but the HTTPS calls between
them — see [../docs/architecture.md](../docs/architecture.md) for the routes and how the pieces
fit, and [../docs/deploying.md](../docs/deploying.md) for deploys, settings and the database.

## Deploys

Pushing to `main` deploys automatically through Cloudflare Workers Builds when a file under
`api/` changes (root directory `api`, deploy command `npx wrangler deploy`). Changes elsewhere
in the repository only republish the site.

When you add an activity to `site/js/catalogue.js`, also add its id to `ACTIVITY_IDS` in
`wrangler.jsonc`, otherwise the API refuses reviews and ratings for it. Ids stay in the list
even when a listing is taken off sale, so its reviews keep working.

## Local development

```sh
npm install
npm run db:local      # create the local tables
npm run dev           # wrangler dev on :8787, with http://localhost:8765 allowed as an origin
```

Then, from the repository root, the end-to-end test — it needs the site running on port 8765 as
well, and the site has to be reached as `localhost`, because passkeys need a hostname:

```sh
PORT=8765 npm start
npm run test:api
```

## Migrations

`schema.sql` is the whole schema and is safe to re-run. A change to a database that already has
data also goes in `migrations/`, and is applied by hand — deploying does not apply migrations.

```sh
npx wrangler d1 execute kjoser --remote --file migrations/0001_sweep_and_rating_indexes.sql
```
