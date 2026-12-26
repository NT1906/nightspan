// WHERE every lamp, signal, tree and piece of street furniture stands. Pure (no three.js): the renderer (props.js) and the collision (shared/obstacles.js) read the same list, so they cannot disagree.
import { BRIDGE as B, GRIDS, GROUND_Y, CURB, STREET_LAMP as L, STREET_HALF, HEADLAND, deckY, avenueHalf, blocks, buildings, rng, hash2 } from '../../../shared/layout.js'; import { signalNodes } from '../../../shared/traffic.js';
const S = 2048; // atlas size (atlas.js)
export const STEP = { poster: 256 / S, banner: 128 / S, hoard: 256 / S, sign: 128 / S, front: 256 / S };
export const nameUV = (i) => [((i % 4) * 512) / S, -(Math.floor(i / 4) * 64) / S];
export const NVAR = { poster: 8, banner: 16, sign: 2, hoard: 8 };
export const pick = (r, list) => { let s = 0; for (const e of list) s += e[1]; let u = r() * s; for (const e of list) if ((u -= e[1]) <= 0) return e[0]; return list[0][0]; };
export const LEAF_TINTS = [0xa8a8a0, 0x9ca894, 0xb4ac8c, 0x98a08c, 0xb0b098, 0xc4a870, 0xa89c80];
export const parks = blocks.filter((b) => b.park);
// Must follow the paths painted by world/road/pavement.js: a wavy cross and a 13 m ring.
export const pathDist = (b, x, z) => { const X = x - (b.x0 + b.x1) / 2, Z = z - (b.z0 + b.z1) / 2; return Math.min(Math.abs(X + Math.sin(Z * 0.07) * 5), Math.abs(Z + Math.sin(X * 0.06) * 4), Math.abs(Math.hypot(X, Z) - 13)) - 1.6; };
const slots = []; for (const n of signalNodes) for (let d = 0; d < 4; d++) if (n.out[(d + 2) % 4]) slots.push([n, d]);
export const signalId = new Map(slots.map(([n, d], i) => [`${n.k}|${d}`, i])); export const signalSlots = slots;
export function lampPositions() { // {x,y,z,ax,az,h}: base position, arm direction towards the road, light height
  const out = []; for (let k = -24; k <= 24; k++) for (const s of [-1, 1]) { const z = k * B.lampSpacing; out.push({ x: s * B.lampX, y: deckY(z), z, ax: -s, az: 0, h: B.lampH, bridge: true }); }
  for (const g of GRIDS) { const zl = Math.min(g.zs[0], g.zs.at(-1)), zh = Math.max(g.zs[0], g.zs.at(-1));
    for (const x of g.xs) for (let z = zl + L.aveSpacing / 2; z < zh; z += L.aveSpacing) for (const s of [-1, 1]) out.push({ x: x + s * (avenueHalf(x) + 0.8), y: GROUND_Y + CURB, z, ax: -s, az: 0, h: L.h });
    for (const z of g.zs) for (let x = g.xs[0] + 15; x < g.xs.at(-1); x += 30) for (const s of [-1, 1]) out.push({ x, y: GROUND_Y + CURB, z: z + s * 9.8, ax: 0, az: -s, h: L.h }); }
  return out;
}
const Y = GROUND_Y + CURB, HYD = [0x9c9f9a, 0xa8281c, 0xb98a1c], CAR = [0x5a1c1a, 0x22384c, 0x8d9196, 0x1b1d1f, 0x2f4a3a, 0xb9bbb8], GREY = [0x6f7570, 0x5d6a5f, 0x868a86, 0x4d5450];
function furnish(F, lamps) {
  const paths = [], steam = [], lawns = [], shadow = (x, z, ry, hx, hz, y = Y) => F.add('pool', x, y + 0.012, z, ry, { u: hx, v: hz, id: 0 }), glow = (x, z, ry, hx, hz, c, k) => F.add('pool', x, Y + 0.014, z, ry, { tint: c, id: k, u: hx, v: hz });
  const tall = new Map(); for (const b of buildings) tall.set(b.block, Math.max(tall.get(b.block) || 0, b.h));
  for (const b of blocks) {
    const r = rng(b.seed ^ 0x51f15e), down = b.grid === 'downtown', core = (tall.get(b.id) || 0) > 95, g = GRIDS[down ? 0 : 1];
    const sides = [{ o: [b.x0, b.z0], a: [0, 1], n: [1, 0], len: b.z1 - b.z0, ave: 1, k: b.i }, { o: [b.x1, b.z0], a: [0, 1], n: [-1, 0], len: b.z1 - b.z0, ave: 1, k: b.i + 1 }, { o: [b.x0, b.z0], a: [1, 0], n: [0, 1], len: b.x1 - b.x0, ave: 0, k: b.j + (b.grid === 'downtown' ? 1 : 0) }, { o: [b.x0, b.z1], a: [1, 0], n: [0, -1], len: b.x1 - b.x0, ave: 0, k: b.j + (b.grid === 'downtown' ? 0 : 1) }];
    for (const sd of sides) {
      const at = (s, t) => [sd.o[0] + sd.a[0] * s + sd.n[0] * t, sd.o[1] + sd.a[1] * s + sd.n[1] * t], ry = Math.atan2(-sd.n[0], -sd.n[1]), kerb = [[0, 5], [sd.len - 5, sd.len]], wall = [[0, 4.6], [sd.len - 4.6, sd.len]];
      const free = (z, s, h) => s > 0 && s < sd.len && !z.some((q) => s + h > q[0] && s - h < q[1]), take = (z, s, h) => z.push([s - h, s + h]);
      const put = (n, s, t, o = {}, dr = 0) => { const [x, z] = at(s, t); F.add(n, x, Y, z, ry + dr, o); return [x, z]; };
      for (const p of lamps) if (!p.bridge) { const dx = p.x - sd.o[0], dz = p.z - sd.o[1], t = dx * sd.n[0] + dz * sd.n[1], s = dx * sd.a[0] + dz * sd.a[1]; if (Math.abs(t - 0.8) < 0.15 && s > 0 && s < sd.len) { take(kerb, s, 0.9); shadow(p.x, p.z, 0, 0.42, 0.42); if (down && sd.ave && (sd.k === 6 || hash2(sd.k, 77) < 0.3)) put('banner', s, 0.8, { u: STEP.banner * (((hash2(sd.k, 5) * 4) | 0) + 4 * ((r() * 4) | 0)) }, Math.PI); } }
      paths.push({ x: at(0, 0)[0], z: at(0, 0)[1], cx: at(sd.len / 2, 0)[0], cz: at(sd.len / 2, 0)[1], y: Y, ax: sd.a[0], az: sd.a[1], nx: sd.n[0], nz: sd.n[1], L: sd.len, t0: 2.35, t1: 3.05, n: b.park ? 2 : down ? (core ? 6 : 4) + ((r() * 3) | 0) : r() < 0.5 ? 2 : 1 });
      // corner set
      if (r() < 0.75) { const s = 5.6; put('bin', s, 0.85); shadow(...at(s, 0.85), ry, 0.5, 0.5); take(kerb, s, 0.5); } if (down && r() < 0.45) { const s = sd.len - 9.8; if (free(kerb, s, 1.1)) { put('newsbox', s, 0.8, {}, Math.PI); shadow(...at(s, 0.8), ry, 1.25, 0.42); take(kerb, s, 1.2); } }
      if (!b.park && r() < 0.35) { const s = 8.4 + r(); if (free(kerb, s, 0.5)) { put('mailbox', s, 0.8, { tint: down ? 0x3a4f63 : 0x7a2b26 }, Math.PI); shadow(...at(s, 0.8), ry, 0.5, 0.5); take(kerb, s, 0.6); } }
      let shed = null;
      if (!b.park && down && r() < 0.16) { const n = 5 + ((r() * 6) | 0), s0 = 12 + r() * (sd.len - 26 - n * 3); if (s0 > 8) { shed = [s0, s0 + n * 3]; const v = r() < 0.5 ? 0 : (r() * 2) | 0; for (let i = 0; i < n; i++) { put('shed', s0 + 1.5 + i * 3, 2.3, { u: STEP.hoard * v }); if (i % 2 === 0) glow(...at(s0 + 1.5 + i * 3, 2.4), ry, 3, 2.4, 0xcfdcff, 0.16); } take(kerb, s0 + n * 1.5, n * 1.5 + 0.6); take(wall, s0 + n * 1.5, n * 1.5 + 0.6); if (r() < 0.6) for (let i = 0; i < Math.round(n * 1.2); i++) put('hoard', s0 + 1.3 + i * 2.44, 4.3, { u: STEP.hoard * ((v + ((r() * 8) | 0)) % NVAR.hoard) }); } }
      if (down && !shed && r() < (sd.ave ? 0.34 : 0.12)) { const s = 16 + r() * 14; if (free(kerb, s, 2.6)) { put('shelter', s, 1.45, { u: STEP.poster * ((r() * NVAR.poster) | 0) }); put('glass', s, 1.45); shadow(...at(s, 1.6), ry, 2.5, 1.1); glow(...at(s, 1.7), ry, 3.6, 2.6, 0xfff0dd, 0.3); take(kerb, s, 3); const q = s + 3.4; put('sign', q, 0.5, { u: STEP.sign * 2 }, Math.PI / 2); take(kerb, q, 0.4); } }
      if (down && core && r() < 0.3) { const s = 30 + r() * (sd.len - 42); if (free(kerb, s, 0.8)) { put('totem', s, 0.85, { u: STEP.poster * ((r() * NVAR.poster) | 0) }); shadow(...at(s, 0.85), ry, 0.35, 0.7); glow(...at(s, 0.9), ry, 3.4, 2.4, 0xdfe8ff, 0.2); take(kerb, s, 0.9); } }
      if (down && r() < 0.13) { const s = 24 + r() * (sd.len - 44); if (free(kerb, s, 1.9)) { put('kiosk', s, 1.45, { tint: pick(r, [[0xffffff, 1], [0xc8b0a0, 1], [0xa0b0c8, 1]]) }); shadow(...at(s, 1.45), ry, 1.9, 1.3); glow(...at(s, 3.2), ry, 2.6, 1.7, 0xffdca8, 0.4); take(kerb, s, 2.1); } }
      if (down && r() < 0.14) { const s = 18 + r() * (sd.len - 36); if (free(kerb, s, 1.6)) { put('cart', s, 1.1); const [x, z] = at(s, 1.1); F.add('parasol', x, Y + 0.05, z, r(), { tint: pick(r, [[0xc8a02c, 1], [0xa83428, 1], [0x3a5f8a, 1]]) }); shadow(x, z, ry, 1.2, 0.7); glow(x, z, ry, 2, 1.7, 0xffdca8, 0.25); take(kerb, s, 1.7); if (r() < 0.5) steam.push({ x, y: Y + 1.3, z, s: 0.35 }); } }
      // street trees: one species per street, irregular spacing, gaps where furniture stands
      const treed = down ? hash2(sd.k * 3 + (sd.ave ? 1 : 0), 31) < (core ? 0.75 : 0.88) : true, sp = b.park ? pick(r, [[0, 2], [1, 2]]) : [0, 1, 2, 3, 2, 1][(hash2(sd.k + (sd.ave ? 50 : 0), 9) * 6) | 0], tint0 = LEAF_TINTS[(hash2(sd.k, sd.ave + 12) * LEAF_TINTS.length) | 0];
      if (treed) for (let s = 8 + r() * 4; s < sd.len - 8; s += 7.6 + r() * 3.2) { if (!free(kerb, s, 1.1) || r() < 0.1) continue; const y = r() < 0.09, [x, z] = put(`tree${y ? 5 : sp}`, s, 1.25, { s: 0.82 + 0.3 * r(), sy: 0.84 + 0.3 * r(), tint: r() < 0.7 ? tint0 : LEAF_TINTS[(r() * LEAF_TINTS.length) | 0], tilt: 0.05 * (r() - 0.5), roll: 0.05 * (r() - 0.5) }, r() * 6.28); if (core || r() < 0.5) F.add('grate', x, Y, z, ry); else shadow(x, z, ry, 0.95, 0.95); shadow(x, z, 0, 0.6, 0.6); take(kerb, s, 0.95); }
      // kerb line fill
      for (let s = 6 + r() * 3; s < sd.len - 6; s += 2 + r() * (down ? 4.5 : 9)) {
        const n = pick(r, down ? [['sign', 4], ['meter', 5], ['hydrant', 1.4], ['cabinet', 1.1], ['rackb', 1.6], ['bags', core ? 1 : 2.4], ['bollards', core ? 1.8 : 0.4], ['bin', 1], ['works', 0.5], ['none', 3]] : [['sign', 2], ['hydrant', 1], ['cabinet', 0.8], ['bin', 1], ['bags', 1], ['none', 6]]), h = { rackb: 1.4, bags: 1.4, bollards: 2.6, works: 2.4, cabinet: 0.55 }[n] || 0.4; if (n === 'none' || !free(kerb, s, h)) continue; take(kerb, s, h + 0.2);
        if (n === 'rackb') { put('rack', s, 0.95, {}); for (const o of [-0.75, 0, 0.75]) if (r() < 0.6) put('bike', s + o + 0.09, 0.95 + 0.15 * (r() - 0.5), { tint: CAR[(r() * CAR.length) | 0], roll: 0.09 }, r() < 0.5 ? 0 : Math.PI); shadow(...at(s, 0.95), ry, 1.3, 0.9); }
        else if (n === 'bollards') { for (let i = -2; i <= 2; i++) { put('bollard', s + i * 1.25, 0.55); shadow(...at(s + i * 1.25, 0.55), ry, 0.22, 0.22); } }
        else if (n === 'works') { put('barrier', s - 1.1, 0.8, {}, 0.1); put('barrier', s + 1.1, 0.8, {}, -0.08); for (let i = 0; i < 4; i++) put('cone', s - 2 + i * 1.3 + r() * 0.4, 0.45 + 1.1 * r(), {}, r() * 6); }
        else { const t = { sign: 0.5, meter: 0.5, hydrant: 0.7, cabinet: 0.75, bags: 0.85, bin: 0.85 }[n]; put(n, s, t, { tint: n === 'hydrant' ? HYD[down ? 0 : 1 + ((r() * 2) | 0)] : n === 'cabinet' ? GREY[(r() * 4) | 0] : 0xffffff, u: n === 'sign' ? STEP.sign * pick(r, [[0, 4], [1, 4], [3, 1], [6, 1]]) : 0, s: n === 'bags' ? 0.85 + 0.35 * r() : 1 }, n === 'sign' ? Math.PI / 2 * (r() < 0.5 ? 1 : -1) : n === 'bags' ? (r() < 0.5 ? 0 : Math.PI) : 0); const q = { cabinet: [0.52, 0.34], bags: [1.45, 0.5], bin: [0.45, 0.45], hydrant: [0.32, 0.32] }[n] || [0.16, 0.16]; shadow(...at(s, t), ry, ...q); }
      }
      // building line
      if (!b.park) for (let s = 6 + r() * 6; s < sd.len - 6; s += 4 + r() * (down ? 9 : 16)) {
        const n = pick(r, down ? [['planter', 3], ['cafe', sd.ave ? 1.6 : 0.8], ['standpipe', 1], ['bench', 1], ['aframe', 1.2], ['vent', 1.2], ['none', 4]] : [['planter', 2], ['bench', 1], ['cafe', 0.5], ['none', 5]]), h = { cafe: 4.2, vent: 1.4, planter: 1 }[n] || 0.8; if (n === 'none' || !free(wall, s, h)) continue; take(wall, s, h + 0.4);
        if (n === 'cafe') { const c = pick(r, [[0x8a2f24, 1], [0x2f4a3a, 1], [0xc9c0ac, 2], [0x24303c, 1]]), w = r() < 0.7; for (const o of [-2.6, 0, 2.6]) { const [x, z] = put('cafe', s + o, 3.7); shadow(x, z, ry, 1.1, 0.5); if (w) F.add('parasol', x, Y, z, 0.39 + ry, { tint: c, s: 0.92 }); } for (const o of [-4, 4]) { put('planter', s + o, 3.75, { s: 0.7 }, Math.PI / 2); put('shrub', s + o, 3.75, { s: 0.7, tint: LEAF_TINTS[1] }, Math.PI / 2); } }
        else if (n === 'planter') { put('planter', s, 3.95); put('shrub', s, 3.95, { tint: LEAF_TINTS[(r() * 5) | 0], sy: 0.8 + 0.6 * r() }); shadow(...at(s, 3.95), ry, 0.85, 0.5); }
        else if (n === 'vent') { const [x, z] = put('vent', s, 2.6); if (r() < 0.42) steam.push({ x, y: Y, z, s: 0.8 }); }
        else { put(n, s, { standpipe: 4.25, bench: 3.95, aframe: 3.3 }[n], {}, n === 'aframe' ? Math.PI / 2 + 0.3 * (r() - 0.5) : 0); shadow(...at(s, { standpipe: 4.25, bench: 3.95, aframe: 3.3 }[n]), ry, n === 'bench' ? 1.1 : 0.4, 0.4); }
      }
      if (b.park) for (let s = 8; s < sd.len - 8; s += 1.55) put('shrub', s, 4.9, { s: 1.15, sy: 0.75, tint: LEAF_TINTS[1] });
    }
    if (b.park) { // groves, benches along the paths, uplit specimens, a central fountain
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, T = []; F.add('pit', cx, Y, cz); let guard = 0;
      while (T.length < 46 && guard++ < 3000) { const x = b.inner.x0 + 3 + r() * (b.inner.x1 - b.inner.x0 - 6), z = b.inner.z0 + 3 + r() * (b.inner.z1 - b.inner.z0 - 6); if (pathDist(b, x, z) < 1.3 || Math.hypot(x - cx, z - cz) < 7 || T.some((q) => Math.hypot(q[0] - x, q[1] - z) < 6.2)) continue; T.push([x, z]); const big = r() < 0.6; F.add(`tree${big ? 4 : (r() * 4) | 0}`, x, Y, z, r() * 6.28, { s: 0.75 + 0.4 * r(), sy: 0.75 + 0.4 * r(), tint: LEAF_TINTS[(r() * 7) | 0] }); shadow(x, z, 0, 0.9, 0.9); if (r() < 0.35) { F.add('uplight', x + 1.3, Y, z + 0.4); glow(x + 0.6, z, 0, 2.6, 2.6, 0xffd9a0, 0.3); } }
      for (const [ax, az, H] of [[1, 0, (b.inner.x1 - b.inner.x0) / 2], [0, 1, (b.inner.z1 - b.inner.z0) / 2]]) for (const sg of [-1, 1]) for (let q = 18, k = 0; q < H - 2; q += 5.5, k++) { const f = k % 2 ? 1 : -1, off = ax ? -Math.sin(sg * q * 0.06) * 4 : -Math.sin(sg * q * 0.07) * 5, x = cx + ax * sg * q + az * (off + f * 2.1), z = cz + az * sg * q + ax * (off + f * 2.1), nx = az * f, nz = ax * f;
        if (k % 4 < 2) { F.add('parklamp', x, Y, z); glow(x, z, 0, 6, 6, 0xffc98c, 0.5); } else { F.add('bench', x, Y, z, Math.atan2(-nx, -nz)); shadow(x, z, Math.atan2(-nx, -nz), 1.1, 0.45); } }
    }
  }
  // waterfront edge: railing, benches facing the water, lamps and a row of trees
  for (const g of GRIDS) { const l = g.land, r = rng(g === GRIDS[0] ? 11 : 12), y = GROUND_Y; for (const [x0, z0, x1, z1] of [[l.x0, l.z0, l.x1, l.z0], [l.x0, l.z1, l.x1, l.z1], [l.x0, l.z0, l.x0, l.z1], [l.x1, l.z0, l.x1, l.z1]]) { const len = Math.hypot(x1 - x0, z1 - z0), ax = (x1 - x0) / len, az = (z1 - z0) / len, mx = (l.x0 + l.x1) / 2, mz = (l.z0 + l.z1) / 2, s = ax ? Math.sign(mz - z0) : Math.sign(mx - x0), nx = ax ? 0 : s, nz = ax ? s : 0, bridgeEnd = ax && Math.abs(Math.abs(z0) - 900) < 1;
    for (let q = 1.5; q < len; q += 3) { const x = x0 + ax * q, z = z0 + az * q; if (bridgeEnd && Math.abs(x) < 20.5) continue; F.add('rail', x + nx * 0.35, y, z + nz * 0.35, Math.atan2(nx, nz)); const i = Math.round((q - 1.5) / 3); if (bridgeEnd && Math.abs(x) < 24) continue; if (i % 9 === 4) F.add('bench', x + nx * 1.3, y, z + nz * 1.3, Math.atan2(-nx, -nz)); if (i % 9 === 0 && !bridgeEnd) F.add('parklamp', x + nx * 1.1, y, z + nz * 1.1); } } }
  // quay aprons: a grid of lawns with loose groves, so the edge of the city is not a concrete void
  for (const g of GRIDS) { const l = g.land, dn = g === GRIDS[0], r = rng(dn ? 21 : 22), X0 = g.xs[0] - 9, X1 = g.xs.at(-1) + 9, zs = [...g.zs].sort((a, b) => a - b), Z0 = zs[0] - 9, Z1 = zs.at(-1) + 9, sp = dn ? 380 : 230;
    const area = (x0, z0, x1, z1, cx, cz) => { const nx = Math.max(1, Math.round((x1 - x0) / cx)), nz = Math.max(1, Math.round((z1 - z0) / cz)), w = (x1 - x0) / nx, h = (z1 - z0) / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { if (r() < 0.06) continue; const a = x0 + i * w + 3, b = z0 + j * h + 3, c = a + w - 6, d = b + h - 6; lawns.push([a, b, c, d]); const n = ((c - a) * (d - b)) / sp * (0.5 + r()); for (let k = 0; k < n; k++) F.add(`tree${pick(r, [[4, 3], [0, 2], [2, 1], [3, 1]])}`, a + 2 + r() * (c - a - 4), GROUND_Y + 0.05, b + 2 + r() * (d - b - 4), r() * 6.28, { s: 0.75 + 0.45 * r(), sy: 0.75 + 0.45 * r(), tint: LEAF_TINTS[(r() * 7) | 0] }); } };
    area(l.x0 + 8, l.z0 + 8, X0 - 4, l.z1 - 8, 56, 70); area(X1 + 4, l.z0 + 8, l.x1 - 8, l.z1 - 8, 56, 70); if (dn) area(X0, l.z0 + 8, X1, Z0 - 4, 90, 50); else area(X0, Z1 + 4, X1, l.z1 - 8, 70, 60);
    // waterfront planting: beds of uneven length and depth, trees in loose groups of mixed species and age, shrub masses between them
    const sgn = dn ? -1 : 1, bed = (x0, x1, d0, d1) => { const za = sgn * (900 + d0), zb = sgn * (900 + d1); lawns.push([x0, Math.min(za, zb), x1, Math.max(za, zb)]);
      for (let x = x0 + 1.5 + 3 * r(); x < x1 - 1.5;) { const big = r() < 0.3, sp = pick(r, big ? [[4, 2], [0, 2]] : [[0, 2], [1, 3], [2, 3], [3, 2], [5, 3]]), s = big ? 0.72 + 0.35 * r() : 0.62 + 0.55 * r(); F.add(`tree${sp}`, x, GROUND_Y + 0.05, sgn * (900 + d0 + 1 + (d1 - d0 - 2) * r()), r() * 6.28, { s, sy: s * (0.85 + 0.35 * r()), tint: LEAF_TINTS[(r() * 7) | 0], tilt: 0.1 * (r() - 0.5), roll: 0.1 * (r() - 0.5) }); x += r() < 0.38 ? 2.6 + 2 * r() : r() < 0.25 ? 14 + 9 * r() : 5.5 + 6 * r(); }
      for (let x = x0 + 1 + 5 * r(); x < x1 - 1; x += r() < 0.3 ? 5 + 9 * r() : 1.1 + 0.5 * r()) F.add('shrub', x, GROUND_Y - 0.35, sgn * (900 + d0 + 0.8 + (d1 - d0 - 1.6) * (r() < 0.6 ? 0.12 : r())), r() * 6.28, { s: 1.1 + 1 * r(), sy: 0.9 + 0.9 * r(), tint: LEAF_TINTS[(r() * 7) | 0] }); };
    for (let x = X0 + 4; x < X1 - 12;) { const L = 13 + 34 * r() * r() + 8 * r(), e = Math.min(X1 - 3, x + L); if (e < -25 || x > 25) { const d0 = 4.6 + 1.2 * r(); bed(x, e, d0, d0 + 4 + 5 * r()); } x = e + 3.5 + (r() < 0.25 ? 14 : 4) * r(); } }
  for (const g of GRIDS) { const s = g === GRIDS[0] ? -1 : 1, X = g.land.x1; for (let x = 36; x < X; x += 24) for (const m of [-1, 1]) { const q = m > 0 ? x : -x; F.add('quaylamp', q, GROUND_Y, s * 901.6); F.add('pool', q, GROUND_Y + 0.02, s * 902.4, 0, { tint: 0xffc98c, id: 0.45, u: 6.5, v: 6.5 }); } } // same 24 m rhythm as the light pools and streaks in world/skyline
  for (const g of GRIDS) for (const x of g.xs) for (const z of g.zs) { const h = hash2(x + 3, z + 9); if (h < 0.3) steam.push({ x: x + (h < 0.15 ? 4.9 : -4.7), y: GROUND_Y, z: z + 13 * (h < 0.08 ? 1 : -1), s: 1 }); }
  return { paths, steam, lawns };
}
export function placePoles(F, lamps, r) {
  for (const p of lamps) F.add(p.bridge ? 'lampBridge' : 'lampCity', p.x, p.y, p.z, Math.atan2(-p.az, p.ax), { tint: [0xffffff, 0xe6e2da, 0xf2f6f6][(r() * 3) | 0] });
  const D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (const n of signalNodes) {
    const g = n.z < 0 ? GRIDS[0] : GRIDS[1], hx = avenueHalf(n.x), i = Math.round((n.x - g.x0) / 120), j = Math.round(Math.abs(n.z - g.z0) / 100), nAve = g === HEADLAND ? 27 + i : 10 + i, nSt = g === HEADLAND ? 23 + j : j, y = GROUND_Y + CURB;
    for (let d = 0; d < 4; d++) {
      const id = signalId.get(`${n.k}|${d}`); if (id === undefined) continue; const [dx, dz] = D[d], rx = -dz, rz = dx, ns = d % 2 === 0, half = ns ? hx : STREET_HALF, cross = ns ? STREET_HALF : hx, th = Math.atan2(rz, -rx);
      const px = n.x + dx * (cross + 1.1) + rx * (half + 0.9), pz = n.z + dz * (cross + 1.1) + rz * (half + 0.9), at = Math.abs(pz) < 900 + 1 ? 0 : y;
      F.add(half > 10 ? 'mastB' : 'mastA', px, at || y, pz, th, { id }); const bl = half > 10 ? 1.9 : 1.75; F.add('blade', px - rx * bl, y + 6.02, pz - rz * bl, th, { u: nameUV(ns ? nSt : nAve)[0], v: nameUV(ns ? nSt : nAve)[1] });
      F.add('ped', px, y, pz, th, { id }); F.add('ped', n.x + dx * (cross + 1.1) - rx * (half + 0.9), y, n.z + dz * (cross + 1.1) - rz * (half + 0.9), th, { id });
    }
  }
}
let made = null; // items: {n: prop type, x, y, z, ry, o: options} in the order they were always added
export function placements() { if (made) return made; const items = [], F = { add: (n, x, y, z, ry = 0, o = {}) => items.push({ n, x, y, z, ry, o }) }, lamps = lampPositions(); placePoles(F, lamps, rng(3)); return (made = { items, ...furnish(F, lamps) }); }
