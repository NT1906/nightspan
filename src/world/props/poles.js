// Street lamps (city + bridge), traffic signals driven by the live simulation, street-name blades.
import * as THREE from 'three'; import { Kit } from './kit.js'; import { fading } from './furniture.js'; import { RECT } from './atlas.js';
const LED = 0xffd3a0;
function cityLamp(lod) { // origin at the base, arm towards +x, lens centre at (1.6, 8.5)
  const k = new Kit(), s = lod ? 4 : 9; k.mat(0x565b5a, 0.5, 0.55, 0, 1);
  const arm = [[0, 7.7, 0], [0.12, 8.08, 0], [0.42, 8.4, 0], [0.85, 8.56, 0], [1.2, 8.6, 0]];
  if (lod > 2) { k.cyl(0.13, 0.09, 8.5, 0, 0, 0, 3, true); k.mat(LED, 0.3, 0, 17).poly([[1.25, 8.44, 0], [1.95, 8.44, 0], [1.6, 8.6, 0.25]], [0, 0.6, 0.8]).poly([[1.25, 8.44, 0], [1.95, 8.44, 0], [1.6, 8.6, -0.25]], [0, 0.6, -0.8]).poly([[1.25, 8.6, 0.25], [1.95, 8.6, 0.25], [1.6, 8.44, -0.2]], [0, -1, 0]); return k.build(); }
  if (lod > 1) { k.cyl(0.11, 0.07, 8.2, 0, 0, 0, 3, true).box(1.3, 0.09, 0.07, 0.65, 8.42, 0); k.mat(LED, 0.3, 0, 17).box(0.55, 0.09, 0.3, 1.6, 8.46, 0); return k.build(); }
  k.cyl(0.095, 0.06, 7.75, 0, 0.1, 0, s, true); k.tube(arm, [0.058, 0.05, 0.045, 0.04, 0.036], lod ? 4 : 7);
  if (!lod) { k.lathe([[0.19, 0], [0.19, 0.05], [0.15, 0.08], [0.15, 0.7], [0.125, 0.82], [0.1, 0.9]], 0, 0, 0, 10); k.mat(0x3e4241, 0.6, 0.5, 0, 1).box(0.12, 0.34, 0.03, 0, 0.24, 0.145, 0.006); k.mat(0x8d908e, 0.5, 0.7); for (const a of [0, 1, 2, 3]) k.cyl(0.018, 0.018, 0.07, 0.165 * Math.cos(a * 1.57 + 0.78), 0.05, 0.165 * Math.sin(a * 1.57 + 0.78), 5);
    k.mat(0x565b5a, 0.5, 0.55, 0, 1).cyl(0.075, 0.075, 0.06, 0, 7.82, 0, 9); k.rod([0.02, 7.3, 0], [0.62, 8.46, 0], 0.012, 4); }
  // cobra head: tapered shell, heat fins, drop lens
  const sec = [[1.02, 0.05, 0.05], [1.2, 0.09, 0.07], [1.45, 0.17, 0.09], [1.75, 0.18, 0.085], [1.98, 0.13, 0.06], [2.06, 0.05, 0.025]], n = lod ? 5 : 10; k.mat(0x6b7070, 0.45, 0.4, 0, 1);
  const o = k.p.length / 3; for (const [x, w, h] of sec) for (let j = 0; j <= n; j++) { const a = Math.PI * (j / n); k.vert(x, 8.555 + h * Math.sin(a), w * Math.cos(a), 0, Math.sin(a), Math.cos(a)); }
  for (let a = 0; a < sec.length - 1; a++) for (let j = 0; j < n; j++) { const p = o + a * (n + 1) + j, q = p + n + 1; k.i.push(p, q, p + 1, p + 1, q, q + 1); }
  k.poly([[1.02, 8.555, -0.06], [2.06, 8.555, -0.06], [2.06, 8.555, 0.06], [1.02, 8.555, 0.06]], [0, -1, 0]); k.poly([[1.2, 8.554, -0.16], [2.0, 8.554, -0.16], [2.0, 8.554, 0.16], [1.2, 8.554, 0.16]], [0, -1, 0]);
  k.mat(LED, 0.2, 0, 17).box(0.52, 0.05, 0.24, 1.6, 8.5, 0, lod ? 0 : 0.02); if (!lod) k.mat(0x2a2c2c, 0.6, 0.2).cyl(0.035, 0.03, 0.07, 1.4, 8.64, 0, 7);
  return k.build();
}
function bridgeLamp(lod) { // slender art-deco standard, lens centre (1.6, 10)
  const k = new Kit(); k.mat(0x4d5554, 0.5, 0.45); const top = [[0, 8.3, 0], [0.03, 9.1, 0], [0.22, 9.72, 0], [0.62, 10.06, 0], [1.15, 10.14, 0], [1.6, 10.1, 0]];
  if (lod > 1) { k.cyl(0.14, 0.07, 9.4, 0, 0, 0, 3, true).box(1.5, 0.1, 0.08, 0.8, 9.98, 0); k.mat(0xffd9ac, 0.3, 0, 19).box(0.7, 0.1, 0.34, 1.6, 9.96, 0); return k.build(); }
  const s = lod ? 4 : 8; k.cyl(0.13, 0.07, 8.3, 0, 0, 0, s, true).tube(top, [0.07, 0.066, 0.06, 0.052, 0.045, 0.04], lod ? 4 : 8);
  if (!lod) { k.box(0.42, 0.06, 0.42, 0, 0, 0, 0.01).box(0.3, 0.95, 0.3, 0, 0.06, 0, 0.04).box(0.24, 0.12, 0.24, 0, 1.0, 0, 0.03); for (const y of [2.4, 5.4, 8.2]) k.cyl(0.13 - y * 0.0055, 0.13 - y * 0.0055, 0.05, 0, y, 0, 8); k.tube([[0.03, 8.6, 0], [0.4, 9.05, 0], [0.75, 9.6, 0], [0.8, 10.08, 0]], 0.018, 5); }
  k.mat(0x59605f, 0.45, 0.4).lathe([[0.02, 0.2], [0.09, 0.17], [0.2, 0.08], [0.24, 0.0], [0.23, -0.02]], 1.6, 10.0, 0, lod ? 6 : 14, 1.35, 1); k.mat(0xffd9ac, 0.2, 0, 19).lathe([[0.215, 0.0], [0.17, -0.055], [0.0, -0.085]].reverse(), 1.6, 9.99, 0, lod ? 6 : 14, 1.35, 1);
  return k.build();
}
function sigHead(k, x, y, z, lod) { // three aspects facing -z
  k.mat(0x0b0c0c, 0.6, 0.1).box(0.62, 1.32, 0.02, x, y - 0.66, z + 0.02); if (!lod) { k.mat(0xc8961c, 0.6, 0); for (const s of [-1, 1]) k.box(0.028, 1.32, 0.006, x + s * 0.296, y - 0.66, z + 0.007).box(0.62, 0.028, 0.006, x, y + s * 0.646 - 0.014, z + 0.007); }
  k.mat(0x14150f, 0.45, 0.2).box(0.34, 1.06, 0.2, x, y - 0.53, z - 0.08, lod ? 0 : 0.02);
  [[0xff1408, 10], [0xffa00a, 11], [0x10ff8a, 12]].forEach(([c, code], i) => { const cy = y + 0.35 - i * 0.35, zz = z - 0.186; k.mat(c, 0.35, 0, code); const n = lod ? 6 : 14, P = []; for (let a = 0; a < n; a++) P.push([x + 0.145 * Math.cos((a / n) * 6.2832), cy + 0.145 * Math.sin((a / n) * 6.2832), zz]); k.poly(P, [0, 0, -1]);
    if (!lod) { k.mat(0x0e0f0d, 0.6, 0.1); const m = 10, o = k.p.length / 3; for (let a = 0; a <= m; a++) { const t = -0.35 + (a / m) * 3.84, cx = Math.cos(t), sy = Math.sin(t); for (const [r, zc] of [[0.155, 0], [0.155, -0.24 + 0.06 * (1 - sy)]]) k.vert(x + r * cx, cy + r * sy, zz + zc, -cx, -sy, 0); } for (let a = 0; a < m; a++) { const p = o + a * 2; k.i.push(p, p + 1, p + 2, p + 2, p + 1, p + 3, p, p + 2, p + 1, p + 2, p + 3, p + 1); } } });
}
function mast(L, lanes, lod) { // pole at origin, arm +x, faces -z
  const k = new Kit(), s = lod ? 5 : 10, tipY = 6.55; k.mat(0x4f5453, 0.5, 0.5, 0, 1); k.cyl(0.15, 0.1, 6.4, 0, 0, 0, s, true);
  const arm = [], rad = []; for (let i = 0; i <= 6; i++) { const u = i / 6; arm.push([L * u, 6.0 + (tipY - 6.0) * (1 - (1 - u) ** 2.2), 0]); rad.push(0.085 - 0.045 * u); } k.tube(arm, rad, lod ? 4 : 8);
  if (!lod) { k.lathe([[0.27, 0], [0.27, 0.05], [0.2, 0.09], [0.19, 0.55], [0.155, 0.66]], 0, 0, 0, 12).box(0.3, 0.34, 0.3, 0, 5.84, 0, 0.03).ball(0.1, 0, 6.4, 0, 8, 5, 1, 0.5, 1); k.mat(0x6f7371, 0.5, 0.5).box(0.38, 0.62, 0.3, -0.02, 0.95, 0.27, 0.02); }
  const armY = (x) => 6.0 + (tipY - 6.0) * (1 - (1 - x / L) ** 2.2);
  for (const x of lanes) { sigHead(k, x, armY(x) - 0.02, -0.12, lod); if (!lod) k.mat(0x4f5453, 0.5, 0.5).box(0.07, 0.3, 0.12, x, armY(x) - 0.15, -0.02); }
  sigHead(k, 0.36, 3.3, -0.1, lod); k.mat(0x4f5453, 0.5, 0.5).box(0.3, 0.05, 0.05, 0.16, 3.65, 0).box(0.3, 0.05, 0.05, 0.16, 2.95, 0);
  return k.build();
}
// Walk / don't walk box at 2.5 m facing -z, push button below. how: 0 = on the mast at the origin, 1 = on the mast of the crossing street, 28 cm behind, 2 = no mast on this corner: a slim post of its own.
function ped(lod, how) {
  const k = new Kit(), px = how === 1 ? 0.2 : 0, pz = how === 1 ? -0.2 : 0, pr = how === 2 ? 0.052 : 0.136, n = lod ? 5 : 10; k.mat(0x14150f, 0.5, 0.2).box(0.42, 0.44, 0.18, -0.36, 2.3, -0.04, lod ? 0 : 0.02);
  if (how === 2) { k.mat(0x4f5453, 0.5, 0.5).cyl(0.055, 0.05, 2.95, 0, 0, 0, lod ? 5 : 9); if (!lod) k.lathe([[0.13, 0], [0.13, 0.03], [0.08, 0.06], [0.075, 0.3], [0.056, 0.36]], 0, 0, 0, 10).ball(0.055, 0, 2.95, 0, 8, 4, 1, 0.6, 1); }
  k.mat(0x4f5453, 0.5, 0.5); for (const y of [2.38, 2.66]) { k.rod([-0.2, y, -0.03], [px, y, pz], 0.024, lod ? 3 : 6); if (!lod) k.cyl(pr + 0.012, pr + 0.012, 0.05, px, y - 0.025, pz, n); }
  if (!lod) { k.mat(0x0c0d0c, 0.6, 0.1).box(0.44, 0.02, 0.12, -0.36, 2.735, -0.17).box(0.015, 0.4, 0.1, -0.57, 2.33, -0.17).box(0.015, 0.4, 0.1, -0.15, 2.33, -0.17); k.mat(0x3a3d3c, 0.5, 0.4).box(0.3, 0.32, 0.012, -0.36, 2.36, 0.054, 0.004); }
  const S = RECT.sign, W = 1 / 16; for (const [i, code] of [[4, 13], [5, 14]]) { k.mat(0xffffff, 0.4, 0, code); k.panel(0.34, 0.34, -0.36, 2.52, -0.134 - (i === 4 ? 0.001 : 0), Math.PI, [S[0] + i * W, S[1], S[2] + i * W, S[3]]); }
  if (!lod) k.mat(0xd8a21a, 0.5, 0.1).box(0.1, 0.16, 0.07, px, 1.05, pz - pr - 0.02, 0.015).mat(0x8d9190, 0.35, 0.8).ball(0.022, px, 1.13, pz - pr - 0.056, 7, 5, 1, 1, 0.5); return k.build();
}
export function registerPoles(F, mat, matSig, soft) {
  const T = (n, f, ds, o = {}) => F.type(n, ds.map((d, i) => ({ geo: f(i), mat: o.mat || mat, max: d, cast: i < (o.cast ?? 1), reflect: o.reflect !== false && i < 9 })), { feature: o.f || 'lamps', high: o.high || 9, radius: 2 });
  T('lampCity', cityLamp, [55, 170, 420, 1500]); T('lampBridge', bridgeLamp, [55, 200, 2600]);
  T('mastA', (l) => mast(7.4, [3.4, 6.8], l), [60, 380], { mat: matSig, f: 'signals' }); T('mastB', (l) => mast(11.6, [4.2, 7.6, 11], l), [60, 420], { mat: matSig, f: 'signals' }); for (const h of [0, 1, 2]) F.type(h ? `ped${h}` : 'ped', [{ geo: ped(0, h), mat: matSig, max: 45 }, { geo: ped(1, h), mat: soft, max: 165 }], { feature: 'signals', high: 9, radius: 2, fade: true });
  F.type('blade', fading((() => { const k = new Kit(); k.mat(0xffffff, 0.45, 0.1, 0.4).panel(1.9, 0.24, 0, 0, -0.015, Math.PI, RECT.name).panel(1.9, 0.24, 0, 0, 0.015, 0, RECT.name); k.mat(0x777777, 0.5, 0.6).box(0.04, 0.12, 0.03, -0.7, 0.1, 0).box(0.04, 0.12, 0.03, 0.7, 0.1, 0); return k.build(); })(), mat, soft, 170), { feature: 'signals', high: 7, radius: 2, fade: true });
}
