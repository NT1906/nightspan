// Racing line (pure): a course becomes a smooth path sampled every STEP metres, with curvature, room to both kerbs and the speed each sample allows.
import { LIMITS } from '../../../../shared/physics.js'; import { wrap } from './circuits.js';
export const STEP = 2;
const KEEP = 1.9, WIDE = 5.4; // clearance to a kerb at the apex; how far from the middle a corner is entered and left
// lane: where the path runs on straights (+ = right of the middle). A pass between two corners blends from one to the other.
export function buildLine(c, { lane = 3.1 } = {}) {
  const P = [], n = c.legs.length, turns = c.legs.map((l, i) => (c.open && i === n - 1 ? 0 : Math.sign(wrap(c.legs[(i + 1) % n].h - l.h))));
  // Offsets are measured to the right, so the outside of a right-hander (turn 1) is negative. A short leg between a left and a right is crossed down the middle.
  const middle = (i, before, after) => c.legs[i].len < 180 && turns[before] * turns[after] < 0;
  const corners = turns.map((turn, i) => {
    if (!turn) return null; const j = (i + 1) % n, a = c.legs[i], b = c.legs[j];
    const ea = middle(i, (i + n - 1) % n, i) ? 0 : -turn * WIDE, eb = middle(j, i, j) ? 0 : -turn * WIDE;
    // A quarter circle that touches both outer lines passes KEEP inside the inner kerb when R (1 - cos 45) = the smaller of the two widths.
    const R = Math.min(a.half - KEEP + Math.abs(ea), b.half - KEEP + Math.abs(eb)) / (1 - Math.SQRT1_2);
    return { turn, R, ea, eb, tin: a.len - turn * eb - R, tout: R + turn * ea }; // where the arc leaves leg i and meets the next one
  });
  const put = (l, t, o) => P.push([l.a[0] + l.dx * t - l.dz * o, l.a[1] + l.dz * t + l.dx * o]);
  const ease = (u) => u * u * u * (u * (6 * u - 15) + 10);
  for (let i = 0; i < n; i++) {
    const l = c.legs[i], pre = corners[(i + n - 1) % n] && !(c.open && i === 0) ? corners[(i + n - 1) % n] : null, post = corners[i] || null;
    const t0 = pre ? pre.tout : 0, t1 = post ? post.tin : l.len, o0 = pre ? pre.eb : lane, o1 = post ? post.ea : lane, len = t1 - t0, mix = Math.min(len / 2, 110);
    for (let t = t0; t < t1; t += 1) { let o; if (len < 180) o = o0 + (o1 - o0) * ease((t - t0) / len); else o = t - t0 < mix ? o0 + (lane - o0) * ease((t - t0) / mix) : t1 - t < mix ? o1 + (lane - o1) * ease((t1 - t) / mix) : lane; put(l, t, o); }
    if (post) { const { turn, R, ea } = post, cx = ea + turn * R, m = Math.ceil((R * Math.PI) / 2); for (let j = 0; j < m; j++) { const q = ((j / m) * Math.PI) / 2; put(l, t1 + R * Math.sin(q), cx - turn * R * Math.cos(q)); } }
    else if (i === n - 1 && c.open) put(l, l.len, lane);
  }
  return finish(c, P);
}
function finish(c, P) {
  if (!c.open) P.push(P[0]);
  const X = [], Z = []; let left = 0; // resample
  for (let i = 0; i < P.length - 1; i++) { const [x0, z0] = P[i], [x1, z1] = P[i + 1], d = Math.hypot(x1 - x0, z1 - z0); if (d < 1e-6) continue; let t = left; for (; t < d; t += STEP) { X.push(x0 + ((x1 - x0) * t) / d); Z.push(z0 + ((z1 - z0) * t) / d); } left = t - d; }
  const n = X.length, H = new Float64Array(n), K = new Float64Array(n), S = new Float64Array(n), lo = new Float64Array(n), hi = new Float64Array(n), id = (i) => (c.open ? Math.max(0, Math.min(n - 1, i)) : (i + n) % n);
  for (let i = 0; i < n; i++) { const a = id(i - 1), b = id(i + 1); H[i] = Math.atan2(X[b] - X[a], Z[a] - Z[b]); S[i] = i * STEP; }
  for (let i = 0; i < n; i++) { let k = 0; for (let j = -2; j <= 2; j++) k += wrap(H[id(i + j + 1)] - H[id(i + j - 1)]) / (2 * STEP); K[i] = k / 5; }
  const line = { c, n, x: X, z: Z, h: H, k: K, s: S, lo, hi, len: n * STEP, open: !!c.open, id };
  for (let i = 0; i < n; i++) { // sideways room to the kerbs, to the left (negative) and right
    const rx = Math.cos(H[i]), rz = Math.sin(H[i]); for (const [arr, dir] of [[lo, -1], [hi, 1]]) { let o = 0; while (o < 16 && clear(c, X[i] + rx * dir * (o + 0.5), Z[i] + rz * dir * (o + 0.5))) o += 0.5; arr[i] = dir * o; }
  }
  for (const [arr, f] of [[lo, Math.max], [hi, Math.min]]) { const src = arr.slice(); for (let i = 0; i < n; i++) for (let j = -4; j <= 4; j++) arr[i] = f(arr[i], src[id(i + j)]); } // no sudden steps
  line.gate = c.gates.map((g) => nearest(line, g.x, g.z, Math.round(((g.s / c.len) * n)), 60, 60)); // near its place along the course: some courses use a road twice
  line.start = line.gate[0]; return line;
}
const clear = (c, x, z) => c.legs.some((l) => { const t = (x - l.a[0]) * l.dx + (z - l.a[1]) * l.dz, o = Math.abs((x - l.a[0]) * -l.dz + (z - l.a[1]) * l.dx); return o <= l.half - 1.5 && t >= -9 && t <= l.len + 9; });
// Closest sample to a point; with a hint only the window around it is searched.
export function nearest(L, x, z, hint = -1, back = 12, ahead = 40) {
  let best = -1, bd = 1e12; const from = hint < 0 ? 0 : hint - back, to = hint < 0 ? L.n - 1 : hint + ahead;
  for (let i = from; i <= to; i++) { if (L.open && (i < 0 || i >= L.n)) continue; const k = L.id(i), d = (L.x[k] - x) ** 2 + (L.z[k] - z) ** 2; if (d < bd) { bd = d; best = k; } }
  return best;
}
// Speed each sample allows: cornering grip, then braking backwards from every corner.
export function speeds(L, { corner = 0.9, brake = 0.85, wet = 0, grip = 1, top = 78 } = {}) {
  const v = new Float64Array(L.n), lat = LIMITS.lat * (1 - (1 - LIMITS.wetLat) * wet) * grip * corner, dec = LIMITS.brake * (1 - (1 - LIMITS.wetBrake) * wet) * brake;
  for (let i = 0; i < L.n; i++) v[i] = Math.min(top, Math.sqrt(lat / Math.max(1e-4, Math.abs(L.k[i]))));
  if (L.open) v[L.n - 1] = top; for (let r = L.open ? 1 : 2; r--;) for (let i = L.n - 1; i >= 0; i--) { const j = L.id(i + 1); v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * dec * STEP)); }
  return v;
}
