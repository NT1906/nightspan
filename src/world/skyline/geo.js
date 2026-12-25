// Growable merged geometry made of convex prisms (optionally tapered / with sloped tops) in the vertex format of facade.js.
import * as THREE from 'three'; import { STYLES, BAYS, FLOORS } from './facade.js';
export const rect = (w, d) => [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
export const cham = (w, d, c) => [[-w / 2 + c, d / 2], [w / 2 - c, d / 2], [w / 2, d / 2 - c], [w / 2, -d / 2 + c], [w / 2 - c, -d / 2], [-w / 2 + c, -d / 2], [-w / 2, -d / 2 + c], [-w / 2, d / 2 - c]];
export const ngon = (n, rx, rz = rx, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + Math.PI / 2 - (i / n) * Math.PI * 2; return [Math.cos(a) * rx, Math.sin(a) * rz]; });
export class Geo {
  constructor() { this.p = []; this.n = []; this.t = []; this.s = []; this.c = []; this.v = []; this.i = []; this.at(0, 0, 0); }
  at(x, z, ang = 0) { this.ox = x; this.oz = z; this.ca = Math.cos(ang); this.sa = Math.sin(ang); return this; }
  vert(x, y, z, nx, ny, nz, u, v, hv, o) {
    const { ca, sa } = this; this.p.push(this.ox + x * ca + z * sa, y, this.oz - x * sa + z * ca); this.n.push(Math.round((nx * ca + nz * sa) * 127), Math.round(ny * 127), Math.round((-nx * sa + nz * ca) * 127), 0);
    this.t.push(u, v); this.v.push(hv); this.s.push(o.solid ? 0 : o.style, Math.round((o.crown || 0) * 255), Math.round((o.hue || 0) * 255), o.solid ? 255 : 0); this.c.push(o.col[0], o.col[1], o.col[2], Math.round((o.refl ?? 0.5) * 255));
  }
  // poly: convex outline [[x,z]..]; o: {style,col:[r,g,b] sqrt-encoded 0..255,refl,crown,hue,solid,seed, top:poly2, topY:[..], hTop: height used for the crown gradient, noCap, smooth}
  prism(poly, y0, y1, o) {
    const n = poly.length, top = o.top || poly, S = STYLES[o.style || 0], ou = (o.seed || 0) % BAYS, ov = Math.floor((o.seed || 0) / BAYS) % FLOORS, ty = (i) => (o.topY ? o.topY[i % n] : y1), hT = o.hTop ?? y1; let cx = 0, cz = 0, u = ou; for (const q of poly) { cx += q[0] / n; cz += q[1] / n; }
    const flip = (poly[1][0] - poly[0][0]) * (poly[2][1] - poly[1][1]) - (poly[1][1] - poly[0][1]) * (poly[2][0] - poly[1][0]) > 0;
    for (let k = 0; k < n; k++) {
      const i = flip ? (n - k) % n : k, j = flip ? (n - k - 1) % n : (k + 1) % n, a = poly[i], b = poly[j], ta = top[i], tb = top[j], w = Math.hypot(b[0] - a[0], b[1] - a[1]); if (w < 0.05) continue;
      let nx = b[1] - a[1], nz = -(b[0] - a[0]); if (nx * ((a[0] + b[0]) / 2 - cx) + nz * ((a[1] + b[1]) / 2 - cz) < 0) { nx = -nx; nz = -nz; } const ya = ty(i), yb = ty(j), run = ((a[0] + b[0] - ta[0] - tb[0]) / 2) * (nx / w) + ((a[1] + b[1] - ta[1] - tb[1]) / 2) * (nz / w), rise = Math.max(0.1, (ya + yb) / 2 - y0), L = Math.hypot(run, rise), ny = run / L; nx *= rise / L / w; nz *= rise / L / w;
      const bays = Math.max(1, Math.round(w / S.w)), u0 = u / BAYS, u1 = (u + bays) / BAYS; u += bays; const vy = (y) => (ov + (y - (o.base ?? 4)) / S.f) / FLOORS, f = this.p.length / 3;
      const N = (q) => { if (!o.smooth) return [nx, ny, nz]; const l = Math.hypot(q[0] - cx, q[1] - cz) || 1; return [((q[0] - cx) / l) * (rise / L), ny, ((q[1] - cz) / l) * (rise / L)]; };
      this.vert(a[0], y0, a[1], ...N(a), u0, vy(y0), hT - y0, o); this.vert(b[0], y0, b[1], ...N(b), u1, vy(y0), hT - y0, o); this.vert(tb[0], yb, tb[1], ...N(b), u1, vy(yb), hT - yb, o); this.vert(ta[0], ya, ta[1], ...N(a), u0, vy(ya), hT - ya, o);
      this.i.push(f, f + 1, f + 2, f, f + 2, f + 3);
    }
    if (o.noCap) return this; const r = { ...o, solid: true, crown: o.roofGlow || 0, col: o.roof || [70, 72, 74], refl: 0 }, f = this.p.length / 3; for (let k = 0; k < n; k++) { const i = flip ? (n - k) % n : k; this.vert(top[i][0], ty(i), top[i][1], 0, 1, 0, 0, 0, 0, r); } for (let k = 1; k < n - 1; k++) this.i.push(f, f + k, f + k + 1);
    return this;
  }
  box(x, z, w, d, y0, y1, o) { const m = (q) => [q[0] + x, q[1] + z]; return this.prism(rect(w, d).map(m), y0, y1, o.top ? { ...o, top: o.top.map(m) } : o); }
  // straight bar between two local points (cranes, booms)
  bar(x0, y0, z0, x1, y1, z1, t, o) { const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.01) return this.box(x0, z0, t, t, Math.min(y0, y1), Math.max(y0, y1), o); const ux = (x1 - x0) / L, uz = (z1 - z0) / L, px = -uz * t / 2, pz = ux * t / 2; return this.prism([[x0 + px, z0 + pz], [x1 + px, z1 + pz], [x1 - px, z1 - pz], [x0 - px, z0 - pz]], Math.min(y0, y1), 0, { ...o, topY: [y0 + t, y1 + t, y1 + t, y0 + t] }); }
  build() {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(this.t), 2)); g.setAttribute('aV', new THREE.BufferAttribute(new Float32Array(this.v), 1));
    g.setAttribute('aS', new THREE.BufferAttribute(new Uint8Array(this.s), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); this.p = this.n = this.t = this.s = this.c = this.v = this.i = null; return g;
  }
}
