# Kjoser

A website where tourists browse and book adventure activities in Egypt: temple trips, sunset
felucca sails, Nubian village visits, tea on the Nile, kayaking, sandboarding and more.

Live at <https://muhammedkhalaf42.github.io/Kjoser/>.

- **On sale now:** Aswan — High Dam and Philae Temple, Sunset felucca sail, Nubian village visit,
  Sunset tea at the Old Cataract
- **Listed, not on sale:** the other four Aswan activities, shown with a "Soon" badge
- **Coming soon:** Sharm El Sheikh — seven activities, in the catalogue but hidden

## What is where

```
site/          the website — this folder is what gets published
  index.html     the page itself: head, markup, nothing else
  css/           all of the styling
  js/            the code, in load order: catalogue, i18n, app, account, boot
  photos/        one photo per activity, as .avif, .webp and .jpg
  fonts/         the two fonts the site serves itself
  assets/        logo and app icon
api/           the backend — a Cloudflare Worker with a D1 database
  src/index.js   passkey accounts and activity reviews, one file
  schema.sql     the tables
  migrations/    changes to apply to a database that already exists
tests/
  site/          browser tests for the website
  api/           end-to-end test of accounts and reviews against a real Worker
docs/          how to do things — start with docs/architecture.md
```

The website is the front end and `api/` is the back end. They are deployed separately, by
different services, and neither knows anything about the other's files: the site talks to the
API over HTTPS and nothing else. You can work on one without touching the other.

**There is no build step anywhere.** The files in `site/` are served exactly as they are
written, and the Worker is one file of plain JavaScript. Nothing is compiled, bundled or
minified, so what you edit is what runs.

## Running it

The site on its own needs no install at all — open `site/index.html` in a browser. To serve it
the way GitHub Pages does, and to run the tests:

```sh
npm install                  # the test tooling only
npx playwright install chromium
npm start                    # the site on http://127.0.0.1:4173
npm test                     # the website's test suite
npm run checks               # what still needs doing, most urgent first
```

The site falls back to the live API, so sign-up and reviews work against production. To run the
backend locally too, see [docs/architecture.md](docs/architecture.md).

## Doing things

| I want to… | Read |
|---|---|
| understand how the pieces fit | [docs/architecture.md](docs/architecture.md) |
| add or change an activity, or its price | [docs/adding-an-activity.md](docs/adding-an-activity.md) |
| publish a change | [docs/deploying.md](docs/deploying.md) |
| change a colour, a font or the look | [docs/design-system.md](docs/design-system.md) |
| add or fix a translation | [docs/languages.md](docs/languages.md) |
| run or write a test | [docs/testing.md](docs/testing.md) |
| credit a photo | [docs/photo-credits.md](docs/photo-credits.md) |

## Status: prototype

- Prices, meeting points, coordinates and operator details are sample data.
- **A confirmed booking goes nowhere.** It is drawn on screen; no payment is taken and no
  operator is told. The footer says so. This is the one thing to fix before taking real
  bookings — `npm run checks` lists it.
- Accounts and reviews are real: they are stored in the D1 database behind the live Worker.
- `site/fonts/Langita-PersonalUse.woff2` is licensed for personal use only. See
  [docs/design-system.md](docs/design-system.md) before the site is used commercially.
