# Kjoser API

Cloudflare Worker (`kjoser-api`) with a D1 database for passkey accounts and activity reviews.

## Deploys

Pushing to `main` deploys automatically through Cloudflare Workers Builds when a file under `api/` changes
(root directory `api`, deploy command `npx wrangler deploy`). Changes elsewhere in the repo only update the
GitHub Pages site.

When you add an activity to `index.html`, also add its id to `ACTIVITY_IDS` in `wrangler.jsonc`,
otherwise the API refuses ratings for it. Ids stay in the list even when a listing is taken off sale,
so its reviews keep working.

## Local development

```sh
npm install
npm run db:local      # create the local tables
npm run dev           # wrangler dev, with http://localhost:8765 allowed as an origin
```

End-to-end test (needs the site on port 8765 and Chromium):

```sh
CHROME=/opt/pw-browsers/chromium node test/e2e.mjs
```
