# Kjoser API

Cloudflare Worker (`kjoser-api`) with a D1 database for passkey accounts, activity reviews and bookings.

## Deploys

Pushing to `main` deploys automatically through Cloudflare Workers Builds when a file under `api/` changes
(root directory `api`, deploy command `npx wrangler deploy`). Changes elsewhere in the repo only update the
GitHub Pages site.

When you add an activity to `index.html`, also add its id to `ACTIVITY_IDS` in `wrangler.jsonc`,
otherwise the API refuses ratings and bookings for it. Ids stay in the list even when a listing is
taken off sale, so its reviews and past bookings keep working.

## Bookings

`POST /bookings` stores a confirmed booking in the `bookings` table. It is public: guests book without an
account, and a session token, if one is sent, only records who booked.

The `total` comes from the browser. The price list (per-person prices, group tiers, booking minimums,
transport choices, add-ons) lives in `index.html`, and this Worker has no copy of it, so it cannot re-price a
booking and stores the figure the guest was shown as sent. Everything that total is made of — `people`,
`picks`, `riders`, `addons` — is stored beside it, so a total that doesn't add up can be found afterwards
with a query. To check totals here instead, the catalogue has to become one shared source both sides read
(for example a JSON file that `index.html` fetches and the Worker imports at build time); do not keep a
second hand-written copy of the prices in this Worker.

Bookings read as a list for the operator:

```sh
npx wrangler d1 execute kjoser --local --command \
  "SELECT created_at, ref, activity_id, date, slot, people, riders, total, currency, name, phone FROM bookings ORDER BY created_at DESC LIMIT 20;"
```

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
