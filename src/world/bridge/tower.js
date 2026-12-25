// Everything that is not a repeated bay: towers, piers, anchorages, main cables, saddles, bands, gantries. Returns bulbs / fences / wires for the special materials.
import { builder, V, M } from './geo.js'; import { BRIDGE as B, deckY } from '../../../shared/layout.js';
const ST = [0.25, 0.3, 0.295], ST2 = [0.18, 0.222, 0.218], CON = [0.185, 0.179, 0.168], CAB = [0.24, 0.26, 0.26], TOP = B.towerTop - 4;
// The legs lean in: clear of footway and carriageway at the deck, under the cable plane at the top.
export const leg = (y) => { const t = (y - 9) / (TOP - 9); return { c: 20.9 + (B.cableX - 20.9) * t, w: 2.85 - 0.75 * t, d: 4.3 - 1.2 * t }; };
export function staticGeometry(cableY) {
  const b = builder(), bulbs = [], fences = [], wires = [], X1 = V(1, 0, 0), Z1 = V(0, 0, 1);
  const fence = (a, c, h, type = 0) => fences.push([a, c, h, type]), bulb = (p, r, col, always = 0, blink = 0) => bulbs.push([p, r, col, always, blink]), RED = [16, 0.55, 0.25];
  const loft = (s, z0, y0, y1, gw, gd, col = ST, ox = 0, oz = 0, fw = 1, fd = 1) => { const q = (y) => { const l = leg(y), W = l.w * fw + gw, D = l.d * fd + gd, x = s * l.c + ox * (l.w * (1 - 0) + 0), z = z0 + oz * l.d; return [V(x - W, y, z - D), V(x + W, y, z - D), V(x + W, y, z + D), V(x - W, y, z + D)]; }; b.hexa([...q(y0), ...q(y1)], col, M.STEEL); };
  for (const z0 of B.towersZ) {
    const yd = deckY(z0), struts = [[37.5, 5], [89, 4.4], [141, 4.4], [187.6, 5.2]];
    for (const s of [-1, 1]) {
      for (let y = 9; y < TOP - 0.1; ) { const y1 = Math.min(TOP, y + 12.2); loft(s, z0, y, y1, 0, 0); y = y1; }
      // vertical ribs (fluting) on all four faces and collars at the splices
      for (let y = 9; y < TOP - 0.1; ) { const y1 = Math.min(TOP, y + 30.5); for (const o of [-0.86, -0.3, 0.3, 0.86]) loft(s, z0, y, y1, -leg(y).w * 0.9, 0.16, ST, o * 0.93, 0); for (const o of [-0.9, 0, 0.9]) loft(s, z0, y, y1, 0.16, -leg(y).d * 0.93, ST, 0, o * 0.95); y = y1; }
      for (let y = 21.2 + 12.2; y < TOP - 4; y += 24.4) loft(s, z0, y - 0.35, y + 0.35, 0.24, 0.24, ST2);
      loft(s, z0, 9, 10.2, 0.9, 0.9, ST2); loft(s, z0, 10.2, 11.4, 0.45, 0.45, ST2);
      // top: platform, saddle housing the cable runs through, mast, beacon
      b.box(s * B.cableX, TOP + 0.2, z0, 6, 0.5, 8.6, ST2); const h = [[-3.6, 1.9], [-1.6, 5.6], [1.6, 5.6], [3.6, 1.9]]; for (let i = 0; i < 3; i++) { const [za, ha] = h[i], [zb, hb] = h[i + 1], q = (y) => [V(s * B.cableX - 1.1, y, z0 + za), V(s * B.cableX + 1.1, y, z0 + za), V(s * B.cableX + 1.1, y, z0 + zb), V(s * B.cableX - 1.1, y, z0 + zb)], lo = q(TOP + 0.4), hi = q(TOP + 0.4); hi[0].y += ha; hi[1].y += ha; hi[2].y += hb; hi[3].y += hb; b.hexa([...lo, ...hi], ST); }
      for (const o of [-1.4, 1.4]) b.box(s * B.cableX + o, TOP + 1.6, z0, 0.16, 2.4, 5, ST2);
      b.tube([V(s * B.cableX, TOP + 5.9, z0), V(s * B.cableX, TOP + 9.5, z0)], [0.09, 0.05], 6, ST2, M.GALV); b.tube([V(s * B.cableX, TOP + 6, z0), V(s * B.cableX, TOP + 6.5, z0)], 0.28, 8, ST2, M.GALV, true); bulb(V(s * B.cableX, TOP + 6.9, z0), 0.42, RED, 1, 1);
      for (const [dx, dz] of [[-2.9, 0], [2.9, 0]]) fence(V(s * B.cableX + dx, TOP + 0.45, z0 - 4.2), V(s * B.cableX + dx, TOP + 0.45, z0 + 4.2), 1.1, 2); for (const dz of [-4.2, 4.2]) fence(V(s * B.cableX - 2.9, TOP + 0.45, z0 + dz), V(s * B.cableX + 2.9, TOP + 0.45, z0 + dz), 1.1, 2);
      { const l = leg(112); for (const dz of [-1, 1]) bulb(V(s * (l.c + l.w + 0.35), 112, z0 + dz * l.d), 0.2, [9, 0.35, 0.18], 1); }
      // caged access ladder on the outer face, with rest platforms
      for (let y = 11.5; y < TOP - 1; y += 15.1) { const y1 = Math.min(TOP, y + 15.1), a = leg(y), c = leg(y1); fences.push([V(s * (a.c + a.w + 0.42), y, z0 + 2.2), V(s * (c.c + c.w + 0.42), y1, z0 + 2.2), 0.46, 1]); b.box(s * (a.c + a.w + 0.5), y, z0 + 2.2, 1, 0.08, 1.6, ST2, M.GALV); }
      // door to the leg from the footway, with a lamp, and the flood fittings
      { const l = leg(yd + 1.2), x = s * (l.c - l.w - 0.17); b.box(x, yd + 1.25, z0, 0.12, 2.3, 1.15, [0.1, 0.13, 0.13]); b.box(x - s * 0.04, yd + 2.75, z0, 0.3, 0.1, 0.5, ST2, M.GALV); b.box(x - s * 0.04, yd + 2.69, z0, 0.2, 0.03, 0.36, [1, 0.8, 0.5], M.LENS); }
      for (const dz of [-1, 1]) for (const ox of [-1.4, 1.4]) { const l = leg(yd), zf = z0 + dz * (l.d + 1.7); b.box(s * l.c + ox, yd - 0.25, zf, 0.7, 0.35, 0.5, [0.05, 0.05, 0.05], M.GALV); b.box(s * l.c + ox, yd - 0.06, zf, 0.52, 0.03, 0.36, [1, 0.8, 0.5], M.LENS); }
      b.box(s * leg(yd).c, yd - 0.55, z0, 6.6, 0.25, 13, ST2); fence(V(s * (leg(yd).c + 3.3), yd - 0.42, z0 - 6.5), V(s * (leg(yd).c + 3.3), yd - 0.42, z0 + 6.5), 1.15, 2); // service balcony round the leg
      for (const dz of [-6.5, 6.5]) fence(V(s * (leg(yd).c - 2.6), yd - 0.42, z0 + dz), V(s * (leg(yd).c + 3.3), yd - 0.42, z0 + dz), 1.15, 2);
    }
    // portal struts: box girders with flanges, web stiffeners and haunched corners
    struts.forEach(([y, h], i) => {
      const l = leg(y), xi = l.c - l.w + 0.2, dz = i === 0 ? 5 : 4; b.box(0, y, z0, xi * 2, h, dz, ST, 0, 1 << 3 | 1 << 5); for (const o of [-1, 1]) b.box(0, y + (o * h) / 2, z0, xi * 2, 0.3, dz + 0.9, ST2, 0, 1 << 3 | 1 << 5);
      for (let x = -Math.floor(xi / 2.7) * 2.7; x <= xi; x += 2.7) for (const o of [-1, 1]) b.box(x, y, z0 + o * (dz / 2 + 0.14), 0.16, h - 0.3, 0.3, ST2);
      for (const s of [-1, 1]) for (const v of i === 0 ? [-1, 1] : i === 3 ? [-1] : [-1, 1]) { const x0 = s * xi, yb = y + (v * h) / 2, k = i === 0 && v < 0 ? 2.6 : 4.2, q = (zz) => [V(x0, yb, zz), V(x0 - s * k, yb, zz), V(x0 - s * 0.05, yb + v * k, zz), V(x0 + s * 0.15, yb + v * k, zz)], a = q(z0 - 0.9), c = q(z0 + 0.9); b.hexa([...a, ...c], ST2); }
      for (const o of [-1, 1]) fence(V(-xi, y + h / 2 + 0.15, z0 + o * (dz / 2 + 0.3)), V(xi, y + h / 2 + 0.15, z0 + o * (dz / 2 + 0.3)), 1.1, 2);
      if (i < 3) for (const s of [-1, 1]) b.box(s * (xi - 2), y + h / 2 + 0.35, z0, 0.8, 0.4, 0.6, [0.05, 0.05, 0.05], M.GALV);
    });
    // St Andrew's cross bracing between the struts
    for (let i = 0; i < 3; i++) {
      const ya = struts[i][0] + struts[i][1] / 2, yb = struts[i + 1][0] - struts[i + 1][1] / 2, xa = leg(ya).c - leg(ya).w, xb = leg(yb).c - leg(yb).w;
      for (const s of [-1, 1]) { const p = V(-s * (xa - 0.6), ya + 0.6, z0 + s * 0.02), r = V(s * (xb - 0.6), yb - 0.6, z0 + s * 0.02); b.beam(p, r, 1.5, 1.35, Z1, ST); for (const o of [-1, 1]) { const f = V().subVectors(r, p).normalize(), v = V().crossVectors(f, Z1).multiplyScalar(o * 0.74); b.beam(p.clone().add(v), r.clone().add(v), 2.1, 0.13, Z1, ST2); } }
      const u = xa / (xa + xb), yc = ya + (yb - ya) * u; for (const o of [-1, 1]) b.hexa([[-2.3, 0], [0, -2.6], [2.3, 0], [0, 2.6]].map(([x, y]) => V(x, yc + y, z0 + o * 0.86)).concat([[-2.3, 0], [0, -2.6], [2.3, 0], [0, 2.6]].map(([x, y]) => V(x, yc + y, z0 + o * 0.98))), ST2);
      for (const s of [-1, 1]) for (const [y, x, v] of [[ya, xa, 1], [yb, xb, -1]]) for (const o of [-1, 1]) { const q = (z) => [V(s * x, y, z), V(s * (x - 4.4), y, z), V(s * (x - 2.2), y + v * 3.8, z), V(s * x, y + v * 5.2, z)]; b.hexa([...q(z0 + o * 0.86), ...q(z0 + o * 0.98)], ST2); }
    }
    b.box(0, 11.2, z0, 36, 1.8, 3.4, ST, 0); // bearing beam under the truss
    // pier: stadium-shaped caisson with stepped cap, pedestals, fender piles and walings at the waterline
    const ring = (hx, hz, r, y) => { const o = []; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 5; k++) { const a = ((a0 + k / 5) * Math.PI) / 2; o.push(V(sx * (hx - r) + Math.cos(a) * r, y, z0 + sz * (hz - r) + Math.sin(a) * r)); } return o; };
    const lay = (hx, hz, r, y0, y1, k = 1, col = CON, mat = M.CONCRETE, g = 0) => { const a = ring(hx, hz, r, y0), c = ring(hx - g, hz - g, r, y1), m0 = V(0, y0, z0), m1 = V(0, y1, z0); for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; b.hexa([m0, a[i], a[j], m0, m1, c[i], c[j], m1], col, mat, 1); } };
    lay(30, 15, 12, -9, 4.2); lay(30.5, 15.5, 12.4, 4.2, 5.1); lay(28.4, 13.4, 10.8, 5.1, 6.6, 1, CON, M.CONCRETE, 0.8);
    for (const s of [-1, 1]) { const x = s * leg(9).c, q = (y, e) => [V(x - 5.4 + e, y, z0 - 7 + e), V(x + 5.4 - e, y, z0 - 7 + e), V(x + 5.4 - e, y, z0 + 7 - e), V(x - 5.4 + e, y, z0 + 7 - e)]; b.hexa([...q(6.4, 0), ...q(9.05, 0.9)], CON, M.CONCRETE); }
    const fr = ring(31.1, 16.1, 12.9, 0); for (let i = 0; i < fr.length; i++) { const p = fr[i], r = fr[(i + 1) % fr.length], n = Math.max(1, Math.round(p.distanceTo(r) / 1.5)), side = V().subVectors(r, p).normalize(); for (const y of [0.6, 2.7]) b.beam(p.clone().setY(y), r.clone().setY(y), 0.42, 0.34, V(0, 1, 0), [0.1, 0.08, 0.06], M.TIMBER); for (let k = 0; k < n; k++) { const t = p.clone().lerp(r, k / n); t.addScaledVector(V(side.z, 0, -side.x), 0.3); b.beam(t.clone().setY(-3), t.clone().setY(3.5 + ((i * 7 + k * 3) % 5) * 0.09), 0.36, 0.4, side, [0.13, 0.1, 0.075], M.TIMBER, true); } }
    const cr = ring(29.6, 14.6, 11.6, 5.1); cr.forEach((p, i) => fence(p, cr[(i + 1) % cr.length], 1.1, 2));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bulb(V(sx * 27.4, 6.6, z0 + sz * 12.4), 0.16, [9, 5.4, 1.4]); bulb(V(sx * 12, 4.7, z0 + sz * 15.7), 0.1, sx < 0 ? [6, 0.3, 0.2] : [0.3, 5, 1.2], 1); }
    fences.push([V(0, -1, z0 + 15.72), V(0, 5.3, z0 + 15.72), 0.5, 1, true], [V(0, -1, z0 - 15.72), V(0, 5.3, z0 - 15.72), 0.5, 1, true]);
  }
  // main cables, hand ropes, bands, hangers
  for (const s of [-1, 1]) {
    const x = s * B.cableX, P = (z, o = 0) => V(x, cableY(z) + o, z), pts = []; for (let z = -900; z <= 900; z += 7.5) pts.push(P(z)); b.tube(pts, 0.45, 10, CAB, M.CABLE);
    for (let i = 0; i < pts.length - 1; i++) { const z = pts[i].z, z1 = pts[i + 1].z, tw = Math.abs(Math.abs(z + 3.75) - 450) < 4 || Math.abs(z + 3.75) > 880; if (!tw) for (const o of [-0.42, 0.42]) wires.push([V(x + o, pts[i].y + 1.5, z), V(x + o, pts[i + 1].y + 1.5, z1), 0.014]); if (Math.abs(z) < 880 && Math.abs(Math.abs(z) - 450) > 4) bulb(V(x, pts[i].y + 0.62, z), 0.1, [30, 21, 11.5]); }
    for (let z = -870; z <= 870; z += B.hangerSpacing) {
      if (Math.abs(Math.abs(z) - 450) < 1) continue; const y0 = deckY(z), y1 = cableY(z), t = V().subVectors(P(z + 0.5), P(z - 0.5)).normalize(); if (y1 < y0 + 2.4) continue;
      const c = P(z); b.tube([c.clone().addScaledVector(t, -0.55), c.clone().addScaledVector(t, 0.55)], 0.54, 10, [0.24, 0.26, 0.26], M.STEEL, true); for (const o of [-1, 1]) b.beam(V(x + o * 0.53, y1, z).addScaledVector(t, -0.5), V(x + o * 0.53, y1, z).addScaledVector(t, 0.5), 0.16, 0.2, X1, [0.2, 0.215, 0.21], 0, true);
      for (const o of [-0.42, 0.42]) wires.push([V(x + o, y1 + 0.4, z), V(x + o, y1 + 1.52, z), 0.022]);
      for (const o of [-0.24, 0.24]) { wires.push([V(x, y0 + 1.15, z + o), V(x, y1 - 0.45, z + o), 0.036]); b.tube([V(x, y0 + 0.14, z + o), V(x, y0 + 0.66, z + o), V(x, y0 + 1.25, z + o)], [0.07, 0.115, 0.055], 6, [0.3, 0.32, 0.32], M.GALV); }
      b.box(x, y0 + 0.2, z, 0.5, 0.09, 1, ST2, M.GALV); if (y1 - y0 > 14) b.box(x, y0 + 7, z, 0.09, 0.1, 0.56, ST2, M.GALV);
    }
    // anchorages: battered concrete blocks with a passage for the footway; the cable dives in through the sloping face
    for (const e of [-1, 1]) {
      const pr = (xa, xb, prof) => { const f = (X) => prof.map(([z, y]) => V(s * X, y, e * z)); for (let i = 0; i < prof.length / 2 - 1; i++) { const n = prof.length, k = [i, i + 1, n - 2 - i, n - 1 - i], a = f(xa), c = f(xb); b.hexa([...k.map((j) => a[j]), ...k.map((j) => c[j])], CON, M.CONCRETE); } };
      const side = [[878, -6], [899.7, -6], [899.7, 11.2], [882, 15.2]], lint = [[880.55, 7.4], [899.7, 7.4], [899.7, 11.2], [882, 15.2]]; pr(13.95, 15.3, side); pr(16.95, 21.5, side); pr(15.3, 16.95, lint);
      b.box(s * 17.7, 13.45, e * 890.7, 8, 0.01, 0.01, CON, M.CONCRETE); { const q = (y) => [V(s * 13.75, y + 15.3, e * 881.6), V(s * 21.7, y + 15.3, e * 881.6), V(s * 21.7, y + 11.3, e * 899.75), V(s * 13.75, y + 11.3, e * 899.75)]; b.hexa([...q(-0.1), ...q(0.35)], [0.215, 0.209, 0.196], M.CONCRETE); }
      b.box(s * 16.12, 7.2, e * 889, 0.5, 0.12, 14, [0.06, 0.06, 0.06], M.GALV); for (const z of [882, 889, 896.5]) b.box(s * 16.12, 7.12, e * z, 0.3, 0.06, 1.4, [1, 0.8, 0.5], M.LENS); b.box(s * 16.1, 7.95, e * 880.5, 0.36, 0.22, 0.3, ST2, M.GALV); bulb(V(s * 16.1, 7.9, e * 880.25), 0.1, [18, 12, 6]);
      { const z = 880.2, c = P(e * z); b.tube([P(e * (z - 1.6)), P(e * (z + 1.4))], [0.6, 0.63], 14, ST2, M.STEEL); b.tube([P(e * (z + 0.5)), P(e * (z + 0.95)), P(e * (z + 1.4)), P(e * (z + 2.6))], [0.62, 0.64, 0.64, 0.6], 14, [0.1, 0.11, 0.11], M.GALV); }
    }
  }
  for (const e of [-1, 1]) { b.box(0, 0.6, e * 898.6, 48, 6, 2.6, CON, M.CONCRETE, 2); for (const zz of [838, 778]) for (const s of [-1, 0, 1]) b.box(s * 11, deckY(zz) / 2 - 4.6, e * zz, 2.2, deckY(zz) + 5, 3.4, CON, M.CONCRETE); }
  // service lights along the outside of the truss, following its reduced depth near the shores
  for (let z = -802.5; z <= 802.5; z += 45) for (const s of [-1, 1]) { const y = deckY(z), k = Math.min(1, Math.max(0.2, (y - 2.1) / 8)); bulb(V(s * 15.15, y - 0.7 - 5.9 * k, z), 0.2, [20, 17, 12.5]); }
  // travelling maintenance gantries slung under the truss
  for (const z of [-592, 292]) { const y = deckY(z) - 9.4, Y = [0.55, 0.42, 0.06]; for (const dz of [-1.8, 1.8]) { b.box(0, y, z + dz, 36, 0.35, 0.25, Y); b.box(0, y + 1.3, z + dz, 36, 0.12, 0.12, Y); for (let x = -18; x < 18; x += 3) { b.beam(V(x, y, z + dz), V(x + 1.5, y + 1.3, z + dz), 0.1, 0.1, Z1, Y); b.beam(V(x + 1.5, y + 1.3, z + dz), V(x + 3, y, z + dz), 0.1, 0.1, Z1, Y); } } b.box(0, y - 0.1, z, 36, 0.08, 3.6, [0.2, 0.2, 0.2], M.GALV); for (const s of [-1, 1]) { for (const dz of [-1.8, 1.8]) b.box(s * 17.9, y + 4.4, z + dz, 0.22, 8.9, 0.22, Y); b.box(s * 16.5, y + 8.8, z, 3, 0.25, 3.8, Y); bulb(V(s * 17.9, y + 1.8, z), 0.13, [14, 7, 1.2]); } }
  return { geometry: b.build(), bulbs, fences, wires };
}
