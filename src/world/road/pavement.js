// Kerbs (granite, chamfered, dropped at crossings), pavements, park ground, quay apron. uv = (metres along the kerb, metres in from the kerb line); info = (type 0 street 1 park 2 apron, ramp, block seed).
import * as THREE from 'three'; import { wetPatch } from './glsl.js'; import { blocks, GRIDS, DOWNTOWN, GROUND_Y as GY, CURB, STREET_HALF, SIDEWALK, avenueHalf, BRIDGE, hash2 } from '../../../shared/layout.js';
const DEFS = /* glsl */ `varying vec3 vInfo; varying vec2 vSD; varying vec3 vPvN;
float edge2(vec2 q, vec2 s, float w, float j) { vec2 e = min(q, s - q); return clamp(1. - min(e.x, e.y) / max(w, j), 0., 1.) * min(1., j / w); } // j = true joint half-width: coverage keeps far joints faint
void frPave(inout vec3 alb) {
  vec2 P = vFrW.xz, sd = vSD, gx = dFdx(P), gy = dFdy(P), fw = abs(gx) + abs(gy), fs = fwidth(sd); float dist = distance(vFrW, cameraPosition), fm = max(length(gx), length(gy)); rdNg = normalize(vPvN); rdNw = rdNg;
  vec4 n1 = texture2D(uNoi, P / 91.), n2 = texture2D(uNoi, P / 19.), n3 = texture2D(uNoi, P / 3.7 + sd * .01); float lodf = smoothstep(.0015, .01, fm), rough = .88, joint = 0., sel = vInfo.z, type = vInfo.x; vec2 nn = vec2(0.);
  float yk = vFrW.y - ${GY.toFixed(2)}; bool face = rdNg.y < .5; vec2 Q = face ? vec2(sd.x, yk) : P;
  vec4 A = aggr(Q, 0., n2.g, face ? vec2(dFdx(sd.x), dFdx(yk)) : gx, face ? vec2(dFdy(sd.x), dFdy(yk)) : gy); float w = max(fw.x, fw.y) * .7, ramp = vInfo.y, wpud = 0., tilt = 0.;
  if (type < .5 && sd.y < .3) { // granite kerb stones
    float L = .92, k = floor(sd.x / L), h = h12(vec2(k, sel * 91.)), j = abs(fract(sd.x / L) - .5) * L - L * .5; joint = clamp(1. + (j + .0) / max(fs.x, .007), 0., 1.) + (face ? 0. : clamp(1. - (.3 - sd.y) / max(fs.y, .012), 0., 1.));
    alb = mix(vec3(.27, .265, .26), vec3(.36, .33, .31), step(.5, sel)) * (.7 + .5 * h) * (.35 + .65 * A.a); alb *= face ? .6 + .4 * smoothstep(.0, .1, yk) : 1.; alb *= 1. - .55 * smoothstep(.45, .8, n3.r) * step(.4, h) * (face || sd.y < .06 ? 1. : .3); // tyre scuffs
    rough = .72; nn = A.rg * .35; wpud = -.35; tilt = .012 * (h - .5);
  } else if (type < 1.5 && !(type > .5)) {
    // slabs: running bond, scored concrete squares, or small setts by block
    float pick = fract(sel * 7.31); vec2 s = pick < .4 ? vec2(.9, .6) : pick < .8 ? vec2(1.52, 1.52) : vec2(.6, .6), g = vec2(sd.x, sd.y - .3); bool band = sd.y < .95 && pick > .4; if (band) s = vec2(.11, .11); g = vSD.y > 4.51 ? P : g; g.x += mod(floor(g.y / s.y), 2.) * s.x * (pick < .4 || band ? .5 : 0.);
    vec2 id = floor(g / s), q = g - id * s; float gw = max(max(fs.x, fs.y) * .8, band ? .008 : .005); joint = edge2(q, s, gw, band ? .008 : .007) * clamp(1.3 - gw / (s.y * .3), 0., 1.); vec3 h = h32(id + floor(sel * 87.));
    vec3 c = pick < .4 ? vec3(.24, .235, .225) : pick < .8 ? vec3(.3, .285, .26) : vec3(.2, .2, .21); if (band) c = vec3(.17, .165, .165); alb = c * (.78 + .42 * h.x) * mix(vec3(1.), vec3(1.05, 1., .92), h.y) * (.45 + .55 * A.a); if (h.z > .95 && !band) alb *= 1.3;
    nn = A.rg * .22 + (h.xy - .5) * (band ? .05 : .014); wpud = (h.z - .5) * .3; tilt = 0.;
    if (ramp > .02 && sd.y > .36 && sd.y < 1.02) { vec2 b = fract(vec2(sd.x, sd.y - .36) / .066) - .5; float r = length(b), fd = clamp(1.7 - gw / .012, 0., 1.), k = smoothstep(.36, .26, r) * fd, on = smoothstep(.45, .6, ramp); alb = mix(alb, vec3(.42, .27, .05) * (.55 + .6 * n3.r) * (.8 + .4 * k), on * .9); nn += b * 2.2 * smoothstep(.4, .3, r) * smoothstep(.12, .3, r) * fd * on; } // tactile blisters
    vec2 gq = P / .43, gi = floor(gq); vec3 gh = h32(gi + 5.); float gr = length(gq - gi - .25 - gh.xy * .5) * .43 + (n3.a - .5) * .01, gs = .008 + .014 * gh.y; alb = mix(alb, gh.x < .5 ? vec3(.07) : vec3(.3, .28, .27), step(gh.z, .34) * clamp((gs - gr) / max(w, .002) + .5, 0., 1.) * .75); // trodden gum
    alb *= 1. - .4 * smoothstep(3.4, 4.5, sd.y) * step(sd.y, 4.6) * (.5 + n3.r); // grime along the building line
  } else if (type < 1.5) { // park: lawn with worn edges and crossing gravel paths
    vec2 q = vSD; float pw = min(min(abs(q.x + sin(q.y * .07) * 5.), abs(q.y + sin(q.x * .06) * 4.)), abs(length(q) - 13.) ) - 1.6 + (n3.r - .5) * .5, pth = smoothstep(.12, -.12, pw);
    float bl = .5 + .5 * n3.g; vec3 gr = mix(vec3(.028, .05, .014), vec3(.075, .085, .03), clamp(n2.r * 1.1 + (A.a - .8) * .5 + (n1.g - .5), 0., 1.)) * (.35 + .65 * A.a) * bl * 1.5; gr = mix(gr, vec3(.075, .058, .038), smoothstep(.9, .0, pw + n2.b * .6 - .2) * .8);
    alb = mix(gr, vec3(.2, .17, .125) * (.4 + .6 * A.a) * (.7 + .6 * n2.g), pth); nn = A.rg * mix(1.3, .5, pth) + (n3.rg - .5) * .25; rough = .95; wpud = -.25 + .3 * pth;
  } else { // quay apron: broom-finished 4 m bays
    vec2 s = vec2(4.), id = floor(Q / s), q = Q - id * s; vec3 h = h32(id); joint = edge2(q, s, max(w, .004), .01) * .8; alb = vec3(.235, .225, .205) * (.9 + .16 * h.x) * (.5 + .5 * A.a); nn = A.rg * .25 + (h.yz - .5) * .008; if (face) alb *= mix(.35, 1., smoothstep(-3.6, -1., yk)); wpud = .1; }
  joint = min(joint, 1.); alb *= (1. - .62 * joint) * (1. + 1.0 * (n1.r - .5)) * (1. + .8 * (n2.b - .5)) * (.8 + .4 * n3.r);
  float st = smoothstep(.62, .85, n2.a + (n3.g - .5) * .3); alb *= 1. - .35 * st;
  // water: slabs drink it (dark damp patches), puddles only in low spots
  float wet = uWet, damp = smoothstep(0., .5, wet) * (.6 + .4 * smoothstep(.3, .6, n2.g + wet - .6)), lvl = wet * .8 - .62 + (n2.r - .5) * 1.7 + (n1.g - .5) * .8 + wpud + joint * .5, film = face ? .25 * damp : smoothstep(-.1, .22, lvl - (A.b - .5) * .7) * smoothstep(.05, .4, wet);
  alb *= mix(1., .5, damp); vec2 und = (n3.ga - .5) * .012; if (rdFx.x > .01 && dist < 25.) und += ripples(P, uTime) * .07 * film * rdFx.x * smoothstep(.02, .005, fm);
  vec2 n = mix(nn * (1. - .3 * damp), und + nn * .12, film); rdNw = normalize(rdNg + (face ? vec3(-rdNg.z, 0., rdNg.x) * n.x + vec3(0., n.y, 0.) : vec3(n.x, 0., n.y))); rdNw.y += tilt;
  rdA = mix(mix(rough * rough, .2 + .1 * lodf, damp * (type == 1. ? .3 : .9)), .045 + .04 * lodf, film); rdRough = sqrt(max(rdA, .06)); rdF0 = mix(.04, .022, film); rdFilm = film; rdSO = mix(1. - .6 * joint, 1., film) * (type == 1. ? mix(.35, 1., film) : 1.) * (face ? .6 : 1.);
}`;
export function pavementGeometries() {
  const chunks = new Map(), get = (k) => chunks.get(k) || chunks.set(k, { p: [], n: [], u: [], i: [], x: [] }).get(k);
  const V = (c, x, y, z, nx, ny, nz, s, d, t, r, e) => (c.p.push(x, y, z), c.n.push(nx, ny, nz), c.u.push(s, d), c.i.push(t, r, e), c.p.length / 3 - 1), F = (c, a, b, p, q) => c.x.push(a, p, b, b, p, q);
  const flat = (c, x0, z0, x1, z1, y, t, e, uv) => { const a = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => V(c, x, y, z, 0, 1, 0, ...uv(x, z), t, 0, e)); F(c, ...a); };
  for (const b of blocks) {
    const c = get(b.grid === 'downtown' ? `d${(b.i / 4) | 0}${(b.j / 5) | 0}` : 'h'), e = hash2(b.seed, 5), R = 0.5, W = b.x1 - b.x0, H = b.z1 - b.z0, st = []; let s = 0;
    const sides = [[b.x0, b.z0, 1, 0, W], [b.x1, b.z0, 0, 1, H], [b.x1, b.z1, -1, 0, W], [b.x0, b.z1, 0, -1, H]];
    for (const [cx, cz, tx, tz, L] of sides) { // inward normal of the side is (-tz, tx)
      const ix = -tz, iz = tx; for (let k = 1; k <= 4; k++) { const a = (k / 4) * Math.PI / 2, ox = -tx * Math.cos(a) - ix * Math.sin(a), oz = -tz * Math.cos(a) - iz * Math.sin(a); st.push({ cor: [cx + (tx + ix) * R, cz + (tz + iz) * R, cx, cz, tx + ix, tz + iz], ox, oz, s: s + (k - 4) * 0.2, r: 0 }); }
      for (const [d, r] of [[0.55, 0], [1.0, 1], [3.2, 1], [3.75, 0], [L / 2, 0], [L - 3.75, 0], [L - 3.2, 1], [L - 1.0, 1], [L - 0.55, 0]]) st.push({ cx, cz, tx, tz, ix, iz, d, L, ox: -ix, oz: -iz, s: s + d, r }); s += L; }
    st.push({ ...st[0], s: st[0].s + s });
    const at = (q, d) => { if (q.cor) { const m = q.cor; return d <= R ? [m[0] + q.ox * (R - d), m[1] + q.oz * (R - d)] : [m[2] + m[4] * d, m[3] + m[5] * d]; } const t = d <= R ? q.d : Math.max(d, Math.min(q.L - d, q.d)); return [q.cx + q.tx * t + q.ix * d, q.cz + q.tz * t + q.iz * d]; };
    let prev = null; for (const q of st) { const h = q.r ? 0.022 : CURB, k = Math.SQRT1_2, up = q.r ? [0, 1, 0] : [0, 1, 0], row = [[0, -0.05, q.ox, 0, q.oz], [0, h - 0.018, q.ox, 0, q.oz], [0, h - 0.018, q.ox * k, k, q.oz * k], [0.02, h, q.ox * k, k, q.oz * k], [0.02, h, ...up], [0.3, h + 0.004 * q.r, ...up], [1.45, CURB, ...up], [SIDEWALK, CURB, ...up]].map(([d, y, nx, ny, nz]) => { const [x, z] = at(q, d); return V(c, x, GY + y, z, nx, ny, nz, q.s, d, 0, q.r, e); });
      if (prev) for (const j of [0, 2, 4, 5, 6]) F(c, prev[j], row[j], prev[j + 1], row[j + 1]); prev = row; }
    const i = b.inner, mx = (i.x0 + i.x1) / 2, mz = (i.z0 + i.z1) / 2; flat(c, i.x0, i.z0, i.x1, i.z1, GY + CURB, b.park ? 1 : 0, e, (x, z) => (b.park ? [x - mx, z - mz] : [x, 5]));
  }
  const c = get('apron'), Y = GY; for (const g of GRIDS) { const l = g.land, X0 = g.xs[0] - avenueHalf(1), X1 = g.xs.at(-1) + avenueHalf(1), zs = [...g.zs].sort((a, b) => a - b), Z0 = zs[0] - STREET_HALF, Z1 = zs.at(-1) + STREET_HALF, B = BRIDGE.halfWidth, T = (x, z) => [x, z]; const f = (a, b, p, q) => flat(c, a, b, p, q, Y, 2, 0.5, T);
    f(l.x0, l.z0, X0, l.z1); f(X1, l.z0, l.x1, l.z1); if (g === DOWNTOWN) { f(X0, l.z0, X1, Z0); f(X0, Z1, -B, l.z1); f(B, Z1, X1, l.z1); } else { f(X0, Z1, X1, l.z1); f(X0, l.z0, -B, Z0); f(B, l.z0, X1, Z0); }
    const wall = (ax, az, bx, bz, nx, nz) => { const L = Math.hypot(bx - ax, bz - az), o = 0.04, v = [[ax, az, 0, 0], [bx, bz, L, 0], [ax, az, 0, 1], [bx, bz, L, 1]].map(([x, z, s, t]) => V(c, x - nx * o, t ? Y : -4, z - nz * o, nx, 0, nz, s, 10, 2, 0, 0.5)); F(c, ...v); };
    wall(l.x0, l.z0, l.x1, l.z0, 0, -1); wall(l.x1, l.z0, l.x1, l.z1, 1, 0); wall(l.x1, l.z1, l.x0, l.z1, 0, 1); wall(l.x0, l.z1, l.x0, l.z0, -1, 0); }
  return [...chunks].map(([k, c]) => { const g = new THREE.BufferGeometry(); g.name = `pavement-${k}`; for (const [n, a, s] of [['position', c.p, 3], ['normal', c.n, 3], ['uv', c.u, 2], ['info', c.i, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.setIndex(c.x); return g; });
}
export const pavementMaterial = (shared, low) => wetPatch(new THREE.MeshStandardMaterial({ color: 0xffffff }), shared, { low, taps: 5, defs: DEFS, vertDefs: 'attribute vec3 info; varying vec3 vInfo; varying vec2 vSD; varying vec3 vPvN;', vert: 'vInfo = info; vSD = uv; vPvN = normal;', color: 'frPave(diffuseColor.rgb);', emissive: 'if (vInfo.x > .5) totalEmissiveRadiance += diffuseColor.rgb * uLamp * (vInfo.x > 1.5 ? vec3(.16, .155, .18) : vec3(.72, .7, .8));' }); // parks and quays lie outside the lamp lattice: glow of the city sky
