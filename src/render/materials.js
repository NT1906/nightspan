// patch(material, opts): the one shader hook used by EVERY lit world material. Adds:
//  - analytic street-lamp lighting (lamps are on a known lattice, so any fragment can find its nearest ones: no light limit)
//  - vehicle low beams (G.uHL*)   - two-map sun shadows   - street-canyon sky occlusion + bounced light   - haze (frFog)   - vFrW (world position) and optional custom GLSL
// opts: { lamps=true, heads=true, canyon=true, uniforms={}, defs='', vertDefs='', vert='', color='', rough='', normal='', emissive='', post='', key='' }
// GLSL snippets run after: color->diffuseColor, rough->roughnessFactor/metalnessFactor, normal->normal (view space), emissive->totalEmissiveRadiance, post->gl_FragColor (linear HDR, before fog)
// In every lit snippet you can also call: vec3 frLampCol(vec2 lampHeadXZ) = tint*brightness of that street lamp (JS twin: lampTint(x,z)); float frSkyVis(vec3 worldPos) = how much sky a point sees (1 open, ~0.35 at street level downtown).
import * as THREE from 'three';
import { G, MAX_HL } from './globals.js'; import { FOG_GLSL } from './fog.js'; export { FOG_GLSL };
import { BRIDGE, DOWNTOWN, HEADLAND, STREET_LAMP } from '../../shared/layout.js';
const f = (n) => Number(n).toFixed(4);
// Vehicle lamps for the mirror-free wet road (tier low): xyz = middle of the lamp pair, w = brightness (+ head lamps, - tail lamps). Filled by headlights.js.
export const MAX_VL = 6; G.uVL ||= { value: Array.from({ length: MAX_VL }, () => new THREE.Vector4()) }; G.uVLN ||= { value: 0 };

// ---- street lamps ----
// Peak intensity; colour and brightness vary per lamp. Keep lampTint() and frLampCol() identical so lamp heads (props) match the light they cast.
export const LAMP_GLSL = /* glsl */ `
const float LAMP_CITY = 330.0, LAMP_BRIDGE = 600.0;
vec3 frLampCol(vec2 p) {
  float h = fract(dot(floor(p + 0.5), vec2(0.1271, 0.3117))); h = fract(h * (h + 7.13) * 3.7);
  bool br = abs(p.y) < 912.0; float a = br ? 0.72 : 0.62, b = br ? 0.90 : 0.86;
  vec3 c = h < a ? (br ? vec3(1.0, 0.72, 0.43) : vec3(1.0, 0.60, 0.28)) : h < b ? vec3(1.0, 0.82, 0.58) : vec3(0.78, 0.90, 1.0);
  float q = fract(h * 41.3), k = 0.78 + 0.44 * fract(h * 13.7);
  if (q < 0.03) k *= 0.12 + 0.6 * step(0.55, fract(sin(floor(uTime * 11.0) + q * 900.0) * 43758.5453));
  return c * k;
}`;
export function lampTint(x, z) { // [r,g,b] multiplier for the lamp whose HEAD is at x,z (failing lamps return a low value)
  const fr = (v) => v - Math.floor(v), t = Math.floor(x + 0.5) * 0.1271 + Math.floor(z + 0.5) * 0.3117; let h = fr(t); h = fr(h * (h + 7.13) * 3.7);
  const br = Math.abs(z) < 912, c = h < (br ? 0.72 : 0.62) ? (br ? [1, 0.72, 0.43] : [1, 0.6, 0.28]) : h < (br ? 0.9 : 0.86) ? [1, 0.82, 0.58] : [0.78, 0.9, 1], k = (0.78 + 0.44 * fr(h * 13.7)) * (fr(h * 41.3) < 0.03 ? 0.15 : 1);
  return c.map((v) => v * k);
}
// GLSL that calls fn(vec3 lampPos, float intensity) for the lattice lamps nearest to world position p (up to 4 on the bridge, 8 at a junction). Skips everything above the lamps.
export const lampLattice = (fn, p) => /* glsl */ `
if (abs(${p}.z) < 945.0) {
  if (abs(${p}.x) < 40.0 && ${p}.y < 50.0) { float z0 = floor(${p}.z / ${f(BRIDGE.lampSpacing)}); for (int i = 0; i < 2; i++) {
    float z = (z0 + float(i)) * ${f(BRIDGE.lampSpacing)}, y = ${f(4 + BRIDGE.lampH + BRIDGE.rise / 2)} + ${f(BRIDGE.rise / 2)} * cos(3.14159265 * clamp(z, -900.0, 900.0) / 900.0);
    if (y > ${p}.y && abs(z) < 866.0) { ${fn}(vec3(${f(-(BRIDGE.lampX - 2))}, y, z), LAMP_BRIDGE); ${fn}(vec3(${f(BRIDGE.lampX - 2)}, y, z), LAMP_BRIDGE); } } }
}
if (abs(${p}.z) > 885.0 && ${p}.y < ${f(4.15 + STREET_LAMP.h)}) {
  bool dn = ${p}.z < 0.0; float gx0 = dn ? ${f(DOWNTOWN.xs[0])} : ${f(HEADLAND.xs[0])}, gx1 = dn ? ${f(DOWNTOWN.xs.at(-1))} : ${f(HEADLAND.xs.at(-1))};
  float zl = dn ? ${f(Math.min(DOWNTOWN.zs[0], DOWNTOWN.zs.at(-1)))} : ${f(Math.min(HEADLAND.zs[0], HEADLAND.zs.at(-1)))}, zh = dn ? ${f(Math.max(DOWNTOWN.zs[0], DOWNTOWN.zs.at(-1)))} : ${f(Math.max(HEADLAND.zs[0], HEADLAND.zs.at(-1)))}, y = ${f(4.15 + STREET_LAMP.h)};
  float ax = clamp(floor((${p}.x - gx0) / 120.0 + 0.5) * 120.0 + gx0, gx0, gx1), hw = abs(ax) < 1.0 ? 12.4 : 8.2;
  if (abs(${p}.x - ax) < 30.0) { float as = ${f(STREET_LAMP.aveSpacing)}, k0 = floor((${p}.z - zl) / as - 0.5), ea = smoothstep(30.0, 23.0, abs(${p}.x - ax)); // fades out before the search stops: no cut across the road
    for (int i = 0; i < 2; i++) { float z = zl + (k0 + float(i) + 0.5) * as; if (z > zl && z < zh) { ${fn}(vec3(ax - hw, y, z), LAMP_CITY * ea); ${fn}(vec3(ax + hw, y, z), LAMP_CITY * ea); } } }
  float sz = clamp(floor((${p}.z - zl) / 100.0 + 0.5) * 100.0 + zl, zl, zh);
  if (abs(${p}.z - sz) < 30.0) { float j0 = floor((${p}.x - gx0) / 30.0 - 0.5), es = smoothstep(30.0, 23.0, abs(${p}.z - sz));
    for (int i = 0; i < 2; i++) { float x = gx0 + (j0 + float(i) + 0.5) * 30.0; if (x > gx0 && x < gx1) { ${fn}(vec3(x, y, sz - 8.2), LAMP_CITY * es); ${fn}(vec3(x, y, sz + 8.2), LAMP_CITY * es); } } }
}`;
// Lamps and beams accumulate in world space: diffuse irradiance (frE) and one cheap specular lobe (GGX * Kelemen visibility, no square roots or matrix work per light); material terms are applied once in LIGHT_END.
// Clear-coated paint keeps three's full RE_Direct.
const LIGHT_ACC = /* glsl */ `
vec3 frE = vec3(0.0), frS0 = vec3(0.0), frS5 = vec3(0.0); vec3 frN = geometryNormal * frV, frVw = geometryViewDir * frV; float frA2 = max(material.roughness * material.roughness, 0.004); frA2 *= frA2;
#ifdef USE_CLEARCOAT
#define frAdd(LW, NL, C, K) { if (frSpec) { directLight.direction = frV * (LW); directLight.color = (C); vec3 sp_ = reflectedLight.directSpecular; frLight(directLight); reflectedLight.directSpecular = mix(sp_, reflectedLight.directSpecular, K); } else frE += (C) * (NL); }
#else
#define frAdd(LW, NL, C, K) { vec3 e_c = (C) * (NL); frE += e_c; if (frSpec) { vec3 h_ = (LW) + frVw; float hh = max(dot(h_, h_), 1e-3), nh = dot(frN, h_), dd = nh * nh / hh * (frA2 - 1.0) + 1.0, sp = (K) * RECIPROCAL_PI * frA2 / (dd * dd * hh), fx = 1.0 - 0.5 * sqrt(hh), f2 = fx * fx; e_c *= sp; frS0 += e_c; frS5 += e_c * (f2 * f2 * fx); } }
#endif`;
const LIGHT_END = /* glsl */ `reflectedLight.directDiffuse += frE * BRDF_Lambert(material.diffuseContribution); reflectedLight.directSpecular += material.specularColorBlended * (frS0 - frS5) + material.specularF90 * frS5;`;
const LAMP_LOOP = /* glsl */ `
#define frLampL(P, I) { vec3 d_ = (P) - vFrW; float r2_ = dot(d_, d_), nl_ = dot(d_, frN); if (r2_ < 1500.0 && nl_ > FR_NL) { float ir_ = inversesqrt(r2_), ly_ = d_.y * ir_, e_ = (I) * ly_ * ly_ / (r2_ + 1.0) * (1.0 - r2_ / 1500.0) * frLa - 0.03; \
  if (e_ > 0.0) { vec3 c_ = frLampCol((P).xz) * e_; vec3 l_ = d_ * ir_; frAdd(l_, max(nl_ * ir_, 0.0), c_, 1.0) } } }
#ifdef USE_CLEARCOAT
#define FR_NL -1e3
#else
#define FR_NL 0.0
#endif
float frLa = uLamp * uLampI; if (frLa > 0.01 && frDist < 1200.0) { ${lampLattice('frLampL', 'vFrW')} }`;

// ---- low beams: two lamps, sharp cut-off just below the horizon, kinked up towards the kerb side; blocked by the nearest car ahead ----
const HEAD_LOOP = /* glsl */ `
if (uLite < 0.5 && uHLN > 0 && frDist < 140.0 && abs(vFrW.y - uHLPos[0].y) < 12.0 && vFrW.x > uHLBox.x && vFrW.z > uHLBox.y && vFrW.x < uHLBox.z && vFrW.z < uHLBox.w) for (int i = 0; i < uHLN; i++) { vec4 P = uHLPos[i]; vec3 q = vFrW - P.xyz; vec4 D = uHLDir[i];
  float al = dot(q.xz, D.xz); if (al < 0.25 || al > P.w) continue; float la = dot(q.xz, vec2(-D.z, D.x)); if (abs(la) > al * 0.9 + 1.0) continue;
  float ia = 1.0 / al, v = q.y * ia - D.y - 0.034 * smoothstep(0.0, 0.14, la * ia); if (v > 0.3) continue;
  float r2 = dot(q, q), w = 1.0 - al / P.w, g = 2.2 * w * w / (r2 + 8.0); if (g < 4e-6) continue;
  float h = (abs(la) - 0.62) * ia; h *= h; float b = (exp(-h * 30.0 + min(v, 0.0) * 9.0) + 0.26 * exp(-h * 4.5 + min(v, 0.0) * 2.2)) * (1.0 - smoothstep(-0.014, 0.022, v)) + 0.010;
  vec4 O = uHLOcc[i]; if (al > O.x) { float t = O.x * ia; b *= 1.0 - smoothstep(-0.3, 0.2, O.z - abs(la * t - O.y)) * step(q.y * t, O.w); }
  vec3 c = uHLCol[i] * (b * g); if (c.g < 1.5e-3) continue; vec3 l = q * -inversesqrt(r2); float nl = dot(l, frN); frE += c * 0.06;
  if (nl > FR_NL) frAdd(l, max(nl, 0.0), c, 0.12) }`;

const LIGHT_GLSL = /* glsl */ `
uniform float uLamp, uLampI, uSunOn, uLite; uniform vec3 uBounce, uBounceDir; uniform float uAmbI; uniform vec4 uHLBox; uniform int uHLN; uniform vec4 uHLPos[${MAX_HL}], uHLDir[${MAX_HL}], uHLOcc[${MAX_HL}]; uniform vec3 uHLCol[${MAX_HL}];
${LAMP_GLSL}
float frCity(vec3 p) { return p.z < 0.0 ? smoothstep(-900.0, -960.0, p.z) * smoothstep(-1880.0, -1820.0, p.z) * smoothstep(780.0, 710.0, abs(p.x)) : 0.35 * smoothstep(905.0, 950.0, p.z) * smoothstep(290.0, 240.0, abs(p.x)); }
float frSkyVis(vec3 p) { return 1.0 - 0.64 * frCity(p) * (1.0 - smoothstep(2.0, 85.0, p.y)); }`;
// Sun: light 0 carries the crisp map around the player, light 1 (black) only carries the wide map.
const SHADOW_GLSL = /* glsl */ `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
float frPcf(sampler2DShadow m, vec3 c, vec2 px) { // 3x3 bilinear taps, tent weights: smooth, no noise
  vec3 o = vec3(-1.5, 0.0, 1.5);
  return (texture(m, vec3(c.xy + o.xx * px, c.z)) + texture(m, vec3(c.xy + o.zx * px, c.z)) + texture(m, vec3(c.xy + o.xz * px, c.z)) + texture(m, vec3(c.xy + o.zz * px, c.z))
    + 2.0 * (texture(m, vec3(c.xy + o.xy * px, c.z)) + texture(m, vec3(c.xy + o.zy * px, c.z)) + texture(m, vec3(c.xy + o.yx * px, c.z)) + texture(m, vec3(c.xy + o.yz * px, c.z)))
    + 4.0 * texture(m, c)) / 16.0;
}
uniform float uSunSoft;
float frSunShadow() {
  vec3 a = vDirectionalShadowCoord[0].xyz, b = vDirectionalShadowCoord[1].xyz; vec2 ea = abs(a.xy - 0.5), eb = abs(b.xy - 0.5);
  float wa = 1.0 - smoothstep(0.44, 0.49, max(ea.x, ea.y)), wb = 1.0 - smoothstep(0.46, 0.495, max(eb.x, eb.y)), s = 1.0;
  if (wa < 1.0) { s = 1.0 - 0.85 * frCity(vFrW) * (1.0 - smoothstep(15.0, 90.0, vFrW.y)); if (wb > 0.0) s = mix(s, frPcf(directionalShadowMap[1], vec3(b.xy, b.z + directionalLightShadows[1].shadowBias), 1.0 / directionalLightShadows[1].shadowMapSize), wb); }
  if (wa > 0.0) { vec2 px = 1.0 / directionalLightShadows[0].shadowMapSize; vec3 c = vec3(a.xy, a.z + directionalLightShadows[0].shadowBias); float n = frPcf(directionalShadowMap[0], c, px);
    // Penumbra: the sun is half a degree wide, so an edge blurs over 0.0093 x the distance to what casts it. Lamp posts, trees and cars keep the crisp edge above; whatever stands more than
    // 14 m towards the sun (walls, roofs) is found with nine taps, and only where they disagree is its distance estimated and the edge drawn with a fixed 16-tap disc of the true size.
    if (uSunSoft > 0.5 && uLite < 0.5) {
      const float M = 1.0 / 76.0, Z = 1.0 / 899.0; vec3 e = c - vec3(0.0, 0.0, 14.0 * Z); const mat2 Q = mat2(0.70710678, 0.70710678, -0.70710678, 0.70710678), V = mat2(-0.73736888, 0.67549029, -0.67549029, -0.73736888);
      vec2 o = vec2(0.6 * M, 0.0); float hit = 1.0 - texture(directionalShadowMap[0], e); for (int i = 0; i < 8; i++) { hit += 1.0 - texture(directionalShadowMap[0], vec3(e.xy + o, e.z)); o = Q * o; }
      if (hit > 8.99) n = 0.0; else if (hit > 0.01) {
        float d = 24.0 * hit; for (int i = 0; i < 8; i++) { vec2 q = e.xy + o; d += 40.0 * (1.0 - texture(directionalShadowMap[0], vec3(q, e.z - 20.0 * Z))) + 50.0 * (1.0 - texture(directionalShadowMap[0], vec3(q, e.z - 60.0 * Z))); o = Q * o; }
        float r = clamp(0.00465 * d / hit, 0.08, 0.6) * M, far = 0.0; o = vec2(1.0, 0.0); for (int i = 0; i < 16; i++) { far += texture(directionalShadowMap[0], vec3(e.xy + o * r * sqrt((float(i) + 0.5) / 16.0), e.z)); o = V * o; }
        n = (1.0 - max(frPcf(directionalShadowMap[0], e, px) - n, 0.0)) * far / 16.0; } }
    s = mix(s, n, wa); }
  return s;
}
#endif`;
const SUN = /* glsl */ `
float frDist = length(vViewPosition); mat3 frV = mat3(viewMatrix); bool frSpec = material.roughness < 0.6 && frDist < 90.0 && uLite < 0.5;
{ vec3 dn = fwidth(geometryNormal); material.roughness = sqrt(min(1.0, material.roughness * material.roughness + min(0.16, 0.35 * dot(dn, dn)))); } // normal-map detail below a pixel becomes roughness: no glitter
#ifdef USE_CLEARCOAT
frSpec = frDist < 200.0 && uLite < 0.5;
#endif
#define frLight(L) { if (frSpec) { RE_Direct(L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); } else { reflectedLight.directDiffuse += saturate(dot(geometryNormal, L.direction)) * L.color * BRDF_Lambert(material.diffuseContribution); } }
directLight.visible = true;
#if NUM_DIR_LIGHTS > 0
if (uSunOn > 0.5) { directLight.direction = directionalLights[0].direction; directLight.color = directionalLights[0].color;
  if (max(dot(directLight.direction, geometryNormal), dot(directLight.direction, geometryClearcoatNormal)) > 0.0) {
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
  if (receiveShadow && uSunOn > 1.5) directLight.color *= frSunShadow();
  #endif
  if (directLight.color.r > 1e-3) { frLight(directLight); // fully shadowed: skip
  #ifndef USE_CLEARCOAT
  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.6)); // a low sun turns glossy slivers (tar, studs) into sparks
  #endif
  } } }
#endif`;
const CANYON = /* glsl */ `{ float ci = frCity(vFrW), sv = 1.0 - 0.64 * ci * (1.0 - smoothstep(2.0, 85.0, vFrW.y)), hy = max(vFrW.y - 4.0, 0.0); vec3 nw = transpose(frV) * geometryNormal;
  irradiance = irradiance * (sv * uAmbI) + uBounce * (0.42 * smoothstep(960.0, 890.0, abs(vFrW.z)) * smoothstep(34.0, 24.0, abs(vFrW.x)) * exp(-hy * 0.02) + ci * exp(-hy * 0.055)) * max(0.75 - 0.35 * nw.y + dot(nw, uBounceDir), 0.1);
  radiance *= sv; 
  #ifdef USE_CLEARCOAT
  clearcoatRadiance *= mix(sv, 1.0, 0.4);
  #endif
}`;
const DIR_RE = /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/;
const LIGHTS_BEGIN = THREE.ShaderChunk.lights_fragment_begin.replace(DIR_RE, SUN);
if (!LIGHTS_BEGIN.includes('frSpec')) console.error('[materials] three.js light chunk changed: sun shadows not patched');

export function patch(mat, o = {}) {
  const { lamps = true, heads = true, canyon = true, uniforms = {}, defs = '', vertDefs = '', vert = '', color = '', rough = '', normal = '', emissive = '', post = '', key = '' } = o;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, G, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vFrW;\n${vertDefs}`)
      .replace('#include <project_vertex>', `vec4 frW = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nfrW = instanceMatrix * frW;\n#endif\nfrW = modelMatrix * frW; vFrW = frW.xyz;\n${vert}\n#include <project_vertex>`);
    const lit = mat.isMeshStandardMaterial;
    let s = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFrW; uniform float uTime, uWet, uRain;\n${FOG_GLSL}\n${lit ? LIGHT_GLSL : 'uniform float uLamp;'}\n${defs}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <fog_fragment>', `${post}\ngl_FragColor.rgb = frFog(gl_FragColor.rgb, vFrW);`);
    if (lit) s = s.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${rough}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SHADOW_GLSL}`)
      .replace('#include <lights_fragment_begin>', LIGHTS_BEGIN)
      .replace('#include <lights_fragment_maps>', `${lamps || heads ? LIGHT_ACC : ''}\n${lamps ? LAMP_LOOP : heads ? '#define FR_NL 0.0' : ''}\n${heads ? HEAD_LOOP : ''}\n${lamps || heads ? LIGHT_END : ''}\n#include <lights_fragment_maps>\n${canyon ? CANYON : ''}`);
    sh.fragmentShader = s;
  };
  const k = `fr|${lamps}|${heads}|${canyon}|${key}|${[defs, vertDefs, vert, color, rough, normal, emissive, post].join('~')}`; mat.customProgramCacheKey = () => k; mat.fog = false;
  return mat;
}
// vec3 frSky(vec3 worldDir): the graded sky without haze. Needs `uniform sampler2D uSkyMap` (included here); pass { uSkyMap: G.uSkyMap } (patch() already does).
export const SKY_GLSL = /* glsl */ `
uniform sampler2D uSkyMap;
vec3 frSky(vec3 d) { d = normalize(d); return textureLod(uSkyMap, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5), 0.0).rgb; }`;
// Texture helper: loads a Poly Haven set from public/assets/tex. sRGB diffuse, linear nor/arm, repeat + anisotropy. The picture is decoded off the main thread before it is uploaded.
// textureQuality() follows the preset: sharpness at grazing angles (aniso), and square maps no larger than q.texMax (packed sheets, which are not square, stay whole).
const loader = new THREE.TextureLoader(), cache = new Map(), full = new Map(); let aniso = 8, most = 4096;
const fit = (img) => { if (img.width <= most || img.width !== img.height) return img; const c = document.createElement('canvas'); c.width = c.height = most; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); return c; };
fit.differs = (t, img) => t.image.width !== (img.width === img.height ? Math.min(img.width, most) : img.width); let round = 0;
export function tex(name, srgb = false) {
  if (!cache.has(name)) {
    const t = new THREE.Texture(), M = THREE.DefaultLoadingManager, key = `decode ${name}`; // stays at version 0 until the picture is ready to upload
    loader.load(`/assets/tex/${name}.jpg`, ({ image }) => { const go = () => { full.set(t, image); t.image = fit(image); t.needsUpdate = true; M.itemEnd(key); }; M.itemStart(key); if (image.decode) image.decode().then(go, go); else go(); });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; cache.set(name, t);
  }
  return cache.get(name);
}
export function textureQuality(renderer, q) {
  const gl = renderer.getContext(), ext = gl.getExtension('EXT_texture_filter_anisotropic'), was = aniso, max = q.texMax || 4096, resize = most !== max; aniso = Math.min(q.aniso || 8, renderer.capabilities.getMaxAnisotropy()); most = max;
  const jobs = resize ? [...full].filter(([t, img]) => fit.differs(t, img)) : [], my = ++round, next = () => { const j = my === round && jobs.pop(); if (!j) return; const [t, img] = j; t.dispose(); t.image = fit(img); t.needsUpdate = true; setTimeout(next, 40); }; next(); // one at a time: all at once would stop the game
  for (const t of cache.values()) {
    if (t.anisotropy !== was || aniso === was) continue; t.anisotropy = aniso; const id = renderer.properties.get(t).__webglTexture; if (id && ext) { renderer.state.bindTexture(gl.TEXTURE_2D, id); gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, aniso); }
  }
}
export const texSet = (id) => ({ map: tex(`${id}_diff`, true), normalMap: tex(`${id}_nor`), roughnessMap: tex(`${id}_arm`), aoMap: tex(`${id}_arm`) });
