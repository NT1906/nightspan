// Crash damage rules (pure). hit() takes an impact in car space (x right, z back, metres; v = closing speed in m/s) and updates the state; effect() says what it does to the handling.
// Zones: front, rear, left, right, each 0 (fine) to 1 (wrecked). Nothing here ever stops the car: a wreck still drives, only slower and not quite straight.
export const ZONES = ['front', 'rear', 'left', 'right'], MAX = 10;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), LEAST = 3; // below this closing speed the paint suffers, not the panels
export const fresh = () => ({ level: 0, zone: [0, 0, 0, 0], scrape: [0, 0, 0, 0], crack: [0, 0, 0, 0], lamps: [0, 0, 0, 0], loose: [0, 0, 0, 0], mirrors: [0, 0], dents: [], pull: 0, n: 0 });
// Which zone a contact belongs to, from its place on a car of half length L and half width W.
export function zoneAt(x, z, L = 2.2, W = 0.95) { const u = x / W, w = z / L; return Math.abs(w) * 1.05 > Math.abs(u) && Math.abs(z) > L * 0.45 ? (z < 0 ? 0 : 1) : x < 0 ? 2 : 3; }
export function hit(s, { x, z, v, y = 0.5 }, { L = 2.2, W = 0.95, tough = 1, rand = Math.random } = {}) {
  const i = zoneAt(x, z, L, W), out = { zone: i, power: 0, broke: [] }; if (!(v > 1)) return out;
  s.scrape[i] = clamp(s.scrape[i] + 0.04 + v * 0.014 / tough, 0, 1); if (v < LEAST) return out;
  const p = clamp((v - LEAST) / 26, 0, 1) / tough, was = s.zone[i]; out.power = p; s.zone[i] = clamp(was + p * 0.95 + 0.03 / tough, 0, 1); const now = s.zone[i], side = x < 0 ? 0 : 1;
  // The dent: on the skin, pushed towards the middle of the car. The deepest ones stay when the list is full.
  const ends = i < 2, px = ends ? clamp(x, -W * 0.85, W * 0.85) : side ? W : -W, pz = ends ? (i ? L : -L) : clamp(z, -L * 0.8, L * 0.8), deep = clamp(0.05 + p * 0.42, 0.05, ends ? 0.4 : 0.2) / Math.sqrt(tough), l = Math.hypot(px, pz * 0.8) || 1;
  const d = { x: px, y: y + (rand() - 0.5) * 0.25, z: pz, r: (ends ? 0.6 : 0.5) + 0.75 * p, dx: ends ? (-px / l) * deep * 0.5 : -Math.sign(px) * deep, dy: (rand() - 0.6) * deep * 0.4, dz: ends ? -Math.sign(pz) * deep : (rand() - 0.5) * deep * 0.3, deep, seed: rand() * 40 };
  const near = s.dents.find((o) => Math.hypot(o.x - d.x, o.z - d.z) < 0.35); // the same corner again: deeper, not another dent on top
  if (near) { const k = Math.min(1.6, 1 + (0.6 * deep) / near.deep), cap = (ends ? 0.42 : 0.22) / near.deep, m = Math.min(k, Math.max(1, cap)); near.dx *= m; near.dy *= m; near.dz *= m; near.deep *= m; near.r = Math.min(1.35, near.r + 0.08); }
  else if (s.dents.length < MAX) s.dents.push(d); else { let q = 0; s.dents.forEach((o, k) => { if (o.deep < s.dents[q].deep) q = k; }); if (s.dents[q].deep < deep) s.dents[q] = d; }
  s.n++;
  // Glass, lamps, bumpers, mirrors give way as their side of the car gets worse.
  if (p > 0.22 / tough || now > 0.45) s.crack[i] = clamp(Math.max(s.crack[i], (now - 0.15) * 0.9), 0, 1);
  if (ends && p > 0.14) { const c = i * 2 + side; if (!s.lamps[c] && now > 0.3) { s.lamps[c] = 1; out.broke.push('lamp'); } if (Math.abs(x) < 0.35 * W && now > 0.6 && !s.lamps[i * 2 + 1 - side]) { s.lamps[i * 2 + 1 - side] = 1; out.broke.push('lamp'); } if (now > 0.38) { const f = clamp((now - 0.3) * 0.3, 0, 0.17); if (!s.loose[c]) out.broke.push('bumper'); s.loose[c] = Math.max(s.loose[c], f); s.loose[i * 2 + 1 - side] = Math.max(s.loose[i * 2 + 1 - side], f * 0.25); } }
  if (!ends && z < 0.9 && z > -1.6 && now > 0.22 && !s.mirrors[side]) { s.mirrors[side] = 1; out.broke.push('mirror'); }
  s.pull = clamp(s.pull + (side ? 1 : -1) * p * (i === 0 ? 0.13 : i === 1 ? 0.03 : 0.08) * Math.min(1, 0.4 + Math.abs(x) / W), -0.13, 0.13); level(s); return out;
}
export function scrape(s, x, z, dt, v, size) { if (v < 3) return; const i = zoneAt(x, z, size?.L, size?.W), a = clamp(v / 40, 0.1, 1) * dt * 0.55 / (size?.tough || 1); s.scrape[i] = Math.min(1, s.scrape[i] + a); level(s); } // sliding along something
function level(s) { const z = s.zone, a = Math.max(...z), b = (z[0] * 1.4 + z[1] * 0.8 + z[2] + z[3]) / 4.2, c = Math.max(...s.scrape); s.level = clamp(Math.max(0.55 * a + 0.75 * b, 0.12 * c), 0, 1); }
// Up to about an eighth off the power, less off the top end, a slightly lazier wheel and a pull to the bent side. Light damage costs nothing.
export function effect(s) { const h = clamp((s.level - 0.25) / 0.75, 0, 1), f = clamp((s.zone[0] - 0.3) / 0.7, 0, 1); return { power: 1 - 0.14 * Math.max(h, f), top: 1 - 0.1 * h, grip: 1 - 0.05 * h, pull: s.pull * clamp((s.level - 0.12) * 3, 0, 1) }; }
export const word = (l) => (l < 0.04 ? '' : l < 0.25 ? 'Scratched' : l < 0.5 ? 'Dented' : l < 0.75 ? 'Badly damaged' : 'Wrecked');
