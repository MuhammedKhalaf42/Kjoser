# Adding or changing an activity

Everything about what Kjoser sells is in **`site/js/catalogue.js`**. Nothing in that file draws
anything, so you can change prices and listings without reading any of the code.

## The short version

1. Add an entry to `ACTIVITIES` in `site/js/catalogue.js`.
2. Put its photo in `site/photos/` as `<id>.avif`, `<id>.webp` and `<id>.jpg`, and add a credit
   to `PHOTOS` in the same file and a row in [photo-credits.md](photo-credits.md).
3. Add the id to `ACTIVITY_IDS` in `api/wrangler.jsonc`, so reviews work on it.
4. Translate it in `ACT_I18N` in `site/js/i18n.js` — see [languages.md](languages.md).
5. `npm run checks`. The checks know the catalogue and will tell you what is missing.

## A listing

```js
{ id: "aswan-highdam-philae", country: "EG", city: "Aswan", type: "culture",
  title: "High Dam and Philae Temple", price: 1200, cur: "EGP",
  hours: 4, level: "Easy", minAge: 0, group: 15, slots: ["08:00", "13:00"],
  season: "All year", pop: 94,
  blurb: "…one paragraph, what the visitor actually does…",
  includes: ["…one line each…"],
  meet: "…where to turn up…", coords: "24.0206° N, 32.8799° E" }
```

`id` is the key for everything else — the photo filenames, the translations, the reviews, the
share link `#book-<id>`. Once it is live, people have links with it in; don't rename it.

`type` must be a key of `TYPES`, `level` one of `LEVELS`, and `country` a code in `COUNTRIES`.
`pop` only sets the order under "Most popular". `group` is the largest group that can book.

## Prices

Per person is the default: `price` is per head.

| You want | Write |
|---|---|
| per person | `price: 2000` |
| per person, but never less than a floor | `price: 500, minTotal: 2000` |
| one price for the whole boat, by group size | `pricing: "group", tiers: [{ upTo: 4, price: 1800 }, { upTo: 8, price: 2600 }]` |
| nothing per head — the fees below are the whole price | `pricing: "booking"` |
| a charge made once per booking | `groupFees: [{ id: "boat", label: "Motorboat", price: 1000 }]` |
| …that steps up with the group | `groupFees: [{ id: "van", label: "Van", tiers: [{ upTo: 4, price: 600 }, { upTo: 10, price: 1100 }] }]` |
| pick one of several ways to get there | `choices: [{ id: "transport", label: "…", options: [{ id: "van", label: "…", cost: 600 }] }]` |
| an optional extra | `addons: [{ id: "lunch", label: "Lunch", price: 150, per: "person" }]` |

`tiers` must be in ascending `upTo` order; a group bigger than the last tier pays the last tier.
`per` on an add-on is `"person"`, `"booking"` or `"rider"` (charged for however many people take
it, counted separately). A flat `groupFees` entry has `price` and no `tiers` — don't give it an
empty `tiers: []`, which would make the pricing read it as tiered.

`booking.spec.mjs` works every total out again from the catalogue, independently of the page, so
a pricing mistake fails a check rather than reaching a customer.

## Photos

One picture per activity, in three formats side by side; the browser takes the first it knows.

```sh
# longest side 800px
magick in.jpg -resize 800x800\> -quality 72 site/photos/<id>.jpg
magick in.jpg -resize 800x800\> -quality 74 site/photos/<id>.webp
magick in.jpg -resize 800x800\> -quality 52 site/photos/<id>.avif
```

Then add the credit, with the picture's real pixel size — the `<img>` uses `w` and `h` as its
intrinsic size, which is what stops the page jumping as photos arrive:

```js
"<id>": { by: "Photographer", lic: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/…",
          w: 800, h: 533 }
```

Add `note: "not the venue"` if the picture is not of the actual place. Keep photos under 250 KB.
If a photo fails to load, the drawn icon underneath shows instead — nothing breaks.

## Taking something off sale

- `open: false` on a listing: it keeps its card, marked "Soon", and cannot be booked. Delete the
  flag to put it back on sale.
- `SOON_CITIES`: a whole city shown as "Soon". Remove `"Sharm El Sheikh"` from the list to open
  it.
- Deleting a listing outright: also delete its photos, its credit, its translations and its id
  from `ACTIVITY_IDS`, and remember any link anyone has to `#book-<id>` will stop working.

## A new country

Add it to `COUNTRIES` with `live: true` and give it listings. The Country and City rows appear
on their own once there is more than one to choose between.
