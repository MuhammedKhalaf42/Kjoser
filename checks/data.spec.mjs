// Catalogue checks: no browser, runs in milliseconds. Catches mistakes when editing ACTIVITIES / PHOTOS by hand.
import fs from "node:fs";
import path from "node:path";
import { todo, noProblems, loadData, ROOT, expect } from "./helpers.mjs";
import { catalog } from "../api/build-catalog.mjs";

const { COUNTRIES, SOON_CITIES, TYPES, LEVELS, ACTIVITIES, PHOTOS, isOpen } = loadData();
const each = (fn) => ACTIVITIES.flatMap(a => fn(a) || []);

todo("Every activity id is unique", { p: "P0", fix: "Give every activity in ACTIVITIES a unique id (duplicates open the wrong booking page)" }, () => {
  const seen = new Set();
  noProblems(each(a => seen.has(a.id) ? `duplicate id "${a.id}"` : (seen.add(a.id), null)), "Duplicate ids");
});

todo("Every activity uses a known type, level and country", { p: "P0", fix: "Fix activities whose type, level or country isn't defined in TYPES / LEVELS / COUNTRIES" }, () => {
  noProblems(each(a => [
    !TYPES[a.type] && `${a.id}: unknown type "${a.type}"`,
    !LEVELS.includes(a.level) && `${a.id}: unknown level "${a.level}"`,
    !COUNTRIES.some(c => c.code === a.country) && `${a.id}: unknown country "${a.country}"`,
  ].filter(Boolean)), "Unknown values");
});

todo("Prices are positive numbers", { p: "P0", fix: "Set a positive price on every activity and add-on" }, () => {
  noProblems(each(a => [
    a.pricing !== "booking" && !(a.price > 0) && `${a.id}: price ${a.price}`,
    ...a.addons.filter(o => !(o.price > 0)).map(o => `${a.id} add-on "${o.id}": price ${o.price}`),
    ...a.addons.filter(o => !["person", "booking", "rider"].includes(o.per)).map(o => `${a.id} add-on "${o.id}": per "${o.per}" (must be person, booking or rider)`),
    ...(a.choices || []).flatMap(c => c.options.filter(o => !(o.price >= 0)).map(o => `${a.id} choice "${c.id}" option "${o.id}": price ${o.price}`)),
  ].filter(Boolean)), "Bad prices");
});

todo("Every price is in US dollars", { p: "P0", fix: 'Set cur: "USD" on the activity, and give its prices in dollars' }, () => {
  noProblems(ACTIVITIES.filter(a => a.cur !== "USD").map(a => `${a.id}: ${a.cur}`), "Not in dollars");
});

todo("Per-booking fees are sound", { p: "P0", fix: "Give every groupFees entry a unique id and either a positive flat price or tiers with unique ids, positive prices and an ascending upTo reaching the activity's group size" }, () => {
  noProblems(each(a => {
    const fs2 = a.groupFees || [];
    const fids = fs2.map(f => f.id);
    return [
      ...fids.filter((id, i) => !id || fids.indexOf(id) !== i).map(id => `${a.id}: fee id "${id}" is missing or repeated`),
      ...fs2.flatMap(f => {
        if (!f.tiers) return (f.price > 0) ? [] : [`${a.id} fee "${f.id}": flat price ${f.price}`];
        const ts = f.tiers, ids = ts.map(x => x.id);
        return [
          !ts.length && `${a.id} fee "${f.id}": no tiers`,
          ...ts.filter(x => !(x.price > 0)).map(x => `${a.id} fee "${f.id}" tier "${x.id}": price ${x.price}`),
          ...ts.filter(x => !Number.isInteger(x.upTo) || x.upTo < 1).map(x => `${a.id} fee "${f.id}" tier "${x.id}": upTo ${x.upTo}`),
          ...ids.filter((id, i) => !id || ids.indexOf(id) !== i).map(id => `${a.id} fee "${f.id}" tier id "${id}" is missing or repeated`),
          ...ts.slice(1).filter((x, i) => x.upTo <= ts[i].upTo).map(x => `${a.id} fee "${f.id}" tiers are out of order at "${x.id}"`),
          ts.length && ts.at(-1).upTo < a.group && `${a.id} fee "${f.id}": tiers stop at ${ts.at(-1).upTo} people but the group size is ${a.group}`,
        ].filter(Boolean);
      }),
      a.pricing === "booking" && !fs2.length && `${a.id}: priced per booking but has no fees`,
    ].filter(Boolean);
  }), "Bad per-booking fees");
});

todo("Group size allows the default of 2 people", { p: "P0", fix: "Clamp the starting people count to the group size in renderBooking(), or keep every group at 2 or more" }, () => {
  noProblems(each(a => !(a.group >= 2) && `${a.id}: group ${a.group}, but the form starts at 2 people`), "Groups smaller than the default");
});

todo("Add-on ids are unique within each activity", { p: "P1", fix: "Rename duplicate add-on ids (they become clashing #ad-<id> checkboxes)" }, () => {
  noProblems(each(a => {
    const ids = a.addons.map(o => o.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i).map(id => `${a.id}: add-on "${id}" appears twice`);
  }), "Duplicate add-ons");
});

todo("Start times are HH:MM and in order", { p: "P1", fix: "Write slots as 24-hour HH:MM, earliest first" }, () => {
  noProblems(each(a => [
    !a.slots.length && !(a.beforeSunset > 0) && `${a.id}: no start times`,
    ...a.slots.filter(s => !/^([01]\d|2[0-3]):[0-5]\d$/.test(s)).map(s => `${a.id}: "${s}"`),
    a.slots.join() !== [...a.slots].sort().join() && `${a.id}: ${a.slots.join(", ")} is out of order`,
  ].filter(Boolean)), "Bad start times");
});

todo("Every coming-soon city has activities", { p: "P1", fix: "Remove cities from SOON_CITIES that have no activities, or add their listings" }, () => {
  noProblems(SOON_CITIES.filter(c => !ACTIVITIES.some(a => a.city === c)).map(c => `"${c}" has no activities`), "Empty coming-soon cities");
});

todo("Every photo is credited and every credit has a photo", { p: "P1", fix: "Match photos/ with PHOTOS: add a credit for each file and a file for each credit" }, () => {
  const files = fs.readdirSync(path.join(ROOT, "photos")).filter(f => f.endsWith(".jpg")).map(f => f.slice(0, -4));
  noProblems([
    ...Object.keys(PHOTOS).filter(id => !files.includes(id)).map(id => `PHOTOS has "${id}" but photos/${id}.jpg is missing`),
    ...files.filter(id => !PHOTOS[id]).map(id => `photos/${id}.jpg has no credit in PHOTOS`),
    ...Object.keys(PHOTOS).filter(id => !ACTIVITIES.some(a => a.id === id)).map(id => `PHOTOS has "${id}" but no activity uses it`),
  ], "Photo/credit mismatch");
});

todo("README photo credits match PHOTOS", { p: "P1", fix: "Update the photo credits table in README.md to match PHOTOS (licence and source link)" }, () => {
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  const rows = Object.fromEntries([...readme.matchAll(/^\| `photos\/(.+?)\.jpg` \| .+? \| (.+?) \| \[source\]\((.+?)\) \|$/gm)].map(m => [m[1], { lic: m[2], url: m[3] }]));
  noProblems(Object.entries(PHOTOS).flatMap(([id, p]) =>
    !rows[id] ? [`${id}: missing from README`] : [
      rows[id].lic !== p.lic && `${id}: README says ${rows[id].lic}, PHOTOS says ${p.lic}`,
      rows[id].url !== p.url && `${id}: source links differ`,
    ].filter(Boolean)), "README credits out of date");
});

todo("Photos are under 250 KB", { p: "P2", fix: "Compress large photos to under 250 KB (they're shown at most ~800px wide)" }, () => {
  noProblems(Object.keys(PHOTOS).map(id => [id, fs.statSync(path.join(ROOT, "photos", id + ".jpg")).size])
    .filter(([, size]) => size > 250 * 1024).map(([id, size]) => `photos/${id}.jpg is ${Math.round(size / 1024)} KB`), "Heavy photos");
});

todo("Live activities show photos of the real place", { p: "Launch", fix: "Replace stand-in photos on live activities with photos of the real venue" }, () => {
  noProblems(ACTIVITIES.filter(a => isOpen(a) && PHOTOS[a.id]?.note).map(a => `${a.id}: photo is ${PHOTOS[a.id].note}`), "Stand-in photos on live listings");
});

todo("The API's copy of the prices is up to date", { p: "P0", fix: "Run `npm run catalog` in api/ and commit api/src/catalog.json" }, () => {
  expect(fs.readFileSync(path.join(ROOT, "api/src/catalog.json"), "utf8")).toBe(catalog);
});
