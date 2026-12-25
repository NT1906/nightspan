// GLSL shared by carriageway and pavement, plus wetPatch(): patch() with the environment specular swapped for the planar mirror.
import { patch } from '../../render/materials.js'; import { G, MAX_HL } from '../../render/globals.js';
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
  k *= 9.; float i = floor(k), f = k - i; vec4 a = textureGrad(uAsp, vec3(P * .5 + sin(vec2(3.1, 7.3) * i) * 3., layer), gx * .5, gy * .5), b = textureGrad(uAsp, vec3(P * .5 + sin(vec2(3.1, 7.3) * (i + 1.)) * 3., layer), gx * .5, gy * .5);
  vec4 c = mix(a, b, smoothstep(.25, .75, f - .3 * (a.b - b.b))); c.rg = c.rg * 2. - 1.; c.a /= .35; return c; }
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
    float j = float(k) - float(RD_TAPS - 1) * .5 + jt * .6, x = j * (.3 + .15 * abs(j)), dx = .3 + .3 * abs(j);
    vec3 n = normalize(N + T * x * a), R = reflect(-V, n); float up = dot(R, Ng), w = dx / pow(1. + x * x, 1.35) * max(dot(n, V), 0.) * smoothstep(-.015, .02, up); if (w < 1e-5) continue;
    R += Ng * max(0., .004 - up); vec4 h = rdMirMat * vec4(P + R * 80., 1.); vec2 u = h.xy / h.w; float lod = log2(max(2. * a * max(nv * .45, dx * .46) * px, 1.));
    if (k == RD_TAPS / 2) edge = smoothstep(-.06, .0, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y)));
    vec3 c = min(textureLod(rdMir, clamp(u, .002, .998), min(lod, 5.5)).rgb, vec3(40.)); acc += c * (1. + min(dot(c, vec3(.3, .6, .1)) * .9, 5.)) * w; ws += w; }
  return vec4(acc / ws, edge); }
`;
// Glass-bead retro-reflection of vehicle beams on paint and studs. Needs the uHL* uniforms declared by patch().
export const RETRO = /* glsl */ `vec3 rdRetro(vec3 P) { vec3 o = vec3(0.), V = normalize(cameraPosition - P);
  for (int i = 0; i < ${MAX_HL}; i++) { if (i >= uHLN) break; vec4 L = uHLPos[i], D = uHLDir[i]; vec3 q = P - L.xyz; float al = dot(q.xz, D.xz); if (al < 1. || al > L.w) continue; float la = abs(dot(q.xz, vec2(-D.z, D.x))) / al; if (la > .6) continue;
    float r2 = dot(q, q), v = dot(q * -inversesqrt(r2), V); if (v < .9) continue; o += uHLCol[i] * exp(-la * la * 26.) * sq(1. - al / L.w) / (r2 + 90.) * pow(v, 90.); } return o; }`;
// Runs after the env map lookup and street-canyon occlusion, before the indirect specular is integrated: true film roughness + F0, and mirror INSTEAD of sky.
const SPEC = /* glsl */ `
{ material.roughness = clamp(sqrt(rdA), .05, 1.); material.specularColor = vec3(rdF0); material.specularColorBlended = mix(vec3(rdF0), diffuseColor.rgb, metalnessFactor);
  material.dfg = textureLod(dfgLUT, vec2(material.roughness, saturate(dot(geometryNormal, geometryViewDir))), 0.).rg;
  if (rdMirOn > .5 && rdNg.y > .5) { vec4 rdM = rdMirror(vFrW, rdNw, rdNg, rdA, rdPa); radiance = mix(radiance, rdM.rgb, rdM.a); }
  radiance *= rdSO; }`;
export function wetPatch(mat, shared, o) {
  patch(mat, { ...o, uniforms: { ...shared, rdMirMat: G.uRoadReflMat, rdRes: G.uRes, ...o.uniforms }, defs: `#define RD_TAPS ${o.taps || 9}\n${COMMON}\n${RETRO}\n${o.defs}`,
    color: `float rdPa = max(length(dFdx(normalize(vFrW - cameraPosition))), 1e-5);\n${o.color}`, rough: 'roughnessFactor = max(rdRough, .2); metalnessFactor = rdMetal;', normal: 'normal = normalize((viewMatrix * vec4(rdNw, 0.)).xyz);' });
  const f = mat.onBeforeCompile, key = mat.customProgramCacheKey(), T = '#include <lights_fragment_end>';
  mat.onBeforeCompile = (sh, r) => { f(sh, r); if (!sh.fragmentShader.includes(T)) console.warn('road: lights_fragment_end hook missing, mirror disabled'); sh.fragmentShader = sh.fragmentShader.replace(T, `${SPEC}\n${T}`); };
  mat.customProgramCacheKey = () => `${key}|rd${SPEC.length}`; return mat;
}
