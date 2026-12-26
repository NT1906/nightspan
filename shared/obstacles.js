// Collision with street furniture (pure). Positions come from the renderer's own list (src/world/props/place.js), so what you see is what you hit.
//   sweepObstacles(car, x0, z0, onSmash)  after a physics step: moves the car out of solid things it met on the way from (x0, z0), knocks light ones over
//   obstaclesNear(x, z, r)                what stands within r metres, for AI drivers. The array is reused: read it, do not keep it.
import { SPECIES } from '../src/world/props/species.js'; import { placements } from '../src/world/props/place.js'; import { bump } from './physics.js';
// Footprint in the item's own frame (x along the kerb, z across): a rectangle hx, hz with corners rounded by r. m = kg; m 0 = solid. brk = the speed (m/s) it takes to knock it over, below that it blocks the car. hc = centre of mass height.
export const KINDS = {
  lampCity: { r: 0.17 }, mastA: { r: 0.2 }, mastB: { r: 0.22 }, parklamp: { r: 0.11 }, quaylamp: { r: 0.17 }, bollard: { r: 0.09 }, pit: { r: 5.2 }, kiosk: { hx: 1.5, hz: 0.85, r: 0.03 }, totem: { hx: 0.1, hz: 0.48, r: 0.02 },
  shelter: { parts: [{ x: 0, z: -0.6, hx: 2.1, hz: 0.03, r: 0.03 }, { x: -2, z: 0, hx: 0.06, hz: 0.6, r: 0.03 }, { x: 2, z: 0, hx: 0.02, hz: 0.55, r: 0.03 }] }, shed: { parts: [{ x: -1.5, z: 1.7, r: 0.06 }, { x: -1.5, z: -1.8, r: 0.06 }] },
  bin: { r: 0.3, m: 35, hc: 0.45 }, newsbox: { hx: 0.95, hz: 0.18, r: 0.03, m: 110, brk: 3, hc: 0.55 }, mailbox: { hx: 0.26, hz: 0.23, r: 0.02, m: 90, brk: 3, hc: 0.6 }, sign: { r: 0.05, m: 12, hc: 1.3 }, meter: { r: 0.06, m: 20, brk: 1.5, hc: 0.75 }, hydrant: { r: 0.14, m: 120, brk: 5, hc: 0.38 },
  cabinet: { hx: 0.38, hz: 0.22, r: 0.02, m: 170, brk: 6, hc: 0.6 }, bench: { hx: 0.87, hz: 0.25, r: 0.02, m: 60, brk: 2, hc: 0.4 }, rack: { hx: 0.76, hz: 0.24, r: 0.02, m: 45, brk: 4, hc: 0.4 }, bike: { hx: 0.05, hz: 0.82, r: 0.03, m: 13, hc: 0.5 }, cone: { r: 0.17, m: 4, hc: 0.22 }, barrier: { hx: 0.88, hz: 0.2, r: 0.03, m: 18, hc: 0.55 },
  aframe: { hx: 0.27, hz: 0.24, r: 0.02, m: 12, hc: 0.45 }, bags: { hx: 0.95, hz: 0.25, r: 0.05, m: 40, hc: 0.25 }, cafe: { hx: 0.95, hz: 0.3, r: 0.03, m: 25, hc: 0.45 }, parasol: { r: 0.1, m: 20, hc: 1.1 }, planter: { hx: 0.63, hz: 0.29, r: 0.02, m: 150, brk: 4, hc: 0.3 }, shrub: { hx: 0.45, hz: 0.18, r: 0.05, m: 8, hc: 0.45 }, cart: { hx: 0.95, hz: 0.43, r: 0.02, m: 160, brk: 2.5, hc: 0.7 }, standpipe: { r: 0.12, m: 30, brk: 3, hc: 0.45 },
};
SPECIES.forEach((s, i) => { KINDS[`tree${i}`] = s.n === 'young' ? { r: 0.08, m: 70, brk: 4, hc: 1.6 } : { r: s.rad * 1.25 }; }); // saplings snap, grown trees do not
const CELL = 8, RAD = 0.98, REACH = 1.4, CAR = 1400, key = (i, j) => (i + 512) * 1024 + (j + 512); let cells = null; export const obstacles = [];
function build() {
  cells = new Map(); const pools = new Map(), pk = (x, z) => `${x.toFixed(2)},${z.toFixed(2)}`, at = new Map(), put = (o, x, z) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = key(i, j), a = cells.get(k); if (!a) cells.set(k, [o]); else if (!a.includes(o)) a.push(o); };
  const { items } = placements(); for (const it of items) if (it.n === 'pool') { const k = pk(it.x, it.z); (pools.get(k) || pools.set(k, []).get(k)).push(it); }
  for (const it of items) { const K = KINDS[it.n]; if (!K) continue; const sc = it.o.s ?? 1, c = Math.cos(it.ry), s = Math.sin(it.ry);
    for (const p of K.parts || [K]) { const px = (p.x || 0) * sc, pz = (p.z || 0) * sc, o = { kind: it.n, x: it.x + px * c + pz * s, z: it.z - px * s + pz * c, c, s, hx: (p.hx || 0) * sc, hz: (p.hz || 0) * sc, r: p.r * sc, solid: !K.m, m: (K.m || 0) * sc, brk: K.brk || 0, hc: (K.hc || 0) * sc, down: false, item: it, mates: null, decals: null };
      obstacles.push(o); const w = Math.hypot(o.hx, o.hz) + o.r; for (let x = Math.floor((o.x - w) / CELL); x <= Math.floor((o.x + w) / CELL); x++) for (let z = Math.floor((o.z - w) / CELL); z <= Math.floor((o.z + w) / CELL); z++) put(o, (x + 0.5) * CELL, (z + 0.5) * CELL);
      if (K.m) { const k = pk(it.x, it.z); o.decals = pools.get(k) || null; const q = at.get(k); if (q) { q.push(o); for (const e of q) e.mates = q; } else at.set(k, [o]); } } } // things on the same spot (a planter and its shrub) fall together
}
const near = []; let stamp = 0;
function gather(x0, z0, x1, z1) { // every item whose cell touches the rectangle, once
  if (!cells) build(); near.length = 0; stamp++; for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const a = cells.get(key(i, j)); if (a) for (let q = 0; q < a.length; q++) if (a[q].stamp !== stamp && !a[q].down) { a[q].stamp = stamp; near.push(a[q]); } } return near;
}
const P = { x: 0, z: 0 }; // closest point of an item's core to (x, z)
function closest(o, x, z) { const dx = x - o.x, dz = z - o.z, a = Math.max(-o.hx, Math.min(o.hx, dx * o.c - dz * o.s)), b = Math.max(-o.hz, Math.min(o.hz, dx * o.s + dz * o.c)); P.x = o.x + a * o.c + b * o.s; P.z = o.z - a * o.s + b * o.c; }
export function obstaclesNear(x, z, r = 12) { gather(x - r, z - r, x + r, z + r); let n = 0; for (let i = 0; i < near.length; i++) { const o = near[i]; closest(o, x, z); if (Math.hypot(P.x - x, P.z - z) < r + o.r) near[n++] = o; } near.length = n; return near; }
const fell = (o, speed, nx, nz, onSmash) => { for (const e of o.mates || [o]) if (!e.down) { e.down = true; onSmash?.(e, speed, nx, nz); } };
// Returns the hardest solid impact in m/s (0 = none). The path is walked in half-metre steps, so nothing is skipped at any speed.
export function sweepObstacles(s, x0, z0, onSmash) {
  if (Math.abs(s.z) < 890 && Math.abs(z0) < 890) return 0; // the bridge has nothing inside its rails
  let dx = s.x - x0, dz = s.z - z0; const D = Math.hypot(dx, dz); if (D > 12) return 0; /* moved by a reset, not driven */ const reach = s.reach || REACH, rad = s.rad || RAD, mass = (s.mass || CAR / 1000) * 1000, m = reach + rad + 0.1;
  gather(Math.min(x0, s.x) - m, Math.min(z0, s.z) - m, Math.max(x0, s.x) + m, Math.max(z0, s.z) + m); if (!near.length) return 0;
  const v0 = Math.hypot(s.vx, s.vz), n = Math.max(1, Math.ceil(D / 0.5)), secs = v0 > 0.5 ? D / v0 : 0; let worst = 0, x = x0, z = z0; dx /= n; dz /= n;
  for (let k = 1; k <= n; k++) {
    x += dx; z += dz; let met = false; const gx = Math.sin(s.h), gz = -Math.cos(s.h);
    for (let q = 0; q < near.length; q++) { const o = near[q];
      for (let e = reach; e >= -reach && !o.down; e -= reach) {
        const cx = x + gx * e, cz = z + gz * e; closest(o, cx, cz); let nx = cx - P.x, nz = cz - P.z, d = Math.hypot(nx, nz); const R = rad + o.r; if (d >= R) continue;
        if (d > 1e-3) { nx /= d; nz /= d; } else { const v = Math.hypot(s.vx, s.vz) || 1; nx = -s.vx / v || 1; nz = -s.vz / v; d = 0; }
        const into = -(s.vx * nx + s.vz * nz);
        if (!o.solid && Math.hypot(s.vx, s.vz) > Math.max(0.6, o.brk)) { // knocked over: the car pays with a little speed
          const speed = Math.hypot(s.vx, s.vz), j = (Math.max(into, speed * 0.3) * o.m * 1.3) / (mass + o.m); s.vx += nx * j; s.vz += nz * j; s.yaw += ((gx * nz - gz * nx) * e * j) / 6; if (o.m > 30) s.hit = Math.max(s.hit, Math.min(0.6, (speed * o.m) / 4000)); fell(o, speed, nx, nz, onSmash); met = true; continue; }
        x += nx * (R - d); z += nz * (R - d); met = true; const vn = bump(s, gx * e - nx * rad, gz * e - nz * rad, nx, nz, 0, 0, 0.12, 0.12, 2); if (vn > 2) { s.hit = Math.max(s.hit, Math.min(1, Math.max(0.4, vn / 10))); worst = Math.max(worst, vn); }
      } }
    if (met) { dx = (s.vx * secs) / n; dz = (s.vz * secs) / n; } // the rest of the frame follows the new velocity
  }
  s.x = x; s.z = z; s.speed = s.vx * Math.sin(s.h) - s.vz * Math.cos(s.h); return worst;
}
