// Instanced scatter with CPU culling: every prop type is one InstancedMesh per LOD (one draw call), refilled from
// a 40 m cell grid whenever the camera has moved or turned. Works for the main, mirror and shadow passes alike.
import * as THREE from 'three'; import { blocks, buildings } from '../../../shared/layout.js';
const CELL = 40, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
const TOP = 14, roof = new Map(); for (const b of buildings) roof.set(b.block, Math.min(roof.get(b.block) ?? 1e9, b.h)); // TOP: height props reach
const OCC = blocks.filter((b) => roof.has(b.id)).map((b) => ({ ...b.inner, h: 4 + Math.max(11, 0.55 * roof.get(b.id)) })); // solid masses, height kept low to allow for setbacks
const crosses = (r, ax, ay, az, bx, bz) => { // does the ray from a to the prop top at (bx, TOP, bz) enter the block's box?
  const dx = bx - ax, dz = bz - az; let p = (r.x0 - ax) / dx, q = (r.x1 - ax) / dx, t0 = p < q ? p : q, t1 = p < q ? q : p; if (t0 < 0) t0 = 0; if (t1 > 1) t1 = 1; if (!(t0 < t1)) return false; p = (r.z0 - az) / dz; q = (r.z1 - az) / dz; const u0 = p < q ? p : q, u1 = p < q ? q : p; if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; return t0 < t1 && ay + (TOP - ay) * (ay > TOP ? t1 : t0) < r.h; };
export class Field {
  constructor(ctx) { this.ctx = ctx; this.types = new Map(); this.last = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.fr = new THREE.Frustum(); this.cam = new THREE.PerspectiveCamera(); this.sp = new THREE.Sphere(); this.k = 1; this.sup = new Map(); this.stamp = 0; }
  // A cell is hidden when one city block covers all four corners of its bounds (a convex occluder's shadow is convex).
  hidden(s, X, Y, Z) { if (s.stamp === this.stamp) return s.hid; s.stamp = this.stamp; s.hid = false; const mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2; for (const r of OCC) if (crosses(r, X, Y, Z, mx, mz) && crosses(r, X, Y, Z, s.x0, s.z0) && crosses(r, X, Y, Z, s.x1, s.z0) && crosses(r, X, Y, Z, s.x0, s.z1) && crosses(r, X, Y, Z, s.x1, s.z1)) { s.hid = true; break; } return s.hid; }
  // lods: [{geo, mat, max, cast, reflect}] ascending max distance
  type(name, lods, { feature, radius = 3, high = 4, fade = false } = {}) { this.types.set(name, { name, lods, feature, radius, high, fade, cells: new Map(), n: 0 }); return this; }
  add(name, x, y, z, ry = 0, { s = 1, sy = s, tint = 0xffffff, id = 0, u = 0, v = 0, tilt = 0, roll = 0 } = {}) {
    const t = this.types.get(name), k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; let c = t.cells.get(k); if (!c) t.cells.set(k, (c = { k, m: [], a: [], x: 0, z: 0, y: 0, y1: 0, n: 0 }));
    M.compose(P.set(x, y, z), tilt || roll ? Q.setFromEuler(E.set(tilt, ry, roll, 'YXZ')) : Q.setFromAxisAngle(UP, ry), S.set(s, sy, s)); for (const e of M.elements) c.m.push(e); c.a.push(tint, id, u, v); c.x += x; c.z += z; c.y += y; t.n++; return { t, c, i: c.n++ };
  }
  // Take one instance out of the picture (shared/obstacles.js knocked it over) or put it back. h: what add() returned.
  hide(h, on = true) { const m = h.c.m, o = h.i * 16; if (on === !!h.was) return; if (on) { h.was = m.slice(o, o + 12); m.fill(0, o, o + 12); } else { m.set(h.was, o); h.was = null; } this.dirty = true; }
  finish() {
    for (const t of this.types.values()) {
      if (t.fade) for (const c of t.cells.values()) for (let i = 0; i < c.n; i++) c.a[i * 4 + 1] += 4096 * t.lods.at(-1).max; // the fade material reads its range from here
      for (const c of t.cells.values()) { c.x /= c.n; c.y /= c.n; c.z /= c.n; c.m = new Float32Array(c.m); c.a = new Float32Array(c.a); let r = 0; for (let i = 0; i < c.n; i++) r = Math.max(r, Math.hypot(c.m[i * 16 + 12] - c.x, c.m[i * 16 + 14] - c.z)); c.r = r + t.radius + t.high; let s = this.sup.get(c.k); if (!s) this.sup.set(c.k, (s = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, stamp: -1, hid: false })); for (let i = 0; i < c.n; i++) { const x = c.m[i * 16 + 12], z = c.m[i * 16 + 14], w = t.radius * 1.2 + 0.5; s.x0 = Math.min(s.x0, x - w); s.x1 = Math.max(s.x1, x + w); s.z0 = Math.min(s.z0, z - w); s.z1 = Math.max(s.z1, z + w); } c.s = s; }
      t.cells = [...t.cells.values()]; t.meshes = [];
      if (!t.n) continue;
      for (const l of t.lods) { const cap = t.n, m = new THREE.InstancedMesh(l.geo, l.mat, cap); m.name = `prop:${t.name}`; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); l.geo.setAttribute('iA', a); m.iA = a; m.count = 0; m.frustumCulled = false; m.castShadow = !!l.cast; m.receiveShadow = l.receive !== false; if (!l.reflect) this.ctx.noReflect.push(m); this.ctx.scene.add(m); t.meshes.push(m); }
    }
  }
  update(force) {
    const c = this.ctx.camera; c.updateMatrixWorld(); const d = c.getWorldDirection(P);
    if (!force && !this.dirty && !this.ctx.cut && this.last.distanceToSquared(c.position) < 12 && this.dir.dot(d) > 0.9976) return; this.dirty = false; this.last.copy(c.position); this.dir.copy(d);
    const w = this.cam; w.copy(c, false); w.fov = Math.min(150, c.fov + 14); w.far = 3000; w.updateProjectionMatrix(); w.position.copy(c.position); w.quaternion.copy(c.quaternion); w.updateMatrixWorld(true); this.fr.setFromProjectionMatrix(M.multiplyMatrices(w.projectionMatrix, w.matrixWorldInverse));
    const X = c.position.x, Y = c.position.y, Z = c.position.z, city = Math.abs(Z) > 300; this.stamp++;
    for (const t of this.types.values()) {
      if (!t.meshes.length) continue; const on = !t.feature || (this.ctx.on(t.feature) && this.ctx.on('props')), n = t.meshes.map(() => 0), far = t.lods.at(-1).max * this.k;
      if (on) for (const q of t.cells) {
        const dx = q.x - X, dz = q.z - Z, R = far + q.r; if (dx > R || dx < -R || dz > R || dz < -R) continue; const dy = q.y - Y, dd = Math.sqrt(dx * dx + dy * dy + dz * dz); if (dd > R) continue; this.sp.center.set(q.x, q.y + t.high / 2, q.z); this.sp.radius = q.r; if (dd - q.r > 45 && !this.fr.intersectsSphere(this.sp)) continue; if (city && dd - q.r > 30 && this.hidden(q.s, X, Y, Z)) continue;
        const L = t.lods; let one = -1; for (let l = 0; l < L.length; l++) { const lo = l ? L[l - 1].max * this.k : -1, hi = L[l].max * this.k; if (dd - q.r >= lo && dd + q.r < hi) { one = l; break; } }
        if (one >= 0) { const m = t.meshes[one]; m.instanceMatrix.array.set(q.m, n[one] * 16); m.iA.array.set(q.a, n[one] * 4); n[one] += q.n; continue; }
        for (let i = 0; i < q.n; i++) { const o = i * 16, S = q.m, ex = S[o + 12] - X, ey = S[o + 13] - Y, ez = S[o + 14] - Z, e = Math.sqrt(ex * ex + ey * ey + ez * ez) / this.k; let l = 0; while (l < L.length && e >= L[l].max) l++; if (l === L.length) continue; const m = t.meshes[l], j = n[l]++, A = m.instanceMatrix.array, B = m.iA.array, w = j * 16; for (let b = 0; b < 16; b++) A[w + b] = S[o + b]; for (let b = 0; b < 4; b++) B[j * 4 + b] = q.a[i * 4 + b]; }
      }
      t.meshes.forEach((m, l) => { m.count = n[l]; m.visible = n[l] > 0; if (n[l]) { for (const [a, s] of [[m.instanceMatrix, 16], [m.iA, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[l] * s); a.needsUpdate = true; } } });
    }
  }
}
