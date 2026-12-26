// Crash damage on a car, in its shaders: panels pushed in and crumpled, paint scraped to primer and metal, cracked glass, dead lamps, bumpers hanging, mirrors torn off.
// Everything is a handful of uniforms per car (dentUniforms), so an impact costs no geometry work and an undamaged car costs one comparison.
// Car space: x right, y up, front at -z. The state itself is kept by src/game/features/damage/model.js.
import * as THREE from 'three';
export const DENTS = 10;
export const dentUniforms = () => ({
  uDentN: { value: 0 }, uDent: { value: Array.from({ length: DENTS }, () => new THREE.Vector4()) }, // xyz centre, w radius
  uPush: { value: Array.from({ length: DENTS }, () => new THREE.Vector4()) }, // xyz how far the centre moved, w seed
  uScrape: { value: new THREE.Vector4() }, uCrack: { value: new THREE.Vector4() }, // front, rear, left, right: 0..1
  uDead: { value: new THREE.Vector4() }, // lamps front left, front right, rear left, rear right: 1 = out
  uLoose: { value: new THREE.Vector4() }, // bumpers: front left, front right, rear left, rear right corner hanging down, metres
  uGone: { value: new THREE.Vector2() }, uMirror: { value: new THREE.Vector4(0.83, 0.8, -0.42, 0.03) }, // mirrors left, right torn off; box: min |x|, min y, z range
  uPane: { value: new THREE.Vector4(-0.72, 0.95, 0.95, 1) }, uSizeD: { value: new THREE.Vector4(2.2, 0.98, 1, 0) }, // centre of the front and rear screen (z, y each); half length, side glass height, height of the body, heading
});
const DECL = /* glsl */ `
uniform int uDentN; uniform vec4 uDent[${DENTS}], uPush[${DENTS}], uScrape, uCrack, uDead, uLoose, uMirror, uPane, uSizeD; uniform vec2 uGone;
// How far a point follows a dent (w) and the gradient of that (xyz): a smooth bowl, folded like thin sheet metal.
vec4 frDent(vec3 p, vec4 c, vec4 push) { // shallow dents are smooth bowls, deep ones crumple
  float seed = push.w;
  vec3 q = p - c.xyz; float s2 = dot(q, q) / (c.w * c.w); if (s2 >= 1.0) return vec4(0.0); float k = 1.0 - s2, w = k * k; vec3 gw = -4.0 * k / (c.w * c.w) * q;
  vec3 a = vec3(9.0, 13.0, 7.0) + 3.0 * sin(seed * vec3(1.7, 2.3, 3.1)), b = vec3(-17.0, 8.0, 15.0) + 5.0 * sin(seed * vec3(2.9, 1.3, 4.7)), e = vec3(27.0, -31.0, 23.0); float x = dot(a, p) + seed, y = dot(b, p) + 1.7 * sin(x), z = dot(e, p) + seed * 3.0;
  float h = clamp(length(push.xyz) * 5.5 - 0.35, 0.0, 1.0); float F = 0.88 + h * (0.17 * sin(x) + 0.13 * sin(y) + 0.035 * sin(z)); vec3 gF = h * (0.17 * cos(x) * a + 0.13 * cos(y) * (b + 1.7 * cos(x) * a) + 0.035 * cos(z) * e); return vec4(gw * F + w * gF, w * F); }
vec3 frLoose(vec3 p) { p.z *= 2.2 / uSizeD.x; p.y /= uSizeD.z; float f = smoothstep(-1.45, -2.15, p.z) * smoothstep(0.62, 0.3, p.y), r = smoothstep(1.55, 2.1, p.z) * smoothstep(0.66, 0.34, p.y), s = smoothstep(-0.8, 0.8, p.x); float d = f * mix(uLoose.x, uLoose.y, s) + r * mix(uLoose.z, uLoose.w, s); return vec3(0.0, -d, (r - f) * d * 0.3); }`;
const VERT = /* glsl */ `
if (uDentN > 0) { vec3 p_ = transformed; for (int i = 0; i < ${DENTS}; i++) { if (i >= uDentN) break; transformed += uPush[i].xyz * frDent(p_, uDent[i], uPush[i]).w; } transformed += frLoose(p_);
  if (abs(p_.x) > uMirror.x && p_.y > uMirror.y && p_.z > uMirror.z && p_.z < uMirror.w && (p_.x < 0.0 ? uGone.x : uGone.y) > 0.5) transformed = vec3(sign(p_.x) * 0.5, 0.45, p_.z); transformed.y = max(transformed.y, 0.03); }`;
const NOISE = /* glsl */ `
float dmH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float dmN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dmH(i), dmH(i + vec2(1.0, 0.0)), f.x), mix(dmH(i + vec2(0.0, 1.0)), dmH(i + vec2(1.0)), f.x), f.y); }
// Share of a pixel scraped to primer (x) and bare metal (y). side: car-space normal, decides which side's level counts.
vec2 dmScrape(vec3 p, vec3 n, float dent) { p.z *= 2.2 / uSizeD.x;
  vec4 lv = uScrape * vec4(smoothstep(-0.9, -2.0, p.z), smoothstep(0.9, 2.0, p.z), smoothstep(0.3, 0.8, -n.x), smoothstep(0.3, 0.8, n.x)); float l = max(max(lv.x, lv.y), max(lv.z, lv.w)); l = max(l * smoothstep(1.0, 0.72, p.y / uSizeD.z), dent); if (l < 0.02) return vec2(0.0);
  bool fl = abs(n.x) > 0.6; vec2 u = fl ? p.zy : p.xy, d = vec2(u.x * (fl ? 1.6 : 3.5), u.y * (fl ? 85.0 : 60.0) + (fl ? 1.5 : 6.0) * sin(u.x * 2.1)); float fw = clamp(length(fwidth(d)) * 0.6, 0.0, 1.0);
  float st = mix(0.55 * dmN(d) + 0.45 * dmN(d * vec2(2.7, 2.3) + 7.0), 0.5, fw), bl = dmN(u * vec2(6.0, 8.0) + 3.0) * 0.55 + dmN(u * vec2(19.0, 27.0)) * 0.3 + dmN(u * 71.0) * 0.15, area = smoothstep(0.78 - 0.5 * l, 0.92 - 0.42 * l, bl), hair = smoothstep(0.78 - 0.16 * l, 0.86 - 0.16 * l, st) * smoothstep(0.62 - 0.45 * l, 0.8 - 0.4 * l, bl);
  return vec2(min(1.0, area * (0.55 + 0.45 * st) + hair), max(hair * 0.8, smoothstep(0.55, 0.75, st) * area * 0.7)); }
// Cracked pane: a star around the point that was hit, rings between its rays, crazed glass in the middle. n picks the pane.
float dmCrack(vec3 p, vec3 n) {
  float a; vec2 u, c; if (abs(n.x) > 0.62) { bool l = n.x < 0.0; a = l ? uCrack.z : uCrack.w; u = p.zy; c = vec2(l ? 0.1 : -0.25, uSizeD.y); } else { bool fr = p.z < (uPane.x + uPane.z) * 0.5; a = fr ? uCrack.x : uCrack.y; float sg = fr ? 0.66 : -0.66; u = vec2(p.x, p.z * 0.75 + p.y * sg); c = fr ? vec2(-0.3 + 0.7 * fract(uPush[0].w * 1.7), uPane.x * 0.75 + uPane.y * sg) : vec2(0.25, uPane.z * 0.75 + uPane.w * sg); } // measured along the slope of the glass
  if (a < 0.05) return 0.0; vec2 q = u - c, dx = dFdx(u), dy = dFdy(u); float r = max(length(q), 1e-3), an = atan(q.y, q.x), reach = 0.1 + 1.1 * a, r2 = r * r;
  float wa = length(vec2(q.x * dx.y - q.y * dx.x, q.x * dy.y - q.y * dy.x)) / r2, wr = length(vec2(dot(q, dx), dot(q, dy))) / r; // pixel size round and along a ray: lines stay one pixel thin at any angle
  float R = 0.0; for (int i = 0; i < 2; i++) { float n = i == 0 ? 2.23 : 4.77, k = an * n + (i == 0 ? 0.0 : 0.4), id = floor(k), f = fract(k) - 0.5 + 0.7 * (dmH(vec2(id, 3.0)) - 0.5) + 0.05 * (dmH(vec2(id, floor(r * 9.0))) - 0.5), len = reach * (i == 0 ? 0.5 + 0.7 * dmH(vec2(id, 9.0)) : 0.12 + 0.35 * dmH(vec2(id, 5.0))), w = wa * n; R = max(R, (1.0 - smoothstep(0.35, 1.1, abs(f) / max(w, 1e-5))) * smoothstep(len, len * 0.6, r) * clamp(0.0022 / (w / n * r), 0.12, 0.9)); }
  float sg = an * 2.23, id = floor(sg), t = fract(sg), g = r * (9.0 + 4.0 * a) * (1.0 + 0.1 * (dmH(vec2(id, 2.0)) - 0.5)) - 0.35 * t * (1.0 - t) * 4.0 * min(1.0, r * 6.0), gw = max(wr * 11.0, 1e-5); // straight chords between the rays
  R = max(R, (1.0 - smoothstep(0.4, 1.2, abs(fract(g) - 0.5) / gw)) * step(0.5, dmH(vec2(id, floor(g)))) * smoothstep(reach * 0.5, reach * 0.3, r) * clamp(0.0018 / wr, 0.1, 0.8));
  return max(R, 0.55 * smoothstep(0.02 + 0.09 * a, 0.01, r) * (0.4 + 0.6 * dmH(floor(u * 220.0)))); }`;
// Bends the shading normal with the metal and collects how badly this spot is dented (dm_).
const NORMAL = (pos, nrm, heading) => /* glsl */ `
float dm_ = 0.0; vec3 dmL_ = normalize(${nrm}); if (uDentN > 0) { vec3 g_ = vec3(0.0); for (int i = 0; i < ${DENTS}; i++) { if (i >= uDentN) break; vec4 d_ = frDent(${pos}, uDent[i], uPush[i]); g_ += d_.xyz * dot(uPush[i].xyz, dmL_); dm_ = max(dm_, d_.w * min(1.0, length(uPush[i].xyz) * 5.0)); }
  float gn_ = length(g_); g_ *= min(1.0, 1.1 / max(gn_, 1e-4)); vec3 v_ = ${heading}; normal = normalize(normal - (viewMatrix * vec4(v_, 0.0)).xyz); }`;
const BYHEAD = 'vec3(g_.x * cos(uCarP.w) - g_.z * sin(uCarP.w), g_.y, g_.x * sin(uCarP.w) + g_.z * cos(uCarP.w))';
const PAINT = /* glsl */ `
if (uDentN > 0) { vec2 sc_ = dmScrape(vLoc, dmL_, dm_ * dm_ * 0.42); if (vTrim > 0.5) sc_ *= 0.4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.077, 0.08), sc_.x * 0.9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.34, 0.335), sc_.y); metalnessFactor = mix(metalnessFactor, 0.9 * sc_.y, sc_.x); roughnessFactor = mix(roughnessFactor, mix(0.72, 0.38, sc_.y), sc_.x);
  float dirt_ = dm_ * 0.35 * dmN(vLoc.zy * 14.0 + vLoc.x * 9.0); diffuseColor.rgb *= 1.0 - dirt_; dmCoat_ = 1.0 - sc_.x; }`;
export function withDents(mat, uniforms, kind) { // kind: 'paint' | 'uber' | 'glass'
  const prev = mat.onBeforeCompile, k = mat.customProgramCacheKey; mat.onBeforeCompile = (sh, r) => {
    prev(sh, r); Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('void main() {', `${DECL}\nvoid main() {`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT}`);
    let f = sh.fragmentShader.replace('void main() {', `${DECL}\n${NOISE}\nfloat dmCoat_ = 1.0;\nvoid main() {`).replace('#include <normal_fragment_maps>', `${NORMAL('vLoc', 'vLocN', BYHEAD)}\n#include <normal_fragment_maps>`);
    if (kind === 'paint') f = f.replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>\nif (uDentN > 0) clearcoatNormal = normal;\n${PAINT}`).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= dmCoat_;');
    if (kind === 'uber') f = f.replace('#include <lights_physical_fragment>', `if (uDentN > 0) { float k_ = floor(vM.z + 0.5); if (k_ >= 1.0 && k_ <= 3.0) { float o_ = vLoc.z < 0.0 ? (vLoc.x < 0.0 ? uDead.x : uDead.y) : (vLoc.x < 0.0 ? uDead.z : uDead.w); totalEmissiveRadiance *= 1.0 - 0.985 * o_; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05), o_ * step(0.5, dmN(vLoc.xy * 60.0))); } }\n#include <lights_physical_fragment>`);
    if (kind === 'glass') f = f.replace('#include <opaque_fragment>', 'float ck_ = uDentN > 0 ? dmCrack(vLoc, normalize(vLocN)) : 0.0;\n#include <opaque_fragment>').replace(/(gl_FragColor = vec4\(gl_FragColor\.rgb \/ al_, al_\);)/, '$1 if (ck_ > 0.0) { vec3 ic_ = getIBLIrradiance(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * 0.32 + uLamp * vec3(1.0, 0.8, 0.58) * 0.05; gl_FragColor = mix(gl_FragColor, vec4(ic_, 1.0), ck_ * 0.85); }');
    sh.fragmentShader = f;
  }; mat.customProgramCacheKey = () => `${k()}|dent|${kind}`; return mat;
}

// The same for the procedural vehicles, whose single material (traffic/material.js) knows its parts by the id m.
const OWN = 'vec3(g_.x * cos(uSizeD.w) - g_.z * sin(uSizeD.w), g_.y, g_.x * sin(uSizeD.w) + g_.z * cos(uSizeD.w))';
export function withDentsBuilt(mat, uniforms) {
  const prev = mat.onBeforeCompile, k = mat.customProgramCacheKey; mat.onBeforeCompile = (sh, r) => {
    prev(sh, r); Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('void main() {', `${DECL}\nvarying vec3 vDN;\nvoid main() {`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvDN = aW.w > 0.5 ? vec3(0.0) : normal;\nif (aW.w < 0.5) {${VERT}\n}`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${DECL}\n${NOISE}\nvarying vec3 vDN;\nvoid main() {`).replace('#include <normal_fragment_maps>', `float dw_ = step(0.2, dot(vDN, vDN)); ${NORMAL('vO', 'vDN + 1e-5', OWN)}\n#include <normal_fragment_maps>`)
      .replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>
if (uDentN > 0 && dw_ > 0.5) { clearcoatNormal = normal; if (m == 0 || m == 2 || m == 20) { vec2 sc_ = dmScrape(vO, dmL_, dm_ * dm_ * 0.42) * (m == 2 ? 0.35 : 1.0); diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.075, 0.077, 0.08), sc_.x * 0.9), vec3(0.34, 0.34, 0.335), sc_.y); metalnessFactor = mix(metalnessFactor, 0.9 * sc_.y, sc_.x); roughnessFactor = mix(roughnessFactor, mix(0.72, 0.38, sc_.y), sc_.x); frCoat *= 1.0 - sc_.x; }
  if (m >= 5 && m <= 9) { float o_ = vO.z < 0.0 ? (vO.x < 0.0 ? uDead.x : uDead.y) : (vO.x < 0.0 ? uDead.z : uDead.w); frGlow *= 1.0 - 0.985 * o_; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05), o_ * step(0.5, dmN(vO.xy * 60.0))); }
  if (m == 1) { float ck_ = dmCrack(vO, dmL_); frGlow = mix(frGlow, amb * 0.55 + uLamp * vec3(1.0, 0.8, 0.58) * 0.05, ck_ * 0.85); } }`);
    // The player's car fills the picture, so its shaded side needs what the street gives back: a soft fill from sky haze and lamp-lit road (the coupe gets the same from hero/env.js).
    if (!sh.fragmentShader.includes('#include <lights_fragment_end>')) console.warn('built car: fill light hook missing'); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ float up_ = inverseTransformDirection(normal, viewMatrix).y; reflectedLight.indirectDiffuse += (diffuseColor.rgb + 0.03) * dw_ * uLamp * (uFogColor * 0.6 + uLampI * vec3(1.0, 0.76, 0.5) * 0.3) * (0.65 + 0.35 * up_); }`);
  }; mat.customProgramCacheKey = () => `${k()}|dentb`; return mat;
}
