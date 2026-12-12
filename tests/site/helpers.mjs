import { test as base, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

export { expect };
// The repository root, and the published site inside it.
export const REPO = path.resolve(import.meta.dirname, "../..");
export const SITE = path.join(REPO, "site");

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
  const where = new Error().stack.split("\n")[2].match(/tests\/site\/[^:]+:\d+/)?.[0] ?? "";
  test(title, { annotation: [{ type: "fix", description: fix }, { type: "priority", description: p }, { type: "where", description: where }] }, fn);
}

// Throw one error listing every problem found, so the to-do list shows them all at once.
export function noProblems(problems, header) {
  if (problems.length) throw new Error(`${header}:\n` + problems.map(s => "• " + s).join("\n"));
}

// The catalogue, evaluated without a browser. It is its own file, so there is nothing to cut out.
export function loadData() {
  const src = fs.readFileSync(path.join(SITE, "js", "catalogue.js"), "utf8");
  return vm.runInNewContext(src + ";({ COUNTRIES, SOON_CITIES, TYPES, LEVELS, ACTIVITIES, PHOTOS, isOpen, cityLive })", { navigator: { language: "en" } });
}

export const amount = s => Number(String(s).replace(/[^\d.]/g, ""));

export async function openActivity(page, id) {
  await page.goto("/");
  await page.locator(`[data-open="${id}"]`).click();
  await expect(page.locator("#book-form")).toBeVisible();
}

export async function fillDetails(page, { name = "Sara Ahmed", email = "sara@example.com", phone = "+20 100 123 4567" } = {}) {
  await page.fill("#name", name);
  await page.fill("#email", email);
  await page.fill("#phone", phone);
}
