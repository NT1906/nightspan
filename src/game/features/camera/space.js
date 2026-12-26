// Where a camera may be: outside buildings and bridge towers, above the ground and the water. Pure, so node can test it.
import { buildings, BRIDGE, DOWNTOWN, HEADLAND, deckY, groundY } from '../../../../shared/layout.js';
const boxes = buildings.map((b) => ({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0: -9, y1: b.y0 + b.h }));
for (const z of BRIDGE.towersZ) { for (const s of [-1, 1]) boxes.push({ x0: s > 0 ? 17.4 : -24, x1: s > 0 ? 24 : -17.4, z0: z - 5, z1: z + 5, y0: -9, y1: 197 }); boxes.push({ x0: -18, x1: 18, z0: z - 3.4, z1: z + 3.4, y0: 34.6, y1: 40.4 }); }
const EDGE = 17.6; // half width of the deck with its footways and truss
export function createSpace(reach = 70) {
  let near = [], cx = 1e9, cz = 1e9;
  // Boxes within reach of (x, z), looked up again only after moving a while.
  function around(x, z) { if (Math.abs(x - cx) < 15 && Math.abs(z - cz) < 15) return near; cx = x; cz = z; const r = reach + 15; near = boxes.filter((b) => b.x0 < x + r && b.x1 > x - r && b.z0 < z + r && b.z1 > z - r); return near; }
  // How far along a -> b a ball of radius r gets, 0..1.
  function clip(a, b, r) {
    let best = 1; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    for (const o of around(a.x, a.z)) {
      let t0 = 0, t1 = 1; for (let k = 0; k < 3; k++) { const p = k === 0 ? a.x : k === 1 ? a.y : a.z, d = k === 0 ? dx : k === 1 ? dy : dz, lo = (k === 0 ? o.x0 : k === 1 ? o.y0 : o.z0) - r, hi = (k === 0 ? o.x1 : k === 1 ? o.y1 : o.z1) + r; if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) { t0 = 2; break; } continue; } let q = (lo - p) / d, w = (hi - p) / d; if (q > w) { const v = q; q = w; w = v; } if (q > t0) t0 = q; if (w < t1) t1 = w; if (t0 >= t1) { t0 = 2; break; } }
      if (t0 < best) best = t0;
    }
    return best;
  }
  const inside = (p, r) => { for (const o of around(p.x, p.z)) if (p.x > o.x0 - r && p.x < o.x1 + r && p.z > o.z0 - r && p.z < o.z1 + r && p.y > o.y0 - r && p.y < o.y1 + r) return o; return null; };
  const land = (x, z) => { const L = z < 0 ? DOWNTOWN.land : HEADLAND.land; return Math.abs(z) >= 900 && x > L.x0 && x < L.x1 && z > L.z0 && z < L.z1; };
  // Lowest height for a camera at (x, z). Beside the bridge it may go down to the water, and under the deck if it is there already.
  function floor(x, z, y) { if (Math.abs(z) < 900) { const d = deckY(z); return Math.abs(x) < EDGE && y > d - 3 ? d + 0.35 : 1.2; } return land(x, z) ? groundY(x, z) + 0.35 : 1.2; }
  // Moves p out of anything solid, through the nearest side. false: no free place found.
  function push(p, r) {
    for (let i = 0; i < 4; i++) { const o = inside(p, r); if (!o) break; const e = [p.x - (o.x0 - r), o.x1 + r - p.x, p.z - (o.z0 - r), o.z1 + r - p.z, o.y1 + r - p.y], k = e.indexOf(Math.min(...e)), m = e[k] + 1e-3; if (k === 0) p.x -= m; else if (k === 1) p.x += m; else if (k === 2) p.z -= m; else if (k === 3) p.z += m; else p.y += m; }
    if (Math.abs(p.z) < 900 && Math.abs(p.x) < EDGE) { const d = deckY(p.z); if (p.y < d - 2 && p.y > d - 6) p.y = d - 6; } // the truss under the deck
    p.y = Math.max(p.y, floor(p.x, p.z, p.y)); return !inside(p, r - 0.01);
  }
  return { clip, inside, push, floor };
}
// Follows a point that moves at a steady speed with the same lag at any frame rate: e = offset from the target, d = how far the target moved, k = stiffness.
export const lag = (e, d, k, dt) => { const E = Math.exp(-k * dt); return e * E - (d * (1 - E)) / Math.max(1e-6, k * dt); };
