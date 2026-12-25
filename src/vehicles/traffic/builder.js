// Geometry kit for procedural vehicles: a triangle accumulator with per-vertex material ids, and `Shell`, a lofted
// super-elliptic body surface that can be evaluated anywhere, so glass, lamps, seams and trim are laid exactly on it.
// Vehicle space: x right, y up, front at -z, y = 0 is the road.
import * as THREE from 'three';
export const MAT = { PAINT: 0, GLASS: 1, TRIM: 2, TYRE: 3, RIM: 4, LAMPBOX: 5, LOWBEAM: 6, DRL: 7, TLENS: 8, TSTRIP: 9, HMSL: 10, CHROME: 11, PLATE: 12, GRILLE: 13, AMBER: 14, BUSGLASS: 15, BOARD: 16, SIGN: 17, BOX: 18, VOID: 19, PAINT2: 20, MARKER: 21, CHECKER: 22 };
const { sin, cos, abs, min, max, sqrt, sign, PI, hypot, asin, acos } = Math;
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => min(b, max(a, x)), sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norm = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function curve(pts) { // monotone cubic through [[x,y],...], constant outside
  const n = pts.length; if (n === 1) return () => pts[0][1]; const d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (x) => { if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1]; let i = 0; while (x > pts[i + 1][0]) i++; const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}
export const SPLAY = 0.045; // the arch opening runs out diagonally below the axle line, so no sliver triangles are needed
export class Geo {
  constructor() { this.p = []; this.n = []; this.t = []; this.w = []; this.i = []; this.wheel = [0, 0, 0, 0]; }
  get tris() { return this.i.length / 3; }
  vert(p, n, u, v, m) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.t.push(u, v, m); this.w.push(...this.wheel); return this.p.length / 3 - 1; }
  // Smooth-shaded part. tris: [a,b,c,mat?]; vertices are split per material but keep the shared normal. out(p) gives a rough outward direction.
  part(V, T, mat, { out, uv, flat, fixed } = {}) {
    let s = 0; const N = V.map(() => [0, 0, 0]), F = [];
    for (const t of T) { const n = cross(sub(V[t[1]], V[t[0]]), sub(V[t[2]], V[t[0]])); F.push(n); if (out) { const o = out(V[t[0]].map((x, k) => (x + V[t[1]][k] + V[t[2]][k]) / 3)); s += dot(n, o); } }
    const f = s < 0 ? -1 : 1; T.forEach((t, k) => { for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) N[t[j]][c] += F[k][c] * f; }); const NN = N.map((n, i) => (fixed && fixed(i)) || norm(n)), map = new Map();
    T.forEach((t, k) => { if (hypot(...F[k]) < 1e-9) return; const m = t[3] ?? mat, id = (q) => { if (flat) return this.vert(V[q], norm(F[k].map((x) => x * f)), uv ? uv[q][0] : 0, uv ? uv[q][1] : 0, m); const key = q * 64 + m; if (!map.has(key)) map.set(key, this.vert(V[q], NN[q], uv ? uv[q][0] : 0, uv ? uv[q][1] : 0, m)); return map.get(key); }; const a = id(t[0]), b = id(t[1]), c = id(t[2]); f < 0 ? this.i.push(a, c, b) : this.i.push(a, b, c); });
  }
  grid(rows, mat, o = {}) { // rows[j][i] points; o.closed wraps i; o.matAt(i,j)
    const V = rows.flat(), w = rows[0].length, T = [], uv = o.uvGrid ? rows.flatMap((r, j) => r.map((_, i) => [i / (w - 1), j / (rows.length - 1)])) : undefined;
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < (o.closed ? w : w - 1); i++) { const a = j * w + i, b = j * w + ((i + 1) % w), c = a + w, d = b + w, m = o.matAt ? o.matAt(i, j) : mat; if (m < 0) continue; T.push([a, b, d, m], [a, d, c, m]); }
    this.part(V, T, mat, { ...o, uv });
  }
  add(g, mat, x = 0, y = 0, z = 0, rot) { // any THREE geometry, moved
    if (rot) g.rotateX(rot[0] || 0).rotateY(rot[1] || 0).rotateZ(rot[2] || 0); g.translate(x, y, z); const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, b = this.p.length / 3; for (let k = 0; k < P.count; k++) this.vert([P.getX(k), P.getY(k), P.getZ(k)], [N.getX(k), N.getY(k), N.getZ(k)], U ? U.getX(k) : 0, U ? U.getY(k) : 0, mat); const I = g.index; if (I) for (let k = 0; k < I.count; k++) this.i.push(b + I.getX(k)); else for (let k = 0; k < P.count; k++) this.i.push(b + k); return this;
  }
  box(w, h, d, mat, x, y, z, rot, r = 0) { // r: edge bevel
    if (!r) return this.add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rot);
    const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), P = g.attributes.position, N = g.attributes.normal; const S = [w / 2, h / 2, d / 2], v = [0, 0, 0];
    for (let k = 0; k < P.count; k++) { v[0] = P.getX(k); v[1] = P.getY(k); v[2] = P.getZ(k); const c = v.map((q, a) => (abs(q) > S[a] * 0.9 ? sign(q) * (S[a] - r) : sign(q) * (S[a] - r) * (abs(q) < 1e-6 ? 0 : 1))), on = v.map((q, a) => (abs(q) > S[a] * 0.99 ? sign(q) : 0)), cnt = on.filter(Boolean).length, n = norm(on), q = c.map((a, j) => a + n[j] * r); if (cnt === 1) { P.setXYZ(k, ...q); N.setXYZ(k, ...on); } else { P.setXYZ(k, ...q); N.setXYZ(k, ...n); } }
    return this.add(g, mat, x, y, z, rot);
  }
  build() { const g = new THREE.BufferGeometry(), A = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', A(this.p, 3)); g.setAttribute('normal', A(this.n, 3)); g.setAttribute('aT', A(this.t, 3)); g.setAttribute('aW', A(this.w, 4)); g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g; }
}
// Closed body surface. ts is a signed contour parameter: 0 front centre, |1| end of front corner, |2| start of rear corner, |3| rear centre; sign = side.
export class Shell {
  constructor(s) { Object.assign(this, { nf: 2.6, nr: 2.8, r: 0.07, crown: () => 0, plan: () => 1, bottom: () => 0, arches: [], flare: 0.018 }, s); if (typeof this.zcf !== 'function') { const c = this.zcf; this.zcf = () => c; } if (typeof this.zcr !== 'function') { const c = this.zcr; this.zcr = () => c; } }
  raw(ts, y) {
    const t = abs(ts), sg = ts < 0 ? -1 : 1, W = this.w(y); let x, z;
    if (t < 1) { const e = 2 / this.nf, a = (t * PI) / 2, zf = this.zf(y); x = W * max(0, sin(a)) ** e; z = zf + (this.zcf(y) - zf) * (1 - max(0, cos(a)) ** e); } else if (t <= 2) { x = W; z = lerp(this.zcf(y), this.zcr(y), t - 1); } else { const e = 2 / this.nr, a = ((3 - t) * PI) / 2, zr = this.zr(y); x = W * max(0, sin(a)) ** e; z = zr + (this.zcr(y) - zr) * (1 - max(0, cos(a)) ** e); }
    let k = this.plan(z); for (const a of this.arches) { const d = hypot(z - a.z, y - a.y) - a.r; if (d < 0.16) k += (this.flare * (1 - sstep(0, 0.16, max(0, d)))) / W; }
    return [sg * x * k, z];
  }
  topAt(ts) { const y0 = this.yref ?? 0.8, z = this.raw(ts, y0)[1]; return this.top(z); }
  pt(ts, y) { const yt = this.topAt(ts), [x, z] = this.raw(ts, min(y, yt)), d = yt - y; if (d >= this.r) return [x, y, z]; const q = 1 - max(0, d) / this.r, ins = this.r * (1 - sqrt(max(0, 1 - q * q))), a = this.raw(ts - 0.02, min(y, yt)), b = this.raw(ts + 0.02, min(y, yt)); let nx = b[1] - a[1], nz = -(b[0] - a[0]); const l = hypot(nx, nz) || 1, s = x * nx + (z - this.zm) * nz < 0 ? -1 : 1; return [x - (s * nx * ins) / l, min(y, yt), z - (s * nz * ins) / l]; }
  get zm() { return (this.zf(this.yref ?? 0.8) + this.zr(this.yref ?? 0.8)) / 2; }
  nrm(ts, y) { const a = this.pt(ts - 0.012, y), b = this.pt(ts + 0.012, y), c = this.pt(ts, y - 0.01), d = this.pt(ts, y + 0.01), n = norm(cross(sub(d, c), sub(b, a))); return n; }
  tz(z, y) { const f = this.zcf(y), r = this.zcr(y); if (z < f) { const zf = this.zf(y); return (acos((1 - clamp((z - zf) / (f - zf), 0, 1)) ** (this.nf / 2)) * 2) / PI; } if (z > r) { const zr = this.zr(y); return 3 - (acos((1 - clamp((zr - z) / (zr - r), 0, 1)) ** (this.nr / 2)) * 2) / PI; } return 1 + (z - f) / (r - f); }
  tx(x, y, rear = false) { const t = (asin(clamp(abs(x) / (this.w(y) * 0.985), 0, 1) ** ((rear ? this.nr : this.nf) / 2)) * 2) / PI, s = x < 0 ? -1 : 1; return rear ? s * (3 - t) : s * t; }
  bot(z) { let b = this.bottom(z); for (const a of this.arches) { const d = abs(z - a.z); if (d < a.r) b = max(b, a.y + sqrt(a.r * a.r - d * d)); else if (d < a.r + SPLAY) b = lerp(a.y, b, (d - a.r) / SPLAY); } return b; }
  cap(ts, k) { const yt = this.topAt(ts), e = this.pt(ts, yt); return [e[0] * k, yt + this.crown(e[2], k) * (1 - k * k) * min(1, abs(e[0]) / (this.w(this.yref ?? 0.8) * 0.6)) ** 1.5, e[2]]; }
  // st: stations for the right half, ascending |ts|. rows: fractions between the bottom edge and the start of the top rounding.
  build(g, { st, rows, round = [0.5, 0.87, 1], capN = 6, mat = 0, matAt, skipCap }) {
    const ring = [...st, ...st.slice(1, -1).reverse().map((t) => -t)], n = ring.length, R = [], fz = ring.map((t) => this.raw(t, 0.4)[1]), Bs = ring.map((t, i) => (t === 0 || abs(t) === 3 ? this.bottom(fz[i]) : this.bot(fz[i])));
    const ys = (i, f) => { const yt = this.topAt(ring[i]); return f <= 1 ? lerp(Bs[i], yt - this.r, f) : yt - this.r + this.r * (f - 1); };
    const fr = [...rows, ...round.map((a) => 1 + a)]; for (const f of fr) R.push(ring.map((t, i) => this.pt(t, ys(i, f))));
    const V = R.flat(), T = [], out = (p) => [p[0], (p[1] - 0.7) * 0.5, p[2] - this.zm];
    for (let j = 0; j < fr.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n), m = matAt ? matAt(V[a], V[b + n], j) : mat; if (m < 0) continue; T.push([a, b, b + n, m], [a, b + n, a + n, m]); }
    if (capN) { const base = (fr.length - 1) * n, H = st.length, id = (h, c) => (c === 0 ? base + (h === 0 || h === H - 1 ? h : n - h) : c === capN ? base + h : cap[h][c]), cap = st.map((t, h) => { const r = []; for (let c = 1; c < capN; c++) { const k = -1 + (2 * c) / capN; r[c] = V.length; V.push(this.cap(t, k)); } return r; });
      for (let h = 0; h < H - 1; h++) { const z = V[base + h][2], z1 = V[base + h + 1][2]; if (skipCap && skipCap(z, z1)) continue; for (let c = 0; c < capN; c++) { const a = id(h, c), b = id(h, c + 1), d = id(h + 1, c), e = id(h + 1, c + 1), m = matAt ? matAt(V[a], V[e], 99) : mat; T.push([a, b, e, m], [a, e, d, m]); } } }
    // Orientation is decided per region: walls and cap wind differently, so flip each triangle against the outward guess.
    for (const t of T) { const A = V[t[0]], B = V[t[1]], C = V[t[2]], c = A.map((x, k) => (x + B[k] + C[k]) / 3), f = cross(sub(B, A), sub(C, A)), capTri = t[0] >= (fr.length - 1) * n && t[1] >= (fr.length - 1) * n; if (dot(f, capTri ? [0, 1, 0] : out(c)) < 0) { const q = t[1]; t[1] = t[2]; t[2] = q; } }
    // Walls use the exact surface normal, so uneven tessellation around the arches never shows in the paint.
    const wall = rows.length, fx = V.map((_, i) => { const j = (i / n) | 0; if (j >= wall) return null; const q = ring[i % n]; return this.nrm(q, ys(i % n, fr[j])); }); g.part(V, T, mat, { fixed: (i) => fx[i] });
  }
  // Surface-hugging patch: fn(u,v) -> [ts, y]; off lifts it off the body.
  patch(g, mat, fn, nu, nv, off = 0.005, o = {}) { const rows = []; for (let j = 0; j <= nv; j++) { const r = []; for (let i = 0; i <= nu; i++) { const [t, y] = fn(i / nu, j / nv), p = this.pt(t, y), n = this.nrm(t, y); r.push([p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off]); } rows.push(r); } const m = fn(0.5, 0.5), nn = this.nrm(m[0], m[1]); g.grid(rows, mat, { out: () => nn, uvGrid: true, ...o }); }
  both(g, mat, fn, nu, nv, off, o) { this.patch(g, mat, fn, nu, nv, off, o); this.patch(g, mat, (u, v) => { const [t, y] = fn(u, v); return [-t, y]; }, nu, nv, off, o); }
  strip(g, mat, path, w, off = 0.002) { // thin line along [[ts,y],...]
    const P = path.map(([t, y]) => { const p = this.pt(t, y), n = this.nrm(t, y); return [p.map((x, k) => x + n[k] * off), n]; }), a = [], b = []; P.forEach(([p, n], i) => { const q = P[max(0, i - 1)][0], r = P[min(P.length - 1, i + 1)][0], s = norm(cross(n, sub(r, q))); a.push(p.map((x, k) => x + (s[k] * w) / 2)); b.push(p.map((x, k) => x - (s[k] * w) / 2)); }); g.grid([a, b], mat, { out: (c) => { let k = 0, d = 1e9; P.forEach(([p], i) => { const e = hypot(...sub(p, c)); if (e < d) { d = e; k = i; } }); return P[k][1]; } });
  }
  // Wheel-arch lip and inner well for each arch, both sides.
  wells(g, depth = 0.42, seg = 8) { for (const a of this.arches) for (const s of [1, -1]) { const e = [], yb = this.bottom(a.z), A = []; A.push([a.z - a.r - SPLAY, yb]); for (let i = 0; i <= seg; i++) { const q = PI - (PI * i) / seg; A.push([a.z + cos(q) * a.r, a.y + sin(q) * a.r]); } A.push([a.z + a.r + SPLAY, yb]); for (const [z, y] of A) { const p = this.pt(s * this.tz(z, y), y); e.push([p[0], y, z]); }
      const lip = e.map((p) => [p[0] - s * 0.035, p[1], p[2]]), inn = e.map((p) => [p[0] - s * depth, p[1], p[2]]), o = (p) => [0, a.y - p[1], a.z - p[2]]; g.grid([e, lip], a.lip ?? 2, { out: o }); g.grid([lip, inn], 19, { out: o }); const c = [e[0][0] - s * depth, yb, a.z], V = [c, ...inn], T = []; for (let i = 1; i < inn.length; i++) T.push([0, i, i + 1]); g.part(V, T, 19, { out: () => [s, 0, 0] }); } }
}
// Wheel: lathed tyre, dished alloy with spokes. The vertex shader spins it (aW = pivot + kind: 1 rear, 2 steered).
export function wheel(g, x, y, z, R, w, kind, { hi = true, spokes = 5, style = 0, rimR = 0.68, dual = false } = {}) {
  const s = sign(x), seg = hi ? 22 : 9, rr = R * rimR, ring = (r, o, n = seg, ph = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * 2 * PI + ph; return [x + s * (o - w / 2), y + sin(a) * r, z + cos(a) * r]; });
  g.wheel = [x, y, z, kind]; const rad = (p) => [0, p[1] - y, p[2] - z], side = () => [s, 0, 0];
  if (hi) { g.grid([ring(R * 0.93, 0), ring(R, w * 0.1), ring(R, w * 0.9), ring(R * 0.965, w * 0.97), ring(R * 0.85, w * 1.03), ring(rr * 1.02, w * 0.97)], 3, { out: (p) => [s * 0.2, p[1] - y, p[2] - z] }); g.grid([ring(rr * 1.02, w * 0.97), ring(rr * 0.95, w * 0.965)], 4, { out: side }); g.grid([ring(rr * 0.95, w * 0.965), ring(rr * 0.9, w * 0.55)], 2, { out: (p) => [s * 0.2, y - p[1], z - p[2]] }); g.grid([ring(rr * 0.9, w * 0.55), ring(0.001, w * 0.5)], 19, { out: side }); g.grid([ring(rr * 0.62, w * 0.62, 14), ring(rr * 0.2, w * 0.62, 14)], 11, { out: side });
    const hub = rr * 0.24, deep = style === 2 ? 0.7 : 0.8; for (let k = 0; k < spokes; k++) for (const sp of style === 1 ? [-0.16, 0.16] : [0]) { const a = (k / spokes) * 2 * PI, hw0 = style === 2 ? 0.04 : style === 1 ? 0.019 : 0.021, hw1 = style === 2 ? 0.055 : style === 1 ? 0.015 : 0.017, at = (r, t, o) => { const q = a + (sp * (r - hub * 0.4)) / rr + (style === 1 ? 0 : 0); return [x + s * (o - w / 2), y + sin(q) * r + cos(q) * t, z + cos(q) * r - sin(q) * t]; }, h = R / 0.33;
      const row = (r, hw, o) => [at(r, -hw * h * 1.15, o - 0.035), at(r, -hw * h * 0.7, o), at(r, hw * h * 0.7, o), at(r, hw * h * 1.15, o - 0.035)]; g.grid([row(hub * 0.7, hw0, w * deep), row(rr * 0.6, (hw0 + hw1) / 2, w * (deep + 0.06)), row(rr * 0.965, hw1, w * 0.94)], 4, { out: side, flat: false }); }
    g.grid([ring(hub, w * deep - 0.02, 10), ring(hub * 0.85, w * deep + 0.012, 10), ring(0.001, w * deep + 0.016, 10)], 4, { out: side });
  } else { g.grid([ring(R, 0), ring(R, w * 0.92), ring(rr, w)], 3, { out: (p) => [s * 0.3, p[1] - y, p[2] - z] }); g.grid([ring(rr, w * 0.96), ring(0.001, w * 0.7)], 4, { out: side, matAt: (i) => (i % 3 === 2 ? 19 : 4) }); }
  if (dual && hi) { g.wheel = [x, y, z, kind]; g.grid([ring(R, -w * 1.15), ring(R, -w * 0.2)], 3, { out: rad }); } g.wheel = [0, 0, 0, 0];
}
