// Phone layout (390px wide): the sticky "Book now" bar, overflow, tap targets.
import { todo, expect, noProblems, fillDetails, loadData, stubBookings } from "./helpers.mjs";

const { ACTIVITIES, isOpen } = loadData();
const ID = (ACTIVITIES.filter(isOpen)[0] || {}).id;   // whatever is on sale

const tooSmall = (page, selector, min) => page.locator(selector).evaluateAll((els, min) =>
  els.filter(e => e.getClientRects().length).map(e => [e, e.getBoundingClientRect()])
    .filter(([, r]) => r.height < min)
    .map(([e, r]) => `${e.id ? "#" + e.id : e.className || e.tagName} "${e.textContent.trim().slice(0, 20)}" is ${Math.round(r.height)}px tall`), min);

todo("Nothing scrolls sideways on a phone", { p: "P1", fix: "Find the element wider than the screen at 390px and let it wrap or shrink" }, async ({ page }) => {
  const problems = [];
  for (const url of ["/", `/#book-${ID}`]) {
    await page.goto(url);
    const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    if (sw > w) problems.push(`${url}: page is ${sw}px wide on a ${w}px screen`);
  }
  noProblems(problems, "Sideways scrolling");
});

todo("'Book now' bar jumps to the form and then gets out of the way", { p: "P1", fix: "Fix the mobile 'Book now' bar (#mbar): it should bring the booking form on screen and then hide" }, async ({ page }) => {
  await page.goto(`/#book-${ID}`);
  const bar = page.locator("#mbar");
  await expect(bar).toBeVisible();
  await expect(bar).not.toHaveClass(/off/);
  await page.click("#mbar-go");
  await expect(page.locator("#panel"), "booking form after tapping Book now").toBeInViewport();
  await expect(bar).toHaveClass(/off/);
});

todo("'Book now' bar is gone after booking", { p: "P1", fix: "Hide #mbar once the booking is confirmed" }, async ({ page }) => {
  await page.goto(`/#book-${ID}`);
  await stubBookings(page);
  await fillDetails(page);
  await page.click("button[type=submit]");
  await expect(page.locator(".confirm")).toBeVisible();
  await expect(page.locator("#mbar")).toBeHidden();
});

todo("Booking controls are at least 44px tall", { p: "P1", fix: "Make booking-form controls at least 44px tall so they're easy to tap" }, async ({ page }) => {
  await page.goto(`/#book-${ID}`);
  noProblems(await tooSmall(page, "#minus, #plus, .slot span, .addon, #book-form button[type=submit], #mbar-go, #date, #name, #email, #phone", 44), "Small tap targets on the booking page");
});

todo("List page controls are at least 44px tall", { p: "P2", fix: "Make filter chips, search and sort at least 44px tall on phones" }, async ({ page }) => {
  await page.goto("/");
  noProblems(await tooSmall(page, ".chip, #q, #sort", 44), "Small tap targets on the list page");
});
