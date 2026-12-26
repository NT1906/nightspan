// Shared material of all street furniture: per-vertex roughness/metal/emissive, atlas prints, per-instance tint, grime, wetness and live signal lenses (codes 10-14; 17 / 19 = city / bridge lamp lens, coloured and flickering exactly like the light it casts).
import * as THREE from 'three'; import { patch, LAMP_GLSL, lampLattice } from '../../render/materials.js'; import { signal } from '../../../shared/traffic.js'; import { signalSlots as slots } from './place.js';
export { signalId, signalSlots } from './place.js';
const data = new Uint8Array(slots.length * 4), sigTex = new THREE.DataTexture(data, slots.length, 1); sigTex.needsUpdate = true;
let lastT = -9;
export function updateSignals(t) { if (Math.abs(t - lastT) < 0.08) return; lastT = t; let ch = false; for (let i = 0; i < slots.length; i++) { const s = signal(slots[i][0], slots[i][1], t), v = s === 'r' ? 0 : s === 'y' ? 1 : 2; if (data[i * 4] !== v) { data[i * 4] = v; ch = true; } } if (ch) sigTex.needsUpdate = true; }
// Street-lamp light evaluated per vertex (same lattice, colours and falloff as patch()): props are small, so this replaces the 8-lamp fragment loop.
export const LAMP_VDEFS = /* glsl */ `uniform float uLampI; varying vec3 vLL;\n${LAMP_GLSL}`;
export const lampVert = (wrap, soft = 1) => /* glsl */ `{ vec3 lN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal); vLL = vec3(0.0);
#define frVL(P, I) { vec3 d_ = (P) - vFrW; float r2_ = dot(d_, d_); if (r2_ < 2500.0) { vec3 l_ = d_ * inversesqrt(r2_); vLL += frLampCol((P).xz) * ((I) * ${soft > 1 ? '(0.25 + 0.75 * l_.y) * l_.y' : 'l_.y * l_.y'} / (r2_ + ${soft.toFixed(1)}) * (1.0 - r2_ / 2500.0) * max(0.0, dot(lN, l_) * ${(1 - wrap).toFixed(2)} + ${wrap.toFixed(2)})); } }
if (uLamp * uLampI > 0.01) { ${lampLattice('frVL', 'vFrW')} } vLL *= uLamp * uLampI * 0.3183; }`;
export const VERT_DEFS = /* glsl */ `attribute vec3 aC; attribute vec4 aP; attribute vec2 aU; attribute vec4 iA; varying vec3 vC; varying vec4 vP; varying vec2 vAt; varying vec3 vO; uniform sampler2D uSig; uniform float uLamp, uTime;\n`;
const VERT = /* glsl */ `vO = position; vP = aP; vAt = aU.x < 0.0 ? vec2(-1.0) : aU + iA.zw;
  { vec3 tn = vec3(floor(iA.x / 65536.0), mod(floor(iA.x / 256.0), 256.0), mod(iA.x, 256.0)) / 255.0; vC = aC * mix(vec3(1.0), tn * tn, aP.w);
  if (aP.z >= 9.5 && aP.z < 14.5) { int code = int(aP.z + 0.5), st = int(texelFetch(uSig, ivec2(int(mod(iA.y, 4096.0) + 0.5), 0), 0).r * 255.0 + 0.5); float on = 0.0;
    if (code == 10) on = float(st == 0); else if (code == 11) on = float(st == 1); else if (code == 12) on = float(st == 2); else if (code == 13) on = float(st == 2); else on = st == 0 ? 1.0 : st == 1 ? step(0.5, fract(uTime * 1.2)) : 0.0;
    vP.z = on * mix(4.5, 6.0, uLamp); vC *= mix(code > 12 ? 0.0 : 0.05, 1.0, on); } else if (aP.z > 14.5) { vC = frLampCol((instanceMatrix * vec4(aP.z > 18.0 ? 2.0 : 1.6, 0.0, 0.0, 1.0)).xz); vP.z = 17.0 * uLamp; } else vP.z = aP.z < 0.0 ? -aP.z : aP.z * uLamp; }`;
// fade: a second version of the material for the last stretch of an item's range, dissolved by a fine dither (only there: `discard` would slow down everything near). The range of each item travels in iA.y (see Field.finish), people bring their own value in iA.w.
export const fadeRange = { value: 1 };
const FADE_VERT = /* glsl */ `{ float mx = floor(iA.y / 4096.0) * uPropK; vFd = mx > 0.0 ? 1.0 - smoothstep(mx * 0.78, mx - 4.0, distance(cameraPosition, instanceMatrix[3].xyz)) : iA.w; }`;
export function propMaterial(atlas, { side = THREE.FrontSide, fade = false, key = '', heads = false, grime = 1, extraVert = '', soak = 1 } = {}) {
  return patch(new THREE.MeshStandardMaterial({ side }), { lamps: false, heads, key: `props${key}${fade ? 'fade' : ''}`, uniforms: { uAtlas: { value: atlas }, uSig: { value: sigTex }, uPropK: fadeRange }, vertDefs: VERT_DEFS + LAMP_VDEFS + (fade ? 'varying float vFd; uniform float uPropK;\n' : ''), vert: VERT + (fade ? FADE_VERT : '') + extraVert + lampVert(0.12),
    defs: /* glsl */ `varying vec3 vC; varying vec4 vP; varying vec2 vAt; varying vec3 vO; varying vec3 vLL; uniform sampler2D uAtlas; float pG;${fade ? ' varying float vFd;' : ''}
      float pH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float pN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(pH(i), pH(i + vec3(1,0,0)), f.x), mix(pH(i + vec3(0,1,0)), pH(i + vec3(1,1,0)), f.x), f.y), mix(mix(pH(i + vec3(0,0,1)), pH(i + vec3(1,0,1)), f.x), mix(pH(i + vec3(0,1,1)), pH(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
    color: (fade ? 'if (vFd < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= vFd) discard;\n' : '') + /* glsl */ `{ vec4 at = texture2D(uAtlas, vAt); diffuseColor.rgb = vAt.x >= -0.5 ? at.rgb * vC : vC; float ds = distance(cameraPosition, vFrW), fd = clamp(1.0 - ds / 45.0, 0.0, 1.0);
      pG = fd > 0.0 ? mix(0.5, pN(vFrW * vec3(5.0, 1.1, 5.0)) * 0.65 + pN(vFrW * 17.0) * 0.35, fd) : 0.5; float base = exp(-max(vO.y, 0.0) * 5.0) * (1.0 - 0.85 * clamp(dot(normalize(vNormal), mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)), 0.0, 1.0));
      diffuseColor.rgb *= mix(1.0, 0.72 + 0.5 * pG, ${grime.toFixed(2)}); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.031, 0.027), base * (0.35 + 0.5 * pG) * ${grime.toFixed(2)}); diffuseColor.rgb *= 1.0 - 0.25 * uWet * (1.0 - vP.y); }`,
    rough: /* glsl */ `metalnessFactor = vP.y; roughnessFactor = clamp(vP.x * (0.8 + 0.4 * pG), 0.05, 1.0); { float up = clamp(dot(normalize(vNormal), mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)), 0.0, 1.0); roughnessFactor = mix(roughnessFactor, 0.12, uWet * (0.35 + 0.5 * up) * ${soak.toFixed(2)}); }`,
    emissive: /* glsl */ `totalEmissiveRadiance += (vAt.x >= -0.5 ? diffuseColor.rgb : vC) * vP.z + diffuseColor.rgb * (1.0 - vP.y) * vLL + diffuseColor.rgb * uLamp * vec3(1.0, 0.72, 0.45) * 0.12 * exp(-max(vFrW.y - 4.0, 0.0) * 0.2);` });
}
