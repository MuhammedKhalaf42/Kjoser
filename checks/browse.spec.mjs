// The activity list: coming-soon gating, filters, search, sort, links, photos.
import { todo, expect, loadData } from "./helpers.mjs";

const { TYPES, LEVELS, ACTIVITIES, isOpen } = loadData();
const live = ACTIVITIES.filter(isOpen);
const cardIds = page => page.locator("#grid .card").evaluateAll(els => els.map(e => e.dataset.open));

todo("Coming-soon cities can't be browsed or booked", { p: "P0", fix: "Hide SOON_CITIES listings from the grid, search and direct #book- links" }, async ({ page }) => {
  await page.goto("/");
  const soon = ACTIVITIES.filter(a => !isOpen(a)).map(a => a.id);
  const shown = await cardIds(page);
  expect(shown.filter(id => soon.includes(id)), "coming-soon cards in the grid").toEqual([]);
  await page.fill("#q", "Sharm");
  await expect(page.locator("#count")).toHaveText("0 activities");
  await page.goto("/#book-sharm-try-dive");
  await page.reload();
  await expect(page.locator("#view-book"), "booking page for a coming-soon activity").toBeHidden();
});

todo("Every live activity is listed, most booked first", { p: "P1", fix: "Show every live activity on load, sorted by popularity" }, async ({ page }) => {
  await page.goto("/");
  expect(await cardIds(page)).toEqual([...live].sort((a, b) => b.pop - a.pop).map(a => a.id));
  await expect(page.locator("#count")).toHaveText(`${live.length} activities`);
});

todo("Activity chips only offer types that exist", { p: "P1", fix: "Only show activity-type chips that have live activities" }, async ({ page }) => {
  await page.goto("/");
  const expected = ["All activities", ...Object.keys(TYPES).filter(t => live.some(a => a.type === t)).map(t => TYPES[t].label)];
  await expect(page.locator("#type-chips .chip")).toHaveText(expected);
});

todo("Type filter, search and 'Clear filters' work", { p: "P1", fix: "Fix filtering in renderGrid() or the reset button" }, async ({ page }) => {
  await page.goto("/");
  await page.click("#type-chips >> text=Kayaking");
  const kayaks = live.filter(a => a.type === "kayaking").length;
  await expect(page.locator("#count")).toHaveText(`${kayaks} ${kayaks === 1 ? "activity" : "activities"}`);
  await expect(page.locator("#type-chips .chip", { hasText: "Kayaking" })).toHaveAttribute("aria-pressed", "true");
  await page.fill("#q", "zzz nothing");
  await expect(page.locator(".empty")).toBeVisible();
  await page.click("#reset");
  await expect(page.locator("#count")).toHaveText(`${live.length} activities`);
  await expect(page.locator("#q")).toHaveValue("");
  await page.fill("#q", "camel");
  await expect(page.locator("#grid .card")).toHaveCount(1);
});

todo("Sorting by duration and difficulty works", { p: "P1", fix: "Fix the sorters in renderGrid()" }, async ({ page }) => {
  await page.goto("/");
  await page.selectOption("#sort", "dur");
  expect(await cardIds(page), "Shortest first").toEqual([...live].sort((a, b) => a.hours - b.hours).map(a => a.id));
  await page.selectOption("#sort", "lvl");
  expect(await cardIds(page), "Easiest first").toEqual([...live].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || b.pop - a.pop).map(a => a.id));
});

todo("A #book- link opens that activity; an unknown one shows the list", { p: "P1", fix: "Fix the #book-<id> handling at the end of the script" }, async ({ page }) => {
  await page.goto("/#book-aswan-simeon-camel");
  await expect(page.locator("#view-book h1")).toHaveText("Camel ride to St Simeon Monastery");
  await expect(page).toHaveTitle(/St Simeon/);
  await page.goto("/#book-not-a-real-id");
  await page.reload();
  await expect(page.locator("#view-list")).toBeVisible();
});

todo("Cards fall back to the drawn icon when a photo fails", { p: "P2", fix: "Keep the onerror fallback on card photos working" }, async ({ page }) => {
  await page.route("**/photos/*.jpg", r => r.abort());
  await page.goto("/");
  await expect(page.locator("#grid img.photo")).toHaveCount(0);
  await expect(page.locator("#grid .art.has-photo")).toHaveCount(0);
  await expect(page.locator("#grid .art svg.icon").first()).toBeVisible();
});
