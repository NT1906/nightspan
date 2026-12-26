// Car paint. makePaint(hex, {uniforms}) -> patched MeshPhysicalMaterial: dark metallic base with view-dependent flop and stable flakes,
// under a sharp, faintly orange-peeled clearcoat with rain beads. Vertex attribute aM.z = 1 switches a panel to carbon/gloss-black trim.
import * as THREE from 'three'; import { patch } from '../render/materials.js'; import { ENV_GLSL, DROPS_GLSL, DIRT_GLSL, carUniforms, withEnv } from './hero/env.js';
// mat.userData.setPaint(hex, finish) repaints a finished car through uniforms only: no new material, no shader compile.
export const FINISH = { // fin: flake strength, view-dependent flop, extra blur of the lacquer
  metallic: { metalness: 0.92, roughness: 0.33, clearcoat: 1, clearcoatRoughness: 0.08, fin: [1, 1, 0] },
  gloss: { metalness: 0.05, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05, fin: [0, 0, 0] },
  satin: { metalness: 0.86, roughness: 0.46, clearcoat: 0.6, clearcoatRoughness: 0.42, fin: [0.45, 1, 0.13] },
};
export const PLAYER_COLORS = [0x272729, 0x8a0d12, 0x0c2f6b, 0xc9ccd0, 0x0d4a35, 0xd07a10, 0x4a1766, 0xe8e6df];
export function makePaint(hex, { uniforms = carUniforms() } = {}) {
  const base = new THREE.Color(hex), uGain = { value: 1 }, uFin = { value: new THREE.Vector3(1, 1, 0) }, gain = (c) => Math.min(7, 1 + 0.125 / Math.max(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, 0.02)); uGain.value = gain(base);
  const m = patch(new THREE.MeshPhysicalMaterial({ color: base, metalness: 0.92, roughness: 0.33, clearcoat: 1, clearcoatRoughness: 0.08 }), {
    key: 'carpaint', canyon: false, uniforms: { ...uniforms, uGain, uFin },
    vertDefs: 'attribute vec4 aM; varying vec3 vLoc, vLocN; varying float vTrim;', vert: 'vLoc = position; vLocN = normal; vTrim = aM.z;',
    defs: `uniform float uGain; uniform vec3 uFin; varying vec3 vLoc, vLocN; varying float vTrim; float frCoatBlur = 0.0, frDirtK = 0.0, frEdge = 1.0; ${ENV_GLSL} ${DROPS_GLSL} ${DIRT_GLSL}
vec3 frFlake(vec3 p, float c){ vec3 i = floor(p / c); return vec3(frH(i.xy + i.z * 7.31), frH(i.yz + i.x * 3.17 + 19.0), frH(i.zx + i.y * 5.71 + 47.0)) * 2.0 - 1.0; }`,
    normal: /* glsl */ `
  float fw_ = max(length(dFdx(vLoc)), length(dFdy(vLoc))), nv_ = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); vec3 nW_ = normalize(vLocN);
  if (vTrim < 0.5) {
    diffuseColor.rgb = min(diffuseColor.rgb * mix(1.0, mix(0.6, mix(1.0 + (uGain - 1.0) * 0.12, uGain, smoothstep(0.3, 1.0, uLamp)), nv_ * nv_ * (0.35 + 0.65 * nv_)), uFin.y), vec3(0.95)); // flop: face bright, edge dark
    float ff_ = clamp(1.25 - fw_ / 0.0036, 0.0, 1.0) * uFx.z * uFin.x; if (ff_ > 0.0) { // flakes: cell size follows the pixel footprint in octaves so they never go sub-pixel
      float o_ = log2(max(fw_ * 1.5, 0.0005) / 0.0005), k_ = floor(o_), c_ = 0.0005 * exp2(k_); vec3 a_ = mix(frFlake(vLoc, c_), frFlake(vLoc, c_ * 2.0), smoothstep(0.6, 1.0, o_ - k_));
      a_ *= a_ * a_; normal = normalize(normal + a_ * 0.10 * ff_); diffuseColor.rgb *= 1.0 + (0.15 * a_.x + 0.9 * a_.y * a_.y) * ff_; } // cubed: most flakes lie flat, a few catch the light
    roughnessFactor += 0.05 * (1.0 - ff_) * uFin.y;
  } else { // 2x2 twill carbon under lacquer, fading to plain gloss black
    vec3 a_ = abs(nW_); vec2 u_ = (a_.y > max(a_.x, a_.z) ? vLoc.xz : (a_.x > a_.z ? vLoc.zy : vLoc.xy)) / 0.0042, i_ = floor(u_); float tw_ = step(1.5, mod(i_.x + i_.y, 4.0)), cf_ = clamp(1.4 - fw_ / 0.0032, 0.0, 1.0);
    diffuseColor.rgb = vec3(mix(0.022, 0.055, uLamp)) * mix(1.0, mix(0.45, 1.9, tw_), cf_); metalnessFactor = 0.25; roughnessFactor = 0.34; normal = normalize(normal + (tw_ > 0.5 ? dFdx(vViewPosition) : dFdy(vViewPosition)) / max(fw_, 1e-6) * 0.12 * cf_);
  }
  frEdge = 1.0 - 0.8 * smoothstep(0.3, 1.1, length(fwidth(vLocN))); /* panel gaps thinner than a pixel: no sparks */ frDirtK = frDirt(vLoc, nW_) * (vTrim > 0.5 ? 0.6 : 1.0); if (frDirtK > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, FR_DIRT * mix(1.0, 0.4, uCarD.y), frDirtK * 0.75); metalnessFactor *= 1.0 - frDirtK; roughnessFactor = mix(roughnessFactor, mix(0.9, 0.5, uCarD.y), frDirtK); }`,
    emissive: /* glsl */ `
  { float pe_ = clamp(1.3 - fw_ / 0.004, 0.0, 1.0); vec3 p_ = vLoc * 640.0; clearcoatNormal = normalize(clearcoatNormal + 0.0032 * pe_ * sin(p_ + 2.1 * sin(p_.yzx * 0.63 + 1.7))); // orange peel
    vec4 dr_ = frDrops(vLoc, nW_, fw_); if (dr_.w > 0.0) { float ch_ = cos(uCarP.w), sh_ = sin(uCarP.w); vec3 g_ = vec3(dr_.x * ch_ - dr_.z * sh_, dr_.y, dr_.x * sh_ + dr_.z * ch_); clearcoatNormal = normalize(clearcoatNormal + (viewMatrix * vec4(g_, 0.0)).xyz * 0.55); diffuseColor.rgb *= 1.0 - 0.25 * dr_.w; }
    if (vLoc.z > 1.9 && vLoc.y < 0.6) { vec3 q_ = vLoc - vec3(0.0, 0.36, 2.17); totalEmissiveRadiance += vec3(1.0, 0.94, 0.82) * uLamp * 0.035 * exp(-(q_.x * q_.x * 14.0 + q_.y * q_.y * 60.0)); } // plate lamp spill
    frCoatBlur = 0.05 * frDirtK + 0.006 * uCarD.y * clamp(fw_ / 0.006, 0.0, 1.0) + (vTrim < 0.5 ? uFin.z : 0.0); }`,
  });
  m.userData.setPaint = (c, finish = 'metallic') => { const { fin, ...f } = FINISH[finish] || FINISH.metallic; m.color.set(c); uGain.value = gain(m.color); if (finish === 'gloss') m.color.multiplyScalar(1 - 0.42 * (0.2126 * m.color.r + 0.7152 * m.color.g + 0.0722 * m.color.b)); /* light solid colours would burn out in the sun */ uFin.value.fromArray(fin); Object.assign(m, f); };
  const prev = m.onBeforeCompile, k = m.customProgramCacheKey; m.onBeforeCompile = (sh, r) => { prev(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - frDirtK * mix(0.85, 0.4, uCarD.y);'); }; m.customProgramCacheKey = () => `${k()}|dirt`;
  return withEnv(m, uniforms, 'mix(0.72, 1.0, smoothstep(0.08, 0.36, vLoc.y)) * frEdge', 'paint', false, [0.35, 0.6, 0.15, 0.4]);
}
