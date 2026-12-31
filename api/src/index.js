// Kjoser API — passkey accounts and activity reviews, on Cloudflare Workers + D1.
//
// Sign-up and login use passkeys (WebAuthn): no passwords and no email. The Worker
// checks every passkey response itself (challenge, origin, site, signature), so
// it never has to trust what the browser says.
//
// Routes (JSON):
//   POST   /auth/register/options   { name }                  -> { challengeId, options }
//   POST   /auth/register/verify    { challengeId, credential } -> { token, user }
//   POST   /auth/login/options                                -> { challengeId, options }
//   POST   /auth/login/verify       { challengeId, credential } -> { token, user }
//   POST   /auth/logout             (signed in)
//   GET    /me                      (signed in)                -> { user }
//   DELETE /me                      (signed in) deletes the account, its passkeys and its reviews
//   GET    /ratings                                           -> { ratings: { [activityId]: { avg, count } } }
//   GET    /reviews/:activityId                               -> { avg, count, reviews: [...] }
//   PUT    /reviews/:activityId     (signed in) { stars, comment }
//   DELETE /reviews/:activityId     (signed in)
//   POST   /bookings                (public) a booking request -> { ref, status }
//   GET    /bookings/:id            (public, by its private id)                 -> the booking without personal details
//   POST   /bookings/:id/status     (admin)  { status: "accepted" | "declined" }
//   GET    /bookings                (admin)  the operator's list, newest first  -> { bookings, more, before }

import CATALOG from "./catalog.json";
import { quote } from "./pricing.js";

const CHALLENGE_TTL = 5 * 60 * 1000;            // a passkey prompt has 5 minutes
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;   // stay signed in for 30 days
const MAX_BODY = 32 * 1024;
const NAME_MAX = 30;
const COMMENT_MAX = 500;
// Bookings
const PEOPLE_MAX = 50;          // the biggest group in the catalogue is 20; this is only a sanity cap
const GUEST_NAME_MAX = 60;      // the lead traveller's name as on their ID, so roomier than an account name
const DAY = 24 * 60 * 60 * 1000;
const DAYS_AHEAD_MAX = 190;     // the page offers six months
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const NOTES_MAX = 500;
const EMAIL_MAX = 100;
const PHONE_MAX = 30;
const SLOT_MAX = 5;
const REF_MAX = 20;
const PICK_MAX = 40;            // length of one choice/option/add-on id
const LANGS = ["en", "es", "zh"];
const GLYPHS = ["𓃒", "𓃗", "𓃠", "𓃭", "𓃯", "𓄿", "𓅃", "𓅓", "𓆈", "𓆉", "𓆏", "𓆣", "𓇋", "𓇳", "𓇼", "𓊝"];

class HttpError extends Error {
  constructor(status, code, message) { super(message || code); this.status = status; this.code = code; }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowed = allowedOrigins(env);
    const cors = origin && allowed.includes(origin) ? corsHeaders(origin) : {};

    if (request.method === "OPTIONS") {
      return new Response(null, { status: cors["Access-Control-Allow-Origin"] ? 204 : 403, headers: cors });
    }
    try {
      const res = await route(request, env, url, origin, allowed, ctx);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (err) {
      if (err instanceof HttpError) {
        return Response.json({ error: err.code, message: err.message }, { status: err.status, headers: cors });
      }
      console.error(JSON.stringify({ message: "unhandled error", error: err instanceof Error ? err.message : String(err), path: url.pathname, method: request.method }));
      return Response.json({ error: "server_error" }, { status: 500, headers: cors });
    }
  },
  async scheduled(controller, env) { await retryAlerts(env); },
};

async function route(request, env, url, origin, allowed, ctx) {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const m = request.method;

  if ((m === "GET" || m === "HEAD") && path === "/") return Response.json({ ok: true, service: "kjoser-api" });

  if (path.startsWith("/auth/")) {
    if (m !== "POST") throw new HttpError(405, "method_not_allowed");
    // Passkeys only work from the website itself, so every auth call must come from an allowed site.
    if (!origin || !allowed.includes(origin)) throw new HttpError(403, "origin_not_allowed");
    await limit(env.AUTH_LIMIT, ip(request));
    if (path === "/auth/register/options") return registerOptions(request, env, origin);
    if (path === "/auth/register/verify") return registerVerify(request, env, origin);
    if (path === "/auth/login/options") return loginOptions(env, origin);
    if (path === "/auth/login/verify") return loginVerify(request, env, origin);
    if (path === "/auth/logout") return logout(request, env);
    throw new HttpError(404, "not_found");
  }

  if (path === "/me") {
    const user = await requireUser(request, env);
    if (m === "GET") return Response.json({ user: publicUser(user) });
    if (m === "DELETE") {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM reviews WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM credentials WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
      ]);
      console.log(JSON.stringify({ message: "account deleted" }));
      // The reviews that went with the account could have been on any activity.
      dropFromCache(ctx, url, ...activityIds(env));
      return Response.json({ ok: true });
    }
    throw new HttpError(405, "method_not_allowed");
  }

  // The same for every visitor, so one cached copy serves them all, signed in or not.
  if (path === "/ratings" && m === "GET") {
    return cachedRead(request, ctx, readKey(url, "/ratings"), async () => {
      const { results } = await env.DB.prepare(
        "SELECT activity_id, ROUND(AVG(stars), 1) AS avg, COUNT(*) AS count FROM reviews GROUP BY activity_id"
      ).all();
      const ratings = {};
      for (const r of results) ratings[r.activity_id] = { avg: r.avg, count: r.count };
      return cacheableJson({ ratings });
    });
  }

  if (path === "/bookings") {
    if (m === "POST") {
      // Guests book without an account; a signed-in guest is recorded, never required.
      const user = await currentUser(request, env);
      await limit(env.WRITE_LIMIT, user ? user.id : ip(request));
      return createBooking(request, env, user, ctx);
    }
    // The operator's list. It holds guests' names, phone numbers and notes, so it is for an admin
    // account only and is never cached anywhere.
    if (m === "GET") {
      await requireAdmin(request, env);
      return listBookings(request, env);
    }
    throw new HttpError(405, "method_not_allowed");
  }

  const bm = path.match(/^\/bookings\/([0-9a-f-]{36})(\/status)?$/);
  if (bm) {
    if (!bm[2] && m === "GET") return bookingStatus(env, bm[1]);
    if (bm[2] && m === "POST") {
      await requireAdmin(request, env);
      return setBookingStatus(request, env, bm[1]);
    }
    throw new HttpError(405, "method_not_allowed");
  }

  const rm = path.match(/^\/reviews\/([a-z0-9-]{1,60})$/);
  if (rm) {
    const activityId = rm[1];
    if (!activityIds(env).includes(activityId)) throw new HttpError(404, "unknown_activity");
    if (m === "GET") {
      // A signed-in reader's copy marks their own review, so it is theirs alone and is never
      // cached or served to anyone else. Everyone else shares one cached copy.
      if (bearer(request)) {
        return Response.json(await reviewPayload(request, env, activityId), { headers: { "Cache-Control": "no-store" } });
      }
      return cachedRead(request, ctx, readKey(url, `/reviews/${activityId}`), async () =>
        cacheableJson(await reviewPayload(request, env, activityId)));
    }
    const user = await requireUser(request, env);
    await limit(env.WRITE_LIMIT, user.id);
    if (m === "PUT") {
      const res = await putReview(request, env, user, activityId);
      dropFromCache(ctx, url, activityId);
      return res;
    }
    if (m === "DELETE") {
      await env.DB.prepare("DELETE FROM reviews WHERE activity_id = ? AND user_id = ?").bind(activityId, user.id).run();
      dropFromCache(ctx, url, activityId);
      return Response.json({ ok: true });
    }
    throw new HttpError(405, "method_not_allowed");
  }

  throw new HttpError(404, "not_found");
}

/* ---------------- Passkey sign-up ---------------- */

async function registerOptions(request, env, origin) {
  const body = await readJson(request);
  const name = cleanName(body.name);
  if (!name) throw new HttpError(400, "bad_name", `Use 1 to ${NAME_MAX} characters for your name.`);
  const webauthnId = b64url(randomBytes(16));
  const challenge = b64url(randomBytes(32));
  const challengeId = crypto.randomUUID();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM challenges WHERE expires_at < ?").bind(now),
    env.DB.prepare("INSERT INTO challenges (id, challenge, purpose, origin, pending, expires_at) VALUES (?, ?, 'register', ?, ?, ?)")
      .bind(challengeId, challenge, origin, JSON.stringify({ name, webauthnId }), now + CHALLENGE_TTL),
  ]);
  const rpId = new URL(origin).hostname;
  return Response.json({
    challengeId,
    options: {
      challenge,
      rp: { id: rpId, name: "Kjoser" },
      user: { id: webauthnId, name, displayName: name },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -8 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "preferred" },
      attestation: "none",
      timeout: CHALLENGE_TTL,
    },
  });
}

async function registerVerify(request, env, origin) {
  const body = await readJson(request);
  const ch = await takeChallenge(env, body.challengeId, "register", origin);
  const pending = JSON.parse(ch.pending);
  const cred = body.credential || {};
  const resp = cred.response || {};
  const rawId = b64urlDecode(str(cred.rawId || cred.id, 1024));
  const clientDataJSON = b64urlDecode(str(resp.clientDataJSON, 4096));
  const attObj = cborDecode(b64urlDecode(str(resp.attestationObject, 16384)));

  checkClientData(clientDataJSON, "webauthn.create", ch);
  if (!attObj || !(attObj.authData instanceof Uint8Array)) throw new HttpError(400, "bad_credential");
  const auth = await parseAuthData(attObj.authData, ch.origin);
  if (!auth.attested) throw new HttpError(400, "bad_credential", "The passkey sent no public key.");
  if (!equalBytes(auth.credId, rawId)) throw new HttpError(400, "bad_credential");
  const { jwk, alg } = coseToJwk(auth.coseKey);
  await importKey(jwk, alg); // reject keys we couldn't use later

  const credId = b64url(rawId);
  const userId = crypto.randomUUID();
  const glyph = GLYPHS[randomBytes(1)[0] % GLYPHS.length];
  const now = Date.now();
  const token = b64url(randomBytes(32));
  try {
    // The account, the passkey and the first session are one batch, so one round trip and one
    // transaction. A passkey that already has an account trips the UNIQUE constraint and rolls
    // the whole thing back, and that same failure is what answers 409 - which is why there is
    // no separate lookup for it beforehand.
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users (id, webauthn_id, name, glyph, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(userId, pending.webauthnId, pending.name, glyph, now),
      env.DB.prepare("INSERT INTO credentials (id, user_id, public_key, alg, sign_count, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(credId, userId, JSON.stringify(jwk), alg, auth.signCount, now),
      ...(await sessionStatements(env, userId, token, now)),
    ]);
  } catch (err) {
    if (/UNIQUE|constraint/i.test(err instanceof Error ? `${err.message} ${err.cause?.message ?? ""}` : String(err))) {
      throw new HttpError(409, "already_registered", "This passkey already has an account. Log in instead.");
    }
    throw err;
  }
  console.log(JSON.stringify({ message: "account created", alg }));
  return Response.json({ token, user: { id: userId, name: pending.name, glyph } });
}

/* ---------------- Passkey login ---------------- */

async function loginOptions(env, origin) {
  const challenge = b64url(randomBytes(32));
  const challengeId = crypto.randomUUID();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM challenges WHERE expires_at < ?").bind(now),
    env.DB.prepare("INSERT INTO challenges (id, challenge, purpose, origin, pending, expires_at) VALUES (?, ?, 'login', ?, NULL, ?)")
      .bind(challengeId, challenge, origin, now + CHALLENGE_TTL),
  ]);
  return Response.json({
    challengeId,
    // No allowCredentials: the device shows the Kjoser passkeys it has, so nobody types a name.
    options: { challenge, rpId: new URL(origin).hostname, userVerification: "preferred", timeout: CHALLENGE_TTL },
  });
}

async function loginVerify(request, env, origin) {
  const body = await readJson(request);
  const cred = body.credential || {};
  const resp = cred.response || {};
  // Which passkey the browser used is in the request, so reading it needs nothing from the
  // challenge. Both go in one batch, one round trip. The challenge is still taken before
  // anything is believed, and it is still taken even when the id below is malformed.
  let credId;
  try { credId = b64url(b64urlDecode(str(cred.rawId || cred.id, 1024))); }
  catch (bad) { await takeChallenge(env, body.challengeId, "login", origin); throw bad; }
  const [taken, found] = await env.DB.batch([
    takeChallengeStatement(env, body.challengeId),
    env.DB.prepare(
      "SELECT c.public_key, c.alg, c.sign_count, u.id, u.webauthn_id, u.name, u.glyph FROM credentials c JOIN users u ON u.id = c.user_id WHERE c.id = ?"
    ).bind(credId),
  ]);
  const ch = checkChallenge(taken.results[0], "login", origin);
  const clientDataJSON = b64urlDecode(str(resp.clientDataJSON, 4096));
  const authData = b64urlDecode(str(resp.authenticatorData, 4096));
  const signature = b64urlDecode(str(resp.signature, 2048));

  const row = found.results[0];
  if (!row) throw new HttpError(401, "unknown_passkey", "We don't know this passkey. Create an account first.");
  if (resp.userHandle && b64url(b64urlDecode(str(resp.userHandle, 256))) !== row.webauthn_id) {
    throw new HttpError(401, "bad_signature");
  }

  checkClientData(clientDataJSON, "webauthn.get", ch);
  const auth = await parseAuthData(authData, ch.origin);
  const signed = concat(authData, new Uint8Array(await crypto.subtle.digest("SHA-256", clientDataJSON)));
  const ok = await verifySignature(JSON.parse(row.public_key), row.alg, signature, signed);
  if (!ok) throw new HttpError(401, "bad_signature");
  // A counter that goes backwards suggests a cloned authenticator. Synced passkeys always send 0.
  if (auth.signCount > 0 || row.sign_count > 0) {
    if (auth.signCount === 0) {
      // Stored counter > 0 but the authenticator now sends 0 (e.g. a synced passkey): accept, keep the stored value.
      console.warn(JSON.stringify({ message: "sign counter reset to 0", stored: row.sign_count }));
    } else {
      if (auth.signCount <= row.sign_count) throw new HttpError(401, "bad_counter");
      // Atomic compare-and-set: a concurrent login that already advanced the counter makes this match no rows.
      const r = await env.DB.prepare("UPDATE credentials SET sign_count = ? WHERE id = ? AND sign_count < ?").bind(auth.signCount, credId, auth.signCount).run();
      if (!r.meta || r.meta.changes === 0) throw new HttpError(401, "bad_counter");
    }
  }
  const token = await newSession(env, row.id);
  return Response.json({ token, user: { id: row.id, name: row.name, glyph: row.glyph } });
}

async function logout(request, env) {
  const token = bearer(request);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256hex(token)).run();
  return Response.json({ ok: true });
}

/* ---------------- Edge cache for the read endpoints ---------------- */

// Reviews are read far more often than they are written, and a read is one round trip to D1,
// which is all the time these endpoints take. So the anonymous answer is kept in the cache of
// the data centre that built it. A write clears the copy in its own data centre only - the
// Cache API cannot reach the others - so a visitor elsewhere may see an average this many
// seconds out of date. Lower it if that matters more than the round trip.
const READ_TTL = 60;
const READ_CACHE_CONTROL = `public, max-age=0, s-maxage=${READ_TTL}`;

// Keyed on the tidied path alone: no query strings here, and the cached copy carries no CORS
// headers, so the same copy is right for every allowed site.
const readKey = (url, path) => new Request(url.origin + path);

async function cacheableJson(payload) {
  const body = JSON.stringify(payload);
  const tag = await sha256hex(body);
  return new Response(body, {
    headers: { "Content-Type": "application/json", "Cache-Control": READ_CACHE_CONTROL, ETag: `"${tag.slice(0, 32)}"` },
  });
}

// Answer from this data centre's cache when it has the page, otherwise build it and leave it
// there. Only for answers that are the same whoever is asking.
async function cachedRead(request, ctx, key, build) {
  const cache = caches.default;
  let res = await cache.match(key);
  if (!res) {
    res = await build();
    if (res.status === 200 && ctx) ctx.waitUntil(cache.put(key, res.clone()));
  }
  const etag = res.headers.get("ETag");
  if (etag && request.headers.get("If-None-Match") === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": READ_CACHE_CONTROL } });
  }
  return new Response(res.body, res);
}

function dropFromCache(ctx, url, ...ids) {
  if (!ctx) return;
  const cache = caches.default;
  ctx.waitUntil(Promise.all([
    cache.delete(readKey(url, "/ratings")),
    ...ids.map(id => cache.delete(readKey(url, `/reviews/${id}`))),
  ]));
}

/* ---------------- Reviews ---------------- */

async function reviewPayload(request, env, activityId) {
  const tokenHash = await sessionHash(request);
  const now = Date.now();
  // Everything this read needs goes in one D1 batch, which is one round trip: the summary, the
  // newest reviews, and — for a signed-in reader — who they are and their own review, which may
  // be older than the newest 50. Done one statement at a time these would be three round trips,
  // and a round trip to D1 is the whole cost of this endpoint.
  const stmts = [
    env.DB.prepare("SELECT ROUND(AVG(stars), 1) AS avg, COUNT(*) AS count FROM reviews WHERE activity_id = ?").bind(activityId),
    env.DB.prepare(
      "SELECT r.user_id, r.stars, r.comment, r.updated_at, u.name, u.glyph FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.activity_id = ? ORDER BY r.updated_at DESC LIMIT 50"
    ).bind(activityId),
  ];
  if (tokenHash) {
    stmts.push(
      env.DB.prepare(SESSION_USER_SQL).bind(tokenHash, now),
      // The reader's own review, found through their session so it needs no earlier lookup
      env.DB.prepare(
        "SELECT stars, comment, updated_at FROM reviews WHERE activity_id = ? AND user_id = (SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?)"
      ).bind(activityId, tokenHash, now),
    );
  }
  const out = await env.DB.batch(stmts);
  const s = out[0].results[0] || { avg: null, count: 0 };
  const me = tokenHash ? out[2].results[0] || null : null;
  let reviews = out[1].results.map(r => ({
    name: r.name, glyph: r.glyph, stars: r.stars, comment: r.comment, updatedAt: r.updated_at, mine: !!me && r.user_id === me.id,
  }));
  // Your own review always comes back, even if it is older than the newest 50
  if (me && !reviews.some(r => r.mine)) {
    const own = out[3].results[0];
    if (own) reviews = [{ name: me.name, glyph: me.glyph, stars: own.stars, comment: own.comment, updatedAt: own.updated_at, mine: true }, ...reviews];
  }
  return { avg: s.avg, count: s.count, reviews };
}

async function putReview(request, env, user, activityId) {
  const body = await readJson(request);
  const stars = body.stars;
  if (typeof stars !== "number" || !Number.isInteger(stars) || stars < 1 || stars > 5) throw new HttpError(400, "bad_stars", "Pick 1 to 5 stars.");
  if (body.comment != null && typeof body.comment !== "string") throw new HttpError(400, "bad_comment_type", "The comment must be text.");
  const comment = cleanText(body.comment ?? "", COMMENT_MAX);
  if (comment === null) throw new HttpError(400, "bad_comment", `Keep your comment under ${COMMENT_MAX} characters.`);
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO reviews (activity_id, user_id, stars, comment, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (activity_id, user_id) DO UPDATE SET stars = excluded.stars, comment = excluded.comment, updated_at = excluded.updated_at`
  ).bind(activityId, user.id, stars, comment, now, now).run();
  return Response.json({ ok: true });
}

/* ---------------- Bookings ---------------- */

// A guest sends a request from the site; it is saved here, the operator is alerted, and the operator accepts or
// declines it. Nobody has to be signed in: if a session token comes with it we note who booked.
//
// The page sends the total it showed the guest. The Worker works the total out again from its own copy of the
// catalogue and refuses the booking if the two differ, so nobody can name their own price.
async function createBooking(request, env, user, ctx) {
  const body = await readJson(request);

  // Made by the page and sent again unchanged on a retry, so a request that was saved but whose answer got lost
  // isn't booked twice.
  if (typeof body.id !== "string" || !UUID.test(body.id)) throw new HttpError(400, "bad_id");
  const id = body.id;

  const activityId = typeof body.activity_id === "string" ? body.activity_id : "";
  const activity = Object.hasOwn(CATALOG, activityId) ? CATALOG[activityId] : null;
  if (!activity) throw new HttpError(404, "unknown_activity");
  if (!activity.open) throw new HttpError(409, "not_on_sale", "That activity isn't on sale right now.");

  if (typeof body.ref !== "string" || body.ref.length > REF_MAX || !/^KJ-[A-Z0-9]{3,8}-[A-Z]{2}$/.test(body.ref)) {
    throw new HttpError(400, "bad_ref", "That booking reference doesn't look right.");
  }
  const ref = body.ref;

  const date = typeof body.date === "string" ? body.date : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isRealDate(date)) throw new HttpError(400, "bad_date", "Use a date like 2027-01-31.");
  // Whichever time zone the guest is in, their own "tomorrow" is never earlier than yesterday in UTC.
  if (date < isoDay(Date.now() - 24 * 60 * 60 * 1000)) throw new HttpError(400, "past_date", "That date has already passed.");
  if (date > isoDay(Date.now() + DAYS_AHEAD_MAX * DAY)) throw new HttpError(400, "bad_date", "That date is too far ahead.");

  if (typeof body.slot !== "string" || body.slot.length > SLOT_MAX || !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.slot)) {
    throw new HttpError(400, "bad_slot", "Pick a start time.");
  }
  const slot = body.slot;
  // A sunset trip's start time moves with the date, and only the page works it out: 16:00-19:30 covers the year.
  if (activity.beforeSunset ? slot < "16:00" || slot > "19:30" : !activity.slots.includes(slot)) throw new HttpError(409, "bad_slot", "That start time isn't available.");

  const people = body.people;
  if (!Number.isInteger(people) || people < 1 || people > PEOPLE_MAX) throw new HttpError(400, "bad_people", `Book for 1 to ${PEOPLE_MAX} people.`);

  const riders = body.riders ?? 0;
  if (!Number.isInteger(riders) || riders < 0 || riders > people) throw new HttpError(400, "bad_riders", "There can't be more riders than people.");

  const picks = cleanIdMap(body.picks);
  if (picks === null) throw new HttpError(400, "bad_picks");
  const addons = cleanIdList(body.addons);
  if (addons === null) throw new HttpError(400, "bad_addons");
  const total = quote(activity, { people, picks, riders, addons });
  if (total === null) throw new HttpError(400, "bad_options", "Those options don't go with this activity.");
  const currency = activity.cur;
  if (body.total !== total || body.currency !== currency) throw new HttpError(409, "price_changed", "The price has changed. Reload the page to see the new one.");

  const name = cleanName(body.name, GUEST_NAME_MAX);
  if (!name) throw new HttpError(400, "bad_name", `Use 1 to ${GUEST_NAME_MAX} characters for your name.`);
  const phone = cleanText(body.phone ?? "", PHONE_MAX);
  if (!phone || phone.replace(/\D/g, "").length < 7) throw new HttpError(400, "bad_phone", "Add a phone number with country code so the guide can reach you.");
  // The email is optional: a booking is never turned away because the guest left it out.
  const email = cleanText(body.email ?? "", EMAIL_MAX);
  if (email === null || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new HttpError(400, "bad_email", "Use an email address like name@example.com.");
  const notes = cleanText(body.notes ?? "", NOTES_MAX);
  if (notes === null) throw new HttpError(400, "bad_notes", `Keep your notes under ${NOTES_MAX} characters.`);
  const lang = LANGS.includes(body.lang) ? body.lang : "en";

  const { meta } = await env.DB.prepare(
    `INSERT INTO bookings (id, ref, activity_id, date, slot, people, picks, riders, addons, total, currency, name, email, phone, notes, lang, user_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO NOTHING`
  ).bind(id, ref, activityId, date, slot, people, JSON.stringify(picks), riders, JSON.stringify(addons), total, currency,
    name, email, phone, notes, lang, user ? user.id : null, Date.now()).run();
  if (meta.changes) {
    console.log(JSON.stringify({ message: "booking saved", ref, activity: activityId, date, slot, people, riders, total, currency }));
    ctx.waitUntil(alertOperator(env, { id, ref, activity_id: activityId, date, slot, people, total, currency }));
  }
  return Response.json({ ref, status: "requested" });
}

// What a guest sees at their private link. The id is a random UUID that only they and the operator have, and the
// answer still leaves out names, contact details and notes.
async function bookingStatus(env, id) {
  const row = await env.DB.prepare("SELECT ref, activity_id, date, slot, people, total, currency, status FROM bookings WHERE id = ?").bind(id).first();
  if (!row) throw new HttpError(404, "not_found");
  return Response.json(row, { headers: { "Cache-Control": "no-store" } });
}

async function setBookingStatus(request, env, id) {
  const { status } = await readJson(request);
  if (status !== "accepted" && status !== "declined") throw new HttpError(400, "bad_status");
  const { meta } = await env.DB.prepare("UPDATE bookings SET status = ? WHERE id = ?").bind(status, id).run();
  if (!meta.changes) throw new HttpError(404, "not_found");
  return Response.json({ status });
}

// Tells the operator on Telegram that a request is waiting. It says what was booked but not by whom: names and
// phone numbers stay in the operator's list. Never throws - the booking is already saved - and a failed alert is
// left with alerted_at NULL for the scheduled retry below.
async function alertOperator(env, b) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    console.error(JSON.stringify({ message: "booking alert not sent: Telegram is not set up", ref: b.ref }));
    return;
  }
  const text = [`New booking request ${b.ref}`, CATALOG[b.activity_id]?.title || b.activity_id, `${b.date} at ${b.slot}`,
    `${b.people} ${b.people === 1 ? "person" : "people"}, ${b.total} ${b.currency}`, "", `Accept or decline: ${env.SITE_URL}#bookings`].join("\n");
  try {
    const res = await fetch(`${env.TELEGRAM_API || "https://api.telegram.org"}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, link_preview_options: { is_disabled: true } }) });
    await res.body?.cancel();
    if (!res.ok) throw new Error(`Telegram answered ${res.status}`);
    await env.DB.prepare("UPDATE bookings SET alerted_at = ? WHERE id = ?").bind(Date.now(), b.id).run();
  } catch (err) {
    // The URL holds the bot token, so only the error's own name or our own message is logged.
    console.error(JSON.stringify({ message: "booking alert failed", ref: b.ref, error: /^Telegram/.test(err?.message) ? err.message : err?.name }));
  }
}

// Every ten minutes: send again any alert that didn't go out. Skips the last minute, which may still be sending.
async function retryAlerts(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, ref, activity_id, date, slot, people, total, currency FROM bookings WHERE alerted_at IS NULL AND status = 'requested' AND date >= ? AND created_at < ? ORDER BY created_at LIMIT 10"
  ).bind(isoDay(Date.now() - DAY), Date.now() - 60 * 1000).all();
  for (const b of results) await alertOperator(env, b);
}

// The operator's own list, newest first. A page at a time, because a busy season should not have
// to arrive in one response: `before` is the created_at of the last booking on the page you have.
const BOOKINGS_PAGE = 50;

async function listBookings(request, env) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("before");
  const before = raw === null ? Number.MAX_SAFE_INTEGER : Number(raw);
  if (!Number.isSafeInteger(before) || before < 0) throw new HttpError(400, "bad_before");
  const upcoming = url.searchParams.get("upcoming") === "1";
  // "Upcoming" is by the day the guest booked for, which is their own calendar day, so a booking
  // stays on the list until that day is over anywhere - yesterday in UTC is close enough.
  const from = isoDay(Date.now() - 24 * 60 * 60 * 1000);

  const { results } = await env.DB.prepare(
    `SELECT id, status, ref, activity_id, date, slot, people, picks, riders, addons, total, currency,
            name, email, phone, notes, lang, created_at
     FROM bookings WHERE created_at < ?${upcoming ? " AND date >= ?" : ""}
     ORDER BY created_at DESC LIMIT ?`
  ).bind(...(upcoming ? [before, from, BOOKINGS_PAGE + 1] : [before, BOOKINGS_PAGE + 1])).all();

  const more = results.length > BOOKINGS_PAGE;
  const bookings = results.slice(0, BOOKINGS_PAGE).map(r => ({
    ...r,
    picks: parseJson(r.picks, {}),
    addons: parseJson(r.addons, []),
  }));
  return Response.json(
    { bookings, more, before: more ? bookings[bookings.length - 1].created_at : null },
    { headers: { "Cache-Control": "no-store" } });
}

// The two JSON columns were written by this Worker, but a hand-edited row should not take the
// list down, so a column that will not parse comes back as empty rather than throwing.
function parseJson(v, fallback) {
  try { const x = JSON.parse(v); return x && typeof x === "object" ? x : fallback; }
  catch { return fallback; }
}

const isoDay = ms => new Date(ms).toISOString().slice(0, 10);
const isRealDate = d => { const ms = Date.parse(d + "T00:00:00Z"); return Number.isFinite(ms) && isoDay(ms) === d; };   // rejects 2027-02-31
// Choice, option and add-on ids as index.html writes them: short and lower-case, so nothing surprising is stored
const isId = s => typeof s === "string" && s.length >= 1 && s.length <= PICK_MAX && /^[a-z0-9-]+$/.test(s);
function cleanIdMap(v) {
  if (v == null) return {};
  if (typeof v !== "object" || Array.isArray(v)) return null;
  const keys = Object.keys(v);
  if (keys.length > 10 || !keys.every(k => isId(k) && isId(v[k]))) return null;
  return Object.fromEntries(keys.map(k => [k, v[k]]));
}
function cleanIdList(v) {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > 20 || !v.every(isId)) return null;
  return [...v];
}

/* ---------------- Sessions ---------------- */

// Starting a session is two statements. They are handed out rather than run here so that the
// sign-up and login that finish with them can send them in a batch they are already making.
async function sessionStatements(env, userId, token, now) {
  return [
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now),
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await sha256hex(token), userId, now + SESSION_TTL),
  ];
}

async function newSession(env, userId) {
  const token = b64url(randomBytes(32));
  const now = Date.now();
  await env.DB.batch(await sessionStatements(env, userId, token, now));
  return token;
}

const SESSION_USER_SQL =
  "SELECT u.id, u.name, u.glyph, u.admin FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?";

// The stored form of the bearer token, or null when the call carries none.
async function sessionHash(request) {
  const token = bearer(request);
  return token ? sha256hex(token) : null;
}

async function currentUser(request, env) {
  const hash = await sessionHash(request);
  if (!hash) return null;
  return env.DB.prepare(SESSION_USER_SQL).bind(hash, Date.now()).first();
}

async function requireUser(request, env) {
  const user = await currentUser(request, env);
  if (!user) throw new HttpError(401, "signed_out", "Please log in again.");
  return user;
}

function bearer(request) {
  const h = request.headers.get("Authorization") || "";
  const m = h.match(/^Bearer ([A-Za-z0-9_-]{20,100})$/);
  return m ? m[1] : null;
}

// admin is sent so the site knows whether to offer the bookings list. It decides nothing on its
// own: every read of a booking is checked against the database again, here.
const publicUser = u => ({ id: u.id, name: u.name, glyph: u.glyph, admin: !!u.admin });

async function requireAdmin(request, env) {
  const user = await requireUser(request, env);
  // Deliberately the same answer a stranger gets. Whether this site has an operator's list at all
  // is not something a signed-in visitor needs to learn by poking at it.
  if (!user.admin) throw new HttpError(404, "not_found");
  return user;
}

/* ---------------- WebAuthn checks ---------------- */

// DELETE ... RETURNING makes each challenge single-use, even if two requests race.
function takeChallengeStatement(env, id) {
  if (typeof id !== "string" || id.length > 64) throw new HttpError(400, "bad_challenge");
  return env.DB.prepare("DELETE FROM challenges WHERE id = ? RETURNING challenge, purpose, origin, pending, expires_at").bind(id);
}

function checkChallenge(ch, purpose, origin) {
  if (!ch || ch.purpose !== purpose || ch.origin !== origin || ch.expires_at < Date.now()) {
    throw new HttpError(400, "challenge_expired", "That took too long. Please try again.");
  }
  return ch;
}

async function takeChallenge(env, id, purpose, origin) {
  return checkChallenge(await takeChallengeStatement(env, id).first(), purpose, origin);
}

function checkClientData(bytes, type, ch) {
  let cd;
  try { cd = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new HttpError(400, "bad_credential"); }
  if (cd.type !== type) throw new HttpError(400, "bad_credential");
  if (cd.challenge !== ch.challenge) throw new HttpError(400, "bad_credential");
  if (cd.origin !== ch.origin) throw new HttpError(400, "bad_origin");
  if (cd.crossOrigin === true) throw new HttpError(400, "bad_origin");
}

async function parseAuthData(a, origin) {
  if (!(a instanceof Uint8Array) || a.length < 37) throw new HttpError(400, "bad_credential");
  const rpIdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(new URL(origin).hostname)));
  if (!equalBytes(a.subarray(0, 32), rpIdHash)) throw new HttpError(400, "bad_rp");
  const flags = a[32];
  if (!(flags & 0x01)) throw new HttpError(400, "no_user_presence");
  const signCount = new DataView(a.buffer, a.byteOffset + 33, 4).getUint32(0);
  const out = { flags, signCount, attested: !!(flags & 0x40) };
  if (out.attested) {
    if (a.length < 55) throw new HttpError(400, "bad_credential");
    const len = (a[53] << 8) | a[54];
    if (a.length < 55 + len + 1) throw new HttpError(400, "bad_credential");
    out.credId = a.slice(55, 55 + len);
    out.coseKey = cborDecode(a.subarray(55 + len), true);
  }
  return out;
}

function coseToJwk(k) {
  if (!(k instanceof Map)) throw new HttpError(400, "bad_key");
  const kty = k.get(1), alg = k.get(3);
  if (kty === 2 && alg === -7 && k.get(-1) === 1) {
    return { alg, jwk: { kty: "EC", crv: "P-256", x: b64url(k.get(-2)), y: b64url(k.get(-3)), ext: true } };
  }
  if (kty === 1 && alg === -8 && k.get(-1) === 6) {
    return { alg, jwk: { kty: "OKP", crv: "Ed25519", x: b64url(k.get(-2)), ext: true } };
  }
  if (kty === 3 && alg === -257) {
    const n = k.get(-1);
    if (!(n instanceof Uint8Array) || n.length < 256) throw new HttpError(400, "unsupported_key"); // RSA keys must be 2048 bits or more
    return { alg, jwk: { kty: "RSA", alg: "RS256", n: b64url(k.get(-1)), e: b64url(k.get(-2)), ext: true } };
  }
  throw new HttpError(400, "unsupported_key", "This device's passkey type isn't supported.");
}

function keyAlgorithm(alg) {
  if (alg === -7) return { import: { name: "ECDSA", namedCurve: "P-256" }, verify: { name: "ECDSA", hash: "SHA-256" } };
  if (alg === -8) return { import: { name: "Ed25519" }, verify: { name: "Ed25519" } };
  if (alg === -257) return { import: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, verify: { name: "RSASSA-PKCS1-v1_5" } };
  throw new HttpError(400, "unsupported_key");
}

async function importKey(jwk, alg) {
  try { return await crypto.subtle.importKey("jwk", jwk, keyAlgorithm(alg).import, false, ["verify"]); }
  catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, "bad_key"); }
}

async function verifySignature(jwk, alg, sig, data) {
  const key = await importKey(jwk, alg);
  // WebAuthn sends ECDSA signatures in DER; Web Crypto wants raw r||s.
  const s = alg === -7 ? derToRaw(sig) : sig;
  if (!s) return false;
  try { return await crypto.subtle.verify(keyAlgorithm(alg).verify, key, s, data); } catch { return false; }
}

function derToRaw(der) {
  try {
    // Strict: SEQUENCE { INTEGER r, INTEGER s } with exact lengths and nothing after it
    let i = 0;
    if (der.length < 8 || der[i++] !== 0x30) return null;
    const total = der[i++];
    if (total & 0x80 || total !== der.length - 2) return null;
    const part = () => {
      if (der[i++] !== 0x02) throw 0;
      const len = der[i++];
      if (len < 1 || len > 33 || i + len > der.length) throw 0;
      let v = der.subarray(i, i + len); i += len;
      while (v.length > 32 && v[0] === 0) v = v.subarray(1);
      if (v.length > 32) throw 0;
      const out = new Uint8Array(32); out.set(v, 32 - v.length); return out;
    };
    const raw = concat(part(), part());
    return i === der.length ? raw : null;
  } catch { return null; }
}

/* ---------------- Minimal CBOR (enough for WebAuthn) ---------------- */

function cborDecode(bytes, allowTrailing = false) {
  let i = 0, depth = 0;
  const need = n => { if (i + n > bytes.length) throw new HttpError(400, "bad_cbor"); };
  const uint = info => {
    if (info < 24) return info;
    const n = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : 0;
    if (!n) throw new HttpError(400, "bad_cbor");
    need(n); let v = 0; for (let k = 0; k < n; k++) v = v * 256 + bytes[i++]; return v;
  };
  const item = () => {
    if (++depth > 16) throw new HttpError(400, "bad_cbor");
    need(1);
    const b = bytes[i++], major = b >> 5, info = b & 31;
    let v;
    if (major === 0) v = uint(info);
    else if (major === 1) v = -1 - uint(info);
    else if (major === 2) { const n = uint(info); need(n); v = bytes.slice(i, i + n); i += n; }
    else if (major === 3) { const n = uint(info); need(n); v = new TextDecoder().decode(bytes.subarray(i, i + n)); i += n; }
    else if (major === 4) { const n = uint(info); if (n > 64) throw new HttpError(400, "bad_cbor"); v = []; for (let k = 0; k < n; k++) v.push(item()); }
    else if (major === 5) {
      const n = uint(info); if (n > 64) throw new HttpError(400, "bad_cbor");
      const m = new Map(); for (let k = 0; k < n; k++) { const key = item(); m.set(key, item()); }
      // Text-keyed maps (attestationObject) come back as plain objects
      v = [...m.keys()].every(x => typeof x === "string") ? Object.fromEntries(m) : m;
    }
    else if (major === 7 && info === 20) v = false;
    else if (major === 7 && info === 21) v = true;
    else if (major === 7 && info === 22) v = null;
    else throw new HttpError(400, "bad_cbor");
    depth--;
    return v;
  };
  const v = item();
  if (!allowTrailing && i !== bytes.length) throw new HttpError(400, "bad_cbor");
  return v;
}

/* ---------------- Helpers ---------------- */

function allowedOrigins(env) { return String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean); }
function activityIds(env) { return String(env.ACTIVITY_IDS || "").split(",").map(s => s.trim()).filter(Boolean); }

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

async function limit(binding, key) {
  if (!binding) return; // not configured (e.g. some local runs)
  const { success } = await binding.limit({ key });
  if (!success) throw new HttpError(429, "slow_down", "Too many tries. Wait a minute and try again.");
}

function ip(request) { return request.headers.get("CF-Connecting-IP") || "local"; }

async function readJson(request) {
  const len = Number(request.headers.get("Content-Length") || 0);
  if (len > MAX_BODY) throw new HttpError(413, "too_large");
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, "too_large");
  if (!text) return {};
  try { const v = JSON.parse(text); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
  catch { throw new HttpError(400, "bad_json"); }
}

function str(v, max) {
  if (typeof v !== "string" || !v || v.length > max) throw new HttpError(400, "bad_credential");
  return v;
}

// Control, private-use, unassigned and surrogate characters, plus an explicit set of harmful format characters
// (bidi controls, zero-width space, word joiner and invisible operators, BOM, interlinear annotation).
// Other format characters stay: ZWJ/ZWNJ, emoji tag sequences (flags), soft hyphen, Arabic signs. Newlines are kept.
const INVISIBLE = /[\p{Cc}\p{Co}\p{Cn}\p{Cs}](?<!\n)|[\u061C\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\uFFF9-\uFFFB]/gu;

function cleanName(v, max = NAME_MAX) {
  if (typeof v !== "string") return null;
  // Keeps ZWJ/ZWNJ (U+200C/D), which emoji and scripts like Persian need
  const s = v.normalize("NFC").replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
  return s.length >= 1 && [...s].length <= max ? s : null;
}

function cleanText(v, max) {
  if (typeof v !== "string") return null;
  const s = v.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ").replace(INVISIBLE, "").replace(/\n{3,}/g, "\n\n").trim();
  return [...s].length <= max ? s : null;
}

function randomBytes(n) { return crypto.getRandomValues(new Uint8Array(n)); }

function b64url(bytes) {
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s) {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new HttpError(400, "bad_base64");
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

async function sha256hex(s) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...d].map(b => b.toString(16).padStart(2, "0")).join("");
}

function concat(a, b) { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }
function equalBytes(a, b) { if (a.length !== b.length) return false; let d = 0; for (let k = 0; k < a.length; k++) d |= a[k] ^ b[k]; return d === 0; }
