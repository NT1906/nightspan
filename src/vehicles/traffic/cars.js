// Passenger cars and the van: spec tables plus one assembler. Lengths, widths and heights come from CAR_TYPES.
import { SPLAY, Geo, Shell, MAT as M, curve, lerp, sstep, wheel } from './builder.js'; import * as THREE from 'three';
const { abs, min, max } = Math;
const SPECS = {
  sedan: {
    R: 0.33, wz: [-1.47, 1.36], nf: 2.5, nr: 2.9, taper: 0.05, style: [10, 0],
    top: [[-2.35, 0.7], [-2.2, 0.765], [-1.9, 0.825], [-1.47, 0.88], [-0.95, 0.93], [-0.4, 0.95], [0.5, 0.965], [1.3, 0.985], [1.9, 1.01], [2.2, 1.02], [2.35, 0.99]],
    bottom: [[-2.35, 0.19], [-1.8, 0.17], [-1, 0.19], [1, 0.2], [1.8, 0.24], [2.35, 0.3]],
    zf: [[0.15, 0.13], [0.26, 0.04], [0.42, 0], [0.55, 0.012], [0.64, 0.045], [0.74, 0.12]], zr: [[0.2, 0.16], [0.32, 0.06], [0.48, 0], [0.62, 0.02], [0.8, 0.07], [0.93, 0.055], [1.02, 0.03]],
    w: [[0.15, 0.9], [0.22, 0.945], [0.32, 0.968], [0.46, 0.962], [0.6, 0.976], [0.74, 1], [0.79, 0.996], [0.9, 0.968], [1.05, 0.93]],
    gh: { yb: 0.86, yr: 1.4, crown: 0.05, r: 0.09, bow: 0.24, bowR: 0.22, zf: [[0.86, -1.06], [0.95, -0.9], [1.15, -0.55], [1.3, -0.26], [1.4, -0.02]], zr: [[0.86, 2.02], [1.0, 1.8], [1.2, 1.44], [1.33, 1.16], [1.4, 0.95]], w: [[0.86, 0.862], [0.95, 0.846], [1.1, 0.8], [1.25, 0.735], [1.4, 0.65]] },
    bp: 0.3, cp: 0.13, head: { y0: [0.6, 0.63], y1: [0.665, 0.765], x: 0.4, wrap: -1.86 }, tail: { y0: [0.79, 0.77], y1: [0.9, 0.91], x: 0.3, wrap: 1.98, bar: true }, grille: [0.33, 0.44, 0.6], plateR: 0.6, chrome: true,
  },
  hatch: {
    R: 0.32, wz: [-1.25, 1.34], nf: 2.5, nr: 3, taper: 0.045, style: [5, 1],
    top: [[-2.05, 0.75], [-1.92, 0.81], [-1.6, 0.88], [-1.2, 0.935], [-0.8, 0.975], [0, 1.0], [1.2, 1.045], [1.8, 1.06], [2.05, 1.04]],
    bottom: [[-2.05, 0.2], [-1.5, 0.18], [1, 0.2], [2.05, 0.29]],
    zf: [[0.15, 0.12], [0.26, 0.04], [0.44, 0], [0.58, 0.015], [0.68, 0.05], [0.78, 0.12]], zr: [[0.2, 0.13], [0.32, 0.04], [0.48, 0], [0.62, 0.03], [0.8, 0.07], [1.06, 0.1]],
    w: [[0.15, 0.9], [0.22, 0.945], [0.34, 0.97], [0.48, 0.962], [0.64, 0.98], [0.8, 1], [0.86, 0.995], [0.98, 0.962], [1.1, 0.94]],
    gh: { yb: 0.9, yr: 1.445, crown: 0.055, r: 0.09, bow: 0.24, bowR: 0.2, zf: [[0.9, -1.1], [1.0, -0.94], [1.2, -0.53], [1.35, -0.2], [1.445, 0.06]], zr: [[0.9, 1.96], [1.05, 1.9], [1.25, 1.77], [1.38, 1.68], [1.445, 1.72]], w: [[0.9, 0.848], [1.0, 0.832], [1.15, 0.79], [1.3, 0.73], [1.445, 0.655]] },
    bp: 0.24, cp: 0.2, head: { y0: [0.63, 0.67], y1: [0.72, 0.85], x: 0.42, wrap: -1.56 }, tail: { y0: [0.8, 0.8], y1: [0.98, 1.0], x: 0.5, wrap: 1.8 }, grille: [0.36, 0.5, 0.62], plateR: 0.68, spoiler: true,
  },
  suv: {
    R: 0.35, wz: [-1.48, 1.42], nf: 2.8, nr: 3.2, taper: 0.04, style: [5, 2], clad: true, rails: true,
    top: [[-2.4, 0.9], [-2.25, 0.97], [-1.9, 1.03], [-1.45, 1.065], [-1, 1.095], [-0.4, 1.12], [1.2, 1.155], [2.1, 1.17], [2.4, 1.14]],
    bottom: [[-2.4, 0.27], [-1.8, 0.24], [-1, 0.25], [1, 0.26], [2.4, 0.36]],
    zf: [[0.2, 0.14], [0.32, 0.04], [0.5, 0], [0.7, 0.012], [0.84, 0.04], [0.94, 0.11]], zr: [[0.25, 0.14], [0.4, 0.03], [0.55, 0], [0.72, 0.03], [0.95, 0.06], [1.2, 0.09]],
    w: [[0.2, 0.92], [0.28, 0.955], [0.4, 0.972], [0.56, 0.965], [0.74, 0.98], [0.92, 1], [0.98, 0.994], [1.1, 0.965], [1.2, 0.95]],
    gh: { yb: 1.0, yr: 1.655, crown: 0.055, r: 0.09, bow: 0.24, bowR: 0.2, zf: [[1.0, -1.16], [1.12, -0.95], [1.35, -0.52], [1.55, -0.2], [1.655, 0.04]], zr: [[1.0, 2.3], [1.2, 2.23], [1.42, 2.07], [1.57, 1.96], [1.655, 1.97]], w: [[1.0, 0.925], [1.12, 0.908], [1.3, 0.855], [1.5, 0.785], [1.655, 0.71]] },
    bp: 0.26, cp: 0.34, head: { y0: [0.68, 0.71], y1: [0.78, 0.87], x: 0.45, wrap: -1.93 }, tail: { y0: [0.9, 0.9], y1: [1.04, 1.07], x: 0.38, wrap: 2.12, bar: true }, grille: [0.4, 0.52, 0.76], plateR: 0.74, spoiler: true, chrome: true,
  },
  van: {
    R: 0.345, wz: [-1.76, 1.6], nf: 2.9, nr: 5, taper: 0.03, style: [6, 2], panel: true, clad: true,
    top: [[-2.7, 0.99], [-2.55, 1.07], [-2.2, 1.18], [-1.9, 1.26], [-1.6, 1.29], [2.7, 1.29]],
    bottom: [[-2.7, 0.24], [-2.2, 0.22], [2, 0.26], [2.7, 0.36]],
    zf: [[0.2, 0.12], [0.3, 0.03], [0.48, 0], [0.7, 0.02], [0.86, 0.06], [1.0, 0.13]], zr: [[0.2, 0.1], [0.36, 0.0], [0.6, 0], [0.66, 0.05], [1.3, 0.05]],
    w: [[0.2, 0.94], [0.3, 0.97], [0.5, 0.98], [0.8, 1], [1.0, 0.995], [1.3, 0.982]], capR: 0.035,
    gh: { yb: 1.2, yr: 2.22, crown: 0.08, r: 0.13, bow: 0.34, bowR: 0.14, nr: 5, zf: [[1.2, -2.12], [1.3, -1.98], [1.6, -1.45], [1.9, -0.98], [2.1, -0.68], [2.22, -0.42]], zr: [[1.2, 2.65], [1.6, 2.64], [2.1, 2.6], [2.22, 2.56]], w: [[1.2, 0.998], [1.5, 0.975], [1.9, 0.92], [2.22, 0.85]] },
    bp: -0.12, cp: 0.2, head: { y0: [0.68, 0.71], y1: [0.84, 0.99], x: 0.6, wrap: -2.2 }, tail: { y0: [0.85, 0.85], y1: [1.3, 1.3], x: 0.84, wrap: 2.62 }, grille: [0.5, 0.56, 0.8], plateR: 0.78,
  },
};
// The two procedural cars you can drive (shared/cars.js): a tiny electric city car and an armoured van.
SPECS.city = {
  two: true, // two doors and a black roof
  R: 0.29, wz: [-0.96, 0.97], nf: 2.6, nr: 2.9, taper: 0.03, style: [5, 2], clad: true,
  top: [[-1.55, 0.78], [-1.45, 0.85], [-1.25, 0.92], [-1.0, 0.965], [-0.6, 0.995], [0, 1.01], [1.55, 1.03]],
  bottom: [[-1.55, 0.2], [-1.2, 0.18], [1.2, 0.19], [1.55, 0.24]],
  zf: [[0.18, 0.09], [0.3, 0.02], [0.46, 0], [0.62, 0.012], [0.74, 0.045], [0.86, 0.11]], zr: [[0.2, 0.08], [0.34, 0.015], [0.5, 0], [0.7, 0.012], [0.95, 0.035], [1.05, 0.05]],
  w: [[0.18, 0.93], [0.28, 0.965], [0.42, 0.975], [0.58, 0.972], [0.74, 0.99], [0.86, 1], [0.96, 0.985], [1.05, 0.96]],
  gh: { yb: 0.93, yr: 1.5, crown: 0.06, r: 0.12, bow: 0.26, bowR: 0.2, zf: [[0.93, -1.2], [1.05, -1.06], [1.22, -0.84], [1.38, -0.6], [1.5, -0.36]], zr: [[0.93, 1.49], [1.12, 1.45], [1.3, 1.36], [1.42, 1.26], [1.5, 1.2]], w: [[0.93, 0.775], [1.05, 0.765], [1.2, 0.735], [1.35, 0.69], [1.5, 0.61]] },
  bp: 0.42, cp: -0.02, head: { y0: [0.62, 0.64], y1: [0.78, 0.83], x: 0.47, wrap: -1.3 }, tail: { y0: [0.7, 0.7], y1: [0.88, 0.9], x: 0.46, wrap: 1.34, bar: true }, grille: [0.4, 0.45, 0.3], plateR: 0.56, spoiler: true,
};
SPECS.vault = {
  R: 0.42, wz: [-1.95, 1.8], nf: 3.4, nr: 6, taper: 0.02, style: [8, 2], panel: true, clad: true, armour: true,
  top: [[-3, 1.16], [-2.88, 1.25], [-2.6, 1.33], [-2.2, 1.39], [-1.8, 1.42], [3, 1.42]],
  bottom: [[-3, 0.42], [-2.5, 0.38], [2.3, 0.4], [3, 0.48]],
  zf: [[0.36, 0.1], [0.5, 0.02], [0.7, 0], [0.9, 0.02], [1.05, 0.05], [1.2, 0.12]], zr: [[0.4, 0.08], [0.55, 0.0], [0.8, 0], [0.86, 0.04], [1.45, 0.04]],
  w: [[0.36, 0.95], [0.5, 0.975], [0.7, 0.985], [1.0, 1], [1.25, 0.995], [1.45, 0.985]], capR: 0.03,
  gh: { yb: 1.33, yr: 2.42, crown: 0.05, r: 0.09, bow: 0.3, bowR: 0.1, nr: 6, zf: [[1.33, -2.42], [1.45, -2.3], [1.75, -1.98], [2.05, -1.68], [2.28, -1.46], [2.42, -1.28]], zr: [[1.33, 2.95], [1.8, 2.94], [2.3, 2.9], [2.42, 2.87]], w: [[1.33, 1.078], [1.65, 1.06], [2.05, 1.01], [2.42, 0.955]] },
  bp: -0.75, cp: 0.2, head: { y0: [0.82, 0.84], y1: [1.0, 1.06], x: 0.62, wrap: -2.62 }, tail: { y0: [0.95, 0.95], y1: [1.35, 1.35], x: 0.9, wrap: 2.9 }, grille: [0.52, 0.72, 0.98], plateR: 0.72,
};
SPECS.taxi = { ...SPECS.sedan, taxi: true, style: [5, 1], chrome: false };
export function carGeometry(name, T, hi) {
  const S = SPECS[name], L = T.len / 2, W = T.wid / 2, g = new Geo(), R = S.R, Ra = R + 0.045, zc0 = S.wz[0] - Ra - SPLAY - 0.005, zc1 = S.wz[1] + Ra + SPLAY + 0.005;
  const top = curve(S.top), bot = curve(S.bottom), wf = curve(S.w), zf = curve(S.zf), zr = curve(S.zr), G = S.gh, gzf = curve(G.zf), gzr = curve(G.zr), gw = curve(G.w), arches = S.wz.map((z) => ({ z, y: R + 0.005, r: Ra, lip: S.clad ? M.TRIM : M.PAINT }));
  const body = new Shell({ nf: S.nf, nr: S.nr, r: S.capR ?? 0.07, zf: (y) => -L + zf(y), zr: (y) => L - zr(y), zcf: zc0, zcr: zc1, w: (y) => W * wf(y), plan: (z) => 1 - S.taper * max(0, (abs(z) - 1) / (L - 1)) ** 2, top, bottom: bot, arches, flare: S.clad ? 0.02 : 0.014, yref: S.top[0][1] - 0.05,
    crown: (z, k) => 0.045 * sstep(-L - 0.1, -L + 0.5, z) + (z < 0 ? 0.012 * sstep(0.3, 0.55, abs(k)) : 0) });
  const zmid = (gzf(G.yr) + gzr(G.yr)) / 2, half = (gzr(G.yr) - gzf(G.yr)) / 2 + 0.01;
  const gh = new Shell({ nf: 3.2, nr: G.nr ?? 3.4, r: G.r, zf: gzf, zr: gzr, zcf: (y) => gzf(y) + G.bow, zcr: (y) => gzr(y) - G.bowR, w: gw, top: () => G.yr, bottom: () => G.yb, yref: G.yb + 0.15, crown: (z) => G.crown * max(0, 1 - abs((z - zmid) / half) ** 2.4) });
  // --- shells
  const lin = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), arch = (z, n) => [z - Ra - SPLAY, ...Array.from({ length: n + 1 }, (_, i) => z - Math.cos((Math.PI * i) / n) * (Ra - 1e-5)), z + Ra + SPLAY], tb = (z) => body.tz(z, 0.4);
  const st = hi ? [...lin(0, 1, 9), ...[...arch(S.wz[0], 10), ...lin(S.wz[0] + Ra + SPLAY, S.wz[1] - Ra - SPLAY, 6).slice(1, -1), ...arch(S.wz[1], 10)].map(tb), ...lin(2, 3, 9)] : [0, 0.45, 0.75, 1, ...[...arch(S.wz[0], 4), ...arch(S.wz[1], 4)].map(tb), 2.3, 2.6, 3];
  body.build(g, { st, rows: hi ? [0, 0.08, 0.24, 0.42, 0.6, 0.74, 0.87, 1] : [0, 0.4, 0.75, 1], round: hi ? [0.45, 0.82, 1] : [1], capN: hi ? 8 : 2, skipCap: (a, b) => a > gzf(top(a)) + 0.45 && b < gzr(top(b)) - 0.35, matAt: (a, b, j) => (S.clad && j < (hi ? 2 : 0) ? M.TRIM : M.PAINT) });
  const gst = hi ? [...lin(0, 1, 8), 1.12, 1.25, 1.5, 1.75, 1.88, ...lin(2, 3, 8)] : [0, 0.6, 1, 2, 2.5, 3];
  gh.build(g, { st: gst, rows: hi ? [0, 0.25, 0.5, 0.75, 1] : [0, 1], round: hi ? [0.35, 0.65, 0.85, 1] : [0.8], capN: hi ? 8 : 2, mat: M.PAINT, matAt: S.two ? (a, b, j) => (j === 99 || b[1] > G.yr - 0.06 ? M.LAMPBOX : M.PAINT) : undefined }); if (hi) body.wells(g, 0.4, 10); else body.wells(g, 0.25, 4);
  g.box(W * 1.72, 0.05, S.wz[1] - S.wz[0] - Ra * 2, M.VOID, 0, bot(0) + 0.05, (S.wz[0] + S.wz[1]) / 2); g.box(W * 1.1, 0.05, T.len * 0.88, M.VOID, 0, bot(0) + 0.08, 0);
  // --- glass. zs(z,y): contour parameter on the greenhouse for a given z
  const yG = (z) => max(top(z) + 0.012, G.yb), yT = G.yr - G.r + 0.018, zs = (z, y) => gh.tz(z, y);
  const n1 = hi ? 14 : 4, n2 = hi ? 5 : 1, base = G.zf[0][0];
  // windscreen: black frit surround, then glass
  const cowl = (t) => max(yG(gzf(G.yb + 0.08)) - 0.005 + 0.035 * abs(t) ** 2, base), ws = (mx, my) => (u, v) => { const t = (u * 2 - 1) * mx; return [t, lerp(cowl(t) + my, G.yr - (S.panel ? 0.1 : 0.055) - my * 0.7, v)]; };
  if (hi) gh.patch(g, M.LAMPBOX, ws(0.95, 0), n1, n2, 0.005); gh.patch(g, M.GLASS, ws(0.925, 0.028), n1, n2, hi ? 0.009 : 0.014);
  // side glass: front door, rear door (+ quarter), each following the pillars
  const zA = (y) => min(S.bp - 0.12, gzf(y) + G.bow + (S.panel ? 0.1 : 0.03)), zC = (y) => gzr(y) - G.bowR - S.cp, bA = 0.045, yB = (z) => yG(z) + 0.025;
  const pane = (a, b, m) => (u, v) => { const y1 = yT + m; let z = lerp(a(1.1), b(1.1), u), y0 = yB(z) - m, y = lerp(y0, y1, v); z = lerp(a(y) - m, b(y) + m, u); y = lerp(yB(z) - m, y1, v); return [zs(z, y), y]; };
  const zB = S.bp, end = S.panel ? () => zB : zC; if (hi) gh.both(g, M.LAMPBOX, pane(zA, end, 0.022), 12, 4, 0.006);
  if (S.panel) { gh.both(g, M.GLASS, pane(zA, () => zB, 0), hi ? 6 : 1, hi ? 4 : 1, hi ? 0.01 : 0.014); if (hi) { for (const [a, b] of [[zB + 0.16, 1.02], [1.16, 2.38]]) gh.both(g, M.PAINT, (u, v) => { const y = lerp(1.42, 2.0, v), z = lerp(a, b, u); return [zs(z, y), y]; }, 6, 3, -0.006); for (const [a, b] of [[zB + 0.14, 1.04], [1.14, 2.4]]) for (const s of [1, -1]) gh.strip(g, M.TRIM, [[a, 1.4], [b, 1.4], [b, 2.02], [a, 2.02], [a, 1.4]].map(([z, y]) => [s * zs(z, y), y]), 0.007); for (const s of [1, -1]) body.strip(g, M.TRIM, [[-0.1, 1.2], [2.3, 1.2]].map(([z, y]) => [s * body.tz(z, y), y]), 0.03, 0.004); } }
  else { gh.both(g, M.GLASS, pane(zA, () => zB - bA, 0), hi ? 7 : 1, hi ? 4 : 1, hi ? 0.01 : 0.014); gh.both(g, M.GLASS, pane(() => zB + bA, zC, 0), hi ? 7 : 1, hi ? 4 : 1, hi ? 0.01 : 0.014); }
  // rear screen
  const rb = (t) => max(top(gzr(G.yb + 0.15)) + 0.03, S.armour ? 1.86 : S.panel ? 1.5 : 0), rs = (mx, m) => (u, v) => { const t = (u * 2 - 1) * mx; return [t < 0 ? -(3 + t) : 3 - t, lerp(rb(t) + m, G.yr - (S.spoiler ? 0.1 : 0.07) - m * 0.7, v)]; };
  if (hi) gh.patch(g, M.LAMPBOX, rs(S.armour ? 0.3 : S.panel ? 0.72 : 0.92, 0), n1, n2, 0.005); gh.patch(g, M.GLASS, rs(S.armour ? 0.26 : S.panel ? 0.66 : 0.88, 0.025), n1, n2, hi ? 0.009 : 0.014);
  // --- front face
  const F = (x0, x1, y0, y1) => (u, v) => { const y = lerp(y0, y1, v), x = lerp(x0, x1, u); return [body.tx(x, y), y]; }, B = (x0, x1, y0, y1) => (u, v) => { const y = lerp(y0, y1, v), x = lerp(x0, x1, u); return [body.tx(x, y, true), y]; };
  const [gx, gy0, gy1] = S.grille, nose = S.bottom[0][1], H = S.head, Tl = S.tail, e = hi ? 0.005 : 0.014;
  body.patch(g, M.GRILLE, (u, v) => { const y = lerp(gy0, gy1, v), x = (u * 2 - 1) * lerp(gx * 0.82, gx, v); return [body.tx(x, y), y]; }, hi ? 10 : 2, hi ? 3 : 1, e);
  body.patch(g, M.GRILLE, (u, v) => { const y = lerp(nose + 0.05, min(gy0 - 0.06, nose + 0.19), v), x = (u * 2 - 1) * lerp(W * 0.72, W * 0.6, v); return [body.tx(x, y), y]; }, hi ? 12 : 2, hi ? 2 : 1, e);
  if (hi) { const fr = [[-gx * 0.82, gy0], [gx * 0.82, gy0], [gx, gy1], [-gx, gy1], [-gx * 0.82, gy0]].flatMap(([x, y], i, a) => (i ? lin(0, 1, 6).slice(1).map((q) => [lerp(a[i - 1][0], x, q), lerp(a[i - 1][1], y, q)]) : [[x, y]])); body.strip(g, S.chrome ? M.CHROME : M.TRIM, fr.map(([x, y]) => [body.tx(x, y), y]), 0.016, 0.009); body.patch(g, M.PLATE, F(0.16, -0.16, gy0 - 0.085, gy0 + 0.065), 2, 1, 0.022); }
  // lamps: from x on the face round the corner to z=wrap on the flank
  const hs = (m, v0, v1, u0 = 0, u1 = 1) => (u, v) => { u = lerp(u0, u1, u); v = lerp(v0, v1, v); const ta = body.tx(H.x, H.y0[0]), tb2 = body.tz(H.wrap, H.y1[1]), t = lerp(ta - m, tb2 + m, u), y = lerp(lerp(H.y0[0], H.y0[1], u ** 1.5) - m, lerp(H.y1[0], H.y1[1], u ** 0.8) + m, v); return [t, y]; };
  if (hi) { body.both(g, M.LAMPBOX, hs(0.006, 0, 1), 12, 3, 0.005); body.both(g, M.DRL, hs(0, 0.84, 0.98, 0.03, 0.97), 12, 1, 0.009); body.both(g, M.DRL, hs(0, 0.1, 0.9, 0.02, 0.06), 1, 3, 0.009); body.both(g, M.LOWBEAM, hs(0, 0.2, 0.68, 0.16, 0.3), 3, 2, 0.01); body.both(g, M.LOWBEAM, hs(0, 0.24, 0.7, 0.38, 0.5), 3, 2, 0.01); body.both(g, M.AMBER, hs(0, 0.2, 0.7, 0.86, 0.95), 2, 1, 0.009); }
  else { body.both(g, M.LAMPBOX, hs(0, 0, 1), 3, 1, 0.012); body.both(g, M.LOWBEAM, hs(0, 0.15, 0.85, 0.12, 0.5), 1, 1, 0.018); }
  const ts = (m, v0, v1, u0 = 0, u1 = 1) => (u, v) => { u = lerp(u0, u1, u); v = lerp(v0, v1, v); const y0 = lerp(Tl.y0[0], Tl.y0[1], u) - m, y1 = lerp(Tl.y1[0], Tl.y1[1], u) + m, y = lerp(y0, y1, v), ta = body.tx(Tl.x, Tl.y0[0], true), tb2 = body.tz(Tl.wrap, Tl.y0[1]); return [lerp(ta, tb2, u), y]; };
  if (S.panel) { const vt = (x0, x1, y0, y1, m, o) => body.both(g, m, (u, v) => { const y = lerp(y0, y1, v); return [lerp(2.12, 2.42, lerp(x1, x0, u)), y]; }, hi ? 4 : 1, hi ? 4 : 1, o); vt(0, 1, 0.84, 1.24, M.TLENS, e); vt(0.2, 0.8, 1.04, 1.2, M.TSTRIP, e + 0.005); vt(0.2, 0.8, 0.88, 0.95, M.AMBER, e + 0.005); }
  else if (hi) { body.both(g, M.TLENS, ts(0.004, 0, 1), 12, 3, 0.005); body.both(g, M.TSTRIP, ts(0, 0.68, 0.86, 0.03, 0.96), 12, 1, 0.009); body.both(g, M.TSTRIP, ts(0, 0.2, 0.7, 0.9, 0.955), 1, 2, 0.009); body.both(g, M.TSTRIP, ts(0, 0.18, 0.5, 0.3, 0.62), 5, 1, 0.009); body.both(g, M.CHROME, ts(0, 0.18, 0.5, 0.06, 0.22), 3, 1, 0.009); if (Tl.bar) { body.patch(g, M.LAMPBOX, B(-Tl.x - 0.01, Tl.x + 0.01, lerp(Tl.y0[0], Tl.y1[0], 0.6), lerp(Tl.y0[0], Tl.y1[0], 0.95)), 8, 1, 0.005); body.patch(g, M.TSTRIP, B(-Tl.x - 0.02, Tl.x + 0.02, lerp(Tl.y0[0], Tl.y1[0], 0.7), lerp(Tl.y0[0], Tl.y1[0], 0.84)), 8, 1, 0.009); } }
  else { body.both(g, M.TLENS, ts(0, 0, 1), 3, 1, 0.012); body.both(g, M.TSTRIP, ts(0, 0.45, 0.9, 0.05, 0.9), 2, 1, 0.018); }
  const py = S.plateR; body.patch(g, M.PLATE, B(-0.16, 0.16, py - 0.075, py + 0.075), 2, 1, hi ? 0.02 : 0.025);
  body.patch(g, M.TRIM, (u, v) => { const y = lerp(S.bottom.at(-1)[1] + 0.015, S.bottom.at(-1)[1] + 0.15, v), x = (u * 2 - 1) * lerp(W * 0.62, W * 0.72, v); return [body.tx(x, y, true), y]; }, hi ? 10 : 2, 1, e);
  const wheels = () => S.wz.forEach((z, k) => { for (const s of [1, -1]) wheel(g, s * (W * 0.965 - 0.125), R, z, R, 0.225, k ? 1 : 2, { hi, spokes: S.style[0], style: S.style[1] }); });
  if (hi) {
    // mirrors, handles, seams, wipers, sill trim, red reflectors
    const mz = gzf(top(-0.4) + 0.05) + G.bow + 0.16, my = top(mz) + 0.075; for (const s of [1, -1]) { const mx = s * (gw(my) + 0.13 + (S.panel ? 0.03 : 0)), hh = S.panel ? 0.22 : 0.125; g.box(0.19, hh, 0.1, M.PAINT, mx, my + hh * 0.2, mz, [0, s * -0.18, 0], 0.035); g.box(0.15, hh * 0.72, 0.01, M.CHROME, mx, my + hh * 0.2, mz + 0.052, [0, s * -0.18, 0]); g.box(0.14, 0.03, 0.05, M.TRIM, s * (gw(my) + 0.02), my - 0.035, mz - 0.005); }
    const sill = 0.27 + (S.clad ? 0.06 : 0), door = (z0, z1, rear) => { for (const s of [1, -1]) { const p = (z, y) => [s * body.tz(z, y), y], yt = (z) => top(z) - 0.01, a = S.wz[1], q = []; if (!rear) { q.push([z0, yt(z0)], [z0 - 0.01, 0.6], [z0 + 0.02, sill + 0.05], [z0 + 0.07, sill], [z1 - 0.05, sill], [z1, sill + 0.05], [z1, 0.6], [z1, yt(z1)]); } else { q.push([z1, sill + 0.05], [z1 + 0.05, sill], [a - Ra - 0.1, sill], [a - Ra - 0.05, sill + 0.08], [a - Ra * 0.88, 0.62], [a - Ra * 0.55, 0.76], [a - Ra * 0.35, yt(a)]); } const Q = q.flatMap(([z, y], i) => (i ? lin(0, 1, 6).slice(1).map((k) => p(lerp(q[i - 1][0], z, k), lerp(q[i - 1][1], y, k))) : [p(z, y)])); body.strip(g, M.VOID, Q, 0.009, 0.0045); } }, zd = S.wz[0] + Ra + 0.16; door(zd, zB, false); if (!S.panel && !S.two) door(zd, zB, true);
    for (const z of S.panel ? [zB - 0.2, zB + 0.25] : S.two ? [zB - 0.17] : [zB - 0.17, S.wz[1] - 0.28]) for (const s of [1, -1]) { const y = top(z) - (S.panel ? 0.2 : 0.125), p = body.pt(s * body.tz(z, y), y); g.box(0.022, 0.028, 0.2, M.PAINT, p[0] + s * 0.018, y, z); body.patch(g, M.VOID, (u, v) => { const yy = y - 0.022 + v * 0.05, zz = z - 0.06 + (s > 0 ? u : 1 - u) * 0.12; return [s * body.tz(zz, yy), yy]; }, 1, 1, 0.002); }
    // bonnet / boot shut lines on the cap
    const cs = (zs2, k, m = M.VOID) => { for (const s of [1, -1]) { const P = zs2.map((z) => body.cap(body.tz(z, body.yref), s * k)), a = P.map((p) => [p[0] - 0.004, p[1] + 0.003, p[2]]), b = P.map((p) => [p[0] + 0.004, p[1] + 0.003, p[2]]); g.grid([a, b], m, { out: () => [0, 1, 0] }); } }; cs(lin(-L + 0.42, gzf(top(-1)) + 0.25, 8), 0.86);
    { const q = lin(-0.72, 0.72, 14).map((t) => [t, lerp(gy1 + 0.035, H.y1[0] + 0.03, sstep(0.2, 0.6, abs(t)))]); body.strip(g, M.VOID, q, 0.008, 0.002); }
    for (const s of S.panel ? [0] : [1, -1]) { const x = Tl.x * (Tl.bar ? 1 : 0.98) * s, yb = py - 0.13; if (s) body.strip(g, M.VOID, [[x, top(L) - 0.05], [x, Tl.y0[0]], [x * 0.97, yb + 0.03], [x * 0.9, yb]].map(([a, y]) => [body.tx(a, y, true), y]), 0.007); else body.strip(g, M.VOID, [[0, 1.2], [0, 0.45]].map(([a, y]) => [body.tx(0.0001, y, true), y]), 0.01); } if (!S.panel) body.strip(g, M.VOID, lin(-0.9, 0.9, 10).map((k) => { const y = py - 0.13; return [body.tx(k * Tl.x, y, true), y]; }), 0.007);
    if (S.panel) gh.strip(g, M.VOID, [[3, 1.3], [3, 2.15]], 0.012, 0.012);
    for (const s of [-0.5, 0.12]) { const y0 = cowl(s) + 0.012; gh.strip(g, M.VOID, lin(0, 1, 5).map((k) => [s + k * 0.44, y0 + 0.012 + k * 0.05]), 0.016, 0.02); }
    body.both(g, M.MARKER, (u, v) => { const y = lerp(S.bottom.at(-1)[1] + 0.17, S.bottom.at(-1)[1] + 0.2, v); return [lerp(2.3, 2.5, u), y]; }, 3, 1, 0.006);
    if (S.chrome) for (const s of [1, -1]) { const q = lin(0, 1, 10).map((k) => { const z = lerp(zA(1.0) + 0.02, zC(1.05) + 0.0, k), y = yB(z) - 0.022; return [s * zs(z, y), y]; }); gh.strip(g, M.CHROME, q, 0.014, 0.008); }
    { const q = lin(0, 1, 8); for (const s of [1, -1]) body.strip(g, M.TRIM, q.map((k) => { const z = lerp(S.wz[0] + Ra + 0.02, S.wz[1] - Ra - 0.02, k), y = bot(z) + 0.035; return [s * body.tz(z, y), y]; }), 0.07, 0.006); }
    // shark-fin aerial
    if (!S.panel) { const z = zmid + half * 0.62, y = G.yr + G.crown * 0.68; g.part([[-0.022, y - 0.01, z - 0.09], [0.022, y - 0.01, z - 0.09], [0.018, y - 0.01, z + 0.06], [-0.018, y - 0.01, z + 0.06], [0, y + 0.055, z + 0.05]], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], M.PAINT, { out: (p) => [p[0], 0.02, p[2] - z], flat: true }); }
  }
  // high-mount brake lamp at the head of the rear screen (or on the spoiler lip)
  { const y = G.yr - (S.spoiler ? 0.1 : 0.085), t = 0.2, sp = S.spoiler ? 0.07 : 0; if (S.spoiler) { const z = gzr(G.yr), w = gw(G.yr) * 0.86; g.grid([[-1, -0.5, 0.5, 1].map((k) => [k * w, G.yr - 0.005 + (1 - k * k) * 0.045, z - 0.3]), [-1, -0.5, 0.5, 1].map((k) => [k * w, G.yr - 0.03 + (1 - k * k) * 0.04, z + 0.09 - k * k * 0.05])], M.PAINT, { out: () => [0, 1, 0] }); g.grid([[-1, -0.5, 0.5, 1].map((k) => [k * w, G.yr - 0.03 + (1 - k * k) * 0.04, z + 0.09 - k * k * 0.05]), [-1, -0.5, 0.5, 1].map((k) => [k * w * 0.96, G.yr - 0.07 + (1 - k * k) * 0.03, z - 0.02 - k * k * 0.05])], M.LAMPBOX, { out: () => [0, -0.3, 1] }); g.box(0.36, 0.02, 0.02, M.HMSL, 0, G.yr - 0.007, z + 0.082); } else gh.patch(g, M.HMSL, (u, v) => { const k = u * 2 - 1; return [k < 0 ? -(3 + k * t) : 3 - k * t, y + v * 0.022]; }, 4, 1, 0.012 + sp); }
  if (S.rails && hi) for (const s of [1, -1]) { const x = s * (gw(G.yr) - 0.07); g.box(0.035, 0.03, half * 1.75, M.CHROME, x, G.yr + 0.055, zmid); for (const k of [-0.8, 0, 0.8]) g.box(0.03, 0.05, 0.08, M.TRIM, x, G.yr + 0.03, zmid + k * half); }
  if (S.taxi) { const y = G.yr + G.crown; g.box(0.5, 0.03, 0.2, M.TRIM, 0, y + 0.01, zmid - 0.1); const w = 0.23, d0 = 0.085, d1 = 0.05, h0 = y + 0.02, h1 = T.h, z = zmid - 0.1; for (const s of [1, -1]) g.part([[-w * s, h0, z + d0 * s], [w * s, h0, z + d0 * s], [w * 0.9 * s, h1, z + d1 * s], [-w * 0.9 * s, h1, z + d1 * s]], [[0, 1, 2], [0, 2, 3]], M.SIGN, { out: () => [0, 0, s], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); g.part([[-w, h0, z - d0], [-w, h0, z + d0], [-w * 0.9, h1, z + d1], [-w * 0.9, h1, z - d1], [w, h0, z - d0], [w, h0, z + d0], [w * 0.9, h1, z + d1], [w * 0.9, h1, z - d1]], [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [3, 2, 6], [3, 6, 7]], M.SIGN, { out: (p) => [p[0], 0.05, 0], flat: true, uv: Array(8).fill([0.02, 0.9]) });
    if (hi) for (const s of [1, -1]) body.patch(g, M.CHECKER, (u, v) => { const zz = lerp(S.wz[0] + Ra + 0.08, S.wz[1] - Ra - 0.06, u), y = lerp(0.655, 0.735, v); return [s * body.tz(zz, y), y]; }, 10, 1, 0.0022); }
  if (S.armour && hi) { // bull bar, bolted plates, window bars, beacons, ladder
    const tube = (pts, r, m = M.TRIM) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = b.map((v, k) => v - a[k]), l = Math.hypot(...d), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).divideScalar(l)), c = new THREE.CapsuleGeometry(r, l, 3, 8); c.applyQuaternion(q); g.add(c, m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); } };
    const f = -L - 0.13; for (const s of [1, -1]) { tube([[s * 0.42, 0.42, f + 0.06], [s * 0.42, 1.16, f]], 0.034); tube([[s * 0.42, 1.0, f], [s * 0.42, 0.95, -L + 0.12]], 0.028); tube([[s * 0.42, 0.6, f + 0.03], [s * 0.98, 0.62, f + 0.09], [s * 1.04, 0.9, f + 0.14]], 0.03); }
    tube([[-0.42, 1.16, f], [0.42, 1.16, f]], 0.034); tube([[-0.42, 0.8, f + 0.02], [0.42, 0.8, f + 0.02]], 0.03); g.box(1.9, 0.26, 0.09, M.TRIM, 0, 0.54, -L - 0.03, null, 0.03);
    for (const s of [1, -1]) {
      for (const [a, b] of [[-0.45, 0.62], [0.74, 1.8], [1.92, 2.7]]) { gh.patch(g, M.PAINT, (u, v) => { const y = lerp(1.5, 2.22, v), z = lerp(a, b, s > 0 ? u : 1 - u); return [s * zs(z, y), y]; }, 4, 3, 0.02); for (const z of lin(a + 0.07, b - 0.07, 4)) for (const y of [1.55, 2.17]) { const q = gh.pt(s * zs(z, y), y); g.box(0.016, 0.026, 0.026, M.CHROME, q[0] + s * 0.024, y, z); } }
      gh.patch(g, M.VOID, (u, v) => { const y = lerp(1.88, 1.96, v), z = lerp(0.0, 0.3, s > 0 ? u : 1 - u); return [s * zs(z, y), y]; }, 1, 1, 0.024); // gun-port style vision slit
      for (const k of [0.28, 0.5, 0.72]) { const y = lerp(1.45, 2.3, k), a = gh.pt(s * zs(-1.32 - (k - 0.5) * 0.5, y), y), b = gh.pt(s * zs(-0.86, y), y); tube([[a[0] + s * 0.03, y, a[2]], [b[0] + s * 0.03, y, b[2]]], 0.011); }
      body.patch(g, M.TRIM, (u, v) => { const y = lerp(0.62, 0.92, v), z = lerp(-1.25, 1.12, s > 0 ? u : 1 - u); return [s * body.tz(z, y), y]; }, 8, 1, 0.022); g.box(0.24, 0.05, 2.1, M.TRIM, s * (W + 0.02), 0.4, -0.08, null, 0.02);
      g.box(0.34, 0.09, 0.14, M.LAMPBOX, s * 0.66, G.yr + 0.09, -0.95, null, 0.03); g.box(0.28, 0.055, 0.16, M.AMBER, s * 0.66, G.yr + 0.095, -0.95, null, 0.02); tube([[s * 0.86, G.yr + 0.05, -0.5], [s * 0.86, G.yr + 0.1, -0.4], [s * 0.86, G.yr + 0.1, 2.5], [s * 0.86, G.yr + 0.05, 2.6]], 0.02);
    }
    for (const x of [0.52, 0.86]) tube([[x, 0.62, L + 0.05], [x, 2.36, L - 0.01], [x, 2.47, L - 0.2]], 0.017); for (const y of lin(0.75, 2.25, 6)) tube([[0.52, y, L + 0.045 - (y - 0.62) * 0.034], [0.86, y, L + 0.045 - (y - 0.62) * 0.034]], 0.013); g.box(2.0, 0.17, 0.14, M.TRIM, 0, 0.5, L + 0.02, null, 0.03);
  }
  wheels(); return { geo: g.build(), cabin: { hw: gw(G.yb + 0.15) - 0.02, belt: top(0) + 0.02, roof: G.yr + 0.01, zf: gzf(G.yb + 0.2) + 0.1, zr: S.panel ? zB + 0.1 : gzr(G.yb + 0.25) - 0.1, seat: zB - 0.18, seat2: S.panel ? 99 : S.wz[1] - 0.42 }, lamps: { head: [W * 0.72, (H.y0[0] + H.y1[0]) / 2 + 0.02, -L + 0.12], tail: [W * 0.76, (Tl.y0[0] + Tl.y1[0]) / 2, L - 0.1] }, tris: g.tris };
}
