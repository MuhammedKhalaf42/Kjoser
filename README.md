# Kjoser

A website where tourists browse and book adventure activities in Egypt: kayaking on the Nile, dune sandboarding, camel rides, cycling, diving and more.

- **On sale now:** Aswan — High Dam and Philae Temple, Sunset felucca sail, Nubian village visit, Sunset tea at the Old Cataract
- **Listed, not on sale:** the other four Aswan activities (shown with a "Soon" badge; `open: false` in `ACTIVITIES`)
- **Coming soon:** Sharm El Sheikh (7 activities; listed in the code but hidden)

It is a single page, `index.html`, with no build step. Open it in a browser, or serve the folder with any static host (for example GitHub Pages).

## Status: prototype

- Prices, meeting points, coordinates and operator details are sample data.
- No payment is taken; guests pay the operator on the day.
- Guests send a booking request. The API saves it (see `api/README.md`), alerts the operator, and the guest's page
  shows whether it was accepted.
- Optional: put the operator's number in `WHATSAPP_NUMBER` at the top of the script in `index.html` and the
  confirmation also offers a "Send on WhatsApp" button. It is hidden while the number is the placeholder.

## Editing

All content lives in the script at the bottom of `index.html`:

- `ACTIVITIES`: the catalogue. Each activity's photo is `photos/<id>.jpg`, credited in `PHOTOS`.
  The same picture also ships as `photos/<id>.avif` and `photos/<id>.webp`; the `<picture>` in `art()` offers
  all three and the browser takes the first it understands. One credit covers all three files. Keep them in step:
  if you replace a photo, write out all three (longest side 800 px, JPEG q72 / WebP q74 / AVIF q52) and give
  `PHOTOS` the new `w` and `h`, which the `<img>` uses as its intrinsic size.
- `SOON_CITIES`: cities shown as "Soon". Remove `"Sharm El Sheikh"` to open it.
- `open: false` on an activity: it keeps its card, marked "Soon", but can't be booked. Delete the flag to put it on sale. A whole city of them shows as a "Soon" city.
- `pricing: "group"` with `tiers`: one price for the whole boat, by group size. `groupFee` with `tiers`: a per-person price plus one charge per booking that steps up with the group (a bigger vehicle). `minTotal`: a floor on the per-person subtotal. Add-ons are `per: "person"`, `"booking"` or `"rider"`. Prices are fixed US dollar figures (`cur: "USD"`) in every language; nothing converts them live. After changing a price, a start time or `open`, run `npm run catalog` in `api/`, or the API refuses bookings at the new price.
- `slots` are fixed start times. For a trip that has to catch the sunset, leave `slots` empty and set `beforeSunset` to the minutes before sunset it should leave; the start time then follows the date the guest picks.
- `COUNTRIES`: add a country with `live: true` and give it activities.

## Design system

The look follows the Kjoser design system (brand v2): cyan `#00cee1` and yellow `#ffc300` on grey `#ededed`, teal `#5eb5b7` for bands, Marcellus for headings, Langita for the wordmark and tagline, Figtree for text and IBM Plex Mono for numbers.

- Colours, fonts, spacing and radii are CSS custom properties at the top of the `<style>` in `index.html`. Their names match the design system's tokens; change a colour there, not in individual rules.
- Cyan (`--accent`) is a fill with dark text on it; for cyan text, links and focus rings use `--accent-text`. Yellow text uses `--sun-text`.
- Brand files: `assets/kjoser-mark.svg` (also the favicon) and `assets/kjoser-app-icon.svg`.
- Hieroglyph frieze: a decorative strip under the header and above the footer, in brand yellow (`--brand-101`, #ffc300), set in `fonts/kjoser-glyphs.woff2`, a 20-sign subset of Noto Sans Egyptian Hieroglyphs (SIL OFL). It uses nature signs only (sun, star, water, desert hills, boat), never gods or people, and is hidden from screen readers.
- Text weights top out at semibold (600) for a lighter look.
- Page loader: a square panel (`#loader`) shows on first load and while switching between the list and an activity, until the top photos are in (at least 0.35 s, at most 2 s).

## Fonts

| File | Font | Licence |
|---|---|---|
| `fonts/Tarotheque.otf` | Tarotheque v1 | No longer used (headings moved to Marcellus); kept in case you want it back. Licence not stated in the file |
| `fonts/Langita-PersonalUse.woff2` | Langita (personal-use edition), Latin subset — this is the one the page loads | **Personal use only.** Buy the commercial licence from the designer (behance.com/mhdafifersya) before the site goes public, or remove the file and set `--font-brand` to Marcellus |
| `fonts/Langita-PersonalUse.otf` | Langita, the original the WOFF2 is built from. Not loaded by the page; keep it if you need to rebuild | Same as above |
| `fonts/kjoser-glyphs.woff2` | Noto Sans Egyptian Hieroglyphs, 20-sign subset | SIL Open Font License 1.1 (`fonts/NotoSansEgyptianHieroglyphs-OFL.txt`) |

Marcellus, Figtree, IBM Plex Mono and the Chinese Noto faces load from Google Fonts (SIL Open Font License).

The hieroglyph face does not: the whole Noto Sans Egyptian Hieroglyphs webfont is about 270 KB for the handful of
signs this site shows, so `fonts/kjoser-glyphs.woff2` carries only those. It covers the six signs in `index.html`
(the frieze and the signed-out cartouche) and the sixteen in `GLYPHS` in `api/src/index.js`, which are the avatars
people get at sign-up. **Add a sign to either list and you must rebuild the subset**, or it shows as an empty box:

```sh
pip install fonttools brotli
curl -o noto-hiero.woff2 "$(curl -s 'https://fonts.googleapis.com/css2?family=Noto+Sans+Egyptian+Hieroglyphs' \
  | grep -o 'https://[^)]*\.woff2' | head -1)"
python3 -m fontTools.subset noto-hiero.woff2 --text='<every sign, pasted>' \
  --flavor=woff2 --no-hinting --output-file=fonts/kjoser-glyphs.woff2
```

## Languages

The site works in English, Spanish and Chinese (Simplified). The EN / ES / 中文 switch in the top bar sets the language; the choice is saved in the browser, and on a first visit the site follows the browser's language.

- All interface text lives in the `STR` object in `index.html`, one block per language. Add a key to all three blocks.
- Translated activity text (title, description, inclusions, meeting point, add-ons) lives in `ACT_I18N`. The seven Aswan activities are translated; anything missing falls back to English.
- Spanish uses the same fonts as English. Chinese uses Noto Serif SC for headings and Noto Sans SC for body text, because the brand fonts have no Chinese characters.

## Tests

GitHub runs every test below on each pull request and each change to `main` (`.github/workflows/checks.yml`). Don't merge a pull request with a red cross on **Website** or **Bookings and accounts**.

Browser tests (Playwright) check the filters, the booking flow and the mobile "Book now" bar on a desktop and a phone screen. The site itself needs no install; this is only for the tests:

```sh
npm install
npx playwright install chromium
npm test
```

### To-do list

`npm run todo` runs a wider set of checks in `checks/` and prints what still needs doing, most urgent first. It covers prices and totals, form validation, time zones, the catalogue data, photos and credits, mobile layout, accessibility in light and dark mode, and launch readiness. It also saves the list to `test-results/TODO.md`. Each item says what to fix, what the check found, and which check to look at. Add a check with `todo(title, { p, fix }, fn)` in any `checks/*.spec.mjs` file. Priorities are `P0`, `P1`, `P2` and `Launch`.

## Photo credits

All photos come from Wikimedia Commons under the licences below. CC BY-SA photos must keep the same licence if you modify them.
Each row covers the `.jpg` and its `.avif` and `.webp` twins: all three are the same picture, resized and re-encoded for the web.

| File | Photographer | Licence | Source |
|---|---|---|---|
| `photos/aswan-elephantine-kayak.jpg` | Hananelmahmoudy123 | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:%D8%B1%D9%8A%D8%A7%D8%B6%D8%A9_%D8%A7%D9%84%D9%83%D9%8A%D8%A7%D9%83.jpg) |
| `photos/aswan-cataract-kayak.jpg` | David Broad | CC BY 3.0 | [source](https://commons.wikimedia.org/wiki/File:First_cataract_of_the_Nile_-_going_upriver_through_the_rocks_-_panoramio.jpg) |
| `photos/aswan-westbank-sandboard.jpg` | Gildas Guionnet | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Sand_dunes_on_the_West_bank_of_the_Nile,_North_of_Aswan_Botanical_Garden.jpg) |
| `photos/aswan-gym.jpg` | Nenad Stojkovic | CC BY 2.0 | [source](https://commons.wikimedia.org/wiki/File:Attractive_man_lifting_dumbbell_weight_for_exercise_in_fitness_gym.jpg) |
| `photos/aswan-cataract-tea.jpg` | Sigurd Gartmann | CC BY-SA 2.0 | [source](https://commons.wikimedia.org/wiki/File:Old_Cataract_Hotel,_Aswan-2365535038.jpg) |
| `photos/aswan-sunset-felucca.jpg` | Jorge Láscar | CC BY 2.0 | [source](https://commons.wikimedia.org/wiki/File:Feluccas_and_The_Nile_at_sunset_(14284288808).jpg) |
| `photos/aswan-nubian-village.jpg` | Hana Abdulla | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Camels_in_Nubian_Village.jpg) |
| `photos/aswan-highdam-philae.jpg` | Vyacheslav Argenberg | CC BY 4.0 | [source](https://commons.wikimedia.org/wiki/File:The_Temple_of_Isis_from_Philae,_Lake_Nasser,_Egypt.jpg) |
| `photos/sharm-rasmo-snorkel.jpg` | Fanny S Forsdik | CC BY-SA 3.0 | [source](https://commons.wikimedia.org/wiki/File:Hurghada_snorkelling_-_Egypt_-_panoramio.jpg) |
| `photos/sharm-try-dive.jpg` | Derek Keats from Johannesburg, South Africa | CC BY 2.0 | [source](https://commons.wikimedia.org/wiki/File:Coral,_fish_and_one_diver_(6165872709).jpg) |
| `photos/sharm-nabq-kayak.jpg` | Hatem Moushir | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Nabq_Protected_Area_,_photo_by_Hatem_Moushir_17.jpg) |
| `photos/sharm-desert-sandboard.jpg` | Diego Delso | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Sandboarding_en_el_valle_de_la_Muerte,_Chile,_2016-02-05,_DD_28.JPG) |
| `photos/sharm-sinai-hike.jpg` | Sara Nabih | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Sunrise_from_the_summit_of_Mount_Sinai_or_Gabal_Musa.jpg) |
| `photos/sharm-peace-cycle.jpg` | Marc Ryckaert | CC BY 3.0 | [source](https://commons.wikimedia.org/wiki/File:Naama_Bay_Promenade_R01.jpg) |
| `photos/sharm-naama-gym.jpg` | R. Henrik Nilsson | CC BY 4.0 | [source](https://commons.wikimedia.org/wiki/File:Health_club_in_Gothenburg_Sweden_in_March_2025.jpg) |
