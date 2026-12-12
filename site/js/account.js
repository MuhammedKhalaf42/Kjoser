/* Passkey accounts and reviews: everything that talks to the API in api/. Sign-up, login,
   logout, deleting an account, the star ratings on the cards and the review list and form
   on a booking page. */

/* ---------- Accounts (passkeys) and reviews ---------- */
// The API is a Cloudflare Worker (see api/). Local testing talks to `wrangler dev`.
const API = location.hostname === "localhost" || location.hostname === "127.0.0.1" ? "http://localhost:8787" : "https://kjoser-api.wealth-engine.workers.dev";
const COMMENT_MAX = 500, API_TIMEOUT = 15000;
let me = null, token = null, RATINGS = {};
try { token = localStorage.getItem("kjoser-token"); me = JSON.parse(localStorage.getItem("kjoser-user") || "null"); } catch {}

const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));

class ApiError extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }
async function api(path, { method = "GET", body } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), API_TIMEOUT);
  let res, data;
  try {
    res = await fetch(API + path, { method, headers, signal: ctl.signal, body: body === undefined ? undefined : JSON.stringify(body) });
    data = await res.json().catch(() => ({}));
  } catch { throw new ApiError(ctl.signal.aborted ? "timeout" : "network", 0); }
  finally { clearTimeout(timer); }
  if (!res.ok) {
    if (res.status === 401 && data.error === "signed_out") setSession(null, null);
    throw new ApiError(data.error || "server_error", res.status);
  }
  return data;
}
function errText(e) {
  const code = e && (e.code || e.name);
  return t({
    network: "errNetwork", timeout: "errTimeout", slow_down: "errSlow", challenge_expired: "errExpired", signed_out: "errSignedOut",
    unknown_passkey: "errUnknown", already_registered: "errExists", InvalidStateError: "errExists",
    NotAllowedError: "errCancelled", AbortError: "errCancelled", OperationError: "errCancelled", bad_name: "acctErrName", bad_stars: "errStars", bad_comment: "errComment",
  }[code] || "errGeneric");
}
function setSession(newToken, user) {
  token = newToken; me = user;
  try {
    if (token) { localStorage.setItem("kjoser-token", token); localStorage.setItem("kjoser-user", JSON.stringify(user)); }
    else { localStorage.removeItem("kjoser-token"); localStorage.removeItem("kjoser-user"); }
  } catch {}
  renderAcctBtn();
  if (current) loadReviews(current);
}
const passkeysOk = () => !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);

// One abortable passkey prompt at a time; closing the account dialog cancels it
let pkAbort = null;
function newPkSignal() { if (pkAbort) pkAbort.abort(); pkAbort = new AbortController(); return pkAbort.signal; }
const abortErr = () => new DOMException("Aborted", "AbortError");
async function signUp(name, signal) {
  const { challengeId, options: o } = await api("/auth/register/options", { method: "POST", body: { name } });
  const cred = await navigator.credentials.create({ signal, publicKey: { ...o, challenge: unb64u(o.challenge), user: { ...o.user, id: unb64u(o.user.id) } } });
  if (signal && signal.aborted) throw abortErr();
  const r = cred.response;
  const out = await api("/auth/register/verify", { method: "POST", body: { challengeId, credential: {
    id: cred.id, rawId: b64u(cred.rawId), type: cred.type,
    response: { clientDataJSON: b64u(r.clientDataJSON), attestationObject: b64u(r.attestationObject) } } } });
  setSession(out.token, out.user);
  return out.user;
}
async function logIn(signal) {
  const { challengeId, options: o } = await api("/auth/login/options", { method: "POST", body: {} });
  const cred = await navigator.credentials.get({ signal, publicKey: { ...o, challenge: unb64u(o.challenge) } });
  if (signal && signal.aborted) throw abortErr();
  const r = cred.response;
  const out = await api("/auth/login/verify", { method: "POST", body: { challengeId, credential: {
    id: cred.id, rawId: b64u(cred.rawId), type: cred.type,
    response: { clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.authenticatorData), signature: b64u(r.signature), userHandle: r.userHandle ? b64u(r.userHandle) : null } } } });
  setSession(out.token, out.user);
  return out.user;
}

function renderAcctBtn() {
  const b = $("#acct-btn");
  if (me) {
    b.className = "acct-btn";
    b.innerHTML = `<span class="glyph" aria-hidden="true">${esc(me.glyph)}</span><span class="acct-name" dir="auto">${esc(me.name)}</span>`;
    b.setAttribute("aria-label", t("accountOf", me.name));
  } else {
    b.className = "acct-btn out";
    b.textContent = t("login");
    b.removeAttribute("aria-label");
  }
}

const dlg = $("#acct");
let afterAuth = null;   // e.g. return to the review form after logging in
function openAcct(then) { afterAuth = then || null; renderAcct(); if (!dlg.open) dlg.showModal(); const n = $("#join-name"); if (n) n.focus(); }
function closeAcct() { if (dlg.open) dlg.close(); }
let skipRefocus = false;
dlg.addEventListener("close", () => { if (pkAbort) { pkAbort.abort(); pkAbort = null; } if (skipRefocus) { skipRefocus = false; return; } $("#acct-btn").focus({ preventScroll: true }); });
dlg.addEventListener("click", e => { if (e.target === dlg) closeAcct(); });   // click outside the box
$("#acct-btn").addEventListener("click", () => openAcct());

function renderAcct(msg = "", kind = "") {
  const inner = $("#acct-inner");
  const top = title => `<div class="acct-top"><h2 id="acct-title">${title}</h2><button type="button" class="x-btn" data-close aria-label="${t("close")}">×</button></div>`;
  const msgP = `<p class="msg ${kind}" id="acct-msg" role="status">${esc(msg)}</p>`;
  if (me) {
    inner.innerHTML = `${top(t("signedInTitle"))}
      <div class="cartouche"><span class="glyph" aria-hidden="true">${esc(me.glyph)}</span><span class="name" dir="auto">${esc(me.name)}</span></div>
      <p>${t("signedInText")}</p>${msgP}
      <button type="button" class="btn ghost wide" id="do-logout">${t("logout")}</button>
      <button type="button" class="btn danger wide" id="do-delete">${t("deleteAccount")}</button>`;
    $("#do-logout").onclick = async () => { try { await api("/auth/logout", { method: "POST", body: {} }); } catch {} setSession(null, null); closeAcct(); };
    $("#do-delete").onclick = async e => {
      if (!confirm(t("deleteConfirm"))) return;
      e.currentTarget.disabled = true;
      try { await api("/me", { method: "DELETE" }); setSession(null, null); closeAcct(); RATINGS = {}; loadRatings(); }
      catch (err) { renderAcct(errText(err), "bad"); }
    };
    return;
  }
  if (!passkeysOk()) { inner.innerHTML = `${top(t("joinTitle"))}<p class="msg bad">${t("errNoPasskey")}</p>`; return; }
  inner.innerHTML = `${top(t("joinTitle"))}
    <p>${t("joinText")}</p>
    <form id="join-form" novalidate style="display:grid;gap:14px">
      <div class="field">
        <label class="lbl" for="join-name">${t("nameLabel")}</label>
        <input id="join-name" name="name" autocomplete="nickname" autocapitalize="words" required aria-describedby="join-hint">
        <span id="join-hint" style="font-size:13px;color:var(--muted)">${t("nameHint")}</span>
      </div>
      <div class="cartouche" aria-hidden="true"><span class="glyph">𓂀</span><span class="name placeholder" id="cart-name">${t("yourName")}</span></div>
      <p class="cartouche-note">${t("cartoucheNote")}</p>
      ${msgP}
      <button class="btn wide" id="do-join">${t("createPasskey")}</button>
    </form>
    <div class="or">${t("haveOne")}</div>
    <button type="button" class="btn ghost wide" id="do-login">${t("loginPasskey")}</button>`;
  const nameIn = $("#join-name"), cart = $("#cart-name");
  nameIn.addEventListener("input", () => { const v = nameIn.value.trim(); if ($("#acct-msg").classList.contains("bad")) say(""); cart.textContent = v || t("yourName"); cart.classList.toggle("placeholder", !v); });
  const busy = on => { for (const b of inner.querySelectorAll("button:not([data-close])")) b.disabled = on; };
  const say = (text, k = "") => { const m = $("#acct-msg"); m.textContent = text; m.className = "msg " + k; };
  const done = (text) => { say(text, "good"); const then = afterAuth; afterAuth = null; setTimeout(async () => { skipRefocus = !!then; closeAcct(); if (then) await then(); }, 900); };
  $("#join-form").addEventListener("submit", async e => {
    e.preventDefault();
    const name = nameIn.value.trim();
    if (!name || [...name].length > 30) { say(t("acctErrName"), "bad"); nameIn.setAttribute("aria-invalid", "true"); nameIn.focus(); return; }
    nameIn.removeAttribute("aria-invalid");
    busy(true); say(t("working"));
    const sig = newPkSignal();
    try { const u = await signUp(name, sig); renderAcctBtn(); done(t("welcome", u.name)); }
    catch (err) { if (sig.aborted) return; say(errText(err), "bad"); busy(false); }
  });
  $("#do-login").onclick = async () => {
    busy(true); say(t("working"));
    const sig = newPkSignal();
    try { const u = await logIn(sig); done(t("welcomeBack", u.name)); }
    catch (err) { if (sig.aborted) return; say(errText(err), "bad"); busy(false); }
  };
}
document.addEventListener("click", e => { if (e.target.closest("#acct [data-close]")) closeAcct(); });

// Ratings on the cards
const fmt1 = n => new Intl.NumberFormat(LANGS[lang].locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(n);
const starsText = n => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
function ratingBadge(id) {
  const r = RATINGS[id];
  if (!r || !r.count) return "";
  return `<div class="rating" role="img" aria-label="${esc(t("ratedAria", fmt1(r.avg), r.count))}"><span class="s" aria-hidden="true">★</span><b aria-hidden="true">${fmt1(r.avg)}</b><span aria-hidden="true">(${r.count})</span></div>`;
}
async function loadRatings() {
  try { RATINGS = (await api("/ratings")).ratings || {}; } catch { RATINGS = {}; }
  if (!$("#view-list").hidden) renderGrid();
}

function renderTitleRating(id) {
  const box = $("#title-rating"), r = RATINGS[id];
  if (!box) return;
  box.innerHTML = r && r.count ? `<button type="button" class="rating-link" id="to-reviews"><span class="stars-show" aria-hidden="true">${starsText(r.avg)}</span> <b>${fmt1(r.avg)}</b> · ${t("reviewCount", r.count)}</button>` : "";
  const b = $("#to-reviews");
  if (b) b.onclick = () => { const sec = $("#reviews"); sec.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); $("#rev-title").setAttribute("tabindex", "-1"); $("#rev-title").focus({ preventScroll: true }); };
}
// Reviews on the booking page
let reviewsFor = null, revDraft = null, lastReviews = {};
// An unsent review (stars and text) survives a language switch: saved before the redraw, put back when the form is drawn again
function captureDraft() {
  const text = $("#rev-text");
  if (text) revDraft = { id: current, stars: +(($("#star-pick input:checked") || {}).value || 0), text: text.value };
}
async function loadReviews(id) {
  reviewsFor = id;
  let data;
  try { data = await api("/reviews/" + encodeURIComponent(id)); }
  catch {
    if (reviewsFor === id && $("#rev-body")) {
      $("#rev-body").innerHTML = `<p class="msg">${t("reviewsError")}</p><button type="button" class="btn ghost" id="rev-retry">${t("retry")}</button>`;
      $("#rev-retry").onclick = () => { $("#rev-body").innerHTML = `<p class="msg">${t("reviewsLoading")}</p>`; loadReviews(id); };
    }
    return;
  }
  if (reviewsFor !== id || current !== id || !$("#rev-body")) return;
  RATINGS[id] = { avg: data.avg, count: data.count };
  renderReviews(id, data);
  renderTitleRating(id);
}
function renderReviews(id, data, msg = "", kind = "") {
  lastReviews[id] = data;
  const mine = data.reviews.find(r => r.mine);
  const dateFmt = new Intl.DateTimeFormat(LANGS[lang].locale, { day: "numeric", month: "short", year: "numeric" });
  const sum = data.count
    ? `<div class="rev-sum" role="img" aria-label="${esc(t("ratedAria", fmt1(data.avg), data.count))}"><span class="big" aria-hidden="true">${fmt1(data.avg)}</span><span class="stars-show" aria-hidden="true">${starsText(data.avg)}</span><span style="color:var(--muted)" aria-hidden="true">${t("reviewCount", data.count)}</span></div>`
    : `<p style="margin:0;color:var(--muted)">${t("noReviews")}</p>`;
  let form;
  if (!me) form = `<div><button type="button" class="btn ghost" id="rev-login">${t("loginToReview")}</button></div>`;
  else {
    const v = mine ? mine.stars : 0;
    form = `<form class="rev-form" id="rev-form" novalidate>
      <fieldset class="star-pick-wrap"><legend>${t("yourRating")}</legend>
        <div class="star-pick" id="star-pick">${[1, 2, 3, 4, 5].map(n => `<input type="radio" name="stars" id="star-${n}" value="${n}"${n === v ? " checked" : ""}><label for="star-${n}" data-n="${n}" title="${t("starN", n)}" class="${n <= v ? "on" : ""}"><span aria-hidden="true">★</span><span class="sr">${t("starN", n)}</span></label>`).join("")}</div>
      </fieldset>
      <div class="field"><label for="rev-text">${t("commentLabel")}</label>
        <textarea id="rev-text" dir="auto" aria-describedby="rev-left">${esc(mine ? mine.comment : "")}</textarea>
        <span id="rev-left" style="font-size:12px;color:var(--muted)"></span></div>
      <p class="msg ${kind}" id="rev-msg" role="status" tabindex="-1">${esc(msg)}</p>
      <div class="rev-actions"><button class="btn" id="rev-save">${t(mine ? "updateReview" : "postReview")}</button>
        ${mine ? `<button type="button" class="btn danger" id="rev-del">${t("deleteReview")}</button>` : ""}</div>
    </form>`;
  }
  const list = data.reviews.length ? `<ul class="rev-list">${data.reviews.map(r => `<li class="rev-item">
      <span class="glyph" aria-hidden="true">${esc(r.glyph)}</span>
      <div class="who"><b dir="auto">${esc(r.name)}</b>${r.mine ? `<span class="you-tag">${t("you")}</span>` : ""}<span class="stars-show" role="img" aria-label="${esc(t("starN", r.stars))}">${starsText(r.stars)}</span><span class="when">${dateFmt.format(new Date(r.updatedAt))}</span></div>
      ${r.comment ? `<p class="text" dir="auto">${esc(r.comment)}</p>` : ""}
    </li>`).join("")}</ul>` : "";
  $("#rev-body").innerHTML = `<div class="reviews">${sum}${form}${list}</div>`;

  if (!me) { $("#rev-login").onclick = () => openAcct(async () => { await loadReviews(id); const f = $("#star-1"); if (f) f.focus(); }); return; }
  const pick = $("#star-pick"), text = $("#rev-text"), left = $("#rev-left");
  const paint = n => pick.querySelectorAll("label").forEach(l => l.classList.toggle("on", +l.dataset.n <= n));
  const chosen = () => +((pick.querySelector("input:checked") || {}).value || 0);
  pick.addEventListener("change", () => paint(chosen()));
  pick.addEventListener("mouseover", e => { const l = e.target.closest("label"); if (l) paint(+l.dataset.n); });
  pick.addEventListener("mouseleave", () => paint(chosen()));
  if (revDraft && revDraft.id === id) {
    const r = revDraft.stars && $("#star-" + revDraft.stars); if (r) { r.checked = true; paint(revDraft.stars); }
    text.value = revDraft.text; revDraft = null;
  }
  const count = () => { const n = COMMENT_MAX - [...text.value].length; left.textContent = t("charsLeft", Math.max(0, n)); left.style.color = n < 0 ? "var(--err)" : ""; };
  text.addEventListener("input", count); count();
  const say = (s, k = "") => { const m = $("#rev-msg"); m.textContent = s; m.className = "msg " + k; };
  $("#rev-form").addEventListener("submit", async e => {
    e.preventDefault();
    const stars = chosen();
    if (!stars) { say(t("errStars"), "bad"); $("#star-1").focus(); return; }
    if ([...text.value].length > COMMENT_MAX) { say(t("errComment"), "bad"); text.focus(); return; }
    $("#rev-save").disabled = true;
    try {
      await api("/reviews/" + encodeURIComponent(id), { method: "PUT", body: { stars, comment: text.value } });
    } catch (err) {
      if (err.status === 401) { sessionExpired(id, stars, text.value); return; }
      say(errText(err), "bad"); $("#rev-save").disabled = false; return;
    }
    await reloadAfterWrite(id, t("reviewSaved"), d => patchMine(d, { stars, comment: text.value }));
  });
  const del = $("#rev-del");
  if (del) del.onclick = async () => {
    if (!confirm(t("confirmDeleteReview"))) return;
    del.disabled = true;
    try { await api("/reviews/" + encodeURIComponent(id), { method: "DELETE" }); }
    catch (err) {
      if (err.status === 401) { sessionExpired(id, chosen(), text.value); return; }
      say(errText(err), "bad"); del.disabled = false; return;
    }
    await reloadAfterWrite(id, t("reviewDeleted"), d => patchMine(d, null));
  };
}
// The login ran out while writing: keep the draft, clear the session, ask for a new login, and put the draft back afterwards
function sessionExpired(id, stars, text) {
  const draft = { id, stars, text };
  revDraft = draft;
  if (token) setSession(null, null);
  // set again right before the reload that follows login: the reload triggered by logging in itself would otherwise use it up
  openAcct(async () => { revDraft = draft; await loadReviews(id); const f = $("#star-1"); if (f) f.focus(); });
  renderAcct(t("errSignedOut"), "bad");
}
// Local copy of a list after our own write, used when the reload after it fails
function patchMine(data, mineNew) {
  const reviews = data.reviews.filter(r => !r.mine);
  if (mineNew) reviews.unshift({ mine: true, name: me ? me.name : "", glyph: me ? me.glyph : "", stars: mineNew.stars, comment: mineNew.comment, updatedAt: new Date().toISOString() });
  const count = reviews.length, avg = count ? Math.round(reviews.reduce((a, r) => a + r.stars, 0) / count * 10) / 10 : 0;
  return { ...data, reviews, count, avg };
}
async function reloadAfterWrite(id, msg, patch) {
  let data;
  try { data = await api("/reviews/" + encodeURIComponent(id)); }
  catch { if (!lastReviews[id]) return; data = patch(lastReviews[id]); }
  RATINGS[id] = { avg: data.avg, count: data.count };
  if (current === id) { renderTitleRating(id); renderReviews(id, data, msg, "good"); const m = $("#rev-msg"); if (m) m.focus(); }
}
// Check a saved login is still valid
// Logged out in another tab
window.addEventListener("storage", e => {
  if ((e.key === "kjoser-token" || e.key === null) && !localStorage.getItem("kjoser-token") && token) {
    token = null; me = null;
    renderAcctBtn();
    if (dlg.open) renderAcct();
    if (current) loadReviews(current);
  }
});
