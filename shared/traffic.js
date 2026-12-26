// Traffic simulation (pure, deterministic for a seed). Runs on the server online and locally offline.
import { rng, GRIDS, DOWNTOWN, HEADLAND, avenueHalf, STREET_HALF, LANE_W, BRIDGE } from './layout.js';
export const CAR_TYPES = [
  { name: 'sedan', len: 4.7, wid: 1.85, h: 1.45, p: 0.34 }, { name: 'hatch', len: 4.1, wid: 1.8, h: 1.5, p: 0.18 }, { name: 'suv', len: 4.8, wid: 1.95, h: 1.75, p: 0.2 },
  { name: 'taxi', len: 4.7, wid: 1.85, h: 1.6, p: 0.12 }, { name: 'van', len: 5.4, wid: 2.05, h: 2.3, p: 0.08 }, { name: 'bus', len: 11.5, wid: 2.55, h: 3.1, p: 0.04 }, { name: 'truck', len: 8, wid: 2.4, h: 3.2, p: 0.04 },
];
export const COLOR_COUNT = 10;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N(-z) E S W ; heading = d*90deg
function buildGraph() { // one graph per simulation: edges carry live car lists
const nodes = new Map(), edges = new Map();
const nk = (x, z) => `${x},${z}`;
for (const g of GRIDS) for (const x of g.xs) for (const z of g.zs) nodes.set(nk(x, z), { k: nk(x, z), x, z, out: [null, null, null, null], phase: ((x / 120) * 7 + (z / 100) * 11) & 15 });
function link(a, b, d, lanes, speed, half0, half1) {
  const e = { a, b, d, lanes, speed, len: Math.abs(a.x - b.x) + Math.abs(a.z - b.z) - half0 - half1, sx: a.x + DIRS[d][0] * half0, sz: a.z + DIRS[d][1] * half0, k: a.k + '>' + d, cars: [] };
  a.out[d] = e; edges.set(e.k, e);
}
const NS = 15, EW = (x) => avenueHalf(x) + 6;
for (const g of GRIDS) for (const x of g.xs) for (const z of g.zs) {
  const a = nodes.get(nk(x, z)), b = nodes.get(nk(x + g.px, z)), c = nodes.get(nk(x, z + g.pz));
  if (b) { link(a, b, 1, 2, 12, EW(a.x), EW(b.x)); link(b, a, 3, 2, 12, EW(b.x), EW(a.x)); }
  if (c) { const L = x === 0 ? 3 : 2; link(a, c, 2, L, 13, NS, NS); link(c, a, 0, L, 13, NS, NS); }
}
{ const a = nodes.get(nk(0, DOWNTOWN.zs[0])), b = nodes.get(nk(0, HEADLAND.zs[0])); link(a, b, 2, 3, 22, NS, NS); link(b, a, 0, 3, 22, NS, NS); }
return { nodes, edges };
}
export const laneOffset = (lane) => 1.4 + LANE_W * (lane + 0.5);
// Solo only (the server leaves it empty): crossings held green for one axis. node.k -> { ns, from, until }; the other axis gets its amber first, and ours gets one before the normal cycle takes over again.
export const GREEN = new Map();
export function signal(node, d, t) { // 'g' | 'y' | 'r'
  const c = (t + node.phase * 1.7) % 26, ns = d === 0 || d === 2, u = ns ? c : (c + 13) % 26, s = u < 9.5 ? 'g' : u < 12 ? 'y' : 'r', o = GREEN.size ? GREEN.get(node.k) : null; if (!o || t < o.from || t >= o.until) return s;
  if (ns !== o.ns) return t < o.from + 2.5 && s !== 'r' ? 'y' : 'r'; if (t < o.from + 3) return s; return s !== 'g' && t > o.until - 2.5 ? 'y' : 'g';
}
export const signalNodes = [...buildGraph().nodes.values()]; // {x,z,phase,out}
export function createTraffic({ count = 110, seed = 7, bridgeShare = 0.32, buses = 0 } = {}) { // buses: extra share of buses (solo)
  const { edges } = buildGraph(), r = rng(seed), cars = [], all = [...edges.values()], br = all.filter((e) => e.len > 1000), city = all.filter((e) => e.len < 1000);
  const place = (car, e, lane, s) => { car.e = e; car.lane = Math.min(lane, e.lanes - 1); car.s = s; car.turn = null; e.cars.push(car); };
  for (let i = 0; i < count; i++) {
    let u = r(), type = 0; if (buses && u < buses) { type = 5; u = 0; } else while (type < CAR_TYPES.length - 1 && (u -= CAR_TYPES[type].p) > 0) type++;
    const car = { id: i, type, color: Math.floor(r() * COLOR_COUNT), v: 0, x: 0, z: 0, h: 0, brake: false, pace: 0.85 + 0.3 * r() };
    for (let tries = 0; tries < 60; tries++) {
      const e = i < count * bridgeShare ? br[i % 2] : city[Math.floor(r() * city.length)], lane = Math.floor(r() * e.lanes), s = r() * (e.len - 12) + 6;
      if (e.cars.some((o) => o.lane === lane && Math.abs(o.s - s) < 16)) continue;
      place(car, e, lane, s); car.v = e.speed * 0.8; break;
    }
    if (car.e) cars.push(car);
  }
  const pos = (e, lane, s) => { const o = laneOffset(lane), [dx, dz] = DIRS[e.d]; return [e.sx + dx * s - dz * o, e.sz + dz * s + dx * o]; };
  function chooseNext(car) {
    const e = car.e, opts = [];
    for (const [dd, w] of [[0, 3], [1, 1], [3, 1]]) { const n = e.b.out[(e.d + dd) % 4]; if (n) opts.push([n, w * (n.len > 1000 ? 3 : 1), dd]); }
    if (!opts.length) return [e.b.out[(e.d + 2) % 4], 2];
    let u = r() * opts.reduce((a, o) => a + o[1], 0); for (const o of opts) if ((u -= o[1]) <= 0) return [o[0], o[2]]; return [opts[0][0], opts[0][2]];
  }
  function step(dt, t, players = []) {
    for (const e of all) e.cars.sort((a, b) => a.s - b.s);
    for (const car of cars) {
      const T = CAR_TYPES[car.type]; let target = car.e.speed * car.pace, gap = 1e9, lv = 0;
      if (car.turn) target = Math.min(target, car.turn.dd === 0 ? 11 : 6.5);
      const list = (car.turn ? car.turn.to : car.e).cars, s0 = car.turn ? -car.turn.len * (1 - car.turn.u) : car.s, ln = car.turn ? car.turn.lane : car.lane;
      for (const o of list) if (o !== car && !o.turn && o.lane === ln && o.s > s0) { const g = o.s - s0 - (T.len + CAR_TYPES[o.type].len) / 2; if (g < gap) { gap = g; lv = o.v; } }
      if (!car.turn) for (const o of car.e.cars) if (o.turn && o.lane === car.lane && o !== car) { const g = car.e.len - car.s + o.turn.u * o.turn.len - (T.len + CAR_TYPES[o.type].len) / 2; if (g > -2 && g < gap) { gap = g; lv = o.v; } }
      if (!car.turn) { const left = car.e.len - car.s, sg = signal(car.e.b, car.e.d, t); if (sg === 'r' || (sg === 'y' && left > (car.v * car.v) / 7)) { const g = left - T.len / 2 + 1; if (g > -3 && g < gap) { gap = Math.max(0, g + 2.5); lv = 0; } } }
      const fx = Math.sin(car.h), fz = -Math.cos(car.h);
      for (const p of players) { const dx = p.x - car.x, dz = p.z - car.z, f = dx * fx + dz * fz, l = Math.abs(dx * -fz + dz * fx); if (f > 0 && f < 45 && l < 1.9) { const g = f - T.len / 2 - 2.4; if (g < gap) { gap = g; lv = Math.max(0, p.vx * fx + p.vz * fz); } } }
      // Intelligent Driver Model
      const des = 2.5 + Math.max(0, car.v * 1.3 + (car.v * (car.v - lv)) / 5.5), acc = 2.2 * (1 - (car.v / target) ** 4 - (gap < 1e8 ? (des / Math.max(0.6, gap)) ** 2 : 0));
      if (car.stun > 0) car.stun -= dt; const a = car.stun > 0 ? -7 : Math.max(-8, Math.min(2.2, acc)); car.brake = a < -0.7 || car.v < 0.3; car.v = Math.max(0, car.v + a * dt);
      let ds = car.v * dt;
      if (!car.turn) {
        car.s += ds;
        if (car.s >= car.e.len) {
          const [to, dd] = chooseNext(car), lane = Math.min(car.lane, to.lanes - 1), p0 = pos(car.e, car.lane, car.e.len), p2 = pos(to, lane, 0);
          const p1 = dd === 0 ? [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2] : dd === 2 ? [(p0[0] + p2[0]) / 2 + DIRS[car.e.d][0] * 12, (p0[1] + p2[1]) / 2 + DIRS[car.e.d][1] * 12] : DIRS[car.e.d][0] ? [p2[0], p0[1]] : [p0[0], p2[1]];
          const len = dd === 0 ? Math.hypot(p2[0] - p0[0], p2[1] - p0[1]) : 0.85 * (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]));
          car.turn = { to, dd, lane, p0, p1, p2, u: 0, len: Math.max(4, len) }; ds = car.s - car.e.len; car.s = car.e.len;
        }
      }
      if (car.turn) {
        const q = car.turn; q.u += ds / q.len;
        if (q.u >= 1) { const e = car.e; e.cars.splice(e.cars.indexOf(car), 1); place(car, q.to, q.lane, 0); }
        else { const u = q.u, w = 1 - u; car.x = w * w * q.p0[0] + 2 * w * u * q.p1[0] + u * u * q.p2[0]; car.z = w * w * q.p0[1] + 2 * w * u * q.p1[1] + u * u * q.p2[1]; const tx = w * (q.p1[0] - q.p0[0]) + u * (q.p2[0] - q.p1[0]), tz = w * (q.p1[1] - q.p0[1]) + u * (q.p2[1] - q.p1[1]); car.h = Math.atan2(tx, -tz); }
      }
      if (!car.turn) { const p = pos(car.e, car.lane, car.s); car.x = p[0]; car.z = p[1]; car.h = (car.e.d * Math.PI) / 2; }
      if (car.off) aside(car, car.off, dt);
    }
  }
  // Solo only, the server never calls these: a car knocked out of its lane (shove) or swerving by itself (dodge, metres to its right) is drawn and hit where it really is, then drives back.
  const offset = (car) => (car.off ||= { x: 0, z: 0, vx: 0, vz: 0, h: 0, w: 0, side: 0, want: 0, t: 0 });
  function shove(car, vx, vz, dx = 0, dz = 0) { const o = offset(car), k = Math.hypot(vx, vz); o.vx += vx; o.vz += vz; o.x += dx; o.z += dz; if (k > 1.5) { car.stun = Math.max(car.stun || 0, Math.min(5, 1.2 + k * 0.3)); o.w = Math.max(-2.5, Math.min(2.5, o.w + (vx * Math.cos(car.h) + vz * Math.sin(car.h)) * 0.09 * (car.id % 2 ? 1 : -1))); } }
  function dodge(car, metres, secs = 1.2) { const o = offset(car); o.want = metres; o.t = secs; }
  function aside(car, o, dt) {
    const sp = Math.hypot(o.vx, o.vz), f = Math.max(0, 1 - (9 * dt) / Math.max(sp, 1e-6)); o.x += o.vx * dt; o.z += o.vz * dt; o.vx *= f; o.vz *= f; o.h += o.w * dt; o.w *= Math.exp(-dt * 3.5); const far = Math.hypot(o.x, o.z); if (far > 5) { o.x *= 5 / far; o.z *= 5 / far; }
    if (!(car.stun > 0) && sp < 0.3) { const back = Math.min(1, (Math.min(1.6, 0.25 * car.v) * dt) / Math.max(far, 1e-6)); o.x -= o.x * back; o.z -= o.z * back; o.h *= Math.exp(-dt * Math.min(1.5, 0.2 * car.v)); }
    if ((o.t -= dt) <= 0) o.want = 0; const ds = Math.max(-1, Math.min(1, (o.want - o.side) * 2.2)) * Math.min(3.2, 0.5 + car.v * 0.3) * dt; o.side += ds; const rx = Math.cos(car.h), rz = Math.sin(car.h);
    car.x += o.x + rx * o.side; car.z += o.z + rz * o.side; car.h += o.h + (dt > 0 && car.v > 1 ? Math.atan(ds / dt / Math.max(car.v, 3)) : 0);
    if (!o.want && Math.abs(o.side) < 0.02 && far < 0.03 && Math.abs(o.h) < 0.01 && sp < 0.05 && !(car.stun > 0)) car.off = null;
  }
  for (const c of cars) { const p = pos(c.e, c.lane, c.s); c.x = p[0]; c.z = p[1]; c.h = (c.e.d * Math.PI) / 2; }
  const pack = () => cars.map((c) => [+c.x.toFixed(2), +c.z.toFixed(2), +c.h.toFixed(3), +c.v.toFixed(1), c.brake ? 1 : 0]);
  return { cars, step, shove, dodge, pack, meta: () => cars.map((c) => [c.type, c.color]) };
}
