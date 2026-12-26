// Every number of the progression in one place (pure). Credits come from driving (points * RATE) and from 'award' events; nothing costs real money.
// Balance: a bot weaving through the real traffic earns 200 to 340 credits a minute, a beginner who hardly takes risks far less, races and pursuits pay on top. So the
// first upgrade comes after 3-5 minutes and the whole list (TOTAL, 57,500) after about four hours.
import { CARS } from '../../../../shared/cars.js';
export const RATE = 0.2; // credits per banked point

export const PAINTS = [ // graphite is the car's original paint; the first four are free
  { id: 'graphite', name: 'Graphite', hex: 0x272729, price: 0 }, { id: 'silver', name: 'Silver', hex: 0xc9ccd0, price: 0 }, { id: 'porcelain', name: 'Porcelain', hex: 0xe8e6df, price: 0 }, { id: 'garnet', name: 'Garnet', hex: 0x8a0d12, price: 0 }, { id: 'midnight', name: 'Midnight', hex: 0x0c2f6b, price: 600 },
  { id: 'pine', name: 'Pine', hex: 0x0d4a35, price: 900 }, { id: 'slate', name: 'Slate', hex: 0x4d6374, price: 1200 }, { id: 'dune', name: 'Dune', hex: 0x9c8664, price: 1500 }, { id: 'amber', name: 'Amber', hex: 0xd07a10, price: 2000 }, { id: 'copper', name: 'Copper', hex: 0x8c4023, price: 2500 },
];
export const FINISHES = [{ id: 'metallic', name: 'Metallic', price: 0 }, { id: 'gloss', name: 'Gloss', price: 0 }, { id: 'satin', name: 'Satin', price: 1500 }];

// set[level] is what the car gets at that level; index 0 is stock. tank = seconds of boost, push = extra m/s2 while boosting.
export const UPGRADES = [
  { id: 'engine', name: 'Engine', blurb: 'Pulls harder and runs faster at the top end.', price: [900, 4000, 9500], set: [{ power: 1, top: 1 }, { power: 1.07, top: 1.025 }, { power: 1.14, top: 1.05 }, { power: 1.22, top: 1.08 }] },
  { id: 'tyres', name: 'Tyres', blurb: 'More grip: tighter lines at speed.', price: [800, 3500, 8000], set: [{ grip: 1 }, { grip: 1.06 }, { grip: 1.12 }, { grip: 1.19 }] },
  { id: 'brakes', name: 'Brakes', blurb: 'Shorter stops, later braking.', price: [600, 2800, 6500], set: [{ brake: 1 }, { brake: 1.1 }, { brake: 1.2 }, { brake: 1.32 }] },
  { id: 'tank', name: 'Boost tank', blurb: 'Holds more boost, released a little harder.', price: [700, 3000, 7000], set: [{ tank: 2.6, push: 5.6 }, { tank: 3.2, push: 5.9 }, { tank: 3.9, push: 6.2 }, { tank: 4.8, push: 6.6 }] },
];
export const LEVELS = 3;
const sum = (l) => l.reduce((a, b) => a + b, 0);
export const TOTAL = sum(PAINTS.map((p) => p.price)) + sum(FINISHES.map((p) => p.price)) + sum(UPGRADES.flatMap((u) => u.price));

const byId = (list, id) => list.find((x) => x.id === id), int = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
export const paintOf = (id) => byId(PAINTS, id) || PAINTS[0];
export const upgradeOf = (id) => byId(UPGRADES, id);
// Whatever is in localStorage (nothing, an old version, edited by hand) becomes a valid profile.
export function loadProfile(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, arr = (v) => (Array.isArray(v) ? v : []), free = (l) => l.filter((p) => !p.price).map((p) => p.id), have = (l, v) => l.filter((p) => !p.price || arr(v).includes(p.id)).map((p) => p.id);
  const p = { credits: int(r.credits), paints: have(PAINTS, r.paints), finishes: have(FINISHES, r.finishes), paint: r.paint, finish: r.finish, car: CARS.some((c) => c.id === r.car) ? r.car : CARS[0].id, levels: {} };
  if (!p.paints.includes(p.paint)) p.paint = free(PAINTS)[0]; if (!p.finishes.includes(p.finish)) p.finish = free(FINISHES)[0];
  for (const u of UPGRADES) p.levels[u.id] = Math.min(LEVELS, int(r.levels?.[u.id]));
  return p;
}
export const setup = (levels) => Object.assign({}, ...UPGRADES.map((u) => u.set[levels?.[u.id] || 0])); // {power, top, grip, brake, tank, push}
export const nextPrice = (p, id) => upgradeOf(id).price[p.levels[id]] ?? null; // null: fully upgraded
export const refund = (p) => sum(UPGRADES.map((u) => sum(u.price.slice(0, p.levels[u.id]))));
// The actions return false and change nothing when they are not possible.
export function buyUpgrade(p, id) { const c = nextPrice(p, id); if (c === null || p.credits < c) return false; p.credits -= c; p.levels[id]++; return true; }
export function buyLook(p, kind, id) { // kind: 'paint' | 'finish'; owned looks are simply fitted
  const own = p[`${kind}s`] || p[`${kind}es`], it = byId(kind === 'paint' ? PAINTS : FINISHES, id); if (!it) return false;
  if (!own.includes(id)) { if (p.credits < it.price) return false; p.credits -= it.price; own.push(id); }
  p[kind] = id; return true;
}
export function stripUpgrades(p) { const c = refund(p); p.credits += c; for (const u of UPGRADES) p.levels[u.id] = 0; return c; } // full refund: trying another build is free
