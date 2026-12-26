// Asphalt carriageways (bridge deck + city). Everything is evaluated in lane space from the shared layout, so markings, wheel tracks, wear and water agree with where traffic drives.
import * as THREE from 'three'; import { wetPatch } from './glsl.js'; import { BRIDGE, DOWNTOWN as D, HEADLAND as H, GRIDS, GROUND_Y, STREET_HALF, avenueHalf, deckY } from '../../../shared/layout.js';
const f = (n) => Number(n).toFixed(3);
const DEFS = /* glsl */ `
void frRoad(inout vec3 alb, inout vec3 emi) {
  vec2 P = vFrW.xz, gx = dFdx(P), gy = dFdy(P), fw = abs(gx) + abs(gy); float dist = distance(vFrW, cameraPosition), fm = max(length(gx), length(gy));
  vec4 n1 = texture2D(uNoi, P / 173.), n2 = texture2D(uNoi, P / 37.), n3 = texture2D(uNoi, P / 5.3), n4 = texture2D(uNoi, P / .83);
  // ---- lane space: ac = signed offset from the road axis, al = along, xm = metres to the crossing edge
  bool br = abs(P.y) < 900.; float ac = P.x, al = P.y, hw = 13.2, xm = 500., inc = 0., id = 1., inter = 0., wA = fw.x, wL = fw.y; vec2 gA = vec2(gx.x, gy.x), gL = vec2(gx.y, gy.y);
  if (br) { float s = -${f(BRIDGE.rise / 2 * Math.PI / 900)} * sin(P.y * ${(Math.PI / 900).toFixed(8)}); rdNg = normalize(vec3(0., 1., -s)); }
  else {
    bool dn = P.y < 0.; float x0 = dn ? ${f(D.xs[0])} : ${f(H.xs[0])}, x1 = dn ? ${f(D.xs.at(-1))} : ${f(H.xs.at(-1))}, z0 = dn ? ${f(D.zs.at(-1))} : ${f(H.zs[0])}, z1 = dn ? ${f(D.zs[0])} : ${f(H.zs.at(-1))};
    float ax = clamp(floor((P.x - x0) / 120. + .5) * 120. + x0, x0, x1), sz = clamp(floor((P.y - z0) / 100. + .5) * 100. + z0, z0, z1), ha = abs(ax) < 1. ? 13.2 : 9.; vec2 q = P - vec2(ax, sz);
    if (abs(q.x) < ha + .2) { ac = q.x; hw = ha; xm = abs(q.y) - 9.; id = ax * .13 + 5.; inc = step(0., ac * q.y); if (xm < 0.) inter = 1.; }
    else { ac = q.y; al = P.x; hw = 9.; xm = abs(q.x) - ha; id = sz * .17 + 77.; inc = step(ac * q.x, 0.); wA = fw.y; wL = fw.x; vec2 t = gA; gA = gL; gL = t; }
  }
  wA = max(wA, .002); wL = max(wL, .002); float aa = abs(ac), nl = hw > 10. ? 3. : 2., la = aa - 1.4, li = clamp(floor(la / 3.4), 0., nl - 1.), lc = la - (li + .5) * 3.4, inl = step(0., la) * step(la, nl * 3.4), sd = sign(ac);
  float gut = hw - aa, off = 1. - inter, lodn = smoothstep(.012, .004, fm);
  // ---- resurfacing sections: each picks its own asphalt, tone and damage
  float SL = br ? 60. : 41., sk = al / SL + h12(vec2(id, 3.)), si = floor(sk); vec3 sh = h32(vec2(si + sd * .25 * step(.6, h12(vec2(si, id + 9.))), id)); if (inter > .5) sh = h32(vec2(floor(P.x / 60.), floor(P.y / 50.)) + 3.7);
  float seam = min(fract(sk), 1. - fract(sk)) * SL, layer = br ? step(.72, sh.x) : step(.35, sh.x), age = sh.y, sb = si + (fract(sk) < .5 ? -1. : 1.);
  if (inter < .5) { float so = h32(vec2(sb + sd * .25 * step(.6, h12(vec2(sb, id + 9.))), id)).y; age = mix(age, so, .46 * smoothstep(9., 0., seam * (.55 + 1.1 * n3.g + .9 * n2.g))); } // traffic drags dust and rubber over a joint: the tones run into each other instead of stepping within one pixel
  if (br) age = .25 + .35 * age;
  vec4 A = aggr(P, layer, n2.g, gx, gy); float lodf = smoothstep(.0012, .009, fm), ht = A.b + (n4.r - .5) * .16;
  alb = vec3(.93, 1., 1.07) * mix(.05, br ? .076 : .086, age) * mix(vec3(1.), vec3(1.05, 1.01, .95), n1.b * age) * mix(vec3(.98, 1., 1.03), vec3(1.03, 1., .96), smoothstep(.9, 1.7, A.a)) * max(1. + 1.1 * (A.a - 1.), .12) * (1. + .7 * (n1.r - .5)) * (1. + .55 * (n2.r - .5)) * (1. + .45 * (n3.r - .5)) * (1. + .3 * (n4.g - .5));
  vec2 dn2 = A.rg * .85; float rough = .93 - .1 * (1. - age);
  // ---- traffic wear: polished wheel tracks, oil strip between them, rubber and drips where cars queue
  float ln = inl * off, stopz = smoothstep(26., 5., xm) * inc, tw = lc + (n2.b - .5) * .35, track = exp(-sq((abs(tw) - .8) / .3)) * ln, oil = exp(-sq(tw / .42)) * ln;
  if (inter > .5) track = .45 * n2.b;
  alb *= (1. - oil * (.2 + .32 * n3.g + .26 * stopz)) * (1. + track * .16 * age) * (1. - track * .25 * (1. - age)); rough -= track * .17; dn2 *= 1. - .5 * track;
  float skid = step(.82, h12(vec2(si + li * 7., id + sd))) * bar(abs(lc - .1) - .76, .075, wA + .03) * smoothstep(.0, .5, n2.a + stopz * .4 - .42) * (.5 + n3.g) * ln; alb *= 1. - .45 * skid;
  // ---- cracks, sealant, drips from the lane-aligned atlas
  float bump = 0., tar = 0., ck = 0.;
  if (rdFx.y > .5) { vec2 o = floor(h32(vec2(si, id + 2.)).xy * vec2(4., 64.)) / vec2(4., 64.); vec2 u = vec2((ac + 13.6 - 1.4) / 13.6, al / 27.2) + o; vec4 dm = textureGrad(uDmg, u, vec2(gA.x / 13.6, gL.x / 27.2), vec2(gA.y / 13.6, gL.y / 27.2));
    float sharp = mix(.22, .5, lodf), dmg = smoothstep(.2, .8, (br ? .3 : .15 + .85 * sh.z) + (n2.a - .5) * .9); ck = smoothstep(.6 - sharp, .6 + sharp, dm.r + (ht - .5) * .6) * dmg; float tk = smoothstep(.38, .62, n1.a + (sh.x - .5) * .5 + (br ? -.02 : .04)); tar = smoothstep(.5 - sharp * .7, .5 + sharp * .7, dm.g + (ht - .5) * .35 + (n3.a - .5) * .25) * tk;
    float drip = dm.b * smoothstep(-.1, .1, ht - .2) * (.35 + .65 * stopz + .3 * oil); alb *= (1. - .78 * ck) * (1. - .6 * drip); rough = mix(rough, .62, drip * .6); }
  // ---- utility cuts
  { float cl = br ? 47. : 15., ci = floor(al / cl); vec3 r = h32(vec2(ci * 1.7 + sd * 31., id + 13.)); if (r.x < (br ? .22 : .5) && off > .5) { vec3 r2 = h32(vec2(ci + sd * 5., id + 71.)); vec2 hs = vec2(.35 + r2.x * 1.1, .4 + r2.y * r2.y * 4.), c = vec2(1.6 + hs.x + r.y * (hw - 4.4 - 2. * hs.x), (ci + .5) * cl + (r.z - .5) * (cl - 9.)), q = abs(vec2(aa, al) - c) - hs; float s = max(q.x, q.y) + (n3.b - .5) * .05, w = max(wA, wL);
      float in_ = clamp(.5 - s / w, 0., 1.); alb = mix(alb, alb * (r2.z < .6 ? .5 : 1.3) + (r2.z < .6 ? .006 : 0.), in_ * .8); rough = mix(rough, .86, in_); ck *= 1. - in_; tar = max(tar * (1. - in_), bar(s, .035, w) * smoothstep(.25, .45, n3.g + .1) * .9); bump -= in_ * .15 * (r.z - .3); } }
  // ---- shallow potholes with ravelled rims in the wheel tracks and along the gutter joint. They hold the last of the water.
  float hgt = 0., pot = 0.;
  if (!br && off > .5 && rdFx.y > .5 && fm < .25) { float ci = floor(al / 27.); vec3 r = h32(vec2(ci + sd * 43., id + 29.)); if (r.x < .34) { vec2 rs = vec2(.2 + .2 * r.y, .24 + .42 * r.z), c = vec2(r.z < .3 ? hw - .72 : 1.4 + 3.4 * floor(r.y * 7.93 * nl / 8.) + (r.z < .65 ? .9 : 2.5), (ci + .25 + .5 * fract(r.y * 9.7)) * 27.); vec2 q = (vec2(aa, al) - c) / rs; float s = length(q);
      if (s < 2.4) { s += (n3.b - .5) * .8 + (n4.r - .5) * .7 + (ht - .5) * .25; pot = smoothstep(1.02, .92, s) * (1. - tar); float rav = smoothstep(1.8, 1., s) * (1. - pot); hgt -= .03 * smoothstep(1.04, .8, s) * (1. - tar);
        vec4 g = textureGrad(uAsp, vec3(P * .3 + .71, 0.), gx * .3, gy * .3); vec3 bed = mix(vec3(.05, .047, .043), vec3(.125, .123, .119), smoothstep(.45, .7, g.b)) * (.6 + .4 * g.a / .35) * (.7 + .6 * n4.b); // the coarse layer below, with crumbs and dust in it
        alb = mix(alb * max(1. + (A.a - 1.) * .7 * rav, .2) * (1. - .2 * rav), bed, pot) * (1. - .6 * smoothstep(.72, .96, s) * pot); dn2 = mix(dn2 * (1. + .5 * rav), (g.rg * 2. - 1.) * 1.5, pot); rough = min(rough + .1 * pot, 1.); ck *= 1. - pot; } } }
  tar = max(tar, bar(seam, .022, wL) * off * smoothstep(.35, .5, n3.a + .05)); if (aa > 1. && !br) tar = max(tar, 0.);
  alb = mix(alb, vec3(.014, .0145, .016), tar * .92); rough = mix(rough, mix(.68, .44, smoothstep(.5, 1., uLamp)), tar); dn2 *= 1. - .8 * tar; // weathered tar: below .6 a low sun flares on every seam; under lamps it may shine
  // ---- ironwork, joints
  float metal = 0.; vec2 mN = vec2(0.); float hole = 0., solid = 0.; vec3 mc = vec3(.09, .08, .07);
  if (br) {
    float jz = abs(al) > 430. && abs(al) < 520. ? sign(al) * 450. : abs(al) > 880. ? sign(al) * 899.4 : (floor(al / 150.) + .5) * 150., t = al - jz;
    if (abs(t) < .7) { float tooth = (abs(fract(ac / .17) - .5) * 4. - 1.) * .13, fd = clamp(2. - wA / .06, 0., 1.), pl = bar(t, .36, wL), gap = mix(.18, bar(t - tooth, .022, max(wL, wA * 2.)), fd) * step(abs(t), .2); solid = pl; hole = gap; mc = vec3(.2, .19, .18) * (.6 + .8 * n3.r); alb *= 1. - .5 * bar(abs(t) - .4, .05, wL); mN.y += (bar(t - .35, .02, wL) - bar(t + .35, .02, wL)) * .3; }
    vec2 g = vec2(aa - 12.86, (fract(al / 15. + .5) - .5) * 15.); if (abs(g.y) < .5 && abs(g.x) < .3) { float e = bar(g.x, .17, wA) * bar(g.y, .36, wL); solid = max(solid, e); hole = max(hole, bar(g.x, .14, wA) * bar(g.y, .32, wL) * pulse(g.y, .055, .55, wL)); }
  } else if (off > .5) {
    float ci = floor(al / 23.); vec3 r = h32(vec2(ci + sd * 91., id + 51.)); vec2 c = vec2(1.4 + 3.4 * (floor(r.y * nl) + .5) + (r.z - .5) * 1.2, (ci + .3 + .4 * r.z) * 23.), q = vec2(aa, al) - c; float rr = length(q), w = max(wA, wL);
    if (r.x < .5 && rr < 1. && xm > 6.) { float e = clamp((.36 - rr) / w + .5, 0., 1.), ring = clamp((.43 - rr) / w + .5, 0., 1.); alb = mix(alb, alb * .6, clamp((.62 + (n3.r - .5) * .2 - rr) / w + .5, 0., 1.)); solid = ring; vec2 k = fract(q / .062) - .5; float fd = clamp(1.6 - w / .03, 0., 1.), stud = step(max(abs(k.x), abs(k.y)), .3); mc = vec3(.10, .085, .07) * mix(1., .55 + .7 * stud, fd * e); hole = bar(rr - .372, .008, w); bump -= .2 * e; mN += (abs(k.x) > .3 ? vec2(sign(k.x), 0.) : vec2(0.)) * .35 * fd * e; mN += (abs(k.y) > .3 ? vec2(0., sign(k.y)) : vec2(0.)) * .35 * fd * e; }
    vec2 g = vec2(gut - .24, (fract(al / 24. + .37) - .5) * 24.); if (abs(g.y) < .6 && gut < .6) { solid = max(solid, bar(g.x, .21, wA) * bar(g.y, .4, wL)); hole = max(hole, bar(g.x, .17, wA) * bar(g.y, .36, wL) * pulse(g.y, .075, .5, wL)); }
  }
  // ---- concrete gutter
  float gc = br ? 0. : clamp((.44 + (n4.r - .5) * .05 * lodn - gut) / wA + .5, 0., 1.) * step(0., xm) * (1. - solid);
  if (gc > 0.) { float j = bar(fract(al / 3.) * 3. - 1.5, .008, wL), jh = h12(vec2(floor(al / 3. + .5), id)); alb = mix(alb, vec3(.185, .182, .174) * (.72 + .4 * jh) * (.6 + .6 * n3.r) * max(1. + .8 * (A.a - 1.), .3) * (1. - .7 * j), gc); rough = mix(rough, .85, gc); dn2 *= 1. - .5 * gc; }
  if (off > .5) { float sl = smoothstep(1.7, .0, gut + (n3.g - .5) * 1.1); alb *= 1. - .3 * sl * (1. - gc); if (!br) alb *= 1. - .5 * bar(gut - .46 - (n4.g - .5) * .04, .012, wA) * step(0., xm); // open joint
    if (gut < 1.1 && fm < .25) { float di = smoothstep(.3, .75, sl * .62 + (n2.r - .5) * 1.1 + (n3.a - .5) * .5 + .3 * smoothstep(.35, .0, gut)) * (1. - solid * .7); vec4 g = textureGrad(uAsp, vec3(P * .23 + .37, 0.), gx * .23, gy * .23); float st = smoothstep(.56, .74, g.b + (di - .75) * .35) * di; // washed-in silt with loose gravel lying on it
      alb = mix(alb, vec3(.082, .073, .06) * (.6 + .8 * n4.g), di * .75); alb = mix(alb, vec3(.17, .165, .155) * (.5 + .5 * g.a / .35), st * .85); dn2 = mix(dn2, (g.rg * 2. - 1.) * 1.1, max(st, di * .5)); rough = mix(rough, .95, di); hgt += .003 * st; } }
  // ---- paint
  float mw = 0., my = 0.;
  if (rdFx.z > .5 && inter < .5) {
    bool wide = hw > 10.; float dash = bar(aa - 4.8, .065, wA) + (wide ? bar(aa - 8.2, .065, wA) : 0.), solidL = smoothstep(24.2, 24., xm) * inc, on = step(4.7, xm);
    mw += dash * mix(pulse(al, br ? 12. : 9., br ? .27 : .33, wL), 1., solidL) * on; mw += (wide ? bar(aa - 11.6, .08, wA) : bar(aa - 8.3, .055, wA) * step(.45, h12(vec2(id, 5.)))) * on;
    if (wide) { my += (bar(aa - 1.3, .06, wA) + bar(aa - 1.04, .06, wA)) * on; my += pulse(al * (ac > 0. ? 1. : -1.) + ac * 1.2 * (ac > 0. ? 1. : -1.) * 1., 6., .05, wL + wA) * step(aa, .98) * on; }
    else if (h12(vec2(id, 6.)) < .5) my += (bar(aa - 1.3, .055, wA) + bar(aa - 1.08, .055, wA)) * on; else my += bar(aa - .13, .055, wA) * on;
    if (xm < 12.) { mw += bar(xm - 2.1, 1.5, wL) * pulse(ac + 20.35, 1.25, .48, wA) * step(aa, hw - .5); mw += bar(xm - 4.5, .2, wL) * inc * step(.2, aa) * step(aa, hw - .45); }
    vec2 gu = vec2(lc / 1.25 + .5, .5 - (xm - 10.2) / 3.8); float cell = li < .5 ? 0. : li > nl - 1.5 ? 2. : 1.;
    bool bk = wide && aa > 11.68; if (bk) { float dir = br || abs(ac) > 0. ? -sd : 1.; gu = vec2((aa - 12.35) / 1.1 + .5, .5 + (fract(al / 45.) - .5) * 45. / 2.6 * dir); cell = 3.; }
    if ((bk || inc > .5) && gu.x > 0. && gu.x < 1. && gu.y > 0. && gu.y < 1. && inl + float(bk) > .5) mw += textureGrad(uGly, vec2((gu.x + cell) * .25, gu.y), vec2(gA.x / 5., gL.x / 3.8), vec2(gA.y / 5., gL.y / 3.8)).r;
    mw = min(mw, 1.); my = min(my, 1.) * (1. - mw); float mk = mw + my, wear = clamp(.25 + .75 * n2.b + .35 * track + (n3.b - .5) * .7 - (br ? .22 : .1), 0., 1.);
    mk *= 1. - .92 * smoothstep(.62, .95, wear * .75 + ht * mix(.8, .35, lodf) - .12 * (1. - lodf) + ck * .6 + pot + (n4.a - .5) * .6); mk *= (1. - solid) * (1. - tar * .8);
    vec3 pc = (my > mw ? vec3(.66, .4, .045) : vec3(.6, .6, .565)) * mix(.5, 1., n3.g) * (.8 + .4 * n4.b) * mix(.75, 1., smoothstep(.1, .5, ht)); alb = mix(alb, pc, mk); rough = mix(rough, .62, mk); dn2 *= 1. - .55 * mk; bump += .14 * mk; hgt += .0035 * mk; rdMark = mk;
  }
  if (solid > 0.) { alb = mix(alb, mc, solid); metal = solid * .75; rough = mix(rough, .42 + .25 * n3.g, solid); dn2 = mix(dn2, mN + dn2 * .15, solid); ht = mix(ht, .5, solid); alb *= 1. - .95 * hole; metal *= 1. - hole; }
  if (solid < 1.) alb *= mix(vec3(.94, .93, .91), mix(vec3(1.03, .99, .93), vec3(.78, .8, .83), smoothstep(.32, .68, n1.b + (n2.a - .5) * .4)), 1. - solid); // years of traffic film and sun: broad warm and cool fields
  hgt += .003 * tar; vec2 dh = vec2(dFdx(hgt), dFdy(hgt)); /* outside the branch: derivatives need the whole pixel quad */
  if (lodn > 0.) { float dt = gx.x * gy.y - gx.y * gy.x; dh = vec2(dh.x * gy.y - dh.y * gx.y, dh.y * gx.x - dh.x * gy.x) / (abs(dt) < 1e-12 ? 1e-12 : dt); dn2 -= dh * min(1., .7 / max(length(dh), 1e-4)) * lodn; } // edges of paint, sealant and holes catch the light
  // ---- water: level against aggregate height decides between a smooth film and wet stones poking out
  float wet = uWet, pud = (n2.r - .5) * 1.5 + (n1.g - .5) * 1.1 + (n3.b - .5) * .3, lvl = (wet * (br ? .94 : .66 + .12 * uRain) - .37) + mix(-.12, .22, smoothstep(.45, .95, wet)) * track * (1. - pot) + .9 * pot + pud * (br ? .55 : .9) + ck * .35 - tar * .1 - bump * 1.4 + (br ? .3 * smoothstep(1.6, .0, gut) : (.3 + 1.1 * smoothstep(.3, .75, n2.r * .55 + n1.r * .5)) * smoothstep(1.9, .1, gut)) + (inter > .5 ? .06 : 0.) - hole * 2.;
  float film = smoothstep(-.22, .24 + lodf * .1, lvl - (ht - .5) * mix(1.8, 1.1, lodf)) * smoothstep(.0, .14, wet), deep = smoothstep(.32, .72, lvl) * smoothstep(.04, .25, wet);
  float hold = clamp(.24 + .5 * track + .22 * (1. - aa / hw) + (n2.a - .5) * .5 + (n3.r - .5) * .3 + (ht - .5) * .25 * (1. - lodf) - .5 * ck - .4 * smoothstep(1.4, .0, gut) - .5 * pot, .04, .6); // how early this spot dries: tyres and the crown first, cracks and the gutter last
  float damp = max(smoothstep(hold - .26, hold + .14, wet) * smoothstep(0., .08, wet), film), gloss = max(smoothstep(hold - .14, hold + .4, wet) * (.8 + .2 * film), film); // it darkens well before it shines
  alb *= mix(1., mix(mix(.54, br ? .16 : .66, film), .7, rdMark), damp * (1. - metal * .6)) * (1. + .3 * track * damp); alb = mix(alb, alb * vec3(.88, .87, .83) + vec3(.003, .0029, .0026), deep * .6);
  emi += alb * damp * (uFogColor * .45 + uLamp * vec3(.05, .043, .036)) * (br ? .4 : 1.); // light bounced about between wet surfaces: the stones stay readable under the film
  float rk = 0., sm = .0055 + .009 * (1. - deep); vec2 und = (n3.ga - .5) * .012 * (1.1 - deep) + (n2.gb - .5) * .005;
  if (rdFx.x > .01) { float rf = smoothstep(.02, .005, fm) * smoothstep(25., 8., dist); rk = rdFx.x * film; sm += .005 * rk * (1. - rf); if (rf > .01) und += ripples(P, uTime) * .11 * rk * rf * (.5 + .5 * deep); } // rings too small for the pixel become roughness
  vec2 nn = mix(dn2 * mix(1., .62, damp), und + dn2 * (br ? .07 : .24) * (1. - deep) * (1. - deep) * (1. - .7 * lodf), film); rdNw = normalize(rdNg + vec3(nn.x, 0., nn.y));
  float dryA = sq(rough), wetA = mix(.06, .03, uRain) + .045 * lodf; // slope spread of the film
  rdA = dryA * pow(wetA / dryA, gloss); rdA *= pow((sm + lodf * .014 * (1. - deep)) / rdA, film); rdA = mix(rdA, max(rdA, .12), metal * (1. - film)); // blended by ratio, so a drying edge fades instead of stepping
  rdRough = sqrt(max(rdA, .055)); rdF0 = mix(.04, .022, film); rdMetal = metal * (1. - .5 * film); rdFilm = film; rdSO = mix(mix(1., .55 + .45 * smoothstep(.1, .5, ht), 1. - lodf), 1., film) * (1. - hole); 
  if (rdMark > .02 && uLamp > .05) emi += rdRetro(vFrW) * alb * rdMark * 3.2;
}`;
export function carriagewayGeometry() { // one indexed sheet: the street lattice of both grids (blocks left out) + bridge deck + bridge approaches
  const pos = [], nor = [], idx = []; const v = (x, y, z, ny = 1, nz = 0) => (pos.push(x, y, z), nor.push(0, ny, nz), pos.length / 3 - 1), quad = (a, b, c, d) => idx.push(a, c, b, b, c, d);
  for (const g of GRIDS) {
    const e = 0.12, X = g.xs.flatMap((x) => [x - avenueHalf(x) - e, x + avenueHalf(x) + e]), Z = [...g.zs].sort((a, b) => a - b).flatMap((z) => [z - STREET_HALF - e, z + STREET_HALF + e]), I = Z.map((z) => X.map((x) => v(x, GROUND_Y, z)));
    for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < X.length - 1; i++) if (!(i & 1 && j & 1)) quad(I[j][i], I[j][i + 1], I[j + 1][i], I[j + 1][i + 1]);
    const zn = g === D ? Z.at(-1) : Z[0], zb = g === D ? -900 : 900, za = Math.min(zn, zb), zc = Math.max(zn, zb), w = BRIDGE.halfWidth + e; quad(v(-w, GROUND_Y, za), v(w, GROUND_Y, za), v(-w, GROUND_Y, zc), v(w, GROUND_Y, zc));
  }
  let p = null; for (let z = -900; z <= 900; z += 5) { const s = (deckY(z + 0.5) - deckY(z - 0.5)), l = Math.hypot(1, s), r = [v(-BRIDGE.halfWidth, deckY(z), z, 1 / l, -s / l), v(BRIDGE.halfWidth, deckY(z), z, 1 / l, -s / l)]; if (p) quad(p[0], p[1], r[0], r[1]); p = r; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
export const carriagewayMaterial = (shared, low) => wetPatch(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 1 }), shared, { low, taps: 7, defs: DEFS, color: 'vec3 rdEmi = vec3(0.); frRoad(diffuseColor.rgb, rdEmi);', emissive: 'totalEmissiveRadiance += rdEmi;' });
