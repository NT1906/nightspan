// GLSL shared by carriageway and pavement, plus wetPatch(): patch() with the environment specular swapped for the planar mirror.
import { patch } from '../../render/materials.js'; import { G, MAX_HL } from '../../render/globals.js'; import { MAX_VL } from '../../render/materials.js'; import { BRIDGE as B, DOWNTOWN as D, HEADLAND as H, STREET_LAMP as S } from '../../../shared/layout.js';
const n = (v) => Number(v).toFixed(3);
export const COMMON = /* glsl */ `
uniform highp sampler2DArray uAsp; uniform sampler2D uNoi, uDmg, uGly, rdMir; uniform mat4 rdMirMat; uniform float rdMirOn; uniform vec2 rdRes; uniform vec4 rdFx;
vec3 rdNw = vec3(0., 1., 0.), rdNg = vec3(0., 1., 0.); // shading / geometric world normal
float rdRough = .9, rdA = .5, rdF0 = .04, rdSO = 1., rdMetal = 0., rdMark = 0., rdFilm = 0.;
float sq(float x) { return x * x; }
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 h32(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
// box-filtered stripe |x| < hw and pulse train (duty from the start of each period); w = pixel footprint
float bar(float x, float hw, float w) { return clamp((x + hw) / w + .5, 0., 1.) - clamp((x - hw) / w + .5, 0., 1.); }
float pint(float x, float p, float d) { float k = x / p; return (floor(k) * d + min(fract(k), d)) * p; }
float pulse(float x, float p, float d, float w) { return clamp((pint(x + w * .5, p, d) - pint(x - w * .5, p, d)) / w, 0., 1.); }
// Aggregate detail with two random offsets chosen by low-frequency noise: no visible repeat.
vec4 aggr(vec2 P, float layer, float k, vec2 gx, vec2 gy) {
  k *= 9.; float i = floor(k), f = k - i, px = max(length(gx), length(gy)); vec4 c = textureGrad(uAsp, vec3(P * .5 + sin(vec2(3.1, 7.3) * i) * 3., layer), gx * .5, gy * .5);
  if (px < .06 && f > .08) { vec4 b = textureGrad(uAsp, vec3(P * .5 + sin(vec2(3.1, 7.3) * (i + 1.)) * 3., layer), gx * .5, gy * .5); c = mix(c, b, smoothstep(.25, .75, f - .3 * (c.b - b.b)) * smoothstep(.06, .04, px)); } // far off both are the same grey
  c.rg = c.rg * 2. - 1.; c.a /= .35; return c; }
vec2 rippleL(vec2 P, float c, float t, float s) {
  vec2 q = P / c, i = floor(q), f = q - i - .5; float ph = h12(i + s), tt = t * 2.3 + ph, k = floor(tt); tt -= k; vec3 h = h32(i + s + k * vec2(7.7, 3.1)); if (h.z > rdFx.w) return vec2(0.);
  vec2 d = f - (h.xy - .5) * .45; float r = length(d), x = r - tt * .5; return d / max(r, .02) * sin(x * 42.) * exp(-x * x * 170.) * (1. - tt) * (1. - tt) * smoothstep(.5, .38, r); }
vec2 ripples(vec2 P, float t) { return rippleL(P, .14, t, 3.) + rippleL(P * mat2(.8, .6, -.6, .8) + .13, .09, t * 1.25, 19.) * .8; }
// Planar mirror filtered like a rough wet surface: facets tilted towards / away from the viewer smear the image vertically, sideways spread shrinks with grazing angle.
// Lamp heads are modelled far dimmer than the light they cast, so highlights are lifted: distant lamps still streak.
vec4 rdMirror(vec3 P, vec3 N, vec3 Ng, float a, float pa) {
  vec3 V = normalize(cameraPosition - P), T = V - N * dot(V, N); T /= max(length(T), 1e-3); float nv = max(dot(N, V), .02);
  float px = float(textureSize(rdMir, 0).x) / rdRes.x / pa; float jt = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; vec3 acc = vec3(0.); float ws = 1e-4, edge = 1.;
  for (int k = 0; k < RD_TAPS; k++) {
    float j = float(k) - float(RD_TAPS - 1) * .5 + jt * .6, x = j * (.3 + RD_STEP * abs(j)), dx = .3 + 2. * RD_STEP * abs(j);
    vec3 n = normalize(N + T * x * a), R = reflect(-V, n); float up = dot(R, Ng), w = dx / pow(1. + x * x, 1.35) * max(dot(n, V), 0.) * smoothstep(-.015, .02, up); if (w < 1e-5) continue;
    R += Ng * max(0., .004 - up); vec4 h = rdMirMat * vec4(P + R * 80., 1.); vec2 u = h.xy / h.w; float lod = log2(max(2. * a * max(nv * .45, dx * .46) * px, 1.));
    if (k == RD_TAPS / 2) edge = smoothstep(-.06, .0, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y)));
    vec3 c = min(textureLod(rdMir, clamp(u, .002, .998), min(lod, 5.5)).rgb, vec3(40.)); acc += c * (1. + min(dot(c, vec3(.3, .6, .1)) * .9, 5.)) * w; ws += w; }
  return vec4(acc / ws, edge); }
`;
// Tier low has no mirror pass: what the film would mirror, computed from the layout. Rows of lamps and vehicle lamps through the film's own slope distribution (which is what stretches
// them into vertical streaks at grazing angles), shopfronts and facades as one soft wall sample along the reflected ray. sky = the env map's answer.
export const LOW = /* glsl */ `uniform vec4 uVL[${MAX_VL}]; uniform int uVLN;
vec3 rdStreak(vec3 q, vec3 V, vec3 N, float a2, vec3 I) { // light at offset q with intensity I, seen in a film with slope spread sqrt(a2)
  float r2 = dot(q, q); vec3 L = q * inversesqrt(r2), h = L + V; float nl = dot(N, L); if (nl <= 0.) return vec3(0.); float hh = max(dot(h, h), 1e-3), nh = dot(N, h), dd = nh * nh / hh * (a2 - 1.) + 1.; return I * (nl / (r2 + 1.) * a2 / (3.1416 * dd * dd * hh)); }
vec3 rdLow(vec3 P, vec3 N, vec3 Ng, float a, vec3 sky) {
  vec3 V = normalize(cameraPosition - P), R = reflect(-V, Ng), col = sky, hot = vec3(0.); R.y = max(R.y, .004); float rh = max(length(R.xz), 1e-3), sl = R.y / rh; vec2 d = R.xz / rh, ad = vec2(d.x < 0. ? min(d.x, -.02) : max(d.x, .02), d.y < 0. ? min(d.y, -.02) : max(d.y, .02)); float la = uLamp * uLampI * .16 * (1. - smoothstep(.035, .1, a)); a += .006; float a2 = a * a; // broad lobes of merely damp asphalt already come from the lamp loop of patch()
  if (abs(P.z) < 900.) { if (la > .02) for (int i = 0; i < 2; i++) { float x = i == 0 ? ${n(-(B.lampX - 2))} : ${n(B.lampX - 2)}, s = (x - P.x) / ad.x; if (s <= 0.) continue; float z = floor((P.z + d.y * min(s, 150.)) / ${n(B.lampSpacing)} + .5) * ${n(B.lampSpacing)}, g = smoothstep(.5, .3, abs(z - P.z - d.y * min(s, 150.)) / ${n(B.lampSpacing)}); vec3 L = vec3(x, ${n(4 + B.lampH + B.rise / 2)} + ${n(B.rise / 2)} * cos(3.14159265 * z / 900.), z); hot += rdStreak(L - P, V, N, a2, frLampCol(L.xz) * 600. * la * g); } }
  else {
    bool dn = P.z < 0.; float gx0 = dn ? ${n(D.xs[0])} : ${n(H.xs[0])}, gx1 = dn ? ${n(D.xs.at(-1))} : ${n(H.xs.at(-1))}, zl = dn ? ${n(D.zs.at(-1))} : ${n(H.zs[0])}, zh = dn ? ${n(D.zs[0])} : ${n(H.zs.at(-1))}, ax = clamp(floor((P.x - gx0) / 120. + .5) * 120. + gx0, gx0, gx1), sz = clamp(floor((P.z - zl) / 100. + .5) * 100. + zl, zl, zh), hx = abs(ax) < 1. ? 17.7 : 13.5; bool av = abs(P.x - ax) < hx;
    if (av || abs(P.z - sz) < 13.5) {
      float c = av ? P.x - ax : P.z - sz, dc = av ? ad.x : ad.y, dl = av ? d.y : d.x, hw = av ? hx : 13.5, t = min((sign(dc) * hw - c) / dc, 240.), u = (av ? P.z : P.x) + dl * t, y = sl * t, w = .4 + t * a * 2.2, seg = av ? abs(mod(u - sz + 50., 100.) - 50.) - 13.5 : abs(mod(u - ax + 60., 120.) - 60.) - hx; // wall across the pavement; seg < 0: a side street instead of a wall
      vec4 k = textureLod(uNoi, vec2(u / 83., sign(dc) * .21 + (av ? ax : sz) * .013), clamp(log2(w * .4), 0., 5.)); float wl = smoothstep(-2. - w, 2. + w, seg), top = 26. + 70. * k.b, shop = clamp((min(y + w, 4.4) - max(y - w, .3)) / (2. * w), 0., 1.) * smoothstep(.35, .75, k.r + .1);
      vec3 wall = uFogColor * .3 + uBounce * .05 + uLamp * (vec3(1., .72, .45) * .05 * exp(-y / 22.) + mix(vec3(1., .7, .4), vec3(.75, .88, 1.), smoothstep(.5, .65, k.g)) * .55 * shop); col = mix(sky, wall, wl * (1. - smoothstep(top - w, top + w + 3., y)));
      if (la > .02) for (int i = 0; i < 2; i++) { float o = (av ? (hx > 14. ? 12.4 : 8.2) : 8.2) * (i == 0 ? -1. : 1.), s = (o - c) / dc; if (s <= 0.) continue; float e = (av ? P.z : P.x) + dl * min(s, 110.), sp = av ? ${n(S.aveSpacing)} : ${n(S.stSpacing)}, g0 = av ? zl : gx0, p = g0 + (floor((e - g0) / sp) + .5) * sp, g = smoothstep(.5, .3, abs(p - e) / sp); vec3 L = av ? vec3(ax + o, ${n(4.15 + S.h)}, p) : vec3(p, ${n(4.15 + S.h)}, sz + o); if (av ? L.z > zl && L.z < zh : L.x > gx0 && L.x < gx1) hot += rdStreak(L - P, V, N, a2, frLampCol(L.xz) * 330. * la * g); }
    } }
  vec2 sd = vec2(-d.y, d.x); for (int i = 0; i < ${MAX_VL}; i++) { if (i >= uVLN) break; vec4 L = uVL[i]; vec3 q = L.xyz - P; if (dot(q.xz, d) < .5) continue; float s = dot(q.xz, sd); q.xz += sd * (abs(s) - .66 - s); hot += rdStreak(q, V, N, a2, L.w > 0. ? vec3(1., .93, .84) * L.w * .5 : vec3(1., .04, .02) * -L.w); } // the pair of lamps folded onto one side
  return col + hot / (1. + max(hot.r, max(hot.g, hot.b)) / 9.); }
`;
// Glass-bead retro-reflection of vehicle beams on paint and studs. Needs the uHL* uniforms declared by patch().
export const RETRO = /* glsl */ `vec3 rdRetro(vec3 P) { vec3 o = vec3(0.), V = normalize(cameraPosition - P);
  for (int i = 0; i < ${MAX_HL}; i++) { if (i >= uHLN) break; vec4 L = uHLPos[i], D = uHLDir[i]; vec3 q = P - L.xyz; float al = dot(q.xz, D.xz); if (al < 1. || al > L.w) continue; float la = abs(dot(q.xz, vec2(-D.z, D.x))) / al; if (la > .6) continue;
    float r2 = dot(q, q), v = dot(q * -inversesqrt(r2), V); if (v < .9) continue; o += uHLCol[i] * exp(-la * la * 26.) * sq(1. - al / L.w) / (r2 + 90.) * pow(v, 90.); } return o; }`;
// Runs after the env map lookup and street-canyon occlusion, before the indirect specular is integrated: true film roughness + F0, and mirror INSTEAD of sky.
const SPEC = (low) => /* glsl */ `
{ material.roughness = clamp(sqrt(rdA), .05, 1.); material.specularColor = vec3(rdF0); material.specularColorBlended = mix(vec3(rdF0), diffuseColor.rgb, metalnessFactor);
  material.dfg = textureLod(dfgLUT, vec2(material.roughness, saturate(dot(geometryNormal, geometryViewDir))), 0.).rg;
  ${low ? 'if (rdMirOn < -.5 && rdNg.y > .5 && rdA < .3) radiance = rdLow(vFrW, rdNw, rdNg, rdA, radiance);' : 'if (rdMirOn > .5 && rdNg.y > .5) { vec4 rdM = rdMirror(vFrW, rdNw, rdNg, rdA, rdPa); radiance = mix(radiance, rdM.rgb, rdM.a); }'}
  radiance *= rdSO; }`;
export function wetPatch(mat, shared, o) {
  patch(mat, { ...o, uniforms: { ...shared, rdMirMat: G.uRoadReflMat, rdRes: G.uRes, ...o.uniforms }, defs: `#define RD_TAPS ${o.taps || 9}\n#define RD_STEP ${o.taps === 7 ? 0.25 : 0.15}\n${COMMON}\n${o.low ? LOW : ''}\n${RETRO}\n${o.defs}`,
    color: `float rdPa = max(length(dFdx(normalize(vFrW - cameraPosition))), 1e-5);\n${o.color}`, rough: 'roughnessFactor = max(rdRough, .2); metalnessFactor = rdMetal;', normal: 'normal = normalize((viewMatrix * vec4(rdNw, 0.)).xyz);' });
  const f = mat.onBeforeCompile, key = mat.customProgramCacheKey(), T = '#include <lights_fragment_end>';
  mat.onBeforeCompile = (sh, r) => { f(sh, r); if (!sh.fragmentShader.includes(T)) console.warn('road: lights_fragment_end hook missing, mirror disabled'); sh.fragmentShader = sh.fragmentShader.replace(T, `${SPEC(o.low)}\n${T}`);
    const E = 'reflectedLight.directSpecular += material.specularColorBlended * (frS0 - frS5) + material.specularF90 * frS5;'; if (!sh.fragmentShader.includes(E)) console.warn('road: highlight hook missing, drying edges will look cut out');
    sh.fragmentShader = sh.fragmentShader.replace(E, `${E}\nreflectedLight.directSpecular *= smoothstep(.6, .38, material.roughness) * smoothstep(90., 65., frDist);`); }; // patch() drops highlights above roughness .6 and beyond 90 m: fade up to both limits, or a drying road shows them as outlines
  mat.customProgramCacheKey = () => `${key}|rd2${!!o.low}`; return mat;
}
