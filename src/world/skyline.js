// Non-drivable background city beyond the street grids: districts of varied towers, waterfront, hills with house lights, harbour cranes, boats. Never collides.
// All buildings share one material and a handful of merged sectors; all lights are one Points draw. See world/skyline/*.js.
import * as THREE from 'three'; import { rng, GROUND_Y, DOWNTOWN, HEADLAND } from '../../shared/layout.js'; import { facadeMaterial } from './skyline/facade.js'; import { Geo, rect, cham, ngon } from './skyline/geo.js'; import { Lights } from './skyline/lights.js'; import { buildLand } from './skyline/land.js'; import { shoreN, shoreS, terrainY, LAND_Y } from './skyline/shores.js';
const Y = LAND_Y, STONE = [[150, 144, 132], [128, 124, 118], [112, 98, 84], [140, 132, 122], [104, 82, 70], [96, 99, 103], [156, 152, 145], [84, 82, 82]], METAL = [[62, 70, 78], [54, 60, 68], [72, 76, 78], [58, 72, 76], [80, 74, 66]];
const LAMP = [1, 0.7, 0.4], WHITE = [1, 0.93, 0.8], RED = [1, 0.05, 0.03], CL = [ // tower clusters: x, z, radius x, radius z, peak height
  [-1420, -1560, 330, 300, 205], [1440, -1620, 330, 330, 235], [260, -2720, 520, 380, 285], [-1050, -3050, 360, 300, 185], [2560, -1230, 240, 220, 150], [2250, -2950, 420, 360, 200], [-2450, -2500, 300, 260, 150]];
const peak = (x, z) => { let h = 0; for (const [cx, cz, rx, rz, p] of CL) h += p * Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2); return h; };

export default function create(ctx) {
  const r = rng(99), L = new Lights(), mat = facadeMaterial(ctx.renderer), group = new THREE.Group(); group.name = 'skyline'; const pick = (a) => a[Math.floor(r() * a.length)], beacon = (x, y, z, e = 9) => L.add(x, y, z, RED, e, r());

  // ---- towers: g is already positioned at the lot centre; w,d footprint; h height; X,Z world position (for lights)
  function tower(g, X, Z, w, d, h, near) {
    const seed = Math.floor(r() * 8192), glassy = h > 70 ? r() < 0.62 : r() < 0.2, tone = 0.8 + 0.3 * r(), style = glassy ? (r() < 0.6 ? 0 : r() < 0.6 ? 1 : 2) : h > 60 ? pick([2, 3, 3, 4, 5]) : pick([3, 4, 4, 5, 2]), o = { style, seed, col: glassy ? pick(METAL) : pick(STONE).map((v) => v * tone), refl: glassy ? 0.55 + 0.45 * r() : 0.12, crown: 0, hue: r() }, top = Y + h, dark = { solid: true, col: [58, 60, 62], refl: 0 };
    if (h < 42) { // fabric: plain blocks, L-shapes, roof huts
      g.box(0, 0, w, d, Y, top, o); if (near && r() < 0.6) g.box((r() - 0.5) * w * 0.4, (r() - 0.5) * d * 0.4, w * (0.2 + 0.25 * r()), d * 0.3, top, top + 3 + 2 * r(), dark); if (r() < 0.12) L.add(X, top + 1, Z, WHITE, 1.5); return; }
    const lit = r() < (h > 110 ? 0.6 : 0.07); if (lit) { o.crown = 0.2 + 0.6 * r(); o.hue = r() < 0.03 ? 0.9 : 0.78 * r() ** 1.7; } const k = r(), base = { ...o, crown: 0 };
    if (h < 95) { // mid-rise slabs and point blocks
      if (r() < 0.45) g.box(0, 0, w, d, Y, Y + 9 + 9 * r(), { ...base, style: 3 }); const a = 0.62 + 0.3 * r(), b = 0.62 + 0.3 * r();
      if (k < 0.2) g.prism(ngon(14, w * 0.42, d * 0.42), Y, top, { ...o, smooth: true }); else if (k < 0.5) { const s = w * a * 0.5; g.box(-s / 2, 0, s, d * b, Y, top, o); g.box(s / 2, 0, s, d * b * 0.8, Y, top - 6 - 14 * r(), base); } else g.box(0, 0, w * a, d * b, Y, top, o);
      g.box(0, 0, w * a * 0.45, d * b * 0.4, top - 1, top + 5, dark); if (h > 70 && r() < 0.6) beacon(X, top + 6, Z, 6); return; }
    g.box(0, 0, w, d, Y, Y + 12 + 14 * r(), { ...base, style: pick([0, 2, 3]) }); const W = Math.min(w, 46) * 0.84, D = Math.min(d, 46) * 0.84;
    const spire = (y0, len, t) => { g.prism(ngon(6, t), y0, y0 + len, { ...dark, top: ngon(6, t * 0.16), crown: lit ? 0.35 : 0, hue: o.hue, hTop: y0 + len + 3 }); beacon(X, y0 + len, Z, 12); };
    if (k < 0.2) { // stepped masonry with lit setbacks and a spire
      const st = [[1, 0.5], [0.8, 0.7], [0.6, 0.85], [0.42, 0.95], [0.26, 1]], q = { ...o, style: glassy ? 3 : o.style, refl: 0.15, col: glassy ? pick(STONE) : o.col }; let y = Y; for (const [s, f] of st) { const y1 = Y + h * f; g.prism(cham(W * s, D * s, W * s * 0.12), y, y1, { ...q, crown: o.crown * (s < 0.7 ? 1 : 0.5), roofGlow: o.crown * 0.3 }); y = y1; } spire(top, h * 0.16, 2.2);
    } else if (k < 0.38) { // sloped wedge crown
      const a = rect(W, D), lo = top - 12 - 26 * r(); g.prism(a, Y, top, { ...o, topY: r() < 0.5 ? [lo, top, top, lo] : [top, top, lo, lo], hTop: top }); beacon(X + (r() - 0.5) * W * 0.7, top + 1, Z);
    } else if (k < 0.54) { // tapered shaft, open crown
      const s = 0.62 + 0.2 * r(), y1 = top - 9; g.prism(cham(W, D, 5), Y, y1, { ...o, top: cham(W * s, D * s, 4), crown: 0 }); g.prism(cham(W * s * 0.94, D * s * 0.94, 4), y1, top, { ...o, solid: true, col: [70, 74, 78], refl: 0 }); r() < 0.6 ? spire(top, 24 + h * 0.2, 1.8) : beacon(X, top + 1, Z);
    } else if (k < 0.68) { // round tower, stepped ring crown or dome
      const R = Math.min(W, D) * 0.5; g.prism(ngon(20, R), Y, top - 10, { ...o, smooth: true, crown: 0 }); if (r() < 0.5) { let y = top - 10, q = R * 0.94; for (let i = 1; i < 5; i++) { const a = (i / 4) * Math.PI / 2, q1 = R * 0.94 * Math.cos(a) + 0.3, y1 = top - 10 + R * 0.8 * Math.sin(a); g.prism(ngon(20, q), y, y1, { ...o, solid: true, smooth: true, top: ngon(20, q1), hTop: top + R * 0.8 }); y = y1; q = q1; } beacon(X, y + 1, Z); } else { g.prism(ngon(20, R * 0.84), top - 10, top, { ...o, solid: true, col: [80, 82, 84], refl: 0 }); beacon(X, top + 1, Z); }
    } else if (k < 0.82) { // twin slabs of different height round a core
      const t = W * 0.44; g.box(-W * 0.27, 0, t, D, Y, top, o); g.box(W * 0.27, D * 0.06, t, D * 0.88, Y, top - h * (0.08 + 0.14 * r()), { ...o, crown: o.crown * 0.6 }); g.box(0, 0, W * 0.14, D * 0.7, Y, top - 5, { ...dark, col: [44, 46, 48] }); beacon(X - W * 0.27, top + 1, Z); if (r() < 0.4) { g.box(-W * 0.27, 0, 0.9, 0.9, top, top + 22, dark); beacon(X - W * 0.27, top + 22, Z); }
    } else if (k < 0.93) { // plain slab with recessed plant floor and lit parapet
      g.box(0, 0, W, D, Y, top - 7, { ...o, crown: 0 }); g.box(0, 0, W * 0.9, D * 0.9, top - 7, top - 4, { ...dark, crown: lit ? 0.5 : 0, hue: o.hue, hTop: top - 4 }); g.box(0, 0, W, D, top - 4, top, { ...dark, col: o.col }); beacon(X + W * 0.4, top + 1, Z + D * 0.4); beacon(X - W * 0.4, top + 1, Z - D * 0.4);
    } else { // under construction: bare frame, work lights, tower crane
      g.box(0, 0, W, D, Y, top - 34, o); g.box(0, 0, W * 0.96, D * 0.96, top - 34, top, { ...dark, col: [96, 92, 86] }); for (let i = 0; i < 6; i++) L.add(X + (r() - 0.5) * W, top - 4 - 28 * r(), Z + D * 0.52, WHITE, 5); g.box(W * 0.62, 0, 2, 2, Y, top + 30, { ...dark, col: [150, 110, 40] }); const a = r() < 0.5 ? 1 : -1; g.box(W * 0.62 + a * 17, 0, 58, 1.6, top + 26, top + 28, { ...dark, col: [150, 110, 40] }); beacon(X, top + 31, Z); L.add(X, top + 25, Z, WHITE, 6);
    }
  }

  // ---- districts: rotated street patterns; lots are skipped over water, hills and the drivable grid
  const sectors = new Map(), sector = (x, z) => { const k = `${z > 0 ? 's' : z > -2050 ? 'a' : z > -3000 ? 'b' : 'c'}${z > 0 ? '' : x < -900 ? 'w' : x > 900 ? 'e' : 'm'}`; if (!sectors.has(k)) sectors.set(k, new Geo()); return sectors.get(k); };
  const clear = (x, z, m) => !(Math.abs(x) < 910 + m && z > -2010 - m) && z < shoreN(x) - 22 - m * 0.4 && terrainY(x, z) < Y + 7;
  const DIST = [{ x: -2700, z: -1900, w: 3500, d: 2900, a: 0.16 }, { x: 0, z: -2900, w: 1820, d: 1780, a: 0 }, { x: 2650, z: -2100, w: 3420, d: 2900, a: -0.21 }];
  let count = 0; for (const D of DIST) { const ca = Math.cos(D.a), sa = Math.sin(D.a), px = 104, pz = 84; for (let u = -D.w / 2 - 300; u < D.w / 2 + 300; u += px) for (let v = -D.d / 2 - 300; v < D.d / 2 + 300; v += pz) {
    const cx = D.x + u * ca + v * sa, cz = D.z - u * sa + v * ca; if (Math.abs(cx - D.x) > D.w / 2 || Math.abs(cz - D.z) > D.d / 2 || !clear(cx, cz, 26)) continue; const p = peak(cx, cz), far = cz < -3100 || Math.abs(cx) > 3000, near = Math.hypot(cx, cz + 900) < 1700;
    if (r() < 0.05 && p < 60) continue; const nu = p > 120 ? (r() < 0.5 ? 1 : 2) : far ? 2 : 3, nv = p > 120 || far ? 1 : 2, lw = (px - 18) / nu, ld = (pz - 16) / nv;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const lu = u + (i + 0.5) * lw - (px - 18) / 2, lv = v + (j + 0.5) * ld - (pz - 16) / 2, X = D.x + lu * ca + lv * sa, Z = D.z - lu * sa + lv * ca, fall = Math.exp(-Math.hypot(X / 2600, (Z + 1700) / 1900)); let h = p * (0.38 + 0.8 * r() ** 0.8) + 9 + 34 * r() * r() * fall + 14 * r(); if (r() < 0.025 * fall * 2) h += 45 + 60 * r();
      if (h < 48 && (Z < -2380 || (Math.abs(X) < 880 && Z < -2090)) && r() < 0.72) continue; // low fabric deep in the city is hidden behind the front rows
      const g = sector(X, Z).at(X, Z, D.a); tower(g, X, Z, lw * (0.86 + 0.12 * r()), ld * (0.86 + 0.12 * r()), h, near); count++; }
    if (!far || r() < 0.5) for (const e of [-1, 1]) if (r() < 0.8) L.add(cx + e * (px / 2 - 5) * ca, Y + 9, cz - e * (px / 2 - 5) * sa, LAMP, 5); } }

  // ---- low suburbs on the headland side, climbing the first slopes
  const south = (x, z) => z > shoreS(x) + 26 && !(x > HEADLAND.land.x0 - 18 && x < HEADLAND.land.x1 + 18 && z < HEADLAND.land.z1 + 18);
  for (let i = 0; i < 900; i++) { const x = (r() - 0.45) * 4200, z = 930 + r() ** 1.6 * 1500; if (!south(x, z)) continue; const y = terrainY(x, z); if (y > 70) continue; const w = 9 + 12 * r(), d = 9 + 9 * r(), h = 5 + 8 * r() + (r() < 0.05 ? 18 : 0), g = sector(x, z).at(x, z, (r() - 0.5) * 0.7), o = { style: r() < 0.6 ? 4 : 5, seed: Math.floor(r() * 8192), col: pick(STONE), refl: 0.1, base: y }; g.box(0, 0, w, d, y - 6, y + h, o); if (r() < 0.6) g.prism(rect(w * 1.06, d * 1.06), y + h, y + h + 3, { solid: true, col: [70, 48, 40], refl: 0, top: rect(w * 0.9, 0.4) }); if (r() < 0.35) L.add(x + w, y + 5, z - d, LAMP, 3.5); }

  // ---- shore: promenade lamps, rail and planting line; the same rhythm (24 m) as the light pools on the quay wall in land.js
  const post = { solid: true, col: [46, 50, 52], refl: 0 }, bulb = { solid: true, col: [90, 88, 84], refl: 0, crown: 1, hue: 0.1 };
  for (let k = -150; k < 215; k++) { const x = k * 24 + 12, z = shoreN(x), y = Y + 5.2; if (Math.abs(x) < 20 || z < -2600) continue; L.add(x, y, z - 1.6, LAMP, 7); if (Math.abs(x) >= 900 && Math.abs(x) < 1000) { const g = sector(x, z - 50).at(x, z - 1.6); g.box(0, 0, 0.14, 0.14, Y, y - 0.2, post); g.box(0, 0, 0.45, 0.45, y - 0.2, y + 0.25, bulb); } }
  for (let k = -110; k < 215; k++) { const x = k * 24 + 12, z = shoreS(x); if (Math.abs(x) < 20 || z > 1700) continue; L.add(x, Y + 5.2, z + 1.6, LAMP, 7); if (Math.abs(x) >= 420 && Math.abs(x) < 460) { const g = sector(x, z).at(x, z + 1.6); g.box(0, 0, 0.14, 0.14, Y, Y + 5, post); g.box(0, 0, 0.45, 0.45, Y + 5, Y + 5.4, bulb); } }
  // posts, bulbs and rails along the drivable waterfront (|x| < 900 north, < 420 south) are drawn by world/props

  // stronger waterfront lights at irregular intervals (floodlit piers, signs, squares): these draw the separate long streaks on the water
  const FLOOD = [[1, 0.95, 0.85], [0.8, 0.92, 1], [1, 0.6, 0.25], [1, 0.75, 0.45], [1, 0.7, 0.4], [0.3, 0.75, 1], [1, 0.22, 0.12], [0.35, 1, 0.6]];
  for (const [f, s, a, b] of [[shoreN, 1, -2500, 4300], [shoreS, -1, -2100, 4300]]) for (let x = a; x < b; x += 34 + 95 * r()) { if (Math.abs(x) < 24) continue; const k = r(), c = FLOOD[k < 0.86 ? Math.floor(k / 0.86 * 5) : k < 0.92 ? 5 : k < 0.97 ? 6 : 7], e = 22 + 60 * r() * r(); L.add(x, Y + 6 + 8 * r(), f(x) - s * 2.2, c, e); }

  // ---- hills: roads as strings of lamps, scattered houses clustered around them
  const free = (x, z) => (z < 0 ? clear(x, z, 60) || terrainY(x, z) > Y + 7 : south(x, z)) && (z < 0 ? z < shoreN(x) - 30 : z > shoreS(x) + 30);
  const road = (x, z, a, n) => { for (let i = 0; i < n; i++) { const y = terrainY(x, z); if (free(x, z) && y > Y + 4 && y < 330) { if (r() < 0.9) L.add(x, y + 8, z, LAMP, 6); for (let k = 0; k < 3; k++) if (r() < 0.62) { const hx = x + (r() - 0.5) * 190, hz = z + (r() - 0.5) * 190; if (free(hx, hz)) L.add(hx, terrainY(hx, hz) + 5, hz, r() < 0.8 ? [1, 0.62 + 0.2 * r(), 0.3 + 0.25 * r()] : WHITE, 1 + 5 * r() ** 3); } } a += (r() - 0.5) * 0.5; x += Math.cos(a) * 48; z += Math.sin(a) * 48; } };
  for (let i = 0; i < 46; i++) road((r() - 0.5) * 9000, -3700 - 2100 * r(), r() < 0.5 ? 0.1 : 3, 26); for (let i = 0; i < 26; i++) road(3700 + 2400 * r(), (r() - 0.45) * 3400, 1.4 + r(), 24); for (let i = 0; i < 34; i++) road((r() - 0.5) * 6500, 1500 + 2600 * r(), r() < 0.5 ? 0.1 : 3, 24);
  for (let i = 0; i < 5; i++) { const x = [-1500, 900, -3300, 3100, 5200][i], z = [2700, -5300, -4600, -4700, 900][i], y = terrainY(x, z); const g = sector(x, z).at(x, z); g.box(0, 0, 3, 3, y - 4, y + 95, post); beacon(x, y + 95, z, 26); beacon(x, y + 50, z, 18); }

  // ---- container port on the eastern peninsula, bridge-tower beacons, boats and buoys
  for (let i = 0; i < 6; i++) { const x = 1960 + i * 95, z = shoreN(x) - 26, g = sector(x, z).at(x, z), c = { solid: true, col: i % 2 ? [150, 62, 40] : [70, 98, 122], refl: 0 }; for (const [a, b] of [[-9, -11], [9, -11], [-9, 11], [9, 11]]) g.box(a, b, 1.8, 1.8, Y, Y + 46, c); g.box(0, 0, 22, 25, Y + 42, Y + 46, c); g.box(0, 24, 5, 96, Y + 46, Y + 49, c); g.box(0, -4, 2, 2, Y + 49, Y + 70, c); beacon(x, Y + 71, z); for (let k = 0; k < 4; k++) L.add(x, Y + 45, z - 20 + k * 26, WHITE, 9); for (let k = 0; k < 9; k++) g.box((k % 3) * 13 - 13 + 40, -20 - Math.floor(k / 3) * 14, 12, 12, Y, Y + 2.6 * (1 + Math.floor(r() * 4)), { solid: true, col: pick([[130, 60, 44], [60, 86, 116], [120, 118, 108], [70, 100, 78]]), refl: 0 }); }
  const boats = new Geo(), hull = (w, l) => [[-w / 2, l * 0.5], [w / 2, l * 0.5], [w / 2, -l * 0.28], [0, -l * 0.5], [-w / 2, -l * 0.28]], solid = (col, crown = 0) => ({ solid: true, col, refl: 0, crown, hue: 0.3 });
  const boat = (x, z, a, l, kind) => { const w = l * (kind === 'sail' ? 0.28 : 0.2), g = boats.at(x, z, a), wl = (b, y, e, col = WHITE) => L.add(x + b * Math.sin(a), y, z + b * Math.cos(a), col, e); g.prism(hull(w, l), -0.3, l * 0.07 + 0.5, solid(kind === 'ship' ? [64, 30, 26] : [190, 190, 186]));
    if (kind === 'sail') { g.box(0, 0, 0.16, 0.16, 1, l * 1.25, solid([170, 170, 170])); wl(0, l * 1.25, 1.2); } else if (kind === 'ferry') { const h = l * 0.07 + 0.5; for (let i = 0; i < 2; i++) g.box(0, l * 0.06, w * (0.92 - i * 0.12), l * (0.72 - i * 0.18), h + i * 2.7, h + 2.7 + i * 2.7, { style: 2, seed: 640 + i * 77, col: [205, 205, 200], refl: 0.1, crown: 0.25, hue: 0.3, base: h }); g.box(0, -l * 0.1, w * 0.5, l * 0.1, h + 5.4, h + 8, solid([190, 190, 188], 0.4)); wl(0, h + 11, 6); wl(l * 0.35, h + 4, 4); wl(-l * 0.4, h + 3, 4); L.add(x + w * Math.cos(a), h + 7, z - w * Math.sin(a), [0.1, 1, 0.35], 3); }
    else { const h = l * 0.07 + 0.5; for (let i = 0; i < 8; i++) for (let q = -1; q < 2; q++) g.box(q * w * 0.29, -l * 0.36 + i * l * 0.085, w * 0.27, l * 0.078, h, h + 2.6 * (2 + Math.floor(r() * 4)), solid(pick([[128, 58, 42], [58, 84, 112], [118, 116, 106], [66, 96, 74], [140, 104, 48]]))); g.box(0, l * 0.4, w * 0.9, l * 0.09, h, h + 24, { style: 4, seed: 99, col: [200, 198, 190], refl: 0.1, base: h }); wl(l * 0.4, h + 27, 14); wl(-l * 0.44, h + 10, 12); beacon(x, h + 29, z, 5); } };
  boat(-560, -470, 1.35, 42, 'ferry'); boat(720, 180, -1.1, 38, 'ferry'); boat(1750, -260, 1.75, 190, 'ship'); boat(-2300, 260, 1.45, 170, 'ship'); boat(420, -640, 0.7, 30, 'ferry');
  for (let i = 0; i < 26; i++) { const e = r() < 0.5; boat((e ? 480 : -900) + (r() - 0.5) * 420, e ? 780 - 90 * r() : -790 + 60 * r(), r() * 6, 8 + 7 * r(), 'sail'); }
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const x = s * 120, z = -780 + i * 260; boats.at(x, z).prism(ngon(8, 1.1), -0.3, 1.2, { ...solid(s > 0 ? [150, 30, 24] : [26, 110, 54]), top: ngon(8, 0.4) }); L.add(x, 3, z, s > 0 ? RED : [0.1, 1, 0.35], 3.5, r()); }

  const land = buildLand(); land.userData.mirror = 'far'; group.add(land); sectors.set('boats', boats); let tris = land.geometry.index.count / 3;
  for (const [k, g] of sectors) { if (!g.p.length) continue; const m = new THREE.Mesh(g.build(), mat); m.name = `skyline_${k}`; tris += m.geometry.index.count / 3; m.userData.mirror = { c: 'none', b: 'water', a: 'far' }[k[0]]; if (k === 'boats' || k === 's') m.userData.mirror = 'water'; /* the wet road only needs the nearest rows */ group.add(m); }
  group.add(L.build()); ctx.scene.add(group); group.traverse((o) => { o.matrixAutoUpdate = false; }); group.updateMatrixWorld(true); ctx.skylineStats = { count, tris, lights: L.e.length / 2 };
  return { update() { group.visible = ctx.on('skyline'); } };
}
