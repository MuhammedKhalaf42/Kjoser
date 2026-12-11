# Kjoser

A website where tourists browse and book adventure activities in Egypt: kayaking on the Nile, dune sandboarding, camel rides, cycling, diving and more.

- **On sale now:** Aswan, High Dam and Philae Temple
- **Listed, not on sale:** the other eight Aswan activities (shown with a "Soon" badge; `open: false` in `ACTIVITIES`)
- **Coming soon:** Sharm El Sheikh (7 activities; listed in the code but hidden)

It is a single page, `index.html`, with no build step. Open it in a browser, or serve the folder with any static host (for example GitHub Pages).

## Status: prototype

- Prices, meeting points, coordinates and operator details are sample data.
- Bookings are not stored and no payment is taken; the footer says so.

## Editing

All content lives in the script at the bottom of `index.html`:

- `ACTIVITIES`: the catalogue. Each activity's photo is `photos/<id>.jpg`, credited in `PHOTOS`.
- `SOON_CITIES`: cities shown as "Soon". Remove `"Sharm El Sheikh"` to open it.
- `open: false` on an activity: it keeps its card, marked "Soon", but can't be booked. Delete the flag to put it on sale. A whole city of them shows as a "Soon" city.
- `pricing: "group"` with `tiers`: one price for the whole boat, by group size. `groupFee` with `tiers`: a per-person price plus one charge per booking that steps up with the group (a bigger vehicle). `minTotal`: a floor on the per-person subtotal. Add-ons are `per: "person"`, `"booking"` or `"rider"`.
- `COUNTRIES`: add a country with `live: true` and give it activities.

## Design system

The look follows the Kjoser design system (brand v2): cyan `#00cee1` and yellow `#ffc300` on grey `#ededed`, teal `#5eb5b7` for bands, Marcellus for headings, Langita for the wordmark and tagline, Figtree for text and IBM Plex Mono for numbers.

- Colours, fonts, spacing and radii are CSS custom properties at the top of the `<style>` in `index.html`. Their names match the design system's tokens; change a colour there, not in individual rules.
- Cyan (`--accent`) is a fill with dark text on it; for cyan text, links and focus rings use `--accent-text`. Yellow text uses `--sun-text`.
- Brand files: `assets/kjoser-mark.svg` (also the favicon) and `assets/kjoser-app-icon.svg`.
- Hieroglyph frieze: a decorative strip under the header and above the footer, in brand yellow (`--brand-101`, #ffc300), set in Noto Sans Egyptian Hieroglyphs (Google Fonts, SIL OFL). It uses nature signs only (sun, star, water, desert hills, boat), never gods or people, and is hidden from screen readers.
- Text weights top out at semibold (600) for a lighter look.
- Page loader: a square panel (`#loader`) shows on first load and while switching between the list and an activity, until the top photos are in (at least 0.35 s, at most 2 s).

## Fonts

| File | Font | Licence |
|---|---|---|
| `fonts/Tarotheque.otf` | Tarotheque v1 | No longer used (headings moved to Marcellus); kept in case you want it back. Licence not stated in the file |
| `fonts/Langita-PersonalUse.otf` | Langita (personal-use edition) | **Personal use only.** Buy the commercial licence from the designer (behance.com/mhdafifersya) before the site goes public, or remove the file and set `--font-brand` to Marcellus |

Marcellus, Figtree and IBM Plex Mono load from Google Fonts (SIL Open Font License).

## Languages

The site works in English, Spanish and Chinese (Simplified). The EN / ES / 中文 switch in the top bar sets the language; the choice is saved in the browser, and on a first visit the site follows the browser's language.

- All interface text lives in the `STR` object in `index.html`, one block per language. Add a key to all three blocks.
- Translated activity text (title, description, inclusions, meeting point, add-ons) lives in `ACT_I18N`. The nine Aswan activities are translated; anything missing falls back to English.
- Spanish uses the same fonts as English. Chinese uses Noto Serif SC for headings and Noto Sans SC for body text, because the brand fonts have no Chinese characters.

## Tests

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

| File | Photographer | Licence | Source |
|---|---|---|---|
| `photos/aswan-elephantine-kayak.jpg` | Hananelmahmoudy123 | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:%D8%B1%D9%8A%D8%A7%D8%B6%D8%A9_%D8%A7%D9%84%D9%83%D9%8A%D8%A7%D9%83.jpg) |
| `photos/aswan-cataract-kayak.jpg` | David Broad | CC BY 3.0 | [source](https://commons.wikimedia.org/wiki/File:First_cataract_of_the_Nile_-_going_upriver_through_the_rocks_-_panoramio.jpg) |
| `photos/aswan-westbank-sandboard.jpg` | Gildas Guionnet | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Sand_dunes_on_the_West_bank_of_the_Nile,_North_of_Aswan_Botanical_Garden.jpg) |
| `photos/aswan-nubian-cycle.jpg` | Warren LeMay from Chicago, IL, United States | CC0 | [source](https://commons.wikimedia.org/wiki/File:Nubian_House,_Nagaa_Suhayl_Gharb,_AG,_EGY_(48026602843).jpg) |
| `photos/aswan-simeon-camel.jpg` | Vyacheslav Argenberg | CC BY 4.0 | [source](https://commons.wikimedia.org/wiki/File:Camels_in_Nubian_desert,_Aswan,_Egypt.jpg) |
| `photos/aswan-gym.jpg` | Nenad Stojkovic | CC BY 2.0 | [source](https://commons.wikimedia.org/wiki/File:Attractive_man_lifting_dumbbell_weight_for_exercise_in_fitness_gym.jpg) |
| `photos/aswan-felucca.jpg` | Christian-wittmann-1964 | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Feluke_vor_Elephantine.jpg) |
| `photos/aswan-nubian-village.jpg` | Hana Abdulla | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Camels_in_Nubian_Village.jpg) |
| `photos/aswan-highdam-philae.jpg` | Vyacheslav Argenberg | CC BY 4.0 | [source](https://commons.wikimedia.org/wiki/File:The_Temple_of_Isis_from_Philae,_Lake_Nasser,_Egypt.jpg) |
| `photos/sharm-rasmo-snorkel.jpg` | Fanny S Forsdik | CC BY-SA 3.0 | [source](https://commons.wikimedia.org/wiki/File:Hurghada_snorkelling_-_Egypt_-_panoramio.jpg) |
| `photos/sharm-try-dive.jpg` | Derek Keats from Johannesburg, South Africa | CC BY 2.0 | [source](https://commons.wikimedia.org/wiki/File:Coral,_fish_and_one_diver_(6165872709).jpg) |
| `photos/sharm-nabq-kayak.jpg` | Hatem Moushir | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Nabq_Protected_Area_,_photo_by_Hatem_Moushir_17.jpg) |
| `photos/sharm-desert-sandboard.jpg` | Diego Delso | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Sandboarding_en_el_valle_de_la_Muerte,_Chile,_2016-02-05,_DD_28.JPG) |
| `photos/sharm-sinai-hike.jpg` | Sara Nabih | CC BY-SA 4.0 | [source](https://commons.wikimedia.org/wiki/File:Sunrise_from_the_summit_of_Mount_Sinai_or_Gabal_Musa.jpg) |
| `photos/sharm-peace-cycle.jpg` | Marc Ryckaert | CC BY 3.0 | [source](https://commons.wikimedia.org/wiki/File:Naama_Bay_Promenade_R01.jpg) |
| `photos/sharm-naama-gym.jpg` | R. Henrik Nilsson | CC BY 4.0 | [source](https://commons.wikimedia.org/wiki/File:Health_club_in_Gothenburg_Sweden_in_March_2025.jpg) |
