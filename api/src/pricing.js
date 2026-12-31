// What a booking costs, worked out from the catalogue rather than taken from the guest's browser.
// Mirrors the total in update() in index.html; checks/booking.spec.mjs compares the two.
const tierFor = (tiers, people) => tiers.find(x => people <= x.upTo) || tiers[tiers.length - 1];

// Returns the total, or null if the booking asks for something this activity doesn't have.
export function quote(a, { people, picks, riders, addons }) {
  if (people > a.group) return null;
  const riderAddon = a.addons.find(o => o.per === "rider");
  if (riders > 0 && !riderAddon) return null;
  let total = a.pricing === "group" ? tierFor(a.tiers, people).price
    : a.pricing === "booking" ? 0 : Math.max(a.minTotal || 0, a.price * people);
  for (const f of a.groupFees) total += f.tiers ? tierFor(f.tiers, people).price : f.price;
  if (Object.keys(picks).some(id => !a.choices.some(c => c.id === id))) return null;
  for (const c of a.choices) {
    const o = c.options.find(x => x.id === picks[c.id]);
    if (!o) return null;
    total += o.price;
  }
  if (new Set(addons).size !== addons.length) return null;
  for (const id of addons) {
    const o = a.addons.find(x => x.id === id && x.per !== "rider");
    if (!o) return null;
    total += o.per === "person" ? o.price * people : o.price;
  }
  if (riders > 0) total += riderAddon.price * riders;
  return Math.round(total * 100) / 100;
}
