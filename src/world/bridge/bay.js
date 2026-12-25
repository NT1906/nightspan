// One 15 m deck bay (local z 0..15, y relative to the road surface), instanced along the bridge. Two levels of detail with identical silhouettes.
import { builder, V, M } from './geo.js';
const ST = [0.2, 0.225, 0.22], ST2 = [0.17, 0.19, 0.186], CON = [0.33, 0.325, 0.31], RAIL = [0.36, 0.38, 0.38], L = 15, X = 14.6, YT = -1.05, YB = -7.4;
export function bayGeometry(near) {
  const b = builder(), Z = V(0, 0, 1);
  for (const s of [-1, 1]) { // ---- everything a driver can see (first in the index buffer)
    b.box(s * 15.1, -0.05, 7.5, 3.8, 0.42, L, CON, M.CONCRETE, 1 << 2 | 1 << 4);
    for (const y of [0.38, 0.62, 0.87]) b.box(s * 13.36, y, 7.5, 0.1, 0.13, L, RAIL, M.GALV, near ? 1 << 2 | 1 << 4 : 1 | 1 << 2 | 1 << 4); // traffic barrier, inner face at 13.29
    b.box(s * 16.94, 1.42, 7.5, 0.1, 0.07, L, RAIL, M.GALV, 1 << 2 | 1 << 4); if (!near) continue;
    for (let k = 0; k < 4; k++) { const z = 1.875 + k * 3.75; b.box(s * 13.5, 0.55, z, 0.18, 0.78, 0.14, RAIL, M.GALV, 1); b.box(s * 13.52, 0.175, z, 0.34, 0.03, 0.34, RAIL, M.GALV, 1); for (const o of [-0.11, 0.11]) b.box(s * 13.52 + o, 0.21, z + 0.11, 0.04, 0.05, 0.04, ST2, M.GALV, 1); }
    b.box(s * 13.3, 0.745, 1.875, 0.02, 0.07, 0.11, [0.9, 0.42, 0.05], M.REFLECTOR);
    for (let k = 0; k < 6; k++) b.box(s * 16.94, 0.78, k * 2.5, 0.07, 1.24, 0.07, ST, 0, 3);
    b.box(s * 13.95, 0.163, 7.5, 0.4, 0.012, L, [0.16, 0.16, 0.155], M.CONCRETE, 1 << 2 | 1 << 4); b.box(s * 14.95, 0.2, 7.5, 0.1, 0.08, L, RAIL, M.GALV, 1 | 1 << 2 | 1 << 4); // duct covers, hanger-side kerb
  }
  const top = b.tris * 3; // ---- structure only visible from outside or below
  b.box(0, -0.33, 7.5, 26.4, 0.25, L, CON, M.CONCRETE, 1 << 1 | 1 << 2 | 1 << 4); // soffit slab
  for (const z of [0, 7.5]) { const p = V(-X, -1.5, z), r = V(X, -1.5, z); near ? b.ibeam(p, r, 0.5, 1.9, Z, ST2, 0, 0.06) : b.beam(p, r, 0.3, 1.9, Z, ST2); }
  if (near) for (const x of [-10.5, -6.3, -2.1, 2.1, 6.3, 10.5]) b.beam(V(x, -0.75, 0), V(x, -0.75, L), 0.28, 0.6, V(1, 0, 0), ST2);
  b.beam(V(-X, YB, 0), V(X, YB, L), 0.4, 0.4, V(0, 1, 0), ST2); b.beam(V(X, YB, 0), V(-X, YB, L), 0.4, 0.36, V(0, 1, 0), ST2); b.beam(V(-X, YB, 0), V(X, YB, 0), 0.4, 0.4, V(0, 1, 0), ST2);
  for (const s of [-1, 1]) {
    // footway: kerb slab, fascia, brackets, services
    b.box(s * 17.03, -0.12, 7.5, 0.1, 0.62, L, ST, 0, 1 << 2 | 1 << 4);
    // stiffening truss
    b.box(s * X, YT, 7.5, 0.62, 0.78, L, ST, 0, 1 << 2 | 1 << 4); b.box(s * X, YB, 7.5, 0.62, 0.66, L, ST, 0, 1 << 2 | 1 << 4);
    const mem = (p, r, w, h) => (near ? b.ibeam(p, r, w, h, V(1, 0, 0), ST) : b.beam(p, r, w * 0.8, h, V(1, 0, 0), ST));
    for (const z of [0, 7.5]) mem(V(s * X, YB, z), V(s * X, YT, z), 0.46, 0.36); mem(V(s * X, YB, 0), V(s * X, YT, 7.5), 0.46, 0.46); mem(V(s * X, YT, 7.5), V(s * X, YB, L), 0.46, 0.46);
    if (!near) continue;
    for (const z of [0, 7.5]) { b.beam(V(s * X, -2.1, z), V(s * 16.95, -0.42, z), 0.16, 0.34, Z, ST2); b.beam(V(s * X, -0.42, z), V(s * 17, -0.42, z), 0.2, 0.3, Z, ST2); }
    for (const [z, y, w, h] of [[7.5, YT - 0.25, 2.3, 1.35], [0.62, YB + 0.25, 1.24, 1.3], [L - 0.62, YB + 0.25, 1.24, 1.3]]) for (const o of [-1, 1]) b.box(s * X + o * 0.335, y, z, 0.05, h, w, ST2);
    b.tube([V(s * 15.5, -0.62, 0), V(s * 15.5, -0.62, L)], 0.17, 8, [0.22, 0.23, 0.23], M.GALV); b.tube([V(s * 16.05, -0.58, 0), V(s * 16.05, -0.58, L)], 0.1, 6, [0.1, 0.1, 0.1], M.GALV);
  }
  const g = b.build(); g.userData.top = top; return g;
}
