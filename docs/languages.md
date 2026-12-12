# Languages

The site works in English, Spanish and Chinese (Simplified). The EN / ES / 中文 switch in the top bar sets the language; the choice is saved in the browser, and on a first visit the site follows the browser's language.

- All interface text lives in the `STR` object in `site/js/i18n.js`, one block per language. Add a key to all three blocks.
- Translated activity text (title, description, inclusions, meeting point, add-ons) lives in `ACT_I18N`, in the same file. The eight Aswan activities are translated; anything missing falls back to English.
- Spanish uses the same fonts as English. Chinese uses Noto Serif SC for headings and Noto Sans SC for body text, because the brand fonts have no Chinese characters.

## Adding a key

Add it to `en`, `es` and `zh` in `STR` in `site/js/i18n.js`. A key present in one language
and missing from another falls back to English, which is easy to miss, so `npm run checks` compares
the three sets and reports any that do not match.

A value can be a string, or a function when the text has to take a number or a name:
`reviewCount: n => n === 1 ? "1 review" : `${n} reviews``.

## Checking a translation

Translations get read by machines and typed by hand, so they are worth looking at in the
browser rather than only in the file:

```sh
npm start
# then click ES and 中文 in the top bar, and open a booking page in each
```

The checks switch all three languages on every page and confirm the prices come out the same in
each, because a translation bug that changes a total is worse than one that reads badly.
