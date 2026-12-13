import { test as base, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

export { expect };
export const ROOT = path.resolve(import.meta.dirname, "..");

// Block Google Fonts so the tests don't depend on the network.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await use(page);
  },
});

// A check whose failure becomes an item on the to-do list.
//   fix: what to do when it fails, written as an instruction
//   p:   P0 (bookings can be wrong), P1 (visitors hit it), P2 (polish), Launch (before real bookings)
export function todo(title, { fix, p = "P1" }, fn) {
  // Record where the check is written (not this helper) so the to-do list can point at it
  const where = new Error().stack.split("\n")[2].match(/checks\/[^:]+:\d+/)?.[0] ?? "";
  test(title, { annotation: [{ type: "fix", description: fix }, { type: "priority", description: p }, { type: "where", description: where }] }, fn);
}

// Throw one error listing every problem found, so the to-do list shows them all at once.
export function noProblems(problems, header) {
  if (problems.length) throw new Error(`${header}:\n` + problems.map(s => "• " + s).join("\n"));
}

// The catalogue constants from index.html, evaluated without a browser.
export function loadData() {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  const data = src.slice(0, src.indexOf("const $ ="));
  return vm.runInNewContext(data + ";({ COUNTRIES, SOON_CITIES, TYPES, LEVELS, ACTIVITIES, PHOTOS, isOpen, cityLive })", { navigator: { language: "en" } });
}

export const amount = s => Number(String(s).replace(/[^\d.]/g, ""));

export async function openActivity(page, id) {
  await page.goto("/");
  await page.locator(`[data-open="${id}"]`).click();
  await expect(page.locator("#book-form")).toBeVisible();
}

// The site stores a booking through the API before it confirms it, and these checks run against
// the files alone with no Worker behind them. This answers that one call, so the checks see the
// confirmation a guest would. Call it before pressing Confirm.
export async function stubBookings(page) {
  const sent = [];
  await page.route("**/bookings", async route => {
    const body = route.request().postDataJSON();
    sent.push(body);
    await route.fulfill({ status: 200, contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ ref: body.ref }) });
  });
  return sent;
}

export async function fillDetails(page, { name = "Sara Ahmed", email = "sara@example.com", phone = "+20 100 123 4567" } = {}) {
  await page.fill("#name", name);
  await page.fill("#email", email);
  await page.fill("#phone", phone);
}
