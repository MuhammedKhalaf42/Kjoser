# Design system

The look follows the Kjoser design system (brand v2): cyan `#00cee1` and yellow `#ffc300` on grey `#ededed`, teal `#5eb5b7` for bands, Marcellus for headings, Langita for the wordmark and tagline, Figtree for text and IBM Plex Mono for numbers.

- Colours, fonts, spacing and radii are CSS custom properties at the top of `site/css/styles.css`. Their names match the design system's tokens; change a colour there, not in individual rules.
- Cyan (`--accent`) is a fill with dark text on it; for cyan text, links and focus rings use `--accent-text`. Yellow text uses `--sun-text`.
- Brand files: `site/assets/kjoser-mark.svg` (also the favicon) and `site/assets/kjoser-app-icon.svg`.
- Hieroglyph frieze: a decorative strip under the header and above the footer, in brand yellow (`--brand-101`, #ffc300), set in `site/fonts/kjoser-glyphs.woff2`, a 20-sign subset of Noto Sans Egyptian Hieroglyphs (SIL OFL). It uses nature signs only (sun, star, water, desert hills, boat), never gods or people, and is hidden from screen readers.
- Text weights top out at semibold (600) for a lighter look.
- Page loader: a square panel (`#loader`) shows on first load and while switching between the list and an activity, until the top photos are in (at least 0.35 s, at most 2 s).

## Fonts

| File | Font | Licence |
|---|---|---|
| `site/fonts/Tarotheque.otf` | Tarotheque v1 | No longer used (headings moved to Marcellus); kept in case you want it back. Licence not stated in the file |
| `site/fonts/Langita-PersonalUse.woff2` | Langita (personal-use edition), Latin subset — this is the one the page loads | **Personal use only.** Buy the commercial licence from the designer (behance.com/mhdafifersya) before the site goes public, or remove the file and set `--font-brand` to Marcellus |
| `site/fonts/Langita-PersonalUse.otf` | Langita, the original the WOFF2 is built from. Not loaded by the page; keep it if you need to rebuild | Same as above |
| `site/fonts/kjoser-glyphs.woff2` | Noto Sans Egyptian Hieroglyphs, 20-sign subset | SIL Open Font License 1.1 (`site/fonts/NotoSansEgyptianHieroglyphs-OFL.txt`) |

Marcellus, Figtree, IBM Plex Mono and the Chinese Noto faces load from Google Fonts (SIL Open Font License).

The hieroglyph face does not: the whole Noto Sans Egyptian Hieroglyphs webfont is about 270 KB for the handful of
signs this site shows, so `site/fonts/kjoser-glyphs.woff2` carries only those. It covers the six signs in `site/index.html`
(the frieze and the signed-out cartouche) and the sixteen in `GLYPHS` in `api/src/index.js`, which are the avatars
people get at sign-up. **Add a sign to either list and you must rebuild the subset**, or it shows as an empty box:

```sh
pip install fonttools brotli
curl -o noto-hiero.woff2 "$(curl -s 'https://fonts.googleapis.com/css2?family=Noto+Sans+Egyptian+Hieroglyphs' \
  | grep -o 'https://[^)]*\.woff2' | head -1)"
python3 -m fontTools.subset noto-hiero.woff2 --text='<every sign, pasted>' \
  --flavor=woff2 --no-hinting --output-file=site/fonts/kjoser-glyphs.woff2
```
