// Accessibility: axe-core WCAG 2.2 AA scan of each view in light and dark, plus keyboard use.
import AxeBuilder from "@axe-core/playwright";
import { test, todo, expect, noProblems, fillDetails, loadData, stubBookings } from "./helpers.mjs";

const { ACTIVITIES, isOpen } = loadData();
const ID = (ACTIVITIES.filter(isOpen)[0] || {}).id;   // whatever is on sale

// Load each view fresh: going from one #book- link to another only changes the hash and the page doesn't re-render.
const fresh = async (page, url) => { await page.goto("about:blank"); await page.goto(url); };
const views = {
  "list": async page => fresh(page, "/"),
  "booking": async page => fresh(page, `/#book-${ID}`),
  "booking with errors": async page => { await fresh(page, `/#book-${ID}`); await page.click("button[type=submit]"); },
  "confirmation": async page => { await fresh(page, `/#book-${ID}`); await stubBookings(page); await fillDetails(page); await page.click("button[type=submit]"); await expect(page.locator(".confirm")).toBeVisible(); },
};

// One check for every page in both colour schemes; each problem is listed once with the pages it's on.
todo("No WCAG 2.2 AA problems on any page, light or dark", { p: "P1", fix: "Fix the accessibility problems axe found (each line says what and where)" }, async ({ page }) => {
  test.setTimeout(60_000); // 8 full-page scans
  const found = new Map();
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [name, go] of Object.entries(views)) {
      await go(page);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      for (const v of violations) {
        const targets = [...new Set(v.nodes.map(n => n.target.join(" ")))].slice(0, 4).join(", ");
        const key = `${v.id}|${targets}`;
        const f = found.get(key) || { text: `${v.help} [${v.id}, ${v.impact}] on ${targets}`, pages: [] };
        f.pages.push(`${name} (${scheme})`);
        found.set(key, f);
      }
    }
  }
  const all = Object.keys(views).length * 2;
  noProblems([...found.values()].map(f => `${f.text}: ${f.pages.length === all ? "every page" : f.pages.join(", ")}`), "axe found");
});

todo("An activity can be opened and booked with the keyboard only", { p: "P1", fix: "Make sure cards, slots, stepper and the submit button are reachable and usable with Tab/Enter/Space" }, async ({ page }) => {
  await page.goto("/");
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.activeElement?.matches(".card"))); i++) await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.matches(".card")), "a card can be reached with Tab").toBe(true);
  await page.keyboard.press("Enter");
  await expect(page.locator("#book-form")).toBeVisible();
  await stubBookings(page);
  await fillDetails(page);
  await page.focus("#phone");
  for (let i = 0; i < 10 && !(await page.evaluate(() => document.activeElement?.type === "submit")); i++) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator(".confirm")).toBeVisible();
});
