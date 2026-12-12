/* Browsing and booking: formatting and prices, the activity cards, the filter rail, the
   booking panel and its running total, moving between the list and a booking, the loading
   panel, the language switch and the light/dark switch. */

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const countryName = c => place(COUNTRIES.find(x => x.code === c).name);
const fmt = (n, cur) => {
  try { return new Intl.NumberFormat(LANGS[lang].locale, { style: "currency", currency: cur, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n); }
  catch { return cur + " " + n; }
};
const fmtHours = h => h >= 12 ? t("fullDay") : h < 1 ? t("minutes", Math.round(h * 60)) : t("hours", h);
// Pricing: per person by default; "group" activities charge per boat, tiered by group size (tiers: [{ upTo, price }], ascending)
const isGroupPriced = a => a.pricing === "group" && Array.isArray(a.tiers) && a.tiers.length > 0;
// "booking" activities charge nothing per head: the total is the per-booking fees below, plus any add-ons
const isBookingPriced = a => a.pricing === "booking";
const priceFor = (a, people) => isGroupPriced(a) ? (a.tiers.find(x => people <= x.upTo) || a.tiers[a.tiers.length - 1]).price
  : isBookingPriced(a) ? 0 : Math.max(a.minTotal || 0, a.price * people);
// "choices" are pick-one options charged once per booking (how you get there); add-ons with per: "rider" are charged for however many of the group take part
// "groupFees" are charges made once per booking: either a flat price, or tiers that step up with the group size
const fees = a => a.groupFees || [];
const feeFor = (f, people) => f.tiers?.length ? (f.tiers.find(x => people <= x.upTo) || f.tiers[f.tiers.length - 1]) : { price: f.price };
const feesFrom = a => fees(a).reduce((n, f) => n + (f.tiers?.length ? f.tiers[0].price : f.price), 0);
const extraLines = (a, picks, riders, people) => [
  ...fees(a).map(f => { const x = feeFor(f, people); return { label: x.label ? `${f.label} \u00b7 ${x.label}` : f.label, cost: x.price }; }),
  ...(a.choices || []).map(c => { const o = c.options.find(x => x.id === picks[c.id]) || c.options[0]; return { label: o.label, cost: o.price }; }),
  ...a.addons.filter(o => o.per === "rider" && riders[o.id] > 0).map(o => ({ label: `${o.label} × ${riders[o.id]}`, cost: o.price * riders[o.id] }))];
const tiersHtml = (tiers, cur) => tiers.map((x, i) => `<li><span>${t("tierPeople", i ? tiers[i - 1].upTo + 1 : 1, x.upTo)}${x.label ? ` \u00b7 ${esc(x.label)}` : ""}</span><b>${fmt(x.price, cur)}</b></li>`).join("");
// The price shown on a card, in the panel header and on the mobile bar: per boat, per person, or per person plus a per-booking charge
const priceBlock = a => isGroupPriced(a)
  ? `<small>${t("fromShort")}</small><b>${fmt(a.price, a.cur)} <span class="per">${t("perBoatShort")}</span></b>`
  : isBookingPriced(a)
  ? `<small>${t("fromShort")}</small><b>${fmt(feesFrom(a), a.cur)} <span class="per">${t("perBooking")}</span></b>`
  : `<small>${a.minTotal || fees(a).length ? t("fromShort") : t("fromPP")}</small><b>${fmt(a.price, a.cur)}${a.minTotal || fees(a).length ? ` <span class="per">${t("perPersonShort")}</span>` : ""}</b>`
    + (a.minTotal ? `<small class="min">${t("minBooking", fmt(a.minTotal, a.cur))}</small>`
      : fees(a).length ? `<small class="min">${t("plusTransport", fmt(feesFrom(a), a.cur))}</small>` : "");
const ageShort = a => a.minAge ? t("age", a.minAge) : t("allAges");
const ageLong = a => a.minAge ? t("years", a.minAge) : t("allAges");
const icon = (type, cls = "icon") => `<svg class="${cls}" aria-hidden="true"><use href="#i-${type}"/></svg>`;
// Photo if there is one, the drawn icon otherwise (also shown if the photo fails to load)
/* How many cards load their photo straight away: the first row on a wide screen, the first
   couple of cards on a phone. Everything after that waits until it is scrolled near. */
const EAGER_CARDS = 4;
/* Photos ship as AVIF, WebP and JPEG side by side; the browser takes the first format it knows.
   If none of them loads, the drawn icon underneath is uncovered again. `eager` is for the picture
   that is on screen before any scrolling: the first cards, and the photo on a booking page. */
const photo = (a, eager) => {
  const p = PHOTOS[a.id];
  if (!p) return "";
  const drop = "this.closest('.art').classList.remove('has-photo');this.closest('picture').remove()";
  return `<picture><source type="image/avif" srcset="photos/${a.id}.avif"><source type="image/webp" srcset="photos/${a.id}.webp">`
    + `<img class="photo" src="photos/${a.id}.jpg" alt="${esc(a.title)}" width="${p.w}" height="${p.h}"`
    + ` loading="${eager ? "eager" : "lazy"}" decoding="async"${eager ? ` fetchpriority="high"` : ""}`
    + ` onerror="${drop}"></picture>`;
};
const art = (a, eager = false) => `<div class="art ${TYPES[a.type].art}${PHOTOS[a.id] ? " has-photo" : ""}">${icon(a.type)}${photo(a, eager)}<span class="tag">${typeLabel(a.type)}</span></div>`;
const credit = a => { const p = PHOTOS[a.id]; return p ? `<p class="credit">${t("photo")}: ${esc(p.by)}, ${esc(p.lic)}, ${t("via")}<a href="${esc(p.url)}" target="_blank" rel="noopener">Wikimedia Commons</a>${p.note ? ` (${esc(STR[lang].notes[p.note] || p.note)})` : ""}</p>` : ""; };

const state = { country: COUNTRIES.find(c => c.live).code, city: "all", type: "all", q: "", sort: "pop" };

function renderChips() {
  const cRow = $("#country-chips");
  cRow.hidden = COUNTRIES.length < 2;
  renderCountryChips();
  cRow.addEventListener("click", e => {
    const b = e.target.closest("[data-country]"); if (!b) return;
    state.country = b.dataset.country; state.city = "all"; state.type = "all"; renderCityChips(); renderTypeChips(); renderGrid();
    cRow.querySelectorAll("[data-country]").forEach(x => x.setAttribute("aria-pressed", x === b));
  });
  $("#city-chips").addEventListener("click", e => {
    const b = e.target.closest("[data-city]"); if (!b) return;
    state.city = b.dataset.city; state.type = "all"; renderCityChips(); renderTypeChips(); renderGrid();
  });
  $("#type-chips").addEventListener("click", e => {
    const b = e.target.closest("[data-type]"); if (!b) return;
    state.type = b.dataset.type; renderTypeChips(); renderGrid();
  });
  renderCityChips();
  renderTypeChips();
}

function renderCountryChips() {
  const cRow = $("#country-chips");
  cRow.querySelectorAll(".chip").forEach(x => x.remove());
  cRow.insertAdjacentHTML("beforeend", COUNTRIES.map(c => c.live
    ? `<button class="chip" type="button" data-country="${c.code}" aria-pressed="${c.code === state.country}"><span class="code">${c.code}</span>${esc(place(c.name))}</button>`
    : `<button class="chip" type="button" disabled title="${esc(t("comingSoon", place(c.name)))}"><span class="code">${c.code}</span>${esc(place(c.name))} <span class="soon">${t("soon")}</span></button>`).join(""));
}

function renderCityChips() {
  const inCountry = ACTIVITIES.filter(a => a.country === state.country);
  const cities = [...new Set(inCountry.filter(cityLive).map(a => a.city))];
  const soon = [...new Set(inCountry.map(a => a.city))].filter(c => !cities.includes(c));
  const row = $("#city-chips");
  row.querySelectorAll(".chip").forEach(x => x.remove());
  // With one open city there is nothing to choose: say where we are in one line instead of a filter row
  row.hidden = cities.length < 2;
  row.insertAdjacentHTML("beforeend", ["all", ...cities].map(c =>
    `<button class="chip" type="button" data-city="${esc(c)}" aria-pressed="${c === state.city}">${c === "all" ? t("allCities") : esc(place(c))}</button>`).join("") +
    soon.map(c => `<button class="chip" type="button" disabled title="${esc(t("comingSoon", place(c)))}">${esc(place(c))} <span class="soon">${t("soon")}</span></button>`).join(""));
  const where = $("#where");
  where.hidden = !row.hidden;
  where.innerHTML = `<svg width="16" height="16" aria-hidden="true"><use href="#i-pin"/></svg><span>${cities.length ? cities.map(c => esc(place(c))).join(", ") + ", " : ""}${esc(countryName(state.country))}</span>` +
    (soon.length ? `<span class="soon">${t("soon")}</span><span>${soon.map(c => esc(place(c))).join(", ")}</span>` : "");
}

// Only show activity types that exist in the selected country and city
function renderTypeChips() {
  const pool = ACTIVITIES.filter(a => cityLive(a) && a.country === state.country && (state.city === "all" || a.city === state.city));
  const types = Object.keys(TYPES).filter(t => pool.some(a => a.type === t));
  const row = $("#type-chips");
  row.querySelectorAll(".chip").forEach(x => x.remove());
  row.insertAdjacentHTML("beforeend", ["all", ...types].map(t =>
    `<button class="chip" type="button" data-type="${t}" aria-pressed="${t === state.type}">${t === "all" ? STR[lang].everything : typeLabel(t)}</button>`).join(""));
}

function renderGrid() {
  const fold = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = fold(state.q.trim());
  let list = ACTIVITIES.map(tx).filter(a =>
    cityLive(a) && a.country === state.country &&
    (state.city === "all" || a.city === state.city) &&
    (state.type === "all" || a.type === state.type) &&
    (!q || fold([a.title, ACTIVITIES.find(x => x.id === a.id).title, a.city, place(a.city), countryName(a.country), typeLabel(a.type), TYPES[a.type].label].join(" ")).includes(q)));
  const sorters = { pop: (a, b) => b.pop - a.pop, dur: (a, b) => a.hours - b.hours, lvl: (a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || b.pop - a.pop };
  list.sort((x, y) => (isOpen(y) ? 1 : 0) - (isOpen(x) ? 1 : 0) || sorters[state.sort](x, y));   // what's on sale first
  $("#count").textContent = t("count", list.length);
  // A listing that isn't on sale yet keeps its card, marked Soon, but isn't a link to the booking page
  const card = (a, i) => `
      ${art(a, i < EAGER_CARDS)}
      <div class="card-body">
        <h3>${esc(a.title)}</h3>
        <div class="place">${esc(place(a.city))}, ${countryName(a.country)}</div>
        ${ratingBadge(a.id)}
        <div class="facts">
          <span class="fact">${fmtHours(a.hours)}</span>
          <span class="fact lvl-${a.level}">${levelLabel(a.level)}</span>
          <span class="fact">${ageShort(a)}</span>
        </div>
      </div>
      <div class="card-foot">
        <div class="price">${priceBlock(a)}</div>
        ${isOpen(a) ? `<span class="btn">${t("book")}</span>` : `<span class="soon">${t("soon")}</span>`}
      </div>`;
  $("#grid").innerHTML = list.length ? list.map((a, i) => isOpen(a)
    ? `<a class="card" href="#book-${a.id}" data-id="${a.id}" data-open="${a.id}">${card(a, i)}</a>`
    : `<div class="card off" data-id="${a.id}" title="${esc(t("notYet"))}">${card(a, i)}</div>`).join("") :
    `<div class="empty">${t("noMatch")}<br><button class="btn" type="button" id="reset">${t("clear")}</button></div>`;
  const r = $("#reset");
  if (r) r.onclick = () => { state.city = "all"; state.type = "all"; state.q = ""; $("#q").value = "";
    renderCityChips(); renderTypeChips(); renderGrid(); };
}

/* ---------- Booking ---------- */
// Booking limits use the visitor's own calendar day; max is clamped to the end of a shorter month
const ymd = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
function bookingLimits() {
  // The visitor's own calendar day (tests/site/booking.spec.mjs: "earliest bookable date is local tomorrow")
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const tom = new Date(Date.UTC(y, m, d + 1));
  const lastDay = new Date(Date.UTC(y, m + 7, 0)).getUTCDate();   // 31 Aug + 6 months = end of Feb, not March
  const max = new Date(Date.UTC(y, m + 6, Math.min(d, lastDay)));
  const iso = x => ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
  return { min: iso(tom), max: iso(max) };
}
let panelWatch = null;

let booked = null;   // the confirmed booking, kept so the confirmation can be redrawn in another language
// Booking form values, so a language switch (which redraws the page) keeps what the visitor typed
function snapBooking() {
  const f = $("#book-form");
  return { booked, form: f ? {
    people: +$("#people").textContent, date: $("#date").value,
    slot: (f.querySelector("input[name=slot]:checked") || {}).value,
    addons: [...f.querySelectorAll("input[type=checkbox]:checked")].map(x => x.value),
    picks: Object.fromEntries([...f.querySelectorAll("input[data-choice]:checked")].map(x => [x.dataset.choice, x.value])),
    riders: Object.fromEntries([...f.querySelectorAll("output[data-rider]")].map(x => [x.dataset.rider, +x.textContent])),
    name: $("#name").value, email: $("#email").value, phone: $("#phone").value, notes: $("#notes").value } : null };
}
function showConfirm(a, b) {
  const date = new Date(b.iso + "T00:00:00").toLocaleDateString(LANGS[lang].locale, { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  const chosen = a.addons.filter(o => b.addons.includes(o.id));
  $("#mbar").hidden = true;
  $("#panel").innerHTML = `
      <div class="confirm">
        <div class="tick"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></div>
        <h2>${t("booked", esc(b.first))}</h2>
        <span class="ref" aria-label="${t("refLabel")}">${b.ref}</span>
        <div class="summary" style="border-top:0;padding-top:0">
          <div class="row"><span>${t("activity")}</span><span style="font-family:var(--font-body);text-align:right">${esc(a.title)}</span></div>
          <div class="row"><span>${t("date")}</span><span>${date}</span></div>
          <div class="row"><span>${t("startTime")}</span><span>${b.slot}</span></div>
          <div class="row"><span>${t("people")}</span><span>${b.people}</span></div>
          ${extraLines(a, b.picks || {}, b.riders || {}, b.people).map(x => `<div class="row"><span>${esc(x.label)}</span><span>${fmt(x.cost, a.cur)}</span></div>`).join("")}
          ${chosen.map(o => `<div class="row"><span>${esc(o.label)}</span><span>✓</span></div>`).join("")}
          <div class="row total"><span>${t("payOnDay")}</span><span>${fmt(b.total, a.cur)}</span></div>
        </div>
        <p style="margin:0;color:var(--muted)">${t("showRef", esc(a.meet), b.slot)}</p>
        <button class="btn wide" type="button" data-home>${t("another")}</button>
      </div>`;
}

function renderBooking(a, snap) {
  a = tx(a);
  const lim = bookingLimits();
  booked = snap ? snap.booked : null;
  $("#book-layout").innerHTML = `
    <article class="detail">
      ${art(a, true)}
      ${credit(a)}
      <div style="display:grid;gap:10px">
        <div class="place">${esc(place(a.city))}, ${countryName(a.country)}</div>
        <h1>${esc(a.title)}</h1>
        <div id="title-rating"></div>
        <p class="lead">${esc(a.blurb)}</p>
      </div>
      <dl class="spec">
        <div><dt>${t("duration")}</dt><dd>${fmtHours(a.hours)}</dd></div>
        <div><dt>${t("level")}</dt><dd class="lvl-${a.level}">${levelLabel(a.level)}</dd></div>
        <div><dt>${t("minAge")}</dt><dd>${ageLong(a)}</dd></div>
        <div><dt>${t("groupSize")}</dt><dd>${t("upTo", a.group)}</dd></div>
        <div><dt>${t("season")}</dt><dd>${STR[lang].seasons[a.season] || a.season}</dd></div>
      </dl>
      <section class="block"><h2>${t("included")}</h2><ul>${a.includes.map(i => `<li>${esc(i)}</li>`).join("")}</ul></section>
      <section class="block"><h2>${t("meeting")}</h2>
        <div class="meet"><strong style="display:flex;gap:6px;align-items:center"><svg width="18" height="18" aria-hidden="true"><use href="#i-pin"/></svg>${esc(a.meet)}</strong><span class="mono">${a.coords}</span><span style="color:var(--muted);font-size:14px">${t("arrive")}</span></div>
      </section>
      <section class="block"><h2>${t("cancellation")}</h2><p style="margin:0;max-width:62ch">${t("cancelText")}</p></section>
      <section class="block reviews" id="reviews" aria-labelledby="rev-title"><h2 id="rev-title">${t("reviews")}</h2><div id="rev-body"><p class="msg">${t("reviewsLoading")}</p></div></section>
    </article>

    <aside class="panel" id="panel" tabindex="-1" aria-label="${t("bookThis")}">
      <form id="book-form" novalidate>
        <div style="display:grid;gap:18px">
          ${isGroupPriced(a) ? `<div class="panel-head tiered"><span>${t("perBoat")}</span><ul class="tiers">${tiersHtml(a.tiers, a.cur)}</ul></div>`
            : isBookingPriced(a) ? ""
            : `<div class="panel-head"><b>${fmt(a.price, a.cur)}</b><span>${t("perPerson")}</span>${a.minTotal ? `<span class="min">${t("minBooking", fmt(a.minTotal, a.cur))}</span>` : ""}</div>`}
          ${fees(a).map(f => f.tiers
            ? `<div class="panel-head tiered"><span>${esc(t("feePerBooking", f.label))}</span><ul class="tiers">${tiersHtml(f.tiers, a.cur)}</ul></div>`
            : `<div class="panel-head"><b>${fmt(f.price, a.cur)}</b><span>${esc(t("feePerBooking", f.label))}</span></div>`).join("")}

          <div class="field" id="f-date">
            <label class="lbl" for="date">${t("date")}</label>
            <input id="date" type="date" min="${lim.min}" max="${lim.max}" value="${lim.min}" required>
            <span class="err" id="e-date"></span>
          </div>

          <fieldset>
            <legend>${t("startTime")}</legend>
            <div class="slots">${a.slots.map((s, i) => `<label class="slot"><input type="radio" name="slot" id="slot-${i}" value="${s}" ${i === 0 ? "checked" : ""}><span>${s}</span></label>`).join("")}</div>
          </fieldset>

          <fieldset>
            <legend>${t("participants")}</legend>
            <div class="stepper">
              <span>${t("people")} <span style="color:var(--muted);font-size:13px">${t("peopleHint", a.minAge, a.group)}</span></span>
              <div class="ctrl">
                <button type="button" id="minus" aria-label="${t("removePerson")}">−</button>
                <output id="people" aria-live="polite">2</output>
                <button type="button" id="plus" aria-label="${t("addPerson")}">+</button>
              </div>
            </div>
          </fieldset>

          ${(a.choices || []).map(c => `<fieldset><legend>${esc(c.label)}</legend>${c.options.map((o, i) => `
            <label class="addon" for="ch-${c.id}-${o.id}"><input type="radio" name="ch-${c.id}" id="ch-${c.id}-${o.id}" data-choice="${c.id}" value="${o.id}" ${c.required ? "required" : ""} ${i === 0 ? "checked" : ""}>
              <span class="a-txt">${esc(o.label)}</span>
              <span class="a-price">+${fmt(o.price, a.cur)}</span></label>`).join("")}</fieldset>`).join("")}

          ${a.addons.length ? `<fieldset><legend>${t("addons")}</legend>${a.addons.map(o => o.per === "rider" ? `
            <div class="stepper" role="group" aria-label="${t("riders")}">
              <span>${esc(o.label)} <span style="color:var(--muted);font-size:13px">+${fmt(o.price, a.cur)} ${t("perRider")}</span></span>
              <div class="ctrl">
                <button type="button" id="rd-${o.id}-minus" aria-label="${t("removeRider")}">−</button>
                <output id="rd-${o.id}" data-rider="${o.id}" aria-live="polite">0</output>
                <button type="button" id="rd-${o.id}-plus" aria-label="${t("addRider")}">+</button>
              </div>
            </div>` : `
            <label class="addon" for="ad-${o.id}"><input type="checkbox" id="ad-${o.id}" value="${o.id}">
              <span class="a-txt">${esc(o.label)}</span>
              <span class="a-price">+${fmt(o.price, a.cur)} ${o.per === "person" ? t("perPersonShort") : t("perBooking")}</span></label>`).join("")}</fieldset>` : ""}

          <fieldset>
            <legend>${t("yourDetails")}</legend>
            <div class="field" id="f-name"><label for="name">${t("fullName")}</label><input id="name" autocomplete="name" placeholder="${t("namePh")}" required><span class="err" id="e-name"></span></div>
            <div class="two">
              <div class="field" id="f-email"><label for="email">${t("email")}</label><input id="email" type="email" autocomplete="email" placeholder="you@example.com" required><span class="err" id="e-email"></span></div>
              <div class="field" id="f-phone"><label for="phone">${t("phone")}</label><input id="phone" type="tel" autocomplete="tel" placeholder="+44 7700 900123" required><span class="err" id="e-phone"></span></div>
            </div>
            <div class="field"><label for="notes">${t("guideNotes")}</label><textarea id="notes" rows="2" placeholder="${t("notesPh")}"></textarea></div>
          </fieldset>

          <div class="summary" id="summary"></div>
          <button class="btn wide" type="submit">${t("confirm")}</button>
          <p class="fine">${t("fine")}</p>
        </div>
      </form>
    </aside>

    <div class="mbar" id="mbar">
      <div class="price">${priceBlock(a)}</div>
      <a class="btn" href="#panel" id="mbar-go">${t("bookNow")}</a>
    </div>`;

  // Hide the mobile bar once the booking form is on screen (bar just stays visible where the API is missing)
  if (panelWatch) panelWatch.disconnect();
  if ("IntersectionObserver" in window) {
    panelWatch = new IntersectionObserver(entries => $("#mbar").classList.toggle("off", entries[entries.length - 1].isIntersecting));
    panelWatch.observe($("#panel"));
  }
  // Focus the panel, not the date field, so phones don't pop a date picker mid-scroll
  $("#mbar-go").onclick = e => { e.preventDefault();
    $("#panel").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    $("#panel").focus({ preventScroll: true }); };

  let people = 2;
  const form = $("#book-form");
  const update = () => {
    $("#people").textContent = people;
    $("#minus").setAttribute("aria-disabled", people <= 1);
    $("#plus").setAttribute("aria-disabled", people >= a.group);
    for (const id in riders) { riders[id] = Math.min(riders[id], people); $("#rd-" + id).textContent = riders[id];   // riders can't outnumber the group
      $("#rd-" + id + "-minus").setAttribute("aria-disabled", riders[id] <= 0);
      $("#rd-" + id + "-plus").setAttribute("aria-disabled", riders[id] >= people); }
    const chosen = a.addons.filter(o => o.per !== "rider" && $("#ad-" + o.id).checked);
    const picks = Object.fromEntries([...form.querySelectorAll("input[data-choice]:checked")].map(x => [x.dataset.choice, x.value]));
    const base = priceFor(a, people);
    const minNote = a.minTotal && a.price * people < a.minTotal ? " " + t("minNote", fmt(a.minTotal, a.cur)) : "";
    const rows = isBookingPriced(a) ? [] : [isGroupPriced(a)
      ? `<div class="row"><span>${t("groupRow", typeLabel(a.type), t("nPeople", people))}</span><span>${fmt(base, a.cur)}</span></div>`
      : `<div class="row"><span>${fmt(a.price, a.cur)} × ${t("nPeople", people)}${minNote}</span><span>${fmt(base, a.cur)}</span></div>`];
    let total = base;
    extraLines(a, picks, riders, people).forEach(x => { total += x.cost;
      rows.push(`<div class="row"><span>${esc(x.label)}</span><span>${fmt(x.cost, a.cur)}</span></div>`); });
    chosen.forEach(o => { const c = o.per === "person" ? o.price * people : o.price; total += c;
      rows.push(`<div class="row"><span>${esc(o.label)}</span><span>${fmt(c, a.cur)}</span></div>`); });
    rows.push(`<div class="row total"><span>${t("total")}</span><span>${fmt(total, a.cur)}</span></div>`);
    $("#summary").innerHTML = rows.join("");
    return { total, chosen, picks, riders: { ...riders } };
  };
  $("#minus").onclick = () => { if (people > 1) { people--; update(); } };
  $("#plus").onclick = () => { if (people < a.group) { people++; update(); } };
  const riders = {};   // how many of the group take each per-rider add-on
  for (const o of a.addons.filter(o => o.per === "rider")) {
    riders[o.id] = 0;
    $("#rd-" + o.id + "-minus").onclick = () => { if (riders[o.id] > 0) { riders[o.id]--; update(); } };
    $("#rd-" + o.id + "-plus").onclick = () => { if (riders[o.id] < people) { riders[o.id]++; update(); } };
  }
  form.addEventListener("change", update);
  const f0 = snap && snap.form;
  if (f0) {
    people = f0.people; $("#date").value = f0.date;
    for (const r of form.querySelectorAll("input[name=slot]")) r.checked = r.value === f0.slot;
    for (const c of form.querySelectorAll("input[type=checkbox]")) c.checked = f0.addons.includes(c.value);
    for (const [k, v] of Object.entries(f0.picks || {})) for (const r of form.querySelectorAll(`input[data-choice="${k}"]`)) r.checked = r.value === v;
    for (const [k, v] of Object.entries(f0.riders || {})) if (k in riders) riders[k] = Math.min(v, people);
    for (const k of ["name", "email", "phone", "notes"]) $("#" + k).value = f0[k];
  }
  update();

  form.addEventListener("submit", e => {
    e.preventDefault();
    const checks = [
      ["date", v => v && v >= $("#date").min && v <= $("#date").max, t("errDate")],
      ["name", v => v.trim().length >= 2, t("errName")],
      ["email", v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), t("errEmail")],
      ["phone", v => v.replace(/\D/g, "").length >= 7, t("errPhone")],
    ];
    let firstBad = null;
    checks.forEach(([id, ok, msg]) => {
      const good = ok($("#" + id).value);
      $("#f-" + id).classList.toggle("invalid", !good);
      $("#e-" + id).textContent = good ? "" : msg;
      if (!good && !firstBad) firstBad = $("#" + id);
    });
    if (firstBad) { firstBad.focus(); return; }

    const { total, chosen, picks } = update();
    const ref = "KJ-" + Math.random().toString(36).slice(2, 6).toUpperCase() + "-" + a.country;
    const slot = form.querySelector("input[name=slot]:checked").value;
    booked = { ref, iso: $("#date").value, slot, people, addons: chosen.map(o => o.id), picks, riders: { ...riders }, total, first: $("#name").value.trim().split(" ")[0] };
    showConfirm(a, booked);
    $("#panel").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  });
  if (booked) showConfirm(a, booked);
}

/* ---------- Navigation: switch views in the page (the artifact viewer doesn't pass hash changes through) ---------- */
let current = null;
function show(id, snap) {
  const a = id && ACTIVITIES.find(x => x.id === id && isOpen(x));
  current = a ? a.id : null;
  $("#view-list").hidden = !!a;
  $("#view-book").hidden = !a;
  if (a) { renderBooking(a, snap); loadReviews(a.id); document.title = tx(a).title + " · Kjoser"; }
  else { document.title = t("docTitle"); renderGrid(); }   // redraw so new ratings show on the cards
  if (!snap) { window.scrollTo(0, 0); revDraft = null; }
}

/* ---------- Loader: the square panel covers the page until the new view's top photos are ready ---------- */
const loader = $("#loader");
let loadToken = 0;
function waitForPhotos(view) {
  const imgs = [...view.querySelectorAll("img.photo")].slice(0, 4).filter(img => !img.complete);
  return Promise.all(imgs.map(img => new Promise(done => { img.addEventListener("load", done, { once: true }); img.addEventListener("error", done, { once: true }); })));
}
// minMs: a view swap holds the panel long enough to read as a transition rather than a flicker.
// First load has no transition to read, so it passes 0 and the panel leaves as soon as the photos are in.
function hideLoader(view, token, minMs = 350) {
  const minShow = new Promise(r => setTimeout(r, minMs));
  const maxWait = new Promise(r => setTimeout(r, 2000));  // never block the page on a slow photo
  Promise.race([Promise.all([minShow, waitForPhotos(view)]), maxWait]).then(() => {
    if (token !== loadToken) return;
    loader.hidden = true;
    document.body.removeAttribute("aria-busy");
  });
}
function go(id, push = true) {
  if (push) history.pushState(null, "", id ? "#book-" + id : location.pathname + location.search);
  const token = ++loadToken;
  loader.hidden = false;
  document.body.setAttribute("aria-busy", "true");
  requestAnimationFrame(() => requestAnimationFrame(() => {   // let the panel paint before the view swaps
    show(id);
    hideLoader($(id ? "#view-book" : "#view-list"), token);
  }));
}
document.addEventListener("click", e => {
  const open = e.target.closest("[data-open]");
  const home = e.target.closest("[data-home]");
  if (open) { e.preventDefault(); go(open.dataset.open); }
  else if (home) { e.preventDefault(); go(null); }
});
// The address bar follows the view: Back/Forward (popstate) and edited hashes show the matching view without a new history entry
function routeId() {
  const id = location.hash.startsWith("#book-") ? decodeURIComponent(location.hash.slice(6)) : null;
  if (id && !ACTIVITIES.some(x => x.id === id && isOpen(x))) { history.replaceState(null, "", location.pathname + location.search); return null; }
  return id;
}
const onRoute = () => { const id = routeId(); if (id !== current) go(id, false); };
window.addEventListener("popstate", onRoute);
window.addEventListener("hashchange", onRoute);
$("#q").addEventListener("input", e => { state.q = e.target.value; renderGrid(); });
$("#sort").addEventListener("change", e => { state.sort = e.target.value; renderGrid(); });

/* ---------- Fonts that are not needed for the first screen ----------
   The hieroglyph face is ~400 KB and only draws decoration; the Chinese faces are ~120 KB of
   @font-face rules and only matter in Chinese. Keeping both out of the <head> means the first
   paint waits on one small stylesheet instead of three. */
function addFontSheet(id, href, onReady) {
  if (document.getElementById(id)) return;
  const l = document.createElement("link");
  l.id = id; l.rel = "stylesheet"; l.href = href;
  if (onReady) { l.addEventListener("load", onReady, { once: true }); l.addEventListener("error", onReady, { once: true }); }
  document.head.appendChild(l);
}
function loadGlyphFont() {
  const reveal = () => document.documentElement.setAttribute("data-glyphs", "on");
  // Every sign the site can show is in the local subset, so there is no remote face to wait for.
  // Reveal once it is in, and never leave the glyphs blank if the font does not arrive at all.
  setTimeout(reveal, 2500);
  const fonts = document.fonts;
  if (!fonts || !fonts.load) return reveal();
  fonts.load('20px "Kjoser Glyphs"').then(reveal, reveal);
}
function loadChineseFonts() {
  addFontSheet("font-zh", "https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&family=Noto+Serif+SC:wght@500&display=swap");
}

/* ---------- Language switch ---------- */
function applyStatic() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
  const sw = $("#lang-switch");
  sw.setAttribute("aria-label", t("language"));
  if (typeof renderThemeToggle === "function") renderThemeToggle();
  if (typeof renderAcctBtn === "function" && document.getElementById("acct-btn")) { try { renderAcctBtn(); if (dlg.open) renderAcct(); } catch {} }
  sw.innerHTML = Object.entries(LANGS).map(([code, l]) =>
    `<button type="button" lang="${code}" data-lang="${code}" aria-pressed="${code === lang}" title="${l.name}">${l.label}</button>`).join("");
}
function setLang(next) {
  if (!LANGS[next] || next === lang) return;
  lang = next;
  if (lang === "zh") loadChineseFonts();
  try { localStorage.setItem("kjoser-lang", lang); } catch {}
  const snap = current ? { ...snapBooking(), scroll: window.scrollY } : null;
  if (snap) captureDraft();
  applyStatic();
  renderCountryChips(); renderCityChips(); renderTypeChips(); renderGrid();
  if (current) { show(current, snap); window.scrollTo(0, snap.scroll); } else document.title = t("docTitle");
  $("#lang-switch [aria-pressed=true]").focus({ preventScroll: true });
}
$("#lang-switch").addEventListener("click", e => { const b = e.target.closest("[data-lang]"); if (b) setLang(b.dataset.lang); });

/* ---------- Light / dark switch ---------- */
// No saved choice: follow the device setting. A click saves the opposite of what is showing.
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => (document.documentElement.dataset.theme || (darkQuery.matches ? "dark" : "light")) === "dark";
function renderThemeToggle() {
  const b = $("#theme-toggle"), dark = isDark();
  b.querySelector("use").setAttribute("href", dark ? "#i-sun" : "#i-moon");
  b.setAttribute("aria-label", t(dark ? "toLight" : "toDark"));
  b.title = t(dark ? "toLight" : "toDark");
}
$("#theme-toggle").addEventListener("click", () => {
  const next = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("kjoser-theme", next); } catch {}
  renderThemeToggle();
});
darkQuery.addEventListener("change", renderThemeToggle);
