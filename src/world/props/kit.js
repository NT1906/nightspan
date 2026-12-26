// Tiny modelling kit: accumulates parts into one geometry with per-vertex material data.
// Attributes: position, normal, aC (linear rgb), aP (rough, metal, emissive, tintMask), aU (atlas uv, x<0 = untextured).
// rough carries the class of the surface as + 2 * class (material.js): 0 plain (plastic, concrete, print), 1 painted metal, 2 bare or zinc-coated steel, 3 wood, 4 cast iron.
// emissive: >0 follows uLamp, <0 always on, 10..14 signal lenses (see material.js).
import * as THREE from 'three';
const V = THREE.Vector3, C = new THREE.Color(), v = new V(), nn = new V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), N3 = new THREE.Matrix3();
const WOOD = new Set([0x6a4a30, 0x6b5637, 0x4b3625]), IRON = new Set([0x57524b, 0x6b6c69, 0x444746]), kind = (c, m) => (WOOD.has(c) ? 3 : IRON.has(c) ? 4 : m >= 0.65 ? 2 : m >= 0.1 ? 1 : 0);
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; this.u = []; this.i = []; this.m = new THREE.Matrix4(); this.mat(0x808080); }
  mat(c, r = 0.6, m = 0, e = 0, t = 0) { C.set(c); this.col = [C.r, C.g, C.b]; this.pm = [Math.min(r, 0.99) + 2 * kind(c, m), m, e, t]; return this; }
  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { this.m.compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(E.set(rx, ry, rz, 'YXZ')), new V(s, s, s)); return this; }
  vert(x, y, z, a, b, c, uu = -1, vv = -1) {
    v.set(x, y, z).applyMatrix4(this.m); nn.set(a, b, c).transformDirection(this.m);
    this.p.push(v.x, v.y, v.z); this.n.push(nn.x, nn.y, nn.z); this.c.push(...this.col); this.a.push(...this.pm); this.u.push(uu, vv); return this.p.length / 3 - 1;
  }
  geo(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    M.compose(new V(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), new V(sx, sy, sz)); N3.getNormalMatrix(M);
    const P = g.attributes.position, N = g.attributes.normal, o = this.p.length / 3, a = new V(), b = new V();
    for (let k = 0; k < P.count; k++) { a.fromBufferAttribute(P, k).applyMatrix4(M); b.fromBufferAttribute(N, k).applyMatrix3(N3).normalize(); this.vert(a.x, a.y, a.z, b.x, b.y, b.z); }
    if (g.index) for (const k of g.index.array) this.i.push(o + k); else for (let k = 0; k < P.count; k++) this.i.push(o + k); g.dispose(); return this;
  }
  // convex planar polygon; winding is fixed to match the hinted normal
  poly(pts, n, uv) { const a = new V(...pts[0]), b = new V(...pts[1]), c = new V(...pts[2]), w = b.clone().sub(a).cross(c.clone().sub(a)); const f = w.dot(new V(...n)) < 0; const q = pts.map((p, k) => this.vert(...p, ...n, ...(uv ? uv[k] : [-1, -1]))); for (let k = 1; k < q.length - 1; k++) f ? this.i.push(q[0], q[k + 1], q[k]) : this.i.push(q[0], q[k], q[k + 1]); return this; }
  box(w, h, d, x = 0, y = 0, z = 0, b = 0) { // centre x,z; y = bottom
    const X = w / 2, Y = h / 2, Z = d / 2, cy = y + Y, P = (sx, sy, sz, k) => [x + sx * (X - (k === 0 ? 0 : b)), cy + sy * (Y - (k === 1 ? 0 : b)), z + sz * (Z - (k === 2 ? 0 : b))], S = [-1, 1];
    for (const s of S) { this.poly([P(s, -1, -1, 0), P(s, 1, -1, 0), P(s, 1, 1, 0), P(s, -1, 1, 0)], [s, 0, 0]); this.poly([P(-1, s, -1, 1), P(1, s, -1, 1), P(1, s, 1, 1), P(-1, s, 1, 1)], [0, s, 0]); this.poly([P(-1, -1, s, 2), P(1, -1, s, 2), P(1, 1, s, 2), P(-1, 1, s, 2)], [0, 0, s]); }
    if (b) { const q = Math.SQRT1_2; for (const s of S) for (const t of S) { this.poly([P(s, t, -1, 0), P(s, t, 1, 0), P(s, t, 1, 1), P(s, t, -1, 1)], [s * q, t * q, 0]); this.poly([P(s, -1, t, 0), P(s, 1, t, 0), P(s, 1, t, 2), P(s, -1, t, 2)], [s * q, 0, t * q]); this.poly([P(-1, s, t, 1), P(1, s, t, 1), P(1, s, t, 2), P(-1, s, t, 2)], [0, s * q, t * q]); for (const r of S) this.poly([P(s, t, r, 0), P(s, t, r, 1), P(s, t, r, 2)], [s * 0.577, t * 0.577, r * 0.577]); } }
    return this;
  }
  cyl(r0, r1, h, x = 0, y = 0, z = 0, seg = 8, open = false) { return this.geo(new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), x, y + h / 2, z); }
  rod(a, b, r = 0.02, seg = 5, r1 = r) { return this.tube([a, b], [r, r1], seg); }
  tube(pts, rad, seg = 6, uv) { // parallel-transport tube; uv(k,t)->[u,v] optional
    const P = pts.map((p) => (p.isVector3 ? p : new V(...p))), T = P.map((_, k) => P[Math.min(k + 1, P.length - 1)].clone().sub(P[Math.max(k - 1, 0)]).normalize());
    let nrm = Math.abs(T[0].y) > 0.9 ? new V(1, 0, 0) : new V(0, 1, 0); const o = this.p.length / 3, R = (k) => (Array.isArray(rad) ? rad[k] ?? rad.at(-1) : rad);
    for (let k = 0; k < P.length; k++) { nrm = nrm.clone().addScaledVector(T[k], -nrm.dot(T[k])).normalize(); const bi = T[k].clone().cross(nrm); for (let s = 0; s <= seg; s++) { const a = (s / seg) * Math.PI * 2, x = nrm.x * Math.cos(a) + bi.x * Math.sin(a), y = nrm.y * Math.cos(a) + bi.y * Math.sin(a), z = nrm.z * Math.cos(a) + bi.z * Math.sin(a); this.vert(P[k].x + x * R(k), P[k].y + y * R(k), P[k].z + z * R(k), x, y, z, ...(uv ? uv(k, s / seg) : [-1, -1])); } }
    for (let k = 0; k < P.length - 1; k++) for (let s = 0; s < seg; s++) { const a = o + k * (seg + 1) + s, b = a + seg + 1; this.i.push(a, a + 1, b, b, a + 1, b + 1); } return this;
  }
  lathe(prof, x = 0, y = 0, z = 0, seg = 10, sx = 1, sz = 1) { return this.geo(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(...p)), seg), x, y, z, 0, 0, 0, sx, 1, sz); }
  ball(r, x, y, z, a = 8, b = 6, sx = 1, sy = 1, sz = 1) { return this.geo(new THREE.SphereGeometry(r, a, b), x, y, z, 0, 0, 0, sx, sy, sz); }
  // convex profile [[z,y],...] extruded along x, centred
  prism(prof, w, x = 0, y = 0, z = 0) { const n = prof.length, c = prof.reduce((a, q) => [a[0] + q[0] / n, a[1] + q[1] / n], [0, 0]); for (let k = 0; k < n; k++) { const a = prof[k], b = prof[(k + 1) % n]; let nz = b[1] - a[1], ny = a[0] - b[0]; const l = Math.hypot(nz, ny) || 1; nz /= l; ny /= l; if (nz * (a[0] - c[0]) + ny * (a[1] - c[1]) < 0) { nz = -nz; ny = -ny; } this.poly([[x - w / 2, y + a[1], z + a[0]], [x + w / 2, y + a[1], z + a[0]], [x + w / 2, y + b[1], z + b[0]], [x - w / 2, y + b[1], z + b[0]]], [0, ny, nz]); }
    for (const s of [-1, 1]) this.poly(prof.map((q) => [x + (s * w) / 2, y + q[1], z + q[0]]), [s, 0, 0]); return this; }
  // upright textured panel, centred at x,y,z, facing ry (0 = +z). r = [u0,v0,u1,v1] atlas rect (v up)
  panel(w, h, x, y, z, ry, r, both = false) { const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c, y + b, z - a * s], X = w / 2, Y = h / 2, q = [[-X, -Y], [X, -Y], [X, Y], [-X, Y]], uv = r && [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
    this.poly(q.map((k) => P(...k)), [s, 0, c], uv); if (both) this.poly(q.map((k) => P(k[0], k[1])), [-s, 0, -c], r && [[r[2], r[1]], [r[0], r[1]], [r[0], r[3]], [r[2], r[3]]]); return this; }
  add(k) { const o = this.p.length / 3; for (const f of 'pncau') for (const x of k[f]) this[f].push(x); for (const x of k.i) this.i.push(o + x); return this; }
  build() { const g = new THREE.BufferGeometry(), S = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); S('position', this.p, 3); S('normal', this.n, 3); S('aC', this.c, 3); S('aP', this.a, 4); S('aU', this.u, 2); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
export { pick } from './place.js';
// A distant version of a finished model: parts too thin or too small to see from afar (spokes, bevels, bolts, handles) are left out.
export function distant(g) {
  const I = g.index.array, P = g.attributes.position, n = P.count, up = new Int32Array(n).map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < I.length; i += 3) { const a = root(I[i]); up[root(I[i + 1])] = a; up[root(I[i + 2])] = root(I[i]); }
  const box = new Map(); for (let i = 0; i < n; i++) { const r = root(i); let b = box.get(r); if (!b) box.set(r, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); const v = [P.getX(i), P.getY(i), P.getZ(i)]; for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], v[k]); b[k + 3] = Math.max(b[k + 3], v[k]); } }
  const keep = new Set(); for (const [r, b] of box) { const d = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((x, y) => y - x); if (d[0] > 0.07 && d[1] > 0.018) keep.add(r); }
  const at = new Map(), idx = [], from = []; for (const i of I) { if (!keep.has(root(i))) continue; let j = at.get(i); if (j === undefined) { j = from.length; at.set(i, j); from.push(i); } idx.push(j); }
  const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const s = a.itemSize, A = new a.array.constructor(from.length * s); from.forEach((i, j) => { for (let c = 0; c < s; c++) A[j * s + c] = a.array[i * s + c]; }); o.setAttribute(k, new THREE.BufferAttribute(A, s, a.normalized)); } o.setIndex(idx); return o;
}
