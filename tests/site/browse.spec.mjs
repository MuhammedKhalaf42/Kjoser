// The activity list: coming-soon gating, filters, search, sort, links, photos.
import { test, todo, expect, loadData } from "./helpers.mjs";

const { TYPES, LEVELS, ACTIVITIES, isOpen, cityLive } = loadData();
const live = ACTIVITIES.filter(isOpen);                 // on sale now
const listed = ACTIVITIES.filter(cityLive);             // shown on the page, on sale or marked Soon
const first = (a, b) => (isOpen(b) ? 1 : 0) - (isOpen(a) ? 1 : 0);   // what's on sale comes first
const cardIds = page => page.locator("#grid .card").evaluateAll(els => els.map(e => e.dataset.id));

todo("Coming-soon cities can't be browsed or booked", { p: "P0", fix: "Hide SOON_CITIES listings from the grid, search and direct #book- links" }, async ({ page }) => {
  await page.goto("/");
  const soon = ACTIVITIES.filter(a => !cityLive(a)).map(a => a.id);
  const shown = await cardIds(page);
  expect(shown.filter(id => soon.includes(id)), "coming-soon cards in the grid").toEqual([]);
  await page.fill("#q", "Sharm");
  await expect(page.locator("#count")).toHaveText("0 activities");
  await page.goto("/#book-sharm-try-dive");
  await page.reload();
  await expect(page.locator("#view-book"), "booking page for a coming-soon activity").toBeHidden();
});

todo("Every listed activity is shown, what's on sale first and most booked first", { p: "P1", fix: "Show every activity of a live city on load: the ones on sale first, each group sorted by popularity" }, async ({ page }) => {
  await page.goto("/");
  expect(await cardIds(page)).toEqual([...listed].sort((a, b) => first(a, b) || b.pop - a.pop).map(a => a.id));
  await expect(page.locator("#count")).toHaveText(`${listed.length} activities`);
});

todo("A listing that isn't on sale is marked Soon and can't be booked", { p: "P0", fix: "Give an activity with open: false a card with no link and a Soon badge, and keep its #book- link from opening" }, async ({ page }) => {
  const off = listed.filter(a => !isOpen(a));
  test.skip(!off.length, "everything listed is on sale");
  await page.goto("/");
  for (const a of off) {
    const card = page.locator(`#grid .card[data-id="${a.id}"]`);
    await expect(card, `${a.id} card`).toHaveClass(/\boff\b/);
    await expect(card, `${a.id} has no booking link`).not.toHaveAttribute("data-open", /./);
    await expect(card.locator(".soon"), `${a.id} Soon badge`).toBeVisible();
  }
  await page.goto(`/#book-${off[0].id}`);
  await page.reload();
  await expect(page.locator("#view-book"), "booking page for a listing that isn't on sale").toBeHidden();
});

todo("Activity chips only offer types that exist", { p: "P1", fix: "Only show activity-type chips that have live activities" }, async ({ page }) => {
  await page.goto("/");
  const expected = ["All activities", ...Object.keys(TYPES).filter(t => listed.some(a => a.type === t)).map(t => TYPES[t].label)];
  await expect(page.locator("#type-chips .chip")).toHaveText(expected);
});

todo("Type filter, search and 'Clear filters' work", { p: "P1", fix: "Fix filtering in renderGrid() or the reset button" }, async ({ page }) => {
  await page.goto("/");
  await page.click("#type-chips >> text=Kayaking");
  const kayaks = listed.filter(a => a.type === "kayaking").length;
  await expect(page.locator("#count")).toHaveText(`${kayaks} ${kayaks === 1 ? "activity" : "activities"}`);
  await expect(page.locator("#type-chips .chip", { hasText: "Kayaking" })).toHaveAttribute("aria-pressed", "true");
  await page.fill("#q", "zzz nothing");
  await expect(page.locator(".empty")).toBeVisible();
  await page.click("#reset");
  await expect(page.locator("#count")).toHaveText(`${listed.length} activities`);
  await expect(page.locator("#q")).toHaveValue("");
  const word = "felucca";   // matches one listing by title, whatever else is in the catalogue
  const hits = listed.filter(a => (a.title + " " + a.type).toLowerCase().includes(word)).length;
  await page.fill("#q", word);
  await expect(page.locator("#grid .card")).toHaveCount(hits);
});

todo("Sorting by duration and difficulty works", { p: "P1", fix: "Fix the sorters in renderGrid()" }, async ({ page }) => {
  await page.goto("/");
  await page.selectOption("#sort", "dur");
  expect(await cardIds(page), "Shortest first").toEqual([...listed].sort((a, b) => first(a, b) || a.hours - b.hours).map(a => a.id));
  await page.selectOption("#sort", "lvl");
  expect(await cardIds(page), "Easiest first").toEqual([...listed].sort((a, b) => first(a, b) || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || b.pop - a.pop).map(a => a.id));
});

todo("A #book- link opens that activity; an unknown one shows the list", { p: "P1", fix: "Fix the #book-<id> handling at the end of the script" }, async ({ page }) => {
  test.skip(!live.length, "nothing is on sale");
  await page.goto(`/#book-${live[0].id}`);
  await expect(page.locator("#view-book h1")).toHaveText(live[0].title);
  await expect(page).toHaveTitle(new RegExp(live[0].title.split(" ")[0]));
  await page.goto("/#book-not-a-real-id");
  await page.reload();
  await expect(page.locator("#view-list")).toBeVisible();
});

todo("Cards fall back to the drawn icon when a photo fails", { p: "P2", fix: "Keep the onerror fallback on card photos working" }, async ({ page }) => {
  await page.route("**/photos/*", r => r.abort());   // every format the <picture> can pick, not just the JPEG
  await page.goto("/");
  await expect(page.locator("#grid img.photo")).toHaveCount(0);
  await expect(page.locator("#grid .art.has-photo")).toHaveCount(0);
  await expect(page.locator("#grid .art svg.icon").first()).toBeVisible();
});

todo("Switching language keeps every page working and the prices the same", { p: "P0", fix: "Make tx() leave the pricing shape alone, and keep the price helpers tolerant of a fee with no tiers" }, async ({ page }) => {
  test.skip(!live.length, "nothing is on sale");
  const errs = [];
  page.on("pageerror", e => errs.push(String(e)));
  const langs = ["es", "zh", "en"];
  const total = () => page.locator("#summary").innerText().then(s => s.split("\n").pop().replace(/[^\d]/g, ""));

  // The grid, switched through every language while it is on screen
  await page.goto("/");
  for (const l of langs) {
    await page.click(`#lang-switch button[data-lang="${l}"]`);
    await expect(page.locator("#grid .card"), `cards in ${l}`).toHaveCount(listed.length);
  }

  // Every listing's booking panel: the total must not move when only the language does
  for (const a of live) {
    await page.click('#lang-switch button[data-lang="en"]');
    await page.goto(`/#book-${a.id}`);
    // Wait for this activity's panel before reading its total, or we read the previous one's
    await expect(page.locator("#view-book h1")).toHaveText(a.title);
    const due = await total();
    for (const l of langs) {
      await page.click(`#lang-switch button[data-lang="${l}"]`);
      await expect(page.locator("#view-book h1"), `title in ${l}`).not.toBeEmpty();
      expect(await total(), `${a.id} total in ${l}`).toBe(due);
    }
  }
  expect(errs, "Page errors while switching language").toEqual([]);
});
