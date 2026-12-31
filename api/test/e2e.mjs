// End-to-end check of passkey sign-up/login and reviews, with Chromium's virtual authenticator.
// Needs: the site on http://localhost:8765 and `npm run dev` (Worker on :8787).
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import http from "node:http";

const SITE = process.env.SITE || "http://localhost:8765/";
// An activity that is on sale (open in ACTIVITIES), so its booking page and review form render
const ACT = process.env.ACT || "aswan-highdam-philae";
const SHOTS = process.env.SHOTS || "";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const errors = [];
// Stands in for Telegram: `npm run dev:test` points the Worker's alerts here
const alerts = []; let telegramUp = true;
const telegram = http.createServer((req, res) => {
  let body = ""; req.on("data", d => { body += d; }).on("end", () => {
    if (telegramUp) alerts.push(JSON.parse(body).text);
    res.writeHead(telegramUp ? 200 : 500).end("{}");
  });
}).listen(8790);
const until = async (f, what) => { for (let i = 0; i < 50; i++) { if (f()) return; await new Promise(r => setTimeout(r, 100)); } throw new Error("never happened: " + what); };
const localDb = sql => execFileSync("npx", ["wrangler", "d1", "execute", "kjoser", "--local", "--command", sql], { cwd: new URL("..", import.meta.url).pathname, stdio: "ignore" });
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

  log("a confirmed booking reaches the API");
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
  if (SHOTS) await p.screenshot({ path: SHOTS + "/booked.png", fullPage: true });

  log("the operator is alerted, without the guest's name or number");
  await until(() => alerts.some(x => x.includes(ref)), "an alert for " + ref);
  const alert = alerts.find(x => x.includes(ref));
  assert.match(alert, /Nubian village visit[\s\S]*2 people, 54 USD[\s\S]*#bookings$/);
  assert.ok(!/Sara|100 123/.test(alert), "no personal details in the alert");
  const tripUrl = p.url();
  assert.match(tripUrl, /#trip-[0-9a-f-]{36}$/, "the guest has a link to come back to");

  log("the WhatsApp hand-off waits for a real number, and its message reads right");
  // While WHATSAPP_NUMBER is the placeholder in the repository the button is left out rather than
  // shown pointing at a number nobody answers, so the link is only checked when a number is set.
  // The message is built either way, so it is checked here whichever is true.
  const ready = await p.evaluate(() => waReady());
  assert.equal(await p.locator("#wa-send").count(), ready ? 1 : 0, "the button appears only with a number set");
  if (ready) {
    const href = await p.getAttribute("#wa-send", "href");
    assert.match(href, /^https:\/\/wa\.me\/\d+\?text=/, "a wa.me link with the operator's number");
    assert.equal(await p.getAttribute("#wa-send", "rel"), "noopener");
    assert.ok(decodeURIComponent(href.split("?text=")[1]).includes(ref), "the link carries this booking");
  }
  const waText = await p.evaluate(() => waMessage(ACTIVITIES.find(a => a.id === "aswan-nubian-village"), booked));
  for (const bit of [ref, "Nubian village visit", "Motorboat", "Camel ride: 1 rider", "People: 2",
                     "Sara Ahmed", "+20 100 123 4567", "sara@example.com", "Hotel Nile, one vegetarian"]) {
    assert.ok(waText.includes(bit), `the WhatsApp message says "${bit}" (got: ${waText})`);
  }

  log("the operator's list is admin-only, and shows the booking just made");
  // Layla is still signed in on this device. A plain account must not see the list at all - not a
  // 403, which would tell a stranger the list exists - so that is checked before she is made an
  // admin by hand, the way the real operator is (api/migrations/0002_admin_and_bookings.sql).
  const asGuest = await p.evaluate(() => fetch(API + "/bookings", { headers: { Authorization: "Bearer " + localStorage.getItem("kjoser-token") } }).then(r => r.status));
  assert.equal(asGuest, 404, "a signed-in visitor gets the same answer as a stranger");
  await p.click("#acct-btn");
  assert.equal(await p.locator("#do-ops").count(), 0, "a plain account is not offered the list");
  await p.keyboard.press("Escape");

  const bookingId = tripUrl.split("#trip-")[1];
  const answer = status => p.evaluate(([id, status]) => fetch(API + "/bookings/" + id + "/status", { method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + localStorage.getItem("kjoser-token") }, body: JSON.stringify({ status }) }).then(r => r.status), [bookingId, status]);
  assert.equal(await answer("accepted"), 404, "a guest can't accept their own booking");

  localDb("UPDATE users SET admin = 1 WHERE name = 'Layla'");
  await p.goto("about:blank"); await p.goto(SITE + "#bookings");   // the link in the alert
  await p.waitForSelector("#ops .bk");
  const card = await p.locator("#ops .bk", { hasText: ref }).first().innerText();
  for (const bit of [ref, "Nubian village visit", "Sara Ahmed", "+20 100 123 4567", "sara@example.com", "2 people", "1 rider", "Hotel Nile, one vegetarian"]) {
    assert.ok(card.includes(bit), `the operator's card says "${bit}" (got: ${card})`);
  }
  log("the operator accepts, and the guest's page says so");
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(tripUrl);
  await guest.waitForSelector(".confirm .tick.wait");
  assert.ok(!(await guest.textContent(".confirm")).includes("Sara"), "the link shows no personal details");
  const mine = p.locator("#ops .bk", { hasText: ref });
  await mine.locator('[data-answer="accepted"]').click();
  await mine.locator(".bk-status.accepted").waitFor();
  const tell = decodeURIComponent(await mine.locator('a[href^="https://wa.me/"]').getAttribute("href"));
  assert.match(tell, /^https:\/\/wa\.me\/201001234567\?text=.*confirmed.*Nubian village visit/);
  assert.ok(tell.includes(tripUrl), "the WhatsApp message carries the guest's link");
  if (SHOTS) await p.screenshot({ path: SHOTS + "/bookings.png" });
  await guest.evaluate(() => checkTrip());
  await guest.getByText("Your booking is confirmed").waitFor();
  if (SHOTS) await guest.screenshot({ path: SHOTS + "/accepted.png", fullPage: true });
  await mine.locator('[data-answer="declined"]').click();
  await mine.locator(".bk-status.declined").waitFor();
  await guest.evaluate(() => checkTrip());
  await guest.getByText("We can't run this trip").waitFor();
  assert.equal(await p.evaluate(() => fetch(API + "/bookings").then(r => r.status)), 401, "signed out, no list");
  await p.keyboard.press("Escape");

  // A direct call to the API, the way someone would who wants a cheaper price or a second copy
  const day = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const send = over => p.evaluate(async body => {
    const r = await fetch(API + "/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, { id: crypto.randomUUID(), ref: "KJ-TEST-EG", activity_id: "aswan-highdam-philae", date: day, slot: "09:00", people: 2, picks: {}, riders: 0,
    addons: [], total: 89, currency: "USD", name: "Test Traveller", phone: "+20 100 123 4567", ...over });

  log("the API refuses a changed price, a closed trip, a made-up time, extras and group size");
  for (const [over, status, error] of [[{ total: 1 }, 409, "price_changed"], [{ currency: "EGP" }, 409, "price_changed"],
    [{ activity_id: "aswan-cataract-tea", total: 85 }, 409, "not_on_sale"], [{ slot: "03:00" }, 409, "bad_slot"],
    [{ addons: ["free-lunch"] }, 400, "bad_options"], [{ riders: 1 }, 400, "bad_options"], [{ people: 21 }, 400, "bad_options"],
    [{ date: "2099-01-01" }, 400, "bad_date"], [{ activity_id: "constructor" }, 404, "unknown_activity"], [{ id: "x" }, 400, "bad_id"]]) {
    const r = await send(over);
    assert.deepEqual([r.status, r.body.error], [status, error], JSON.stringify(over));
  }

  log("the same request sent twice is one booking and one alert; a failed alert is sent again");
  telegramUp = false;
  const twice = { id: crypto.randomUUID(), ref: "KJ-TWIN-EG" };
  assert.equal((await send(twice)).status, 200);
  assert.equal((await send(twice)).status, 200);
  await new Promise(r => setTimeout(r, 1000));
  assert.ok(!alerts.some(x => x.includes("KJ-TWIN-EG")), "Telegram was down");
  telegramUp = true;
  localDb("UPDATE bookings SET created_at = created_at - 120000 WHERE ref = 'KJ-TWIN-EG'");
  await fetch("http://localhost:8787/__scheduled?cron=*");
  await until(() => alerts.some(x => x.includes("KJ-TWIN-EG")), "the retried alert");
  await fetch("http://localhost:8787/__scheduled?cron=*");
  assert.equal(alerts.filter(x => x.includes("KJ-TWIN-EG")).length, 1, "alerted once");

  log("the API refuses a booking for an unknown activity");
  const refused = await p.evaluate(async () => {
    const r = await fetch(API + "/bookings", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: crypto.randomUUID(), ref: "KJ-TEST-EG", activity_id: "not-an-activity", date: "2099-01-01", slot: "09:00",
        people: 2, total: 100, currency: "EGP", name: "Test Traveller", phone: "+20 100 123 4567" }) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  });
  assert.equal(refused.status, 404, "unknown activity is a 404");
  assert.equal(refused.body.error, "unknown_activity");

  log("the API refuses a booking with no phone number");
  const noPhone = await p.evaluate(async () => {
    const r = await fetch(API + "/bookings", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: crypto.randomUUID(), ref: "KJ-TEST-EG", activity_id: "aswan-highdam-philae", date: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), slot: "09:00",
        people: 2, total: 89, currency: "USD", name: "Test Traveller", phone: "" }) });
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
  telegram.close();
}
