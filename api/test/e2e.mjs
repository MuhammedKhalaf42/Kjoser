// End-to-end check of passkey sign-up/login and reviews, with Chromium's virtual authenticator.
// Needs: the site on http://localhost:8765 and `npm run dev` (Worker on :8787).
import { chromium } from "playwright";
import assert from "node:assert/strict";

const SITE = process.env.SITE || "http://localhost:8765/";
// An activity that is on sale (open in ACTIVITIES), so its booking page and review form render
const ACT = process.env.ACT || "aswan-highdam-philae";
const SHOTS = process.env.SHOTS || "";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const errors = [];
let step = "";
const log = s => { step = s; console.log("•", s); };

async function newDevice(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, ...opts });
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
    protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  return { ctx, page, cdp, authenticatorId };
}

try {
  const A = await newDevice();
  const p = A.page;
  log("page loads signed out with a Log in button");
  await p.goto(SITE); await p.waitForSelector("#acct-btn");
  assert.equal((await p.textContent("#acct-btn")).trim(), "Log in");

  log("empty name is rejected without a passkey prompt");
  await p.click("#acct-btn");
  await p.click("#do-join");
  assert.match(await p.textContent("#acct-msg"), /Type a name/);
  assert.equal(await p.evaluate(() => document.activeElement.id), "join-name", "name field has focus");

  log("name shows in the cartouche as you type");
  await p.fill("#join-name", "Layla");
  assert.equal(await p.textContent("#cart-name"), "Layla");
  if (SHOTS) await p.screenshot({ path: SHOTS + "/signup.png" });

  log("sign up with a passkey");
  await p.click("#do-join");
  await p.waitForSelector("#acct", { state: "hidden", timeout: 10000 });
  assert.match(await p.textContent("#acct-btn"), /Layla/);
  const creds = await A.cdp.send("WebAuthn.getCredentials", { authenticatorId: A.authenticatorId });
  assert.equal(creds.credentials.length, 1, "one passkey stored on the device");

  log("log out");
  await p.click("#acct-btn"); await p.click("#do-logout");
  await p.waitForFunction(() => document.querySelector("#acct-btn").textContent.trim() === "Log in");
  await p.click("#acct-btn");

  log("log in with the passkey (no typing)");
  await p.click("#do-login");
  await p.waitForSelector("#acct", { state: "hidden", timeout: 10000 });
  assert.match(await p.textContent("#acct-btn"), /Layla/);

  log("open an activity, review section asks for a rating");
  await p.click(`[data-open="${ACT}"]`);
  await p.waitForSelector("#rev-form");
  assert.match(await p.textContent("#rev-body"), /No reviews yet/);
  await p.click("#rev-save");
  assert.match(await p.textContent("#rev-msg"), /Pick 1 to 5 stars/);

  log("post a 5-star review with a comment containing HTML");
  await p.click('label[for="star-5"]');
  await p.fill("#rev-text", "Amazing <b>sunset</b> on the Nile!\nWould go again.");
  await p.click("#rev-save");
  await p.waitForSelector(".rev-item");
  assert.match(await p.textContent("#rev-msg"), /Thanks/);
  assert.equal(await p.evaluate(() => document.activeElement.id), "rev-msg", "focus stays on the confirmation");
  assert.match(await p.textContent("#title-rating"), /5\.0/);
  assert.equal(await p.locator(".rev-item .text b").count(), 0, "HTML in comments is shown as text");
  assert.match(await p.textContent(".rev-item .text"), /<b>sunset<\/b>/);
  assert.match(await p.textContent(".rev-sum"), /5\.0/);
  if (SHOTS) await p.screenshot({ path: SHOTS + "/review.png", fullPage: true });

  log("edit the review to 3 stars");
  await p.click('label[for="star-3"]'); await p.click("#rev-save");
  await p.waitForFunction(() => /3\.0/.test(document.querySelector(".rev-sum")?.textContent || ""));

  log("second person on another device signs up and rates 5");
  const B = await newDevice({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const q = B.page;
  await q.goto(SITE + "#book-" + ACT); await q.waitForSelector("#rev-login");
  await q.click("#rev-login"); await q.fill("#join-name", "Chen 陈"); await q.click("#do-join");
  await q.waitForSelector("#rev-form", { timeout: 10000 });
  await q.waitForFunction(() => document.activeElement && document.activeElement.id === "star-1", null, { timeout: 5000 });
  await q.click('label[for="star-5"]'); await q.click("#rev-save");
  await q.waitForFunction(() => /4\.0/.test(document.querySelector(".rev-sum")?.textContent || ""));
  assert.equal(await q.locator(".rev-item").count(), 2);
  assert.equal(await q.locator(".you-tag").count(), 1, "only your own review is marked You");
  if (SHOTS) await q.screenshot({ path: SHOTS + "/phone-reviews.png", fullPage: true });

  log("rating shows on the activity card");
  await q.click("#back"); await q.waitForSelector(`[data-open="${ACT}"] .rating`);
  assert.match(await q.textContent(`[data-open="${ACT}"] .rating`), /4\.0\s*\(2\)/);
  if (SHOTS) await q.screenshot({ path: SHOTS + "/phone-cards.png" });

  log("Spanish and Chinese labels");
  await p.click('#lang-switch [data-lang="es"]');
  await p.waitForSelector("#rev-form");
  assert.match(await p.textContent("#rev-title"), /Opiniones/);
  await p.click('#lang-switch [data-lang="zh"]');
  await p.waitForSelector("#rev-form");
  assert.match(await p.textContent("#rev-save"), /更新评价/);
  await p.click('#lang-switch [data-lang="en"]');

  log("delete own review");
  await p.waitForSelector("#rev-del"); p.once("dialog", d => d.accept()); await p.click("#rev-del");
  await p.waitForFunction(() => /review was deleted/.test(document.querySelector("#rev-msg")?.textContent || ""));
  assert.equal(await p.locator(".rev-item").count(), 1);

  log("dark mode looks right with the dialog open");
  await p.click("#theme-toggle"); await p.click("#acct-btn");
  if (SHOTS) await p.screenshot({ path: SHOTS + "/dark-account.png" });
  await p.keyboard.press("Escape");

  log("delete account removes reviews and signs out");
  await q.click("#acct-btn"); q.once("dialog", d => d.accept()); await q.click("#do-delete");
  await q.waitForSelector("#acct", { state: "hidden" });
  assert.equal((await q.textContent("#acct-btn")).trim(), "Log in");
  await p.goto(SITE + "#book-" + ACT); await p.reload(); await p.waitForSelector("#rev-body .reviews");
  await p.waitForFunction(() => /No reviews yet/.test(document.querySelector("#rev-body").textContent));

  log("a stale token is dropped");
  await q.evaluate(() => { localStorage.setItem("kjoser-token", "x".repeat(43)); localStorage.setItem("kjoser-user", JSON.stringify({ name: "Ghost", glyph: "𓃒" })); });
  await q.goto(SITE + "#book-" + ACT); await q.reload();
  await q.waitForFunction(() => document.querySelector("#acct-btn").textContent.trim() === "Log in", null, { timeout: 10000 });
  assert.equal(await q.evaluate(() => localStorage.getItem("kjoser-token")), null, "stale token removed");

  log("a confirmed booking reaches the API and offers a WhatsApp message");
  await p.goto(SITE + "#book-aswan-nubian-village"); await p.reload();
  await p.waitForSelector("#book-form");
  await p.fill("#name", "Sara Ahmed"); await p.fill("#email", "sara@example.com");
  await p.fill("#phone", "+20 100 123 4567"); await p.fill("#notes", "Hotel Nile, one vegetarian");
  await p.click("#rd-camel-plus");
  await p.click("button[type=submit]");
  await p.waitForSelector(".confirm");
  const ref = (await p.textContent(".confirm .ref")).trim();
  assert.match(ref, /^KJ-[A-Z0-9]{4}-EG$/, "the confirmation shows a reference");
  assert.equal(await p.locator(".confirm .msg.bad").count(), 0, "saved, so no failure notice");
  const href = await p.getAttribute("#wa-send", "href");
  assert.match(href, /^https:\/\/wa\.me\/\d[\dX]*\?text=/, "a wa.me link with the operator's number");
  assert.equal(await p.getAttribute("#wa-send", "rel"), "noopener");
  const waText = decodeURIComponent(href.split("?text=")[1]);
  for (const bit of [ref, "Nubian village visit", "Getting there: By felucca", "Camel ride: 1 rider", "People: 2", "Sara Ahmed", "+20 100 123 4567", "sara@example.com", "Hotel Nile, one vegetarian"]) {
    assert.ok(waText.includes(bit), `the WhatsApp message says "${bit}" (got: ${waText})`);
  }
  if (SHOTS) await p.screenshot({ path: SHOTS + "/booked.png", fullPage: true });

  log("the API refuses a booking for an unknown activity");
  const refused = await p.evaluate(async () => {
    const r = await fetch(API + "/bookings", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ref: "KJ-TEST-EG", activity_id: "not-an-activity", date: "2099-01-01", slot: "09:00",
        people: 2, total: 100, currency: "EGP", name: "Test Traveller", phone: "+20 100 123 4567" }) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  });
  assert.equal(refused.status, 404, "unknown activity is a 404");
  assert.equal(refused.body.error, "unknown_activity");

  log("the API refuses a booking with no phone number");
  const noPhone = await p.evaluate(async () => {
    const r = await fetch(API + "/bookings", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ref: "KJ-TEST-EG", activity_id: "aswan-gym", date: "2099-01-01", slot: "06:00",
        people: 2, total: 600, currency: "EGP", name: "Test Traveller", phone: "" }) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  });
  assert.equal(noPhone.status, 400);
  assert.equal(noPhone.body.error, "bad_phone");

  assert.deepEqual(errors, [], "no page errors");
  console.log("\nALL PASSED");
} catch (e) {
  console.error(`\nFAILED at: ${step}\n`, e.message);
  if (errors.length) console.error("page errors:", errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
