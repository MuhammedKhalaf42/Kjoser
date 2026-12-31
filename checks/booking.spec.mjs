// The booking form: price, validation, dates, confirmation and navigation.
// The checks run against whatever is on sale (isOpen), so turning listings on or off doesn't break them.
import { test, todo, expect, amount, noProblems, openActivity, fillDetails, loadData, stubBookings } from "./helpers.mjs";
import { quote } from "../api/src/pricing.js";
import { catalog as buildCatalog } from "../api/build-catalog.mjs";

const { ACTIVITIES, isOpen } = loadData();
const live = ACTIVITIES.filter(isOpen);
const A = live.find(a => (a.groupFees || []).length) || live.find(a => a.addons.some(o => o.per === "booking")) || live[0];
const ID = A && A.id;

const total = page => page.locator("#summary .total span").last().textContent().then(amount);
// What the page should charge, worked out from the catalogue independently of index.html
const perBooking = n => (A.groupFees || []).reduce((sum, f) =>
  sum + (f.tiers ? (f.tiers.find(x => n <= x.upTo) || f.tiers.at(-1)).price : f.price), 0);
const base = n => A.pricing === "group" ? (A.tiers.find(x => n <= x.upTo) || A.tiers.at(-1)).price
  : A.pricing === "booking" ? 0
  : Math.max(A.minTotal || 0, A.price * n);
const due = n => base(n) + perBooking(n);

todo("Total adds per-person, per-booking and vehicle charges correctly", { p: "P0", fix: "Fix the price total in renderBooking() update(): per-person price × people, plus the groupFee tier for the group size, plus each add-on" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  await openActivity(page, ID);
  expect(await total(page), "2 people, no add-ons").toBeCloseTo(due(2), 2);
  await page.click("#plus");
  expect(await total(page), "3 people, no add-ons").toBeCloseTo(due(3), 2);
  for (const o of A.addons.filter(o => o.per !== "rider")) {
    await page.check("#ad-" + o.id);
    expect(await total(page), `3 people + ${o.id} (per ${o.per})`).toBeCloseTo(due(3) + (o.per === "person" ? o.price * 3 : o.price), 2);
    await page.uncheck("#ad-" + o.id);
  }
  expect(await total(page), "back to 3 people with no add-ons").toBeCloseTo(due(3), 2);
});

todo("The High Dam and Philae trip charges the prices we quote", { p: "P0", fix: "Check aswan-highdam-philae in ACTIVITIES: 20 per person for the two tickets, transport 49 / 59 / 99 by group size, helper 19 per booking (US dollars)" }, async ({ page }) => {
  const a = live.find(x => x.id === "aswan-highdam-philae");
  test.skip(!a, "the High Dam and Philae trip is not on sale");
  await openActivity(page, a.id);
  expect(await total(page), "2 people: tickets 40 + limousine 49").toBe(89);
  await page.click("#plus");
  expect(await total(page), "3 people: tickets 60 + Hiace 59").toBe(119);
  await page.check("#ad-helper");
  expect(await total(page), "3 people + helper").toBe(138);
  await page.uncheck("#ad-helper");
  for (let i = 3; i < 9; i++) await page.click("#plus");
  expect(await total(page), "9 people: tickets 180 + minibus 99").toBe(279);
});

todo("People stepper stops at 1 and at the group size", { p: "P0", fix: "Keep the people stepper between 1 and the activity's group size" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  await openActivity(page, ID);
  await page.click("#minus");
  await expect(page.locator("#people")).toHaveText("1");
  await expect(page.locator("#minus")).toBeDisabled();
  for (let i = 1; i < A.group + 2; i++) if (await page.locator("#plus").isEnabled()) await page.click("#plus");
  await expect(page.locator("#people")).toHaveText(String(A.group));
  await expect(page.locator("#plus")).toBeDisabled();
});

todo("Empty form shows an error on every required field", { p: "P0", fix: "Show an error for each missing field and focus the first one when the form is submitted empty" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  await openActivity(page, ID);
  await page.click("button[type=submit]");
  for (const f of ["name", "email", "phone"]) await expect(page.locator(`#e-${f}`), `error under ${f}`).not.toBeEmpty();
  await expect(page.locator("#name")).toBeFocused();
  await expect(page.locator(".confirm")).toHaveCount(0);
});

todo("Bad email and short phone are rejected, then accepted once fixed", { p: "P0", fix: "Fix email/phone validation in the submit handler" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  await openActivity(page, ID);
  await fillDetails(page, { email: "sara@example", phone: "12345" });
  await page.click("button[type=submit]");
  await expect(page.locator("#e-email")).toContainText("email");
  await expect(page.locator("#e-phone")).toContainText("phone");
  await expect(page.locator("#email")).toBeFocused();
  await stubBookings(page);
  await fillDetails(page);
  await page.click("button[type=submit]");
  await expect(page.locator(".confirm")).toBeVisible();
});

todo("A past date is rejected", { p: "P0", fix: "Reject dates outside tomorrow…6 months in the submit handler" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  await openActivity(page, ID);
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
      test.skip(!ID, "nothing is on sale");
      await page.clock.setFixedTime(new Date(instant));
      await page.goto(`/#book-${ID}`);
      await expect(page.locator("#date"), `In ${tz} at ${local} the earliest date should be 8 Dec`).toHaveAttribute("min", "2026-12-08");
      await expect(page.locator("#date"), "and the default date should be 8 Dec").toHaveValue("2026-12-08");
    });
  });
}

todo("Confirmation repeats what was booked", { p: "P0", fix: "Fix the confirmation panel so it shows the chosen time, people, add-ons, total and a KJ-XXXX-EG reference" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  const slot = A.slots.at(-1), extra = A.addons.find(o => o.per === "booking");
  await openActivity(page, ID);
  await page.check(`text=${slot}`);
  await page.click("#plus");
  if (extra) await page.check("#ad-" + extra.id);
  await stubBookings(page);
  await fillDetails(page, { name: "  Sara Ahmed " });
  await page.click("button[type=submit]");
  const c = page.locator(".confirm");
  await expect(c.locator("h2")).toHaveText("Request sent, Sara.");
  await expect(c.locator(".ref")).toHaveText(/^KJ-[A-Z0-9]{4}-EG$/);
  await expect(c).toContainText(slot);
  await expect(c.locator(".row", { hasText: "People" })).toContainText("3");
  if (extra) await expect(c).toContainText(extra.label);
  expect(await c.locator(".total span").last().textContent().then(amount)).toBeCloseTo(due(3) + (extra ? extra.price : 0), 2);
});

todo("'Find another activity' returns to the list", { p: "P1", fix: "Make the confirmation's 'Find another activity' button go back to the list" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  await openActivity(page, ID);
  await stubBookings(page);
  await fillDetails(page);
  await page.click("button[type=submit]");
  await page.click("text=Find another activity");
  await expect(page.locator("#view-list")).toBeVisible();
  await expect(page).toHaveTitle("Kjoser Activities");
});

todo("The address bar shows a shareable link for the open activity", { p: "P1", fix: "Set location.hash to #book-<id> (history.pushState) when an activity opens, so the link can be copied and shared" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  await openActivity(page, ID);
  expect(page.url(), `URL after opening ${ID}`).toMatch(new RegExp(`#book-${ID}$`));
});

todo("The browser Back button returns to the list", { p: "P1", fix: "Listen for popstate/hashchange so Back goes from a booking page to the list instead of leaving the site" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  await openActivity(page, ID);
  await page.goBack();
  await expect(page.locator("#view-list"), "list after pressing Back").toBeVisible({ timeout: 2000 });
});

todo("A confirmed booking is sent somewhere", { p: "Launch", fix: "Send bookings to a backend or form service so the operator receives them, then remove the 'demo' footer" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  const sent = [];
  page.on("request", r => { if (r.method() !== "GET") sent.push(r.url()); });
  await openActivity(page, ID);
  await stubBookings(page);
  await fillDetails(page);
  await page.click("button[type=submit]");
  await page.waitForTimeout(500);
  expect(sent, "Requests sent on confirm (none: the booking only exists on screen)").not.toEqual([]);
});

todo("The API works out the same total as the page", { p: "P0", fix: "Keep quote() in api/src/pricing.js in step with update() in index.html, or guests get 'the price has changed'" }, async ({ page }) => {
  const catalog = JSON.parse(buildCatalog);
  const problems = [];
  for (const a of live) {
    await openActivity(page, a.id);
    for (const people of [1, 2, 3, 4, 6, 7, 8, 9, a.group].filter(n => n <= a.group)) for (const extras of [false, true]) {
      const shown = await page.evaluate(([people, extras]) => {
        while (+$("#people").textContent > people) $("#minus").click();
        while (+$("#people").textContent < people) $("#plus").click();
        for (const c of document.querySelectorAll("#book-form input[type=checkbox]")) if (c.checked !== extras) c.click();
        for (const o of document.querySelectorAll("#book-form output[data-rider]")) for (let i = 0; i < people; i++) $(`#rd-${o.dataset.rider}-${extras ? "plus" : "minus"}`).click();
        return $("#summary .total span:last-child").textContent;
      }, [people, extras]);
      const picks = Object.fromEntries((a.choices || []).map(c => [c.id, c.options[0].id]));
      const total = quote(catalog[a.id], { people, picks, riders: extras && a.addons.some(o => o.per === "rider") ? people : 0, addons: extras ? a.addons.filter(o => o.per !== "rider").map(o => o.id) : [] });
      if (amount(shown) !== total) problems.push(`${a.id}, ${people} people${extras ? " with every extra" : ""}: page ${shown}, API ${total}`);
    }
  }
  noProblems(problems, "Totals that differ");
});

todo("The guest's link shows the operator's answer", { p: "P0", fix: "Check openTrip() and showConfirm(): #trip-<id> must show requested, accepted and declined bookings differently" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  let status = "requested";
  await page.route("**/bookings/*", r => r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" },
    body: JSON.stringify({ ref: "KJ-TEST-EG", activity_id: ID, date: "2099-01-02", slot: "09:00", people: 2, total: 89, currency: "USD", status }) }));
  for (const [s, heading] of [["requested", "Your booking request"], ["accepted", "Your booking is confirmed"], ["declined", "We can't run this trip"]]) {
    status = s;
    await page.goto("about:blank");
    await page.goto("/#trip-3f2b8c1e-0000-4000-8000-000000000000");
    await expect(page.locator(".confirm h2")).toHaveText(heading);
    await expect(page.locator(".confirm .ref")).toHaveText("KJ-TEST-EG");
  }
});

todo("A double send can't book twice", { p: "P0", fix: "Keep the booking id the same when the guest presses the button again after a failure" }, async ({ page }) => {
  test.skip(!ID, "nothing is on sale");
  const ids = [];
  await page.route("**/bookings", r => { ids.push(r.request().postDataJSON().id); return ids.length === 1 ? r.abort("failed") : r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: "{}" }); });
  await openActivity(page, ID);
  await fillDetails(page);
  await page.click("button[type=submit]");
  await expect(page.locator("#e-send")).toBeVisible();
  await page.click("button[type=submit]");
  await expect(page.locator(".confirm")).toBeVisible();
  expect(ids[0]).toBeTruthy();
  expect(ids[1]).toBe(ids[0]);
});

todo("The sunset sail is on the water at sunset, whatever the date", { p: "P0", fix: "Check sunsetAt() and slotsFor(): the boat must leave 25-40 minutes before sunset in Aswan, on Egyptian time" }, async ({ page }) => {
  const a = live.find(x => x.beforeSunset);
  test.skip(!a, "nothing on sale follows the sunset");
  // Sunset in Aswan from sunrise-sunset.org, as Egyptian clock time. The clocks change on 30 April 2027.
  const known = { "2027-01-15": "17:22", "2027-03-20": "17:59", "2027-04-29": "18:16", "2027-04-30": "19:16",
    "2027-06-21": "19:39", "2027-08-15": "19:22", "2027-10-15": "18:22", "2027-11-25": "17:00", "2027-12-21": "17:05" };
  const mins = s => +s.slice(0, 2) * 60 + +s.slice(3);
  await openActivity(page, a.id);
  await stubBookings(page);
  const got = await page.evaluate(([id, days]) => days.map(d => slotsFor(ACTIVITIES.find(x => x.id === id), d)[0]), [a.id, Object.keys(known)]);
  const early = Object.values(known).map((s, i) => mins(s) - mins(got[i]));
  noProblems(early.flatMap((m, i) => m < 25 || m > 40 ? [`${Object.keys(known)[i]}: leaves ${got[i]}, sunset ${Object.values(known)[i]}`] : []), "Wrong start times");

  // The form follows the date, and the confirmation shows the same time
  const [min, max] = await page.locator("#date").evaluate(e => [e.min, e.max]);
  for (const d of [min, max]) {
    await page.fill("#date", d);
    await expect(page.locator("input[name=slot]:checked")).toHaveValue(await page.evaluate(([id, d]) => slotsFor(ACTIVITIES.find(x => x.id === id), d)[0], [a.id, d]));
  }
  const slot = await page.locator("input[name=slot]:checked").inputValue();
  await fillDetails(page);
  await page.click("button[type=submit]");
  await expect(page.locator(".confirm")).toContainText(slot);
});
