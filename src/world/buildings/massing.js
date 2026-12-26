// Turns each footprint into architecture: tiers, setbacks, crowns, roofscape, shop units and relief. Pure data: fills shell buffers (always drawn) and
// per-block instance lists (drawn near the camera). Facade coordinates are metres: u along the wall, v above the building base.
import { rng, blocks, buildings } from '../../../shared/layout.js';
const BR = [[0.235, 0.115, 0.082], [0.19, 0.096, 0.072], [0.27, 0.185, 0.13], [0.37, 0.305, 0.235], [0.135, 0.08, 0.066], [0.42, 0.39, 0.345], [0.21, 0.135, 0.1]], ST = [[0.44, 0.40, 0.33], [0.38, 0.36, 0.32], [0.5, 0.46, 0.4], [0.35, 0.3, 0.25], [0.4, 0.33, 0.27]],
  CO = [[0.32, 0.31, 0.29], [0.4, 0.39, 0.37], [0.25, 0.245, 0.235], [0.36, 0.33, 0.29]], ME = [[0.1, 0.11, 0.12], [0.3, 0.31, 0.32], [0.05, 0.05, 0.055], [0.17, 0.13, 0.095], [0.42, 0.42, 0.41]],
  GL = [[0.17, 0.23, 0.28], [0.12, 0.19, 0.2], [0.27, 0.3, 0.33], [0.1, 0.135, 0.18], [0.24, 0.205, 0.16], [0.075, 0.09, 0.11], [0.14, 0.2, 0.27]],
  AC = [[0.02, 0.05, 0.04], [0.12, 0.02, 0.02], [0.02, 0.03, 0.07], [0.03, 0.03, 0.03], [0.16, 0.1, 0.05], [0.3, 0.28, 0.24], [0.05, 0.09, 0.1], [0.2, 0.06, 0.02], [0.09, 0.045, 0.02]],
  SG = [[1, 0.82, 0.55], [1, 0.95, 0.88], [1, 0.12, 0.06], [0.15, 0.55, 1], [0.1, 0.9, 0.5], [1, 0.45, 0.08], [1, 0.3, 0.5], [0.95, 0.92, 0.8]];
const KIND = { glass: 0, office: 1, masonry: 2, deco: 3, residential: 4, lowrise: 5 }, blk = new Map(blocks.map((b) => [b.id, b]));
export class Shell { constructor() { this.p = []; this.n = []; this.u = []; this.a = [[], [], [], [], [], []]; this.i = []; this.c = 0; }
  quad(P, N, U, at) { for (let k = 0; k < 4; k++) { this.p.push(...P[k]); this.n.push(...(Array.isArray(N[0]) ? N[k] : N)); this.u.push(...U[k]); for (let j = 0; j < 6; j++) this.a[j].push(...at[j]); } const c = this.c; this.i.push(c, c + 1, c + 2, c, c + 2, c + 3); this.c += 4; } }
export class Inst { constructor() { this.m = []; this.c = []; this.k = []; this.n = 0; } }
const pick = (r, a) => a[Math.floor(r() * a.length)], vary = (r, c, k = 0.15) => { const s = 1 + (r() - 0.5) * 2 * k; return c.map((v) => v * s * (1 + (r() - 0.5) * 0.06)); };
const RND = (x) => Math.round(x * 1000) / 1000;

export function generate(chunkOf) {
  const shells = new Map(), clutter = new Map(), near = new Map(), glow = new Inst(), rects = []; let signNo = 0;
  const get = (m, k, C) => m.get(k) || m.set(k, new C()).get(k);
  for (const b of buildings) {
    const r = rng(b.seed ^ 0x51ed), bk = blk.get(b.block), S = get(shells, chunkOf(b, bk), Shell), K = get(clutter, chunkOf(b, bk), Shell), D = near.get(b.block) || near.set(b.block, { big: new Inst(), small: new Inst(), b: bk }).get(b.block), y0 = b.y0, seed = Math.floor(r() * 997) + 0.5;
    const eq = (a, c) => Math.abs(a - c) < 0.01, side = [eq(b.z1, bk.inner.z1), eq(b.x1, bk.inner.x1), eq(b.z0, bk.inner.z0), eq(b.x0, bk.inner.x0)]; // S E N W face a street
    const IN = 0.45, F = { x0: b.x0 + (side[3] ? IN : 0), x1: b.x1 - (side[1] ? IN : 0), z0: b.z0 + (side[2] ? IN : 0), z1: b.z1 - (side[0] ? IN : 0) };
    const st = character(style(b, r), b, bk), { fh, gf } = st, n = Math.max(1, Math.round((b.h - gf - 0.8) / fh)), V = (fl) => gf + fl * fh; b.style = st;

    // ---- primitives
    const plain = (col, rough = 0.8, metal = 0, pat = 0, em = 0, kind = 10) => [[1, 0, 1, 1], [1, 0, seed, kind], [...col, 0], [rough, metal, pat, em], [0, 0, 0, 0], [0, 0, 0, gf]];
    let O = S; const box = (x0, x1, v0, v1, z0, z1, at, noTop) => { const a = y0 + v0, c = y0 + v1, q = (p, q2, N, w) => O.quad([[p[0], a, p[1]], [q2[0], a, q2[1]], [q2[0], c, q2[1]], [p[0], c, p[1]]], N, [[0, v0], [w, v0], [w, v1], [0, v1]], at);
      q([x0, z1], [x1, z1], [0, 0, 1], x1 - x0); q([x1, z1], [x1, z0], [1, 0, 0], z1 - z0); q([x1, z0], [x0, z0], [0, 0, -1], x1 - x0); q([x0, z0], [x0, z1], [-1, 0, 0], z1 - z0);
      if (!noTop) O.quad([[x0, c, z1], [x1, c, z1], [x1, c, z0], [x0, c, z0]], [0, 1, 0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], at); };
    const cyl = (cx, cz, v0, v1, r0, r1, at, seg = 12) => { for (let k = 0; k < seg; k++) { const a = (k / seg) * 6.28318, c = ((k + 1) / seg) * 6.28318, A = [Math.sin(a), Math.cos(a)], B = [Math.sin(c), Math.cos(c)];
      O.quad([[cx + A[0] * r0, y0 + v0, cz + A[1] * r0], [cx + B[0] * r0, y0 + v0, cz + B[1] * r0], [cx + B[0] * r1, y0 + v1, cz + B[1] * r1], [cx + A[0] * r1, y0 + v1, cz + A[1] * r1]], [[A[0], 0, A[1]], [B[0], 0, B[1]], [B[0], 0, B[1]], [A[0], 0, A[1]]], [[a * r0, v0], [c * r0, v0], [c * r0, v1], [a * r0, v1]], at);
      if (r1 > 0.3) O.quad([[cx, y0 + v1, cz], [cx + A[0] * r1, y0 + v1, cz + A[1] * r1], [cx + B[0] * r1, y0 + v1, cz + B[1] * r1], [cx, y0 + v1, cz]], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], at); } };
    const E = (p, q) => { const dx = q[0] - p[0], dz = q[1] - p[1], W = Math.hypot(dx, dz), T = [dx / W, dz / W]; return { p, q, W, T, N: [-T[1], T[0]] }; };
    // instanced box on a wall: centre (u, v, out), size (su, sv, sd), pitch about the wall axis
    const put = (L, e, u, v, o, su, sv, sd, col, mat, i = 0, em = 0, sg = 0, tilt = 0) => { const { p, T, N } = e, c = Math.cos(tilt), s = Math.sin(tilt); L.m.push(T[0] * su, 0, T[1] * su, 0, N[0] * s * sv, c * sv, N[1] * s * sv, 0, N[0] * c * sd, -s * sd, N[1] * c * sd, 0, p[0] + T[0] * u + N[0] * o, y0 + v, p[1] + T[1] * u + N[1] * o, 1); L.c.push(...col); L.k.push(mat, i, em, sg || seed + (L.n % 97)); L.n++; };
    const wall = (e, v0, v1, kind, x = {}) => { const s = { ...st, ...x }, W = e.W; let m = s.mg, cnt = Math.max(1, Math.round((W - 2 * m) / s.bay)), bay = (W - 2 * m) / cnt; if (W < 2 * m + 1.4 || s.curved) { m = 0; cnt = 1; bay = W; if (s.curved && kind < 6 && W > 0.6) { s.ox = Math.min(s.ox, W * 0.2); } else kind = 9; } e.m = m; e.bay = bay; e.cnt = cnt;
      S.quad([[e.p[0], y0 + v0, e.p[1]], [e.q[0], y0 + v0, e.q[1]], [e.q[0], y0 + v1, e.q[1]], [e.p[0], y0 + v1, e.p[1]]], [e.N[0], 0, e.N[1]], [[0, v0], [W, v0], [W, v1], [0, v1]],
        [[W, v0, v1, fh], [bay, m, seed, kind], [...(kind === 9 && x.party ? st.pcol : s.col), 0], [s.ox, s.y0, s.y1, s.rv], [kind === 9 && x.party ? st.pmat : s.mat, s.occ, s.sp, s.tone], [0, s.res, s.glow || 0, gf]]); };
    // extruded footprint from floor f0 (-1 = street) to f1; edges: [x,z,flag]; flag: 0 street 1 party 2 open corner
    const tier = (poly, f0, f1, x = {}) => {
      const v0 = f0 < 0 ? 0 : V(f0), v1 = V(f1) + (x.lift || 0), N = poly.length; let ax = 1e9, bx = -1e9, az = 1e9, bz = -1e9; const cur = poly.map((p) => p[3]);
      for (let k = 0; k < N; k++) { const P = poly[k], Q = poly[(k + 1) % N], e = E(P, Q); ax = Math.min(ax, P[0]); bx = Math.max(bx, P[0]); az = Math.min(az, P[1]); bz = Math.max(bz, P[1]); if (e.W < 0.05) continue; const party = P[2] === 1; e.c0 = poly[(k + N - 1) % N][2] !== 1 ? 1 : 0; e.c1 = Q[2] !== 1 ? 1 : 0;
        if (party) { wall(e, v0, v1, 9, { party: 1 }); parapet(e, v1, x); continue; }
        if (f0 < 0) { P[2] === 0 && !cur[k] ? ground(e) : wall(e, 0, gf, 9); if (v1 > gf + 0.1) wall(e, gf, v1, st.k, { ...x, curved: cur[k] }); } else wall(e, v0, v1, st.k, { ...x, curved: cur[k] });
        if (f0 < 0 || x.relief) relief(e, f0 < 0 ? 0 : f0, f1, f0 < 0 && P[2] === 0);
        parapet(e, v1, x); if (x.crown !== 0 && P[2] !== 1 && st.cor && !cur[k]) cornice(e, v1); }
      const at = plain(st.roof, 0.9, 0, 3, 0, 11); for (let k = 1; k < N - 1; k += 2) { const q = [poly[0], poly[k], poly[k + 1], poly[Math.min(k + 2, N - 1)]]; S.quad(q.map((p) => [p[0], y0 + v1, p[1]]), [0, 1, 0], q.map((p) => [p[0], p[1]]), at); }
      rects.push({ x0: ax, x1: bx, z0: az, z1: bz, h: v1, lum: st.k === 0 ? 0.16 : (st.col[0] + st.col[1] + st.col[2]) / 3 * 0.8, occ: st.occ * 0.8 }); return { x0: ax, x1: bx, z0: az, z1: bz, v: v1 };
    };
    const parapet = (e, v, x) => { const h = x.par ?? st.par; if (h <= 0) return; const t = 0.28, { p, q, T, N, W } = e, P = [p, q, [q[0] - N[0] * t, q[1] - N[1] * t], [p[0] - N[0] * t, p[1] - N[1] * t]], at = plain(st.pcap, st.k ? 0.85 : 0.35, st.k ? 0 : 0.7, 0), a = y0 + v, c = a + h, w = (A, B, n2) => S.quad([[A[0], a, A[1]], [B[0], a, B[1]], [B[0], c, B[1]], [A[0], c, A[1]]], n2, [[0, v], [W, v], [W, v + h], [0, v + h]], at);
      w(P[0], P[1], [N[0], 0, N[1]]); w(P[2], P[3], [-N[0], 0, -N[1]]); S.quad([[P[0][0], c, P[0][1]], [P[1][0], c, P[1][1]], [P[2][0], c, P[2][1]], [P[3][0], c, P[3][1]]], [0, 1, 0], [[0, 0], [W, 0], [W, t], [0, t]], at); };
    const obox = (e, u0, u1, v0, v1, o0, o1, at) => { const { p, T, N } = e, w = (u, o) => [p[0] + T[0] * u + N[0] * o, p[1] + T[1] * u + N[1] * o], a = y0 + v0, c = y0 + v1, A = w(u0, o1), B = w(u1, o1), C = w(u1, o0), G = w(u0, o0), f = (P, Q, n2, L) => S.quad([[P[0], a, P[1]], [Q[0], a, Q[1]], [Q[0], c, Q[1]], [P[0], c, P[1]]], n2, [[0, v0], [L, v0], [L, v1], [0, v1]], at);
      f(A, B, [N[0], 0, N[1]], u1 - u0); f(B, C, [T[0], 0, T[1]], o1 - o0); f(G, A, [-T[0], 0, -T[1]], o1 - o0); S.quad([[A[0], c, A[1]], [B[0], c, B[1]], [C[0], c, C[1]], [G[0], c, G[1]]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], at); S.quad([[G[0], a, G[1]], [C[0], a, C[1]], [B[0], a, B[1]], [A[0], a, A[1]]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], at); };
    const cornice = (e, v) => { const at = plain(st.trim, 0.8), h = st.cor; obox(e, -h * 0.95 * e.c0, e.W + h * 0.95 * e.c1, v - h * 0.45, v + 0.12, -0.1, h * 0.95, at); obox(e, -h * 0.55 * e.c0, e.W + h * 0.55 * e.c1, v - h * 0.95, v - h * 0.45, -0.1, h * 0.55, plain(st.trim, 0.8, 0, 8)); obox(e, -h * 0.25 * e.c0, e.W + h * 0.25 * e.c1, v - h * 1.7, v - h * 1.5, -0.1, h * 0.25, at); };

    // ---- street level: one quad per shop / lobby bay / service unit, plus piers, fascias, awnings, signs
    const ground = (e) => {
      const ave = Math.abs(e.N[0]) > 0.5, tower = st.k <= 1 && b.h > 55, uw0 = tower ? 4.2 + r() * 1.4 : 5 + r() * 3.2, cnt = Math.max(1, Math.round(e.W / uw0)), uw = e.W / cnt, ph = tower ? 0.28 : 0.32 + r() * 0.14, lob = Math.floor(cnt / 2), lw = r() < 0.5 ? 1 : 2, trim = plain(st.trim, 0.75), pc = st.base, lt = 0.35 + r() * 0.55, sco = r() < (tower ? 0.4 : 0.3) ? 1 : 0; let prev = null;
      for (let k = 0; k < cnt; k++) {
        const t = r(), resi = st.k === 4 || st.k === 5; const main = Math.abs(k - lob) <= lw; let ty = tower ? (main || t < 0.4 ? 7 : 6) : k === lob && !ave ? 8 : t < (ave ? 0.86 : 0.55) ? 6 : 8; const s2 = ty === 7 && main ? seed : Math.floor(r() * 997) + 0.5, top = ty === 7 ? gf - 0.7 : gf - 1.25, ac = vary(r, prev && r() < 0.25 ? prev : pick(r, AC), 0.25), shut = ty === 6 && r() < 0.1 ? 1 : 0, lit = ty === 7 ? (main ? 0.85 : r() < 0.35 ? 0.05 : 0.25 + r() * 0.6) : ty === 6 ? (shut ? 0 : r() < 0.78 ? 0.6 + r() * 0.8 : 0.06) : r() < 0.5 ? 1 : 0, dw = ty === 8 ? 1.1 : 1.0 + (r() < 0.4 ? 0.9 : 0), dx = ph + 0.15 + r() * Math.max(0, uw - 2 * ph - dw - 0.3), temp = ty === 7 && main ? lt : r(), u0 = k * uw, W = uw, sty = ty === 7 ? (main ? u0 : 0) : ty === 8 ? (resi && k === lob ? 0 : r() < 0.35 ? 1 : r() < 0.6 ? 2 : 3) : r() < 0.45 ? 0 : r() < 0.6 ? 1 : 2; prev = ac;
        const P = (u) => [e.p[0] + e.T[0] * u, e.p[1] + e.T[1] * u], A = P(u0), B = P(u0 + W);
        S.quad([[A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y0 + gf, B[1]], [A[0], y0 + gf, A[1]]], [e.N[0], 0, e.N[1]], [[0, 0], [W, 0], [W, gf], [0, gf]], [[W, 0, gf, shut], [dx, dw, s2, ty], [...ac, lit], [ty === 7 ? (main ? e.W : W) : 0.35 + r() * 0.35, top, ph, 0.28], [st.bmat, sty, temp, st.tone], [...pc, gf]]);
        const c = u0 + W / 2, L = D.big, sm = D.small, lc = temp < 0.55 ? [1, 0.72, 0.42] : [1, 0.9, 0.76];
        if (ty === 6) {
          const fw = W - 2 * ph - 0.06, aw = !shut && r() < 0.36, sgH = Math.min(0.72, fw / 4.6), sign = (signNo = (signNo + 7) % 32), sc = pick(r, SG), box2 = r() < 0.32;
          put(L, e, c, gf - 0.78, 0.1, fw, 0.86, 0.24, ac, 1); put(L, e, c, gf - 1.24, 0.13, fw, 0.07, 0.32, st.frame, 1);
          put(L, e, c, gf - 0.78, 0.25, sgH * 4, sgH, 0.07, sc, 4, sign, lit > 0.1 || r() < 0.4 ? 1 : 0, box2 ? 1 : -1);
          if (aw) { const co = r() < 0.5 ? ac : vary(r, pick(r, AC), 0.3), sl = 1.02, an = 0.52; put(L, e, c, gf - 1.5, 0.42, fw, 0.03, sl, co, 2, r() < 0.5 ? 1 : 0, 0, 0, an); put(L, e, c, gf - 1.86, 0.87, fw, 0.24, 0.02, co, 2, r() < 0.5 ? 1 : 0); }
          if (r() < 0.3) { const ic = Math.floor(r() * 8), bc = pick(r, SG); put(L, e, u0 + ph * 0.5, gf - 0.75, 0.68, 0.1, 0.62, 0.62, bc, 4, 40 + ic, 1, r() < 0.6 ? 1 : -1); put(sm, e, u0 + ph * 0.5, gf - 0.4, 0.5, 0.04, 0.04, 1.0, [0.02, 0.02, 0.02], 1); }
          if (lit > 0.1) { glowQ(e, c, 0.02, 1.9, W * 0.92, 3.6, lc, 0.34 * lit, 0); }
        } else if (ty === 7) { if (k === lob) { put(L, e, c, 3.35, 0.45, W - 0.2, 0.16, 1.05, [0.04, 0.04, 0.045], 1); put(L, e, c, 3.26, 0.45, W - 0.5, 0.03, 0.85, [1, 0.85, 0.65], 5, 0, 3); const sg = pick(r, [3, 19, 30, 1, 24, 16]); put(L, e, c, gf - 0.36, 0.22, 2.2, 0.5, 0.06, [1, 0.93, 0.82], 4, sg, 1, -1); } glowQ(e, c, 0.02, 1.9, W, 3.8, [1, 0.82, 0.6], 0.3 * lit, 0); }
        else { if (sty === 0) { put(L, e, dx + u0 + dw / 2, 3.3, 0.42, dw + 1.1, 0.14, 1.0, ac, 1); glowQ(e, u0 + dx + dw / 2, 0.02, 1.2, 3, 2.4, [1, 0.72, 0.42], 0.5, 0); } if (lit) put(sm, e, dx + u0 + dw / 2, 2.75, 0.08, 0.28, 0.16, 0.16, [1, 0.75, 0.45], 5, 0, 5); }
        if (ty !== 8) for (const s of [0, 1]) put(sm, e, u0 + (s ? W - ph : ph), top / 2, 0.02, 0.09, top, 0.1, st.frame, 1);
      }
      for (let k = 0; k <= cnt; k++) { const u = Math.max(ph * 0.5, Math.min(e.W - ph * 0.5, k * uw)), big = tower ? 0.44 : 0.36; put(D.big, e, u, (gf - 0.3) / 2, big / 2, ph * 1.55, gf - 0.3, big, pc, st.bmat === 4 ? 1 : 0, st.bmat === 4 ? 0 : st.bmat); if (!tower) { put(D.big, e, u, 0.3, big / 2 + 0.03, ph * 1.55 + 0.1, 0.6, big, st.base.map((v) => v * 0.7), 0, st.bmat === 4 ? 6 : st.bmat); put(D.small, e, u, gf - 0.5, big / 2 + 0.03, ph * 1.55 + 0.12, 0.22, big, st.trim, 0, st.trimMat); }
        if (sco) { put(D.small, e, u, 3.2, big + 0.07, 0.1, 0.3, 0.1, [1, 0.74, 0.44], 5, 0, 2.5); glowQ(e, u, 2.2, big + 0.012, ph * 1.5, 2.8, [1, 0.72, 0.42], 0.5, 1); } }
      obox(e, -0.42 * e.c0, e.W + 0.42 * e.c1, gf - 0.3, gf + 0.12, -0.1, 0.42, trim); obox(e, -0.24 * e.c0, e.W + 0.24 * e.c1, gf + 0.12, gf + 0.26, -0.1, 0.24, trim);
    };
    function glowQ(e, u, v, o, su, sd, col, em, vert) { const { p, T, N } = e; glow.m.push(T[0] * su, 0, T[1] * su, 0, vert ? 0 : -N[0] * sd, vert ? sd : 0, vert ? 0 : -N[1] * sd, 0, N[0], vert ? 0 : 1, N[1], 0, p[0] + T[0] * u + N[0] * o, y0 + v, p[1] + T[1] * u + N[1] * o, 1); glow.c.push(col[0] * em, col[1] * em, col[2] * em); glow.k.push(vert); glow.n++; }

    // ---- relief on the lower floors: sills, string courses, balconies, air conditioners, fire escapes, drain pipes
    const relief = (e, f0, f1, street) => {
      if (st.k === 0 || !e.cnt || e.W < 5) return; const L = D.big, sm = D.small, { m, bay, cnt } = e, dark = [0.025, 0.025, 0.028], w = bay - 2 * st.ox;
      if (st.str) for (let fl = f0 + 1; fl < f1; fl += st.str) put(L, e, e.W / 2, V(fl), 0.06, e.W, 0.28, 0.24, st.trim, 0, st.trimMat);
      if (st.k >= 2 && st.sp < 0.5) for (let fl = f0; fl < Math.min(f1, 5); fl++) for (let k = 0; k < cnt; k++) { const c = m + (k + 0.5) * bay; put(sm, e, c, V(fl) + st.y0 - 0.06, 0.05, w + 0.24, 0.13, 0.22, st.trim, 0, st.trimMat); if (st.lin) put(sm, e, c, V(fl) + st.y1 + 0.12, 0.02, w + 0.36, 0.26, 0.1, st.trim, 0, st.trimMat);
        if (st.ac && r() < st.ac) { put(sm, e, c - w * 0.12, V(fl) + st.y0 + 0.24, 0.02, 0.66, 0.44, 0.62, [0.42, 0.41, 0.38], 1, 1); } }
      if (st.k === 1 && st.fin) for (let k = 0; k <= cnt; k++) put(L, e, m + k * bay, (V(f0) + V(Math.min(f1, 14))) / 2, 0.14, 0.16, V(Math.min(f1, 14)) - V(f0), 0.3, st.col, 1);
      if (st.bal) { const step = st.bal, ofs = Math.floor(r() * step); for (let k = ofs; k + 1 < cnt; k += step) for (let fl = f0; fl < f1; fl++) { const c = m + (k + 1) * bay, bw = bay * 1.86, v = V(fl); put(L, e, c, v - 0.02, 0.46, bw, 0.2, 0.98, st.trim, 0, st.trimMat); put(L, e, c, v + 0.62, 0.92, bw, 0.98, 0.05, st.balc, st.balm); for (const s of [-1, 1]) put(L, e, c + s * bw * 0.5, v + 0.62, 0.48, 0.05, 0.98, 0.9, st.balc, st.balm); put(sm, e, c, v + 1.14, 0.92, bw + 0.06, 0.05, 0.08, dark, 1); } }
      if (street && st.fe && cnt > 5 && r() < 0.8) { const k = 1 + Math.floor(r() * (cnt - 4)), c = m + (k + 1) * bay, bw = bay * 1.75, top = Math.min(f1, 8); for (let fl = 0; fl < top; fl++) { const v = V(fl) + 0.12; put(L, e, c, v, 0.5, bw, 0.07, 0.96, dark, 6); for (const h of [0.35, 0.65, 0.95]) { put(L, e, c, v + h, 0.96, bw, 0.035, 0.035, dark, 1); for (const s of [-1, 1]) put(sm, e, c + s * bw / 2, v + h, 0.5, 0.035, 0.035, 0.95, dark, 1); } for (let q = 0; q <= 4; q++) put(sm, e, c + (q / 4 - 0.5) * bw, v + 0.5, 0.96, 0.04, 1, 0.04, dark, 1);
        if (fl < top - 1) { const rise = fh, run = bw * 0.72, len = Math.hypot(rise, run), a = Math.atan2(rise, run) * (fl % 2 ? -1 : 1), ca = Math.cos(a), sa = Math.sin(a); for (const o of [0.36, 0.76]) { L.m.push(e.T[0] * ca * len, sa * len, e.T[1] * ca * len, 0, -e.T[0] * sa * 0.16, ca * 0.16, -e.T[1] * sa * 0.16, 0, e.N[0] * 0.05, 0, e.N[1] * 0.05, 0, e.p[0] + e.T[0] * c + e.N[0] * o, y0 + v + rise / 2, e.p[1] + e.T[1] * c + e.N[1] * o, 1); L.c.push(...dark); L.k.push(1, 0, 0, seed); L.n++; }
          for (let q = 1; q < 9; q++) put(sm, e, c + (q / 9 - 0.5) * run * Math.sign(a), v + (q / 9) * rise, 0.56, 0.24, 0.03, 0.4, dark, 1); } } }
      if (street && st.k >= 2 && r() < 0.7) put(sm, e, 0.35, gf + Math.min(f1, 6) * fh / 2, 0.07, 0.11, Math.min(f1, 6) * fh, 0.11, vary(r, [0.07, 0.07, 0.07], 0.4), 1);
    };

    // ---- rooftops
    const roofKit = (R, big) => {
      const w = R.x1 - R.x0, d = R.z1 - R.z0, v = R.v; if (w < 6 || d < 6) return; const ix = (f, s) => R.x0 + 1 + (w - 2 - s) * f, iz = (f, s) => R.z0 + 1 + (d - 2 - s) * f, lv = plain(vary(r, [0.2, 0.2, 0.2], 0.4), 0.6, 0.3, 1);
      const pw = Math.min(w * 0.55, 6 + r() * 8), pd = Math.min(d * 0.5, 5 + r() * 6), ph = big ? 4.5 + r() * 3.5 : 2.8 + r() * 1.6, px = ix(0.2 + r() * 0.6, pw), pz = iz(0.2 + r() * 0.6, pd); box(px, px + pw, v, v + ph, pz, pz + pd, big || r() < 0.3 ? lv : plain(st.pcol, 0.6, 0, seed % 5 < 3 ? 9 : 5)); if (big && r() < 0.6) box(px + pw * 0.2, px + pw * 0.7, v + ph, v + ph + 2 + r() * 2, pz + pd * 0.2, pz + pd * 0.8, lv);
      O = K;
      for (let k = 0, c = 2 + Math.floor(r() * (big ? 7 : 5)); k < c; k++) { const s = 1.2 + r() * 2.4, s2 = 1.1 + r() * 1.6, x = ix(r(), s), z = iz(r(), s2), h = 0.9 + r() * 1.3; box(x, x + s, v, v + h, z, z + s2, plain(vary(r, [0.36, 0.36, 0.35], 0.35), 0.5, 0.4, r() < 0.6 ? 1 : 0)); }
      for (let k = 0, c = Math.floor(r() * 5); k < c; k++) { const x = ix(r(), 1), z = iz(r(), 1); box(x, x + 0.3, v, v + 0.8 + r() * 1.4, z, z + 0.3, plain([0.25, 0.25, 0.25], 0.5, 0.5), true); };
      if (b.h < 110 && w > 9 && d > 9) { // supply duct from the plant room, extract fan, skylight, pipe runs on sleepers
        const t = rng((b.seed ^ 0x77aa1) >>> 0), zn = plain(vary(t, [0.4, 0.41, 0.41], 0.2), 0.42, 0.5), dl = Math.min(w - 4, 3 + t() * 6), dx = R.x0 + 1.5 + (w - 3 - dl) * t(), dz = R.z0 + 1.5 + (d - 4) * t(), cx = R.x0 + 2 + (w - 4) * t(), cz = R.z0 + 2 + (d - 4) * t();
        box(dx, dx + dl, v + 0.35, v + 0.95, dz, dz + 0.7, zn); box(dx + dl - 0.7, dx + dl, v, v + 1.5, dz + 0.7, dz + 1.4, zn); cyl(cx, cz, v, v + 0.9, 0.55, 0.62, zn, 6);
        const kx = R.x0 + 1.5 + (w - 5) * t(), kz = R.z0 + 1.5 + (d - 5) * t(); box(kx, kx + 2.4, v, v + 0.55, kz, kz + 1.5, plain([0.1, 0.12, 0.13], 0.12, 0.9)); box(R.x0 + 0.6, R.x1 - 0.6, v + 0.16, v + 0.28, cz + 1, cz + 1.12, plain([0.22, 0.21, 0.19], 0.6, 0.3), false);
      }
      if (!big && st.k >= 2 && b.h > 22 && b.h < 95 && r() < 0.42) { const tr = 1.5 + r() * 0.7, tx = ix(r(), tr * 2) + tr, tz = iz(r(), tr * 2) + tr, lg = 2.5 + r() * 3.5, th = 3 + r() * 1.4, wd = plain(vary(r, [0.13, 0.09, 0.06], 0.3), 0.9, 0, 5), sd = plain([0.05, 0.05, 0.05], 0.7, 0.4); for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(tx + a * tr * 0.65 - 0.09, tx + a * tr * 0.65 + 0.09, v, v + lg, tz + c * tr * 0.65 - 0.09, tz + c * tr * 0.65 + 0.09, sd); box(tx - tr * 0.85, tx + tr * 0.85, v + lg - 0.2, v + lg, tz - tr * 0.85, tz + tr * 0.85, sd); cyl(tx, tz, v + lg, v + lg + th, tr, tr * 0.96, wd, 14); cyl(tx, tz, v + lg + th, v + lg + th + 1.1, tr * 1.08, 0.05, sd, 14); } O = S;
    };
    const mast = (x, z, v, h) => { const at = plain([0.3, 0.3, 0.31], 0.5, 0.5); cyl(x, z, v, v + h * 0.45, 0.55, 0.4, at, 6); cyl(x, z, v + h * 0.45, v + h * 0.8, 0.32, 0.2, at, 6); cyl(x, z, v + h * 0.8, v + h, 0.12, 0.06, at, 5); red(x, z, v + h); red(x, z, v + h * 0.45); };
    const red = (x, z, v) => box(x - 0.28, x + 0.28, v, v + 0.5, z - 0.28, z + 0.28, plain([1, 0.03, 0.015], 0.5, 0, 4, 1));
    const corners = (R) => { const v = R.v + st.par; for (const [x, z] of [[R.x0 + 0.5, R.z0 + 0.5], [R.x1 - 0.5, R.z1 - 0.5]]) red(x, z, v); };

    box(F.x0, F.x1, -0.6, 0.02, F.z0, F.z1, plain([0.1, 0.1, 0.1]), true); // skirt below the pavement: no light leaks under the walls at low sun
    // ---- polygons
    const sf = side.map((s) => (s ? 0 : 1)), P4 = (R, fl = [2, 2, 2, 2]) => [[R.x0, R.z1, fl[0]], [R.x1, R.z1, fl[1]], [R.x1, R.z0, fl[2]], [R.x0, R.z0, fl[3]]];
    const cut = (R, c, seg = 1, mask = 15) => { const o = [], C = [[R.x0, R.z1, 1, -1], [R.x1, R.z1, -1, -1], [R.x1, R.z0, -1, 1], [R.x0, R.z0, 1, 1]]; C.forEach(([x, z, sx, sz], i) => { if (!(mask >> i & 1)) return o.push([x, z, 2]); const cx = x + sx * c, cz = z + sz * c, a0 = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][i]; for (let k = 0; k <= seg; k++) { const a = a0 - (k / seg) * Math.PI / 2, last = k === seg; o.push([cx + Math.cos(a) * c, cz + Math.sin(a) * c, 2, last || seg === 1 ? 0 : 1]); } }); return o; };
    const inset = (R, s, n2, e, w) => ({ x0: R.x0 + w, x1: R.x1 - e, z0: R.z0 + n2, z1: R.z1 - s }), pin = (R, lo, hi) => { const q = side.map((s) => (s ? lo * r() : hi * (0.6 + 0.6 * r()))); return inset(R, q[0], q[2], q[1], q[3]); }, wd = F.x1 - F.x0, dp = F.z1 - F.z0;

    if (st.k <= 1 && n > 12 && wd > 18 && dp > 18) { // towers: podium + shaft variants
      const pf = Math.min(n - 6, 2 + Math.floor(r() * 5)), T0 = pin(F, 5, 4.5), form = r(), glow2 = r() < 0.25 ? -(0.4 + r() * 0.8) : 0, big = { par: st.k ? 1.2 : 1.2 + r() * 1.2 }; tier(P4(F, sf), -1, pf, { relief: 1 }); const tw = T0.x1 - T0.x0, td = T0.z1 - T0.z0; let top;
      if (form < 0.2) { top = tier(cut(T0, 2.5 + r() * 4, 1), pf, n, { ...big, glow: glow2 }); }
      else if (form < 0.36) { top = tier(cut(T0, 5 + r() * 4, 5), pf, n, { ...big, glow: glow2 }); }
      else if (form < 0.56) { const h2 = Math.round(n * (0.62 + r() * 0.22)), a = tw * (0.4 + r() * 0.2), sw = r() < 0.5, g = 1.6 + r() * 1.6; const A = { ...T0, x1: T0.x0 + a }, B = { ...T0, x0: T0.x0 + a, z0: T0.z0 + g, z1: T0.z1 - g }; const t1 = tier(P4(A), pf, sw ? n : h2, { ...big, glow: sw ? glow2 : 0 }), t2 = tier(P4(B), pf, sw ? h2 : n, { ...big, glow: sw ? 0 : glow2 }); top = sw ? t1 : t2; roofKit(sw ? t2 : t1, 1); }
      else if (form < 0.76) { const h1 = Math.round(n * (0.4 + r() * 0.2)), h2 = Math.round(n * (0.7 + r() * 0.12)); tier(P4(T0), pf, h1, big); const T1 = inset(T0, 2.2 + r() * 2, 2 + r() * 2, 0, 0); tier(P4(T1), h1, h2, big); const T2 = inset(T1, 0, 0, 2.5 + r() * 2, 2.5 + r() * 2); top = tier(P4(T2), h2, n, { ...big, glow: glow2 }); }
      else { const nw = 2 + r() * 2, nd = 1.5 + r() * 1.5, d2 = tw > td; const core = d2 ? inset(T0, nd, nd, 0, 0) : inset(T0, 0, 0, nd, nd), halfs = d2 ? [{ ...T0, x1: (T0.x0 + T0.x1) / 2 - nw / 2 }, { ...T0, x0: (T0.x0 + T0.x1) / 2 + nw / 2 }] : [{ ...T0, z1: (T0.z0 + T0.z1) / 2 - nw / 2 }, { ...T0, z0: (T0.z0 + T0.z1) / 2 + nw / 2 }]; const m2 = d2 ? { ...core, x0: halfs[0].x1, x1: halfs[1].x0 } : { ...core, z0: halfs[0].z1, z1: halfs[1].z0 }; const dn = Math.round(r() * 5); tier(P4(halfs[0]), pf, n - dn, { ...big, glow: glow2 }); top = tier(P4(halfs[1]), pf, n, { ...big, glow: glow2 }); tier(P4(m2), pf, n + 1, { col: st.k ? [0.05, 0.05, 0.055] : [0.06, 0.07, 0.08] }); }
      if (r() < 0.45 && n > 24) { const c = inset(top, 3, 3, 3, 3); if (c.x1 - c.x0 > 6 && c.z1 - c.z0 > 6) { box(c.x0, c.x1, top.v, top.v + 5 + r() * 5, c.z0, c.z1, plain(r() < 0.5 ? [0.06, 0.065, 0.07] : [0.28, 0.28, 0.28], 0.4, 0.6, 2, r() < 0.5 ? 0.5 : 0)); } } else roofKit(top, 1);
      if (b.h > 120) { corners(top); if (r() < 0.55) mast((top.x0 + top.x1) / 2, (top.z0 + top.z1) / 2, top.v + 4, 14 + r() * 28); }
      if (st.k === 0 && r() < 0.16 && b.h > 90) { const lc = pick(r, [[1, 0.8, 0.55], [0.6, 0.8, 1], [0.35, 0.6, 1]]); for (const [x, z] of [[top.x0, top.z1], [top.x1, top.z1], [top.x1, top.z0], [top.x0, top.z0]]) if (form >= 0.36) box(x - 0.12, x + 0.12, V(pf), top.v + 1, z - 0.12, z + 0.12, plain(lc, 0.5, 0, 6, 1)); }
    } else if (st.k === 3 && n > 9) { // deco: stepped ziggurat with floodlit crown
      let R = F, f0 = -1, fl = sf, f = Math.round(n * (0.38 + r() * 0.14)); const g = r() < 0.65 ? 0.5 + r() * 0.8 : 0; tier(P4(F, fl), -1, f, {}); const steps = 2 + Math.floor(r() * 2); f0 = f;
      for (let k = 0; k < steps; k++) { const q = 1.6 + r() * 1.8, z = side.map((s) => (s ? q : k ? q : 3 + r() * 2)); const R2 = inset(R, z[0], z[2], z[1], z[3]); if (R2.x1 - R2.x0 < 8 || R2.z1 - R2.z0 < 8) break; R = R2; f = k === steps - 1 ? n : Math.min(n - 1, f0 + Math.max(2, Math.round((n - f0) * (0.42 + r() * 0.2)))); if (f <= f0) break; tier(P4(R), f0, f, { glow: g, relief: k === 0 ? 1 : 0 }); f0 = f; }
      let v = V(f0); for (let k = 0; k < 3 && R.x1 - R.x0 > 7 && R.z1 - R.z0 > 7; k++) { R = inset(R, 1.7, 1.7, 1.7, 1.7); const h = 2.6 + r() * 1.6; box(R.x0, R.x1, v, v + h, R.z0, R.z1, [[1, v, v + h, 1], [1, 0, seed, 10], [...st.col, 0], [0.85, 0, 7, g], [0, 0, 0, 0], [0, 0, 0, gf]], true); { const at = plain(st.roof, 0.9, 0, 3, 0, 11); S.quad([[R.x0, y0 + v + h, R.z1], [R.x1, y0 + v + h, R.z1], [R.x1, y0 + v + h, R.z0], [R.x0, y0 + v + h, R.z0]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], at); } v += h; } const mx = (R.x0 + R.x1) / 2, mz = (R.z0 + R.z1) / 2; if (b.h > 80) mast(mx, mz, v, 10 + r() * 16); else cyl(mx, mz, v, v + 5 + r() * 4, 0.8, 0.05, plain([0.12, 0.16, 0.13], 0.5, 0.6), 8);
    } else { // street wall buildings: full lot, optional rear yard and top-floor setback
      const yard = n > 4 && r() < 0.6 && !(side[0] && side[2]), back = !side[0] ? 0 : 2, yd = 4 + r() * 3, low = yard ? Math.min(n - 2, 1 + Math.floor(r() * 2)) : 0, set = n > 6 && r() < 0.45 ? 1 + Math.floor(r() * 2) : 0; let R;
      const body = yard && dp > 22 ? inset(F, back === 0 ? yd : 0, back === 2 ? yd : 0, 0, 0) : F, bf = [...sf]; if (body !== F) { bf[back] = 2; const y = inset(F, back === 0 ? 0 : dp - yd, back === 2 ? 0 : dp - yd, 0, 0); tier(P4(y, sf.map((s, i) => (i === (back + 2) % 4 ? 2 : s))), -1, low, { par: 0.6, crown: 0 }); }
      R = tier(P4(body, bf), -1, n - set, {}); if (set) { const c = inset(body, ...[0, 2, 1, 3].map((i) => (side[i] ? 2.2 + r() * 1.5 : 0))); R = tier(P4(c, sf.map((s) => (s ? 1 : 2))), n - set, n, { crown: r() < 0.4 ? 1 : 0 }); } roofKit(R, b.h > 60); if (b.h > 95) corners(R);
    }
  }
  return { shells, clutter, near, glow, rects };
}

// Every block has a character of its own (never the one next door): its stone, brick or paint, the colour of its trims, frames and bases, and how its windows are spaced.
// It draws from its own random stream, so shapes, shops and signs stay what style() made them. Wall sets: see wallset.js.
const GR = [[0.115, 0.1, 0.092], [0.2, 0.19, 0.185], [0.15, 0.095, 0.08], [0.06, 0.06, 0.065], [0.27, 0.25, 0.235]], PA = [[0.5, 0.45, 0.36], [0.36, 0.4, 0.39], [0.52, 0.5, 0.46], [0.42, 0.28, 0.2], [0.27, 0.33, 0.36], [0.5, 0.4, 0.24], [0.34, 0.16, 0.12]], LI = [[0.47, 0.42, 0.34], [0.42, 0.39, 0.34], [0.52, 0.49, 0.43], [0.4, 0.34, 0.26]];
const CHAR = [
  { mats: [2, 2, 0], cols: [LI, LI, BR], trim: LI, base: 6, frame: [0.035, 0.028, 0.02], tone: [0.36, 0.64], ox: 1.12 }, // limestone and bronze
  { mats: [0, 1, 0], cols: [BR, BR, BR], trim: [[0.2, 0.12, 0.085], [0.36, 0.31, 0.24]], base: 2, frame: [0.02, 0.02, 0.022], tone: [0, 0.3], ox: 1 }, // brick and brownstone
  { mats: [3, 5, 3], cols: [CO, PA, CO], trim: CO, base: 3, frame: [0.3, 0.29, 0.27], tone: [0.66, 0.84], ox: 0.85 }, // concrete and white frames
  { mats: [6, 1, 6], cols: [GR, [BR[1], BR[4]], GR], trim: GR, base: 6, frame: [0.02, 0.02, 0.022], tone: [0, 0.3], ox: 0.94 }, // granite and black metal
  { mats: [5, 1, 5], cols: [PA, [BR[5], BR[3]], PA], trim: [[0.5, 0.48, 0.43], [0.4, 0.36, 0.3]], base: 5, frame: [0.03, 0.05, 0.045], tone: [0.86, 1], ox: 1.06 }, // paint and pale brick
];
function character(s, b, bk) {
  const r = rng((b.seed ^ 0x2c1b3c6d) >>> 0), c = CHAR[(((bk.i * 2 + bk.j * 3 + (bk.grid === 'downtown' ? 0 : 1)) % 5) + 5) % 5], k = s.k, own = r() < (k === 0 ? 0.6 : 0.68), v = Math.floor(r() * 3); s.frame = vary(r, r() < 0.75 ? c.frame : s.frame, 0.2); if (r() < 0.75) s.tone = c.tone[0] + r() * (c.tone[1] - c.tone[0]);
  if (own && k) { const old = s.col; s.mat = k === 1 && s.fin && r() < 0.5 ? 4 : c.mats[v]; if (s.mat !== 4) s.col = vary(r, pick(r, c.cols[v]), 0.14); s.trim = r() < 0.7 ? vary(r, pick(r, c.trim), 0.12) : s.col.map((x) => x * 0.86); s.pcap = s.trim.map((x) => x * 0.9); if (s.sp < 0.5) s.ox = Math.min(s.ox * c.ox, s.bay * 0.32); if (s.base === old) { s.base = s.col; s.bmat = s.mat === 4 ? 6 : s.mat; } }
  if (r() < (k <= 1 ? 0.7 : 0.5)) { s.bmat = c.base; s.base = vary(r, pick(r, c.base === 6 ? GR : c.base === 2 ? LI : c.base === 3 ? CO : PA), 0.12); if (k > 1 && c.base === 6) s.base = s.base.map((x) => x * 1.15); }
  s.trimMat = s.mat === 6 ? 6 : s.mat === 3 || s.mat === 5 ? 5 : 2; return s;
}

function style(b, r) {
  const k = KIND[b.kind], s = { k, fh: 3.6, gf: 5, bay: 2.6, mg: 0.6, ox: 0.6, y0: 0.8, y1: 2.7, rv: 0.22, mat: 0, occ: 0.25, sp: 0, tone: r(), col: [0.3, 0.3, 0.3], par: 1.0, cor: 0, res: 0, roof: vary(r, pick(r, [[0.1, 0.1, 0.1], [0.2, 0.195, 0.185], [0.32, 0.31, 0.29], [0.07, 0.07, 0.075]]), 0.2), frame: pick(r, [[0.02, 0.02, 0.022], [0.05, 0.035, 0.025], [0.3, 0.29, 0.27], [0.03, 0.05, 0.045]]) }, q = r();
  if (k === 0) { Object.assign(s, { fh: 3.8 + r() * 0.4, gf: 6.4 + r() * 1.8, bay: q < 0.5 ? 1.5 : q < 0.8 ? 1.8 : 3, mg: 0.05, ox: 0.035 + (r() < 0.3 ? 0.07 : 0), y0: 0.2, y1: 2.95, rv: 0.06 + r() * 0.1, mat: 4, occ: 0.25 + r() * 0.2, sp: 1, col: vary(r, pick(r, GL), 0.15), par: 1.5 }); s.pcap = pick(r, [ME[0], ME[1], ME[2]]); s.trim = pick(r, [ME[0], ME[1], ME[2]]); s.base = pick(r, [ME[0], ME[2], ST[1], ST[3]]); s.bmat = s.base === ST[1] || s.base === ST[3] ? 2 : 4; }
  else if (k === 1) { const c = r() < 0.5; s.fh = 3.7 + r() * 0.35; s.gf = 5.8 + r() * 1.4; s.occ = 0.25 + r() * 0.22; if (q < 0.34) Object.assign(s, { bay: 1.6, ox: 0.04, mg: 0.5, y0: 0.95, y1: 2.85, rv: 0.16 }); else if (q < 0.68) Object.assign(s, { bay: 2.8 + r() * 0.6, ox: 0.3 + r() * 0.15, mg: 0.3, y0: 0.55, y1: 3.05, rv: 0.4 }); else Object.assign(s, { bay: 1.5 + r() * 0.5, ox: 0.18, mg: 0.4, y0: 0.7, y1: 3.0, rv: 0.3, sp: 2, fin: 1 }); s.mat = c ? (r() < 0.5 ? 3 : 2) : 4; s.col = vary(r, pick(r, c ? (r() < 0.5 ? CO : ST) : ME)); s.trim = s.col.map((v) => v * 0.9); s.base = r() < 0.5 ? s.col : pick(r, [ST[3], [0.06, 0.06, 0.065], ST[1]]); s.bmat = 2; }
  else if (k === 2) { const br = r() < 0.68; Object.assign(s, { fh: 3.5 + r() * 0.4, gf: 4.9 + r() * 0.7, bay: 2.2 + r() * 0.9, ox: 0.55 + r() * 0.15, y0: 0.75, y1: 2.65 + r() * 0.2, mat: br ? (r() < 0.6 ? 0 : 1) : 2, col: vary(r, pick(r, br ? BR : ST)), occ: 0.2 + r() * 0.14, res: 0.5, cor: 0.5 + r() * 0.5, lin: br, str: r() < 0.6 ? 2 + Math.floor(r() * 3) : 0, ac: r() < 0.4 ? 0.12 : 0, fe: br && r() < 0.6 }); }
  else if (k === 3) { Object.assign(s, { fh: 3.55 + r() * 0.3, gf: 5.2 + r() * 1.2, bay: 2 + r() * 0.8, mg: 0.9, ox: 0.42 + r() * 0.18, y0: 0.85, y1: 2.85, rv: 0.32, sp: 2, mat: r() < 0.7 ? 2 : 1, col: vary(r, pick(r, r() < 0.7 ? ST : [BR[3], BR[5], BR[2]])), occ: 0.2 + r() * 0.16, res: 0.3, cor: 0, par: 1.3 }); }
  else if (k === 4) { const md = q < 0.45; Object.assign(s, { fh: 3.15 + r() * 0.25, gf: 4.8 + r() * 0.6, bay: md ? 2.6 + r() * 0.5 : 2.3 + r() * 0.8, ox: md ? 0.3 : 0.5 + r() * 0.12, y0: md ? 0.25 : 0.8, y1: 2.5, mat: md ? (r() < 0.6 ? 3 : 5) : r() < 0.7 ? 0 : 1, col: vary(r, pick(r, md ? CO : BR)), occ: 0.2 + r() * 0.12, res: 1, bal: md ? 3 + Math.floor(r() * 2) : r() < 0.25 ? 4 : 0, ac: md ? 0 : 0.2, lin: !md && r() < 0.5, str: !md && r() < 0.3 ? 4 : 0, fe: !md && r() < 0.3, cor: !md && r() < 0.4 ? 0.45 : 0 }); }
  else { const br = r() < 0.7; Object.assign(s, { fh: 3.5 + r() * 0.4, gf: 4.7 + r() * 0.5, bay: 2.1 + r() * 0.8, ox: 0.5 + r() * 0.1, y0: 0.7, y1: 2.65, mat: br ? 0 : 5, col: vary(r, br ? pick(r, BR) : pick(r, [[0.42, 0.38, 0.3], [0.3, 0.33, 0.33], [0.4, 0.27, 0.2], [0.16, 0.2, 0.22]])), occ: 0.2 + r() * 0.12, res: 1, cor: 0.4 + r() * 0.5, lin: r() < 0.6, ac: 0.1, fe: br && r() < 0.4 }); }
  s.trim ||= vary(r, r() < 0.6 ? pick(r, ST) : s.col.map((v) => v * 0.8), 0.1); s.pcap ||= s.col.map((v) => v * 0.9); s.base ||= r() < 0.5 ? s.trim : s.col; s.bmat ??= s.base === s.col ? s.mat : 2; if (s.bmat > 3.5 && k) s.bmat = 2;
  s.pcol = vary(r, k <= 1 ? pick(r, CO) : pick(r, [...CO, BR[4], BR[1], BR[6], BR[2]])); s.pmat = s.pcol[0] > s.pcol[2] * 1.6 ? 0 : 3; s.balc = r() < 0.5 ? [0.05, 0.06, 0.065] : vary(r, pick(r, [...ME, ...CO])); s.balm = s.balc[0] < 0.055 ? 3 : 1; s.fh = RND(s.fh); return s;
}
