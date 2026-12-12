# How Kjoser fits together

Two halves that only meet over HTTPS.

```
                 a visitor's browser
                          │
        ┌─────────────────┴─────────────────┐
        │                                   │
   GitHub Pages                    Cloudflare Worker
   serves site/                    api/src/index.js
   (html, css, js, photos)                  │
                                     D1 database "kjoser"
                                   users · credentials · sessions
                                   challenges · reviews
```

The site is static files. It needs no server of its own, holds no secrets and does no
templating. Everything a visitor sees is drawn in the browser from the catalogue in
`site/js/catalogue.js`.

The API exists for the two things a static file cannot do: remember who someone is, and store
what they wrote. Nothing else goes through it. Browsing and booking never call it, so the
activity list works with the API completely down.

## The front end, file by file

`site/index.html` is the page: the `<head>`, the markup for the two views (the activity list and
a booking page) and the dialogs. It contains a few lines of inline CSS — only what the very
first paint needs — and then loads five scripts, in this order:

| File | What it holds |
|---|---|
| `js/catalogue.js` | The countries, cities, activity types, every listing and its price, and the photo credits. Pure data; it draws nothing. |
| `js/i18n.js` | Every word the site says, in English, Spanish and Chinese, plus `tx()`, which merges a listing with its translation. |
| `js/app.js` | Browsing and booking: prices, the cards, the filters, the booking panel and its total, moving between views, the loading panel, the language and light/dark switches. |
| `js/account.js` | Passkey accounts and reviews — everything that talks to the API. |
| `js/boot.js` | Startup, in order, once the four above are loaded. The only file that does anything on its own. |

They are plain scripts with `defer`, not modules, so they share one scope: anything declared in
one is visible in the next. That is why **the order matters** and why `boot.js` is last. If you
add a file, add it to the `<script>` list in `site/index.html` in the right place.

There is no bundler. Six requests instead of one is the price of being able to find things.

## The back end

`api/src/index.js` is one file with no dependencies. It handles:

```
POST   /auth/register/options   /auth/register/verify
POST   /auth/login/options      /auth/login/verify
POST   /auth/logout
GET    /me        DELETE /me
GET    /ratings                         every activity's average, for the cards
GET    /reviews/:id   PUT   /reviews/:id   DELETE /reviews/:id
```

Sign-up and login are passkeys (WebAuthn): no passwords, no email addresses, nothing to leak.
The Worker checks each passkey response itself — the challenge, the origin, the site and the
signature — so it never trusts what the browser claims.

Reads of `/ratings` and `/reviews/:id` by a visitor who is not signed in are the same for
everyone, so they are cached at the edge for a minute. A signed-in reader's copy marks their own
review, so it is theirs alone and is never cached. Writing a review clears the cached copy in
the data centre that served the write; elsewhere an average can be up to a minute stale.

Which activity ids the API will accept is a Worker variable, `ACTIVITY_IDS`, in
`api/wrangler.jsonc`. **Add an activity to the site and you must add its id there too**, or
reviews on it answer 404.

## Running the whole thing locally

Passkeys need a hostname, and an IP address is not one, so reach the site as `localhost`.

```sh
# terminal 1 — the site
PORT=8765 npm start

# terminal 2 — the Worker and a local copy of the database
cd api && npm install
npx wrangler d1 execute kjoser --local --file schema.sql    # once
npm run dev                                                  # serves :8787

# terminal 3
npm run test:api
```

The site points at `http://localhost:8787` whenever it is loaded from `localhost` or
`127.0.0.1`, and at the live Worker otherwise. That rule is one line at the top of
`site/js/account.js`.
