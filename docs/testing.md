# Tests

Three suites. All of them drive a real browser; none of them needs a server you have to start
yourself, except the API one.

```sh
npm install
npx playwright install chromium
```

If the machine already has a Chromium you would rather use, point `CHROME` at it and the suites
will use that instead of downloading another.

## `npm test` — the website's test suite

`tests/site/site.spec.js`, on a desktop screen and a Pixel 7. Filters, the booking flow, the
earliest bookable date across time zones, and the mobile "Book now" bar. Plain pass or fail —
this is the one to treat as a gate.

## `npm run checks` — what still needs doing

A wider set of checks in `tests/site/*.spec.mjs`. Each failure becomes an item on a to-do list,
most urgent first, saying what to fix and which check found it. The list is also written to
`test-results/TODO.md`.

It covers prices and totals worked out independently of the page, form validation, time zones,
the catalogue data, photos and credits, the mobile layout, accessibility in light and dark mode,
and launch readiness. **It is expected to fail** while anything is still outstanding — today
that is the booking hand-off, which has nowhere to send a confirmed booking.

Add one with `todo(title, { p, fix }, fn)` in any `tests/site/*.spec.mjs`. Priorities are `P0`
(a booking could be wrong), `P1` (visitors hit it), `P2` (polish) and `Launch` (before real
bookings). For Playwright's normal output instead of the list: `PW_REPORTER=list npm run checks`.

The data checks read `site/js/catalogue.js` directly, without a browser, so a pricing or
catalogue mistake is caught in milliseconds.

## `npm run test:api` — accounts and reviews, end to end

`tests/api/e2e.mjs` drives the real site against a real Worker with Chromium's virtual
authenticator, so passkey sign-up and login are exercised for real: sign up, log out, log back
in with no typing, post and edit and delete a review, a second person on another device, the
rating appearing on the card, deleting an account, and a stale token being dropped.

It needs the site and the Worker running first, and the site has to be reached as `localhost`,
because passkeys need a hostname:

```sh
PORT=8765 npm start        # terminal 1
npm run api:dev            # terminal 2
npm run test:api           # terminal 3
```

## In CI

`.github/workflows/checks.yml` runs the test suite and the API suite on every push and pull
request, and runs the checks for their to-do list, which it attaches to the run rather than
failing on.
