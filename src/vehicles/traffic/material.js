// One shader for every part of every traffic vehicle (material id per vertex), so a vehicle type is a single draw call.
// Adds to patch(): wheel spin and steer, brake dive, a ray-traced fake cabin behind the glass, lamps that dim off-axis,
// road dirt, and a directional occlusion term so paint mirrors building walls and road below the roofline, sky above it.
import * as THREE from 'three'; import { patch, tex } from '../../render/materials.js'; import { makeAtlas } from './atlas.js';
const VERT_DEFS = /* glsl */ `
attribute vec3 aT; attribute vec4 aW; attribute vec4 iA; attribute vec4 iC;
varying vec3 vO, vV; varying vec3 vT; varying vec4 vA; varying vec4 vC;
vec3 frWheel(vec3 v, float s, float c, float ss, float cc) { v = vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); return aW.w > 1.5 ? vec3(cc * v.x + ss * v.z, v.y, -ss * v.x + cc * v.z) : v; }`;
const VERT_NORMAL = /* glsl */ `
float fs_ = sin(iA.x), fc_ = cos(iA.x), fss_ = sin(-iA.y), fcc_ = cos(iA.y); if (aW.w > 0.5) objectNormal = frWheel(objectNormal, -fs_, fc_, fss_, fcc_);`;
const VERT_POS = /* glsl */ `
if (aW.w > 0.5) transformed = frWheel(transformed - aW.xyz, -fs_, fc_, fss_, fcc_) + aW.xyz; else transformed.y -= transformed.z * -0.011 * (fract(iA.z) - 0.35) * step(0.25, transformed.y);`;
const VERT = /* glsl */ `vO = position; vT = aT; vA = iA; vC = iC; vV = transpose(mat3(instanceMatrix)) * (frW.xyz - cameraPosition);`;
const DEFS = /* glsl */ `
varying vec3 vO, vV, vT; varying vec4 vA, vC; uniform sampler2D uAtlas, uDirtMap; uniform vec4 uCab, uCabZ; uniform float uSeat2; float frCoat, frCoatR, frShade; vec3 frGlow;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Fine ribs moulded into a lamp cover, gone before they get smaller than a pixel.
float ribs(float x) { float k = x * 62.0; return 1.0 - 0.45 * smoothstep(0.22, 0.5, abs(fract(k) - 0.5)) * clamp(1.3 - fwidth(k) * 2.5, 0.0, 1.0); }
float ell(vec2 p, vec2 r) { return smoothstep(1.35, 0.65, dot(p / r, p / r)); }
// Cars: tinted cabin with seats, headrests and a driver, daylight showing through the far windows.
vec3 cabin(vec3 p, vec3 d, vec3 amb) {
  vec3 bmin = vec3(-uCab.x, uCab.y - 0.45, uCabZ.x), bmax = vec3(uCab.x, uCab.z, uCabZ.y); p = clamp(p, bmin + 0.002, bmax - 0.002); vec3 t3 = (mix(bmin, bmax, step(0.0, d)) - p) / (d + sign(d) * 1e-4 + 1e-6); float t = min(t3.x, min(t3.y, t3.z)); vec3 q = p + d * max(t, 0.0);
  float see = t3.y <= t + 1e-4 ? 0.0 : smoothstep(uCab.y, uCab.y + 0.05, q.y) * smoothstep(uCab.z - 0.04, uCab.z - 0.1, q.y), o = 0.0;
  for (int i = 0; i < 2; i++) { float zs = i == 0 ? uCabZ.z : uSeat2, tt = (zs - p.z) / (abs(d.z) < 1e-3 ? 1e-3 : d.z); if (tt < 0.0 || tt > t) continue; vec3 s = p + d * tt; float ax = abs(s.x) - uCab.x * 0.47; o = max(o, ell(vec2(ax, s.y - uCab.y - 0.09), vec2(0.12, 0.09))); o = max(o, ell(vec2(ax, s.y - uCab.y + 0.27), vec2(0.25, 0.32))); }
  float td = (uCabZ.z - 0.16 - p.z) / (abs(d.z) < 1e-3 ? 1e-3 : d.z); if (td > 0.0 && td < t) { vec3 s = p + d * td; s.x += uCab.x * 0.47; o = max(o, ell(s.xy - vec2(0.0, uCab.y + 0.2), vec2(0.085, 0.125))); if (vA.w > 0.45) o = max(o, ell(s.xy - vec2(uCab.x * 0.94, uCab.y + 0.17), vec2(0.085, 0.12))); }
  return amb * mix(0.012, mix(0.09, 0.03, step(0.6, vA.w) * step(uCabZ.z, p.z)), see * (1.0 - o * 0.85)) * vec3(0.86, 1.0, 0.95);
}
// Bus: lit saloon with ceiling strips, grab poles, seat rows and passengers.
vec3 saloon(vec3 p, vec3 d, vec3 amb) {
  vec3 bmin = vec3(-uCab.x, uCab.y - 0.6, uCabZ.x), bmax = vec3(uCab.x, uCab.z, uCabZ.y); bool frt = p.z < uCabZ.x + 0.25; p = clamp(p, bmin + 0.002, bmax - 0.002); vec3 t3 = (mix(bmin, bmax, step(0.0, d)) - p) / (d + sign(d) * 1e-4 + 1e-6); float t = min(t3.x, min(t3.y, t3.z)); vec3 q = p + d * max(t, 0.0); float lit = mix(0.12, 1.0, uLamp); vec3 L = vec3(1.0, 0.9, 0.74) * lit, c;
  if (t3.y <= t + 1e-4) c = d.y > 0.0 ? L * (0.32 + 2.6 * smoothstep(0.1, 0.05, abs(abs(q.x) - 0.55)) * step(0.12, fract(q.z * 0.55))) : L * 0.05;
  else if (t3.z <= t + 1e-4) c = L * mix(0.1, 0.3, smoothstep(0.9, 2.4, q.y)); else { float w = smoothstep(1.28, 1.34, q.y) * smoothstep(2.4, 2.34, q.y); c = mix(L * 0.13, amb * 0.16 + L * (0.035 + 0.1 * smoothstep(1.5, 2.4, q.y)), w); }
  for (int i = 0; i < 2; i++) { float xs = (i == 0 ? 0.78 : -0.78), tt = (xs - p.x) / (abs(d.x) < 1e-3 ? 1e-3 : d.x); if (tt < 0.0 || tt > t) continue; vec3 s = p + d * tt; if (s.z < uCabZ.x + 1.5 || s.z > uCabZ.y - 0.3) continue; float k = floor(s.z / 0.82), z = fract(s.z / 0.82) * 0.82 - 0.41, r = h21(vec2(k + float(i) * 37.0, floor(vA.w * 91.0)));
    float seat = max(ell(vec2(z - 0.12, s.y - 1.35), vec2(0.1, 0.42)), step(s.y, 1.02)); c = mix(c, s.y < 1.02 ? L * 0.03 : vec3(0.02, 0.035, 0.075) * L, seat); if (r > 0.62) { s.y += 0.13 * fract(r * 29.0) - 0.04; float hd = ell(vec2(z + 0.02, s.y - 1.72), vec2(0.1, 0.13)), bd = ell(vec2(z + 0.03, s.y - 1.28), vec2(0.2, 0.33)); c = mix(c, mix(vec3(0.03, 0.03, 0.04), vec3(0.075, 0.045, 0.035), fract(r * 17.0)) * L, bd); c = mix(c, mix(vec3(0.02, 0.015, 0.013), vec3(0.13, 0.08, 0.055), fract(r * 7.0)) * L, hd); } c = mix(c, vec3(0.8, 0.5, 0.1) * L * 0.25, smoothstep(0.022, 0.012, abs(z - 0.36)) * step(0.5, fract(k * 0.5))); }
  return frt ? c * 0.4 : c;
}`;
const COLOR = /* glsl */ `
int m = int(vT.z + 0.5); frShade = 1.0; frCoat = 0.0; frCoatR = 0.05; frGlow = vec3(0.0); float fR = 0.5, fM = 0.0; vec3 vd = normalize(vV); vec4 fc = vC; float ns = vA.w, fwd = clamp(-vd.z, 0.0, 1.0), brk = step(1.0, vA.z);
vec2 auv = vec2(0.0); if (m == 12) auv = vec2((floor(ns * 7.99) + clamp(vT.x, 0.01, 0.99)) / 8.0, 1.0 - (1.0 - vT.y) * 0.122 - 0.0015); else if (m == 16) auv = vec2((floor(ns * 3.99) + vT.x) / 4.0, 0.875 - (1.0 - vT.y) * 0.125); else if (m == 17) auv = vec2(vT.x * 0.25, 0.75 - (1.0 - vT.y) * 0.125); else if (m == 18) auv = vec2(floor(mod(ns * 4.0, 2.0)) * 0.5 + clamp(vT.x, 0.004, 0.996) * 0.5, 0.625 - floor(ns * 2.0) * 0.3125 - (1.0 - clamp(vT.y, 0.01, 0.99)) * 0.3125);
vec3 at = textureLod(uAtlas, auv, clamp(log2(length(vV) * 0.09), 0.0, 4.0)).rgb; vec3 amb = uFogColor * 1.3 + vec3(1.0, 0.75, 0.5) * 0.035 * uLamp;
if (m == 0 || m == 20) { vec3 c = m == 20 ? mix(vec3(0.02, 0.05, 0.11), vec3(0.09, 0.012, 0.014), step(0.5, ns)) : fc.rgb; diffuseColor.rgb = c; fM = m == 20 ? 0.0 : fc.a; fR = mix(0.5, 0.36, fM); frCoat = 1.0; }
else if (m == 1) { diffuseColor.rgb = vec3(0.004); fR = 0.05; frCoat = 0.4; frGlow = cabin(vO, vd, amb); }
else if (m == 15) { diffuseColor.rgb = vec3(0.004); fR = 0.05; frCoat = 0.4; frGlow = saloon(vO, vd, amb); }
else if (m == 2) { diffuseColor.rgb = vec3(0.018); fR = 0.62; frShade = 0.7; } else if (m == 3) { diffuseColor.rgb = vec3(0.011) * (1.0 + 0.5 * (1.0 - uWet)); fR = 0.88 - 0.3 * uWet; frShade = 0.45; }
else if (m == 4) { float dk = step(0.72, fract(ns * 5.3)); diffuseColor.rgb = mix(vec3(0.2, 0.203, 0.206), vec3(0.03), dk); fM = mix(0.85, 0.3, dk); fR = 0.32; frShade = 0.45; } else if (m == 5) { diffuseColor.rgb = vec3(0.008); fR = 0.12; frCoat = 1.0; }
else if (m == 6) { float rl = length(vT.xy - 0.5) * 2.0, lens = smoothstep(1.05, 0.85, rl), core = 0.35 + 0.65 * smoothstep(0.95, 0.35, rl); diffuseColor.rgb = vec3(0.012) + vec3(0.05, 0.055, 0.06) * lens + 0.26 * smoothstep(0.16, 0.04, abs(rl - 0.8)); fR = 0.1; /* dark projector eye in a bright bezel */ frCoat = 1.0; float on = mix(0.0, 1.0, smoothstep(0.1, 0.4, uLamp + uRain)); frGlow = lens * core * vec3(1.0, 0.94, 0.84) * (0.06 + on * (1.5 + 26.0 * pow(clamp(vd.z, 0.0, 1.0), 14.0) + 3.0 * clamp(vd.z, 0.0, 1.0))); }
else if (m == 7) { diffuseColor.rgb = vec3(0.6); fR = 0.2; frGlow = vec3(1.0, 0.97, 0.93) * mix(3.2, 2.4, uLamp) * (0.3 + 0.7 * clamp(vd.z, 0.0, 1.0)); }
else if (m == 8) { diffuseColor.rgb = vec3(0.13, 0.004, 0.005); fR = 0.1; frCoat = 1.0; frGlow = vec3(1.0, 0.02, 0.012) * (0.05 + 0.22 * uLamp + brk * 1.7) * (0.4 + 0.6 * fwd) * ribs(vO.x); }
else if (m == 9) { diffuseColor.rgb = vec3(0.2, 0.01, 0.01); fR = 0.2; float on = smoothstep(0.1, 0.4, uLamp + uRain); frGlow = vec3(1.0, 0.035, 0.018) * (0.1 + 2.6 * on + 6.0 * brk) * (0.25 + 0.75 * fwd) * ribs(vO.x); }
else if (m == 10) { diffuseColor.rgb = vec3(0.06, 0.004, 0.004); fR = 0.2; frGlow = vec3(1.0, 0.03, 0.015) * 7.0 * brk * (0.3 + 0.7 * fwd); }
else if (m == 11) { float bl = step(0.55, fract(ns * 7.1)) * step(vO.y, 1.0); diffuseColor.rgb = mix(vec3(0.55, 0.56, 0.58), vec3(0.012), bl); fM = 1.0 - bl; fR = 0.2; } else if (m == 12) { diffuseColor.rgb = at * 0.8; fR = 0.45; frGlow = at * 0.14 * uLamp * fwd; }
else if (m == 13) { float g = abs(fract(vO.y * 34.0) - 0.5), w = fwidth(vO.y * 34.0); float s = mix(smoothstep(0.18, 0.3, g), 0.4, clamp(w * 1.6, 0.0, 1.0)); diffuseColor.rgb = vec3(0.003) + vec3(0.022) * s; fR = 0.45; }
else if (m == 14) { diffuseColor.rgb = vec3(0.45, 0.14, 0.01); fR = 0.25; frCoat = 0.5; frGlow = vec3(1.0, 0.35, 0.03) * 0.12 * uLamp; } else if (m == 16) { diffuseColor.rgb = vec3(0.005); fR = 0.1; frGlow = at * mix(2.2, 2.0, uLamp); }
else if (m == 17) { diffuseColor.rgb = at * 0.7; fR = 0.4; frGlow = at * vec3(1.0, 0.86, 0.5) * mix(0.25, 1.9, uLamp); } else if (m == 18) { diffuseColor.rgb = vT.x < -0.5 ? vec3(0.72) : at * 0.85; fR = 0.5; }
else if (m == 21) { diffuseColor.rgb = vec3(0.3, 0.01, 0.01); fR = 0.25; frGlow = vec3(1.0, 0.03, 0.02) * 0.1 * uLamp; } else if (m == 22) { vec2 q = floor(vec2(vT.x * 34.0, vT.y * 2.0)); float ck = mix(mod(q.x + q.y, 2.0), 0.5, clamp(fwidth(vT.x * 34.0), 0.0, 1.0)); diffuseColor.rgb = mix(fc.rgb, vec3(0.012), ck); fR = 0.4; frCoat = 1.0; } else { diffuseColor.rgb = vec3(0.0015); fR = 1.0; }
{ // film of road dirt: heavier towards the sills and behind the wheels, mostly rinsed darker when wet
  float lvl = 0.35 + 0.65 * fract(ns * 9.7), n = dot(texture2D(uDirtMap, vec2(vO.z + vO.x, vO.y) * 0.7 + ns * 7.0).rg, vec2(0.55, 0.55)), dirt = smoothstep(0.80, 0.12, vO.y + (0.45 - n) * 0.5) * (0.45 + 0.8 * n) * lvl * (m == 19 ? 0.1 : m == 3 || m == 13 || m == 4 ? 0.14 : m == 2 ? 0.25 : m == 1 || m == 15 ? 0.0 : m >= 6 && m <= 10 ? 0.15 : 0.55); vec3 dc = vec3(0.115, 0.1, 0.082) * mix(1.0, 0.45, uWet);
  diffuseColor.rgb = mix(diffuseColor.rgb, dc, dirt * 0.62); fM *= 1.0 - dirt; fR = mix(fR, 0.85 - 0.35 * uWet, dirt); frCoat *= 1.0 - dirt * mix(0.8, 0.35, uWet); frCoatR = mix(0.04 + 0.05 * lvl * (1.0 - uWet), 0.4, dirt * (1.0 - uWet * 0.6)); if (m == 18) { frCoat = uWet * 0.7; frCoatR = 0.12; } }`;
const ROUGH = 'roughnessFactor = fR; metalnessFactor = fM;';
// Metallic paint: bright where it faces you, deeper at the edges, with a grain of flakes when you stand next to it.
const FLOP = /* glsl */ `if (m == 0) { float nv_ = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), px_ = length(fwidth(vO)); diffuseColor.rgb *= mix(1.0, 0.62 + 0.62 * nv_ * nv_, fM); if (px_ < 0.005) { vec3 c_ = floor(vO / 0.0016); diffuseColor.rgb *= 1.0 + fM * (1.0 - px_ / 0.005) * (0.7 * h21(c_.xy + c_.z * 1.7) - 0.35); } }`;
// Reflection occlusion: the sky map knows nothing of the road or the street canyon, so the lower half of a car would mirror bright sky.
const OCC = /* glsl */ `
#include <lights_fragment_maps>
{ vec3 rw = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix); float city = frCity(vFrW), sv = frSkyVis(vFrW), along = max(abs(rw.x), abs(rw.z)) / max(length(rw.xz), 1e-3);
  float hor = mix(0.02, mix(0.66, 0.1, smoothstep(0.93, 0.995, along)), city) + 0.05 * sin(rw.x * 23.0) * sin(rw.z * 19.0) * city, sky = smoothstep(hor - 0.06, hor + 0.1, rw.y), gnd = smoothstep(0.03, -0.05, rw.y);
  vec3 low = mix(uFogColor * mix(0.2, 0.35, uLamp) + uBounce * mix(0.025, 0.12, uLamp), uBounce * mix(0.012 + 0.065 * exp(min(rw.y, 0.0) * 9.0), 0.09, uLamp) + uFogColor * 0.05, gnd); // street walls, then road
  radiance = mix(radiance, mix(low, radiance / sv, sky), (1.0 - material.roughness * 0.5) * max(city, 0.35)); clearcoatRadiance = mix(clearcoatRadiance, mix(low, clearcoatRadiance / mix(sv, 1.0, 0.4), sky), max(city, 0.35)); float sh_ = mix(frShade, 1.0, 0.7 * uLamp); radiance *= sh_; float nu_ = inverseTransformDirection(geometryNormal, viewMatrix).y; irradiance *= sh_ * mix(mix(0.12, 0.46, smoothstep(-0.4, 0.9, nu_)) * mix(0.45, 1.0, smoothstep(0.15, 1.0, vO.y)), 1.0, uLamp); } // by day a wall of the street hides half of what the open canyon receives, and the road shades what lies low`;
let atlas;
// lite (far detail level): no per-lamp or per-beam lights, just an average street-lamp term from above.
export function vehicleMaterial(cabin, lite = false) {
  const m = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05 }), c = cabin; atlas ||= makeAtlas();
  patch(m, { key: 'traffic', lamps: !lite, heads: !lite, uniforms: { uAtlas: { value: atlas }, uDirtMap: { value: tex('car_dirt') }, uCab: { value: new THREE.Vector4(c.hw, c.belt, c.roof, 0) }, uCabZ: { value: new THREE.Vector4(c.zf, c.zr, c.seat, 0) }, uSeat2: { value: c.seat2 } }, vertDefs: VERT_DEFS, vert: VERT, defs: DEFS, color: COLOR, rough: ROUGH, normal: lite ? '' : FLOP, emissive: `totalEmissiveRadiance = frGlow;${lite ? ' totalEmissiveRadiance += (diffuseColor.rgb + 0.02) * vec3(1.0, 0.72, 0.44) * uLamp * uLampI * 0.45 * (0.25 + 0.75 * clamp(inverseTransformDirection(normal, viewMatrix).y, 0.0, 1.0));' : ''}`, post: 'gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(2.5) + frGlow);' });
  const base = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => {
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${VERT_NORMAL}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_POS}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = frCoat; material.clearcoatF0 = vec3(m == 0 ? 0.06 : 0.04); material.clearcoatRoughness = min(1.0, frCoatR + geometryRoughness);').replace('#include <lights_fragment_maps>', OCC); base(sh, r); }; return m;
}
