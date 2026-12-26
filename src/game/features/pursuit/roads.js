// Street network for the pursuit AI (pure): the junction graph of both grids plus the bridge, distance fields, and sight / clearance tests.
import { GRIDS, BRIDGE, STREET_HALF, avenueHalf, buildings, deckY } from '../../../../shared/layout.js';
const { abs, hypot, min, max } = Math;

export const nodes = []; // {i, x, z, out: [{ to, len, half }]}
const base = [];
for (const g of GRIDS) { base.push(nodes.length); for (const x of g.xs) for (const z of g.zs) nodes.push({ i: nodes.length, x, z, out: [] }); }
export const nodeAt = (k, i, j) => nodes[base[k] + i * GRIDS[k].nz + j];
const link = (a, b, half) => { const len = hypot(a.x - b.x, a.z - b.z); a.out.push({ to: b.i, len, half }); b.out.push({ to: a.i, len, half }); };
GRIDS.forEach((g, k) => { for (let i = 0; i < g.nx; i++) for (let j = 0; j < g.nz; j++) { if (i + 1 < g.nx) link(nodeAt(k, i, j), nodeAt(k, i + 1, j), STREET_HALF); if (j + 1 < g.nz) link(nodeAt(k, i, j), nodeAt(k, i, j + 1), avenueHalf(g.xs[i])); } });
const ends = GRIDS.map((g, k) => nodeAt(k, g.xs.indexOf(0), 0)); link(ends[0], ends[1], BRIDGE.halfWidth);

// Buildings fill their block from wall to wall, so one rectangle per block is enough for every line test.
export const solids = [];
{ const by = new Map(); for (const b of buildings) { const r = by.get(b.block); if (!r) { const n = { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }; by.set(b.block, n); solids.push(n); } else { r.x0 = min(r.x0, b.x0); r.x1 = max(r.x1, b.x1); r.z0 = min(r.z0, b.z0); r.z1 = max(r.z1, b.z1); } } }
function wallHit(ax, az, bx, bz, m) { // does the segment touch a block grown by m?
  const dx = bx - ax, dz = bz - az, x0 = min(ax, bx) - m, x1 = max(ax, bx) + m, z0 = min(az, bz) - m, z1 = max(az, bz) + m;
  for (const r of solids) {
    if (r.x1 < x0 || r.x0 > x1 || r.z1 < z0 || r.z0 > z1) continue;
    let t0 = 0, t1 = 1;
    if (abs(dx) > 1e-9) { const a = (r.x0 - m - ax) / dx, b = (r.x1 + m - ax) / dx; t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b)); }
    if (abs(dz) > 1e-9) { const a = (r.z0 - m - az) / dz, b = (r.z1 + m - az) / dz; t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b)); }
    if (t0 <= t1) return true;
  }
  return false;
}
// Line of sight at driver height: buildings block it, and so does the hump of the bridge deck.
export function sight(ax, az, bx, bz) {
  if (wallHit(ax, az, bx, bz, 0)) return false;
  if (abs(az - bz) > 250) { const ya = deckY(az) + 1.3, yb = deckY(bz) + 1.3; for (let k = 1; k < 8; k++) if (deckY(az + ((bz - az) * k) / 8) > ya + ((yb - ya) * k) / 8) return false; }
  return true;
}
// Can a car drive straight from a to b, keeping m metres from walls (and staying on the deck between the shores)?
export function clear(ax, az, bx, bz, m = 1.6) {
  if (min(abs(az), abs(bz)) < 902 || az * bz < 0) {
    const lim = BRIDGE.halfWidth - 0.6 - min(m, 1.6), dz = bz - az;
    for (const q of [az, bz]) { const z = max(-902, min(902, q)), x = abs(dz) < 1e-6 ? ax : ax + ((bx - ax) * (z - az)) / dz; if (abs(x) > lim) return false; }
  }
  return !wallHit(ax, az, bx, bz, m);
}
// Nearest point on a road: { a, b: junctions at its ends, x, z: point on the centre line, off: distance to it, half: half width, dx, dz: road direction }
export function roadAt(x, z) {
  if (abs(z) < 900 || (abs(z) < 930 && abs(x) < 930 - abs(z))) return { a: ends[0], b: ends[1], x: 0, z, off: abs(x), half: BRIDGE.halfWidth, dx: 0, dz: 1 };
  const k = z < 0 ? 0 : 1, g = GRIDS[k], u = (x - g.x0) / g.px, w = (g.dirZ * (z - g.z0)) / g.pz, cu = max(0, min(g.nx - 1, u)), cw = max(0, min(g.nz - 1, w)), i = Math.round(cu), j = Math.round(cw);
  const ox = abs(u - i) * g.px, oz = abs(w - j) * g.pz; // distance to the nearest avenue / street
  if (ox <= oz) { const j0 = min(g.nz - 2, Math.floor(cw)), a = nodeAt(k, i, j0), b = nodeAt(k, i, j0 + 1); return { a, b, x: a.x, z: g.z0 + g.dirZ * cw * g.pz, off: ox, half: avenueHalf(a.x), dx: 0, dz: 1 }; }
  const i0 = min(g.nx - 2, Math.floor(cu)), a = nodeAt(k, i0, j), b = nodeAt(k, i0 + 1, j); return { a, b, x: g.x0 + cu * g.px, z: a.z, off: oz, half: STREET_HALF, dx: 1, dz: 0 };
}
// Driving distance from every junction to a road point. avoid = a junction that costs extra, which sends flanking units round the block.
const open = new Uint8Array(nodes.length);
export function field(goal, D = new Float32Array(nodes.length), avoid = -1) {
  D.fill(1e9); open.fill(1); D[goal.a.i] = hypot(goal.a.x - goal.x, goal.a.z - goal.z); D[goal.b.i] = hypot(goal.b.x - goal.x, goal.b.z - goal.z); if (avoid >= 0 && D[avoid] < 1e9) D[avoid] += 400;
  for (;;) {
    let n = -1, d = 1e9; for (let i = 0; i < D.length; i++) if (open[i] && D[i] < d) { d = D[i]; n = i; }
    if (n < 0) return D; open[n] = 0; for (const e of nodes[n].out) { const c = d + e.len + (e.to === avoid ? 400 : 0); if (c < D[e.to]) D[e.to] = c; }
  }
}
// Way points from (x, z) down the field to the goal; back(node) adds a cost for junctions that need a turn on the spot.
export function route(x, z, D, goal, out, back) {
  out.length = 0; const r = roadAt(x, z);
  if (r.a === goal.a && r.b === goal.b) { out.push(goal); return out; }
  const cost = (n) => hypot(n.x - x, n.z - z) + D[n.i] + (back ? back(n) : 0); let n = cost(r.a) <= cost(r.b) ? r.a : r.b;
  for (let k = 0; k < 4; k++) { out.push(n); if (n === goal.a || n === goal.b) { out.push(goal); return out; } let best = null, c = 1e9; for (const e of n.out) if (e.len + D[e.to] < c) { c = e.len + D[e.to]; best = nodes[e.to]; } n = best; }
  return out;
}
// Possible places to appear: every ~40 m along every road, away from the junctions.
export const spots = [];
for (const a of nodes) for (const e of a.out) if (e.to > a.i) { const b = nodes[e.to], n = max(2, Math.round(e.len / 40)); for (let k = 1; k < n; k++) spots.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n, dx: (b.x - a.x) / e.len, dz: (b.z - a.z) / e.len, a, b, half: e.half }); }
