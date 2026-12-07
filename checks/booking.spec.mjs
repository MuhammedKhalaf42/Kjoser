// The booking form: price, validation, dates, confirmation and navigation.
import { test, todo, expect, amount, openActivity, fillDetails } from "./helpers.mjs";

const total = page => page.locator("#summary .total span").last().textContent().then(amount);

todo("Total adds per-person and per-booking add-ons correctly", { p: "P0", fix: "Fix the price total in renderBooking() update(): 2 × 900 + dry bag 2 × 100 + pickup 250 should be 2,250" }, async ({ page }) => {
  await openActivity(page, "aswan-elephantine-kayak");
  expect(await total(page), "2 people, no add-ons").toBe(1800);
  await page.check("#ad-dry");
  await page.check("#ad-pickup");
  expect(await total(page), "2 people + dry bag (per person) + pickup (per booking)").toBe(2250);
  await page.click("#plus");
  expect(await total(page), "3 people + both add-ons").toBe(3 * 900 + 3 * 100 + 250);
  await page.uncheck("#ad-dry");
  expect(await total(page), "3 people + pickup").toBe(3 * 900 + 250);
});

todo("People stepper stops at 1 and at the group size", { p: "P0", fix: "Keep the people stepper between 1 and the activity's group size" }, async ({ page }) => {
  await openActivity(page, "aswan-gym"); // group of 4
  await page.click("#minus");
  await expect(page.locator("#people")).toHaveText("1");
  await expect(page.locator("#minus")).toBeDisabled();
  for (let i = 0; i < 5; i++) if (await page.locator("#plus").isEnabled()) await page.click("#plus");
  await expect(page.locator("#people")).toHaveText("4");
  await expect(page.locator("#plus")).toBeDisabled();
});

todo("Empty form shows an error on every required field", { p: "P0", fix: "Show an error for each missing field and focus the first one when the form is submitted empty" }, async ({ page }) => {
  await openActivity(page, "aswan-gym");
  await page.click("button[type=submit]");
  for (const f of ["name", "email", "phone"]) await expect(page.locator(`#e-${f}`), `error under ${f}`).not.toBeEmpty();
  await expect(page.locator("#name")).toBeFocused();
  await expect(page.locator(".confirm")).toHaveCount(0);
});

todo("Bad email and short phone are rejected, then accepted once fixed", { p: "P0", fix: "Fix email/phone validation in the submit handler" }, async ({ page }) => {
  await openActivity(page, "aswan-gym");
  await fillDetails(page, { email: "sara@example", phone: "12345" });
  await page.click("button[type=submit]");
  await expect(page.locator("#e-email")).toContainText("email");
  await expect(page.locator("#e-phone")).toContainText("phone");
  await expect(page.locator("#email")).toBeFocused();
  await fillDetails(page);
  await page.click("button[type=submit]");
  await expect(page.locator(".confirm")).toBeVisible();
});

todo("A past date is rejected", { p: "P0", fix: "Reject dates outside tomorrow…6 months in the submit handler" }, async ({ page }) => {
  await openActivity(page, "aswan-gym");
  await fillDetails(page);
  await page.locator("#date").evaluate(el => { el.value = "2020-01-01"; });
  await page.click("button[type=submit]");
  await expect(page.locator("#e-date")).not.toBeEmpty();
  await expect(page.locator(".confirm")).toHaveCount(0);
});

// Cairo at 00:30 is still yesterday in UTC; New York at 20:30 is already tomorrow in UTC.
for (const [tz, local, instant] of [
  ["Africa/Cairo", "00:30 on 7 Dec", "2026-12-06T22:30:00Z"],
  ["America/New_York", "20:30 on 7 Dec", "2026-12-08T01:30:00Z"],
]) {
  test.describe(() => {
    test.use({ timezoneId: tz });
    todo(`Earliest bookable date is local tomorrow (${tz}, ${local})`, {
      p: "P0",
      fix: "Fix isoDate() in index.html: toISOString() uses UTC, so the earliest date is wrong around midnight. Build YYYY-MM-DD from getFullYear/getMonth/getDate",
    }, async ({ page }) => {
      await page.clock.setFixedTime(new Date(instant));
      await page.goto("/#book-aswan-gym");
      await expect(page.locator("#date"), `In ${tz} at ${local} the earliest date should be 8 Dec`).toHaveAttribute("min", "2026-12-08");
      await expect(page.locator("#date"), "and the default date should be 8 Dec").toHaveValue("2026-12-08");
    });
  });
}

todo("Confirmation repeats what was booked", { p: "P0", fix: "Fix the confirmation panel so it shows the chosen time, people, add-ons, total and a KJ-XXXX-EG reference" }, async ({ page }) => {
  await openActivity(page, "aswan-elephantine-kayak");
  await page.check("text=15:30");
  await page.click("#plus");
  await page.check("#ad-pickup");
  await fillDetails(page, { name: "  Sara Ahmed " });
  await page.click("button[type=submit]");
  const c = page.locator(".confirm");
  await expect(c.locator("h2")).toHaveText("You're booked, Sara.");
  await expect(c.locator(".ref")).toHaveText(/^KJ-[A-Z0-9]{4}-EG$/);
  await expect(c).toContainText("15:30");
  await expect(c.locator(".row", { hasText: "People" })).toContainText("3");
  await expect(c).toContainText("Hotel pickup (Aswan)");
  expect(await c.locator(".total span").last().textContent().then(amount)).toBe(3 * 900 + 250);
});

todo("'Find another activity' returns to the list", { p: "P1", fix: "Make the confirmation's 'Find another activity' button go back to the list" }, async ({ page }) => {
  await openActivity(page, "aswan-gym");
  await fillDetails(page);
  await page.click("button[type=submit]");
  await page.click("text=Find another activity");
  await expect(page.locator("#view-list")).toBeVisible();
  await expect(page).toHaveTitle("Kjoser Activities");
});

todo("The address bar shows a shareable link for the open activity", { p: "P1", fix: "Set location.hash to #book-<id> (history.pushState) when an activity opens, so the link can be copied and shared" }, async ({ page }) => {
  await openActivity(page, "aswan-gym");
  expect(page.url(), "URL after opening the gym pass").toMatch(/#book-aswan-gym$/);
});

todo("The browser Back button returns to the list", { p: "P1", fix: "Listen for popstate/hashchange so Back goes from a booking page to the list instead of leaving the site" }, async ({ page }) => {
  await openActivity(page, "aswan-gym");
  await page.goBack();
  await expect(page.locator("#view-list"), "list after pressing Back").toBeVisible({ timeout: 2000 });
});

todo("A confirmed booking is sent somewhere", { p: "Launch", fix: "Send bookings to a backend or form service so the operator receives them, then remove the 'demo' footer" }, async ({ page }) => {
  const sent = [];
  page.on("request", r => { if (r.method() !== "GET") sent.push(r.url()); });
  await openActivity(page, "aswan-gym");
  await fillDetails(page);
  await page.click("button[type=submit]");
  await page.waitForTimeout(500);
  expect(sent, "Requests sent on confirm (none: the booking only exists on screen)").not.toEqual([]);
});
