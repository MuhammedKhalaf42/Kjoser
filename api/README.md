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

`POST /bookings` stores a booking **request**. It is public: guests book without an account, and a session
token, if one is sent, only records who booked. The operator then accepts or declines it, and the guest's page
(`#trip-<id>`) shows the answer.

- **Price:** the Worker works out the total itself (`src/pricing.js`) from `src/catalog.json` and refuses a
  booking whose total differs (`409 price_changed`). `catalog.json` is generated from `ACTIVITIES` in
  `index.html`: run `npm run catalog` here after changing prices, start times or what is on sale, and commit it.
- **Sent twice:** the page makes the booking's `id` and keeps it when the guest presses the button again, so a
  retry is never a second booking.
- `GET /bookings/<id>` is what the guest's link reads. The id is a random UUID, and the answer has no name,
  contact details or notes.
- `POST /bookings/<id>/status` with `{ "status": "accepted" | "declined" }` is for an admin account only.

### Alerts

Each new request sends the operator a Telegram message with the trip, date, group size and total, and a link to
the list. It leaves out the guest's name and number. An alert that fails is sent again every ten minutes. To set
it up, make a bot with @BotFather, send the bot any message, and find your chat id with
`https://api.telegram.org/bot<token>/getUpdates`. Then:

```sh
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
```

Until both are set, bookings are saved but nobody is told.

## The operator's list

`GET /bookings` returns the bookings, newest first, 50 at a time, for an **admin account only**. It answers
`{ bookings, more, before }`; pass the `before` you were given back as `?before=` for the next page, and
`?upcoming=1` to leave out everything whose date has passed. The answer is `Cache-Control: no-store`: it
carries guests' names, phone numbers and notes, so no cache anywhere should keep a copy.

An account that is signed in but not an admin gets **404**, the same answer a stranger gets. That is
deliberate: whether this site has an operator's list at all is not something to confirm by poking at it.

`admin` is a column on `users`, `0` for everyone. Grant it by hand — there is no route that does, so no
request can make an account an admin:

```sh
npx wrangler d1 execute kjoser --remote --command "SELECT id, name FROM users;"
npx wrangler d1 execute kjoser --remote --command "UPDATE users SET admin = 1 WHERE id = '<your id>';"
```

Signed in on that account, the site's account box grows a **Bookings** button. `/me` reports `admin` so the
site knows whether to show it; the flag decides nothing on its own, because every read checks the account
against the database again.

The same list, straight from the database:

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

End-to-end test. It signs up, books, accepts and declines against a local Worker and database:

```sh
npm run db:local
(cd .. && PORT=8765 node checks/serve.mjs) &
npm run dev:test &     # the Worker, with alerts going to the test instead of Telegram
npm test               # set CHROME=/path/to/chromium to use a browser you already have
```
