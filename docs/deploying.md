# Deploying

Two halves, two services, both triggered by pushing to `main`.

| Push changes under | Who deploys it | Where it lands |
|---|---|---|
| `site/` | GitHub Actions — `.github/workflows/pages.yml` | <https://muhammedkhalaf42.github.io/Kjoser/> |
| `api/` | Cloudflare Workers Builds | <https://kjoser-api.wealth-engine.workers.dev> |

Nothing is built or minified on the way. The files in `site/` are uploaded as they are, and the
Worker is deployed by `npx wrangler deploy`.

## The website

`.github/workflows/pages.yml` uploads the `site/` folder and nothing else, so `api/`, `tests/`
and `docs/` are never published. It runs on a push to `main` that touches `site/`, and can also
be run by hand from the Actions tab.

For this to work, the repository's Pages **source must be "GitHub Actions"**, not "Deploy from a
branch": *Settings → Pages → Build and deployment → Source*. With a branch as the source, Pages
serves the repository root, which no longer holds `index.html`.

`site/.nojekyll` tells Pages not to run the files through Jekyll.

To go back to serving from a branch, the site has to move back to the repository root.

## The API

Workers Builds watches the repository and runs `npx wrangler deploy` with `api` as its root
directory whenever a push to `main` touches `api/`. A deploy takes about a minute. Builds and
their logs are in the Cloudflare dashboard under the Worker, and `GET /` on the Worker answers
`{"ok":true,"service":"kjoser-api"}` once a deploy has landed.

If `api/` is ever renamed, that root directory setting has to be changed to match or deploys
stop.

Worker settings live in `api/wrangler.jsonc` and are applied by the deploy:

- `ALLOWED_ORIGINS` — the sites allowed to call the API. A request from anywhere else gets no
  CORS headers and auth calls are refused outright.
- `ACTIVITY_IDS` — the activity ids reviews are accepted for.

## The database

D1, named `kjoser`. `api/schema.sql` is the whole schema, and every statement in it is
`IF NOT EXISTS`, so it is safe to run against a database that already exists:

```sh
cd api
npx wrangler d1 execute kjoser --local  --file schema.sql   # the local copy for development
npx wrangler d1 execute kjoser --remote --file schema.sql   # production
```

Changes to a database that already has data go in `api/migrations/` as well as into
`schema.sql`, so that a database built from scratch and one that has been migrated end up the
same. Apply one by hand:

```sh
cd api && npx wrangler d1 execute kjoser --remote --file migrations/0001_sweep_and_rating_indexes.sql
```

Deploying the Worker does **not** apply migrations. There is real sign-up data in production, so
nothing touches it without someone asking for it.

## Rolling back

- The website: revert the commit and push. The workflow republishes the previous files.
- The API: revert and push, or roll back to an earlier version in the Cloudflare dashboard,
  which is faster.
