// Tiny merged-geometry builder for the bridge. Every primitive is a hexahedron with flat normals and a per-face metric frame
// aE = (u, v, halfU, halfV): u runs along the longer side of the face, so the shader can place bolt rows, seams and end rust in metres.
import * as THREE from 'three';
export const M = { STEEL: 0, CONCRETE: 1, TIMBER: 2, CABLE: 3, REFLECTOR: 4, LENS: 5, GALV: 6 };
const V = (x, y, z) => new THREE.Vector3(x, y, z), e1 = V(), e2 = V(), n = V(), c = V(), d1 = V(), d2 = V(), q = V();
const F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]; // bottom, top, sides; corners: 0..3 bottom loop, 4..7 the same loop on top
export function builder() {
  const P = [], N = [], C = [], E = [], T = [], I = [];
  const b = {
    get tris() { return I.length / 3; },
    hexa(p, col = [0.3, 0.31, 0.3], mat = 0, skip = 0) { // skip: bitmask of faces to leave out
      c.set(0, 0, 0); for (const v of p) c.addScaledVector(v, 1 / 8);
      for (let f = 0; f < 6; f++) {
        if (skip & (1 << f)) continue; const [i, j, k, l] = F[f], a = p[i], B = p[j], D = p[k], G = p[l];
        n.crossVectors(d1.subVectors(D, a), d2.subVectors(G, B)); if (n.lengthSq() < 1e-10) continue; n.normalize(); q.set(0, 0, 0).add(a).add(B).add(D).add(G).multiplyScalar(0.25);
        const flip = n.dot(d1.subVectors(q, c)) < 0; if (flip) n.negate();
        e1.subVectors(B, a).add(D).sub(G).multiplyScalar(0.5); e2.subVectors(G, a).add(D).sub(B).multiplyScalar(0.5); const l1 = e1.length(), l2 = e2.length(), sw = l2 > l1, hu = Math.max(l1, l2) / 2, hv = Math.min(l1, l2) / 2, o = P.length / 3;
        [a, B, D, G].forEach((v, m) => { const s1 = m === 1 || m === 2 ? 1 : -1, s2 = m > 1 ? 1 : -1; P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); C.push(...col); T.push(mat); E.push((sw ? s2 : s1) * hu, (sw ? s1 : s2) * hv, hu, hv); });
        flip ? I.push(o, o + 2, o + 1, o, o + 3, o + 2) : I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
    },
    box(x, y, z, w, h, d, col, mat, skip) { const X = w / 2, Y = h / 2, Z = d / 2; b.hexa([V(x - X, y - Y, z - Z), V(x + X, y - Y, z - Z), V(x + X, y - Y, z + Z), V(x - X, y - Y, z + Z), V(x - X, y + Y, z - Z), V(x + X, y + Y, z - Z), V(x + X, y + Y, z + Z), V(x - X, y + Y, z + Z)], col, mat, skip); },
    // Prismatic member from p to r. w is measured along `side`, h along the remaining axis. ends=false drops the hidden end caps.
    beam(p, r, w, h, side = V(1, 0, 0), col, mat, ends = false) {
      const ax = V().subVectors(r, p).normalize(), v = V().crossVectors(ax, side).normalize().multiplyScalar(h / 2), s = V().crossVectors(v, ax).normalize().multiplyScalar(w / 2), k = (o, a, B) => o.clone().addScaledVector(s, a).addScaledVector(v, B);
      b.hexa([k(p, -1, -1), k(p, 1, -1), k(p, 1, 1), k(p, -1, 1), k(r, -1, -1), k(r, 1, -1), k(r, 1, 1), k(r, -1, 1)], col, mat, ends ? 0 : 3);
    },
    // I-section: flanges are perpendicular to h.
    ibeam(p, r, w, h, side = V(1, 0, 0), col, mat, t = 0.08) {
      const ax = V().subVectors(r, p).normalize(), v = V().crossVectors(ax, side).normalize(); for (const s of [-1, 1]) b.beam(p.clone().addScaledVector(v, s * (h - t) / 2), r.clone().addScaledVector(v, s * (h - t) / 2), w, t, side, col, mat); b.beam(p, r, t, h - 2 * t, side, col, mat);
    },
    // Tube through points with smooth normals (cables, pipes, bands).
    tube(pts, rad, seg, col, mat, cap = false) {
      const o = P.length / 3; let u = 0; pts.forEach((p, i) => {
        const t = V().subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(), s = V().crossVectors(t, Math.abs(t.y) > 0.95 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), v = V().crossVectors(s, t), R = Array.isArray(rad) ? rad[i] : rad; if (i) u += p.distanceTo(pts[i - 1]);
        for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, nn = V().addScaledVector(s, Math.cos(a)).addScaledVector(v, Math.sin(a)); P.push(p.x + nn.x * R, p.y + nn.y * R, p.z + nn.z * R); N.push(nn.x, nn.y, nn.z); C.push(...col); T.push(mat); E.push(u, (a - Math.PI) * R, 1e3, 1e3); }
      });
      for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) { const a = o + i * (seg + 1) + j, d = a + seg + 1; I.push(a, d, a + 1, a + 1, d, d + 1); }
      if (cap) for (const e of [0, pts.length - 1]) { const a = o + e * (seg + 1); for (let j = 1; j < seg - 1; j++) e ? I.push(a, a + j + 1, a + j) : I.push(a, a + j, a + j + 1); }
    },
    build() {
      const g = new THREE.BufferGeometry(), at = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s)); at('position', P, 3); at('normal', N, 3); at('color', C, 3); at('aE', E, 4); at('aM', T, 1); g.setIndex(P.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(I), 1) : new THREE.BufferAttribute(new Uint16Array(I), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
    },
  };
  return b;
}
export { V };
