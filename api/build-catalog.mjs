// Writes src/catalog.json, the Worker's copy of what is on sale and what it costs, from ACTIVITIES in
// index.html. Run `npm run catalog` after changing a price, a start time or what is on sale; a check in
// checks/data.spec.mjs fails until you do.
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const { ACTIVITIES, isOpen } = vm.runInNewContext(script.slice(0, script.indexOf("const $ =")) + ";({ ACTIVITIES, isOpen })", { navigator: { language: "en" } });
const charge = ({ id, price, per, tiers }) => ({ id, price, per, tiers: tiers && tiers.map(({ upTo, price }) => ({ upTo, price })) });

export const catalog = JSON.stringify(Object.fromEntries(ACTIVITIES.map(a => [a.id, {
  title: a.title, open: isOpen(a), cur: a.cur, group: a.group, slots: a.slots, beforeSunset: a.beforeSunset,
  pricing: a.pricing, price: a.price, minTotal: a.minTotal, tiers: a.tiers && charge(a).tiers,
  groupFees: (a.groupFees || []).map(charge), addons: (a.addons || []).map(charge),
  choices: (a.choices || []).map(c => ({ id: c.id, options: c.options.map(charge) })),
}])), null, 1) + "\n";

if (process.argv[2] === "--write") fs.writeFileSync(new URL("src/catalog.json", import.meta.url), catalog);
