// Shared material of all street furniture: per-vertex roughness/metal/emissive, atlas prints, per-instance tint, grime, wetness and live signal lenses (codes 10-14; 17 / 19 = city / bridge lamp lens, coloured and flickering exactly like the light it casts).
import * as THREE from 'three'; import { patch, tex, LAMP_GLSL, lampLattice } from '../../render/materials.js'; import { signal } from '../../../shared/traffic.js'; import { signalSlots as slots } from './place.js';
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
const VERT = /* glsl */ `vO = position; vP = aP; vP.w = fract(dot(instanceMatrix[3].xz, vec2(0.371, 0.737))); vAt = aU.x < 0.0 ? aU : aU + iA.zw; /* untextured: x = -(part), y = limb, for people */
  { vec3 tn = vec3(floor(iA.x / 65536.0), mod(floor(iA.x / 256.0), 256.0), mod(iA.x, 256.0)) / 255.0; vC = aC * mix(vec3(1.0), tn * tn, aP.w);
  if (aP.z >= 9.5 && aP.z < 14.5) { int code = int(aP.z + 0.5), st = int(texelFetch(uSig, ivec2(int(mod(iA.y, 4096.0) + 0.5), 0), 0).r * 255.0 + 0.5); float on = 0.0;
    if (code == 10) on = float(st == 0); else if (code == 11) on = float(st == 1); else if (code == 12) on = float(st == 2); else if (code == 13) on = float(st == 2); else on = st == 0 ? 1.0 : st == 1 ? step(0.5, fract(uTime * 1.2)) : 0.0;
    vP.z = on * mix(4.5, 6.0, uLamp); vC *= mix(code > 12 ? 0.0 : 0.05, 1.0, on); } else if (aP.z > 14.5) { vC = frLampCol((instanceMatrix * vec4(aP.z > 18.0 ? 2.0 : 1.6, 0.0, 0.0, 1.0)).xz); vP.z = 17.0 * uLamp; } else vP.z = aP.z < 0.0 ? -aP.z : aP.z * uLamp; }`;
// fade: a second version of the material for the last stretch of an item's range, dissolved by a fine dither (only there: `discard` would slow down everything near). The range of each item travels in iA.y (see Field.finish), people bring their own value in iA.w.
export const fadeRange = { value: 1 };
const FADE_VERT = /* glsl */ `{ float mx = floor(iA.y / 4096.0) * uPropK; vFd = mx > 0.0 ? 1.0 - smoothstep(mx * 0.78, mx - 4.0, distance(cameraPosition, instanceMatrix[3].xyz)) : iA.w; }`;
// Wear comes from one small packed photo (street_grunge: R rust and chipped paint, G wood grain, B zinc spangle), one fetch along the face's dominant axis in the item's own space, so knocked-over things keep theirs.
const WEAR = /* glsl */ `{ vec4 at = texture2D(uAtlas, vAt); diffuseColor.rgb = vAt.x >= -0.5 ? at.rgb * vC : vC; float ds = distance(cameraPosition, vFrW), fd = clamp(1.4 - ds / 25.0, 0.0, 1.0); pK = floor(vP.x * 0.5); pR = vP.x - 2.0 * pK; pM = pK == 1.0 ? vP.y * 0.4 : vP.y;
  float up = clamp(dot(normalize(vNormal), mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)), 0.0, 1.0), y0 = max(vO.y, 0.0), base = exp(-y0 * 5.0) * (1.0 - 0.85 * up); float edge = 0.0; vec3 w = vec3(0.5), dx = dFdx(vO), dy = dFdy(vO);
  if (fd > 0.0) { vec3 n = abs(cross(dx, dy)); float nh = max(n.x, n.z); edge = step(0.8 * nh, n.y) * step(n.y, 1.25 * nh); /* bevels */ vec2 u = vO.xy, a = dx.xy, b = dy.xy; if (n.y > max(n.x, n.z)) { u = vO.xz; a = dx.xz; b = dy.xz; } else if (n.x > n.z) { u = vO.zy; a = dx.zy; b = dy.zy; } float k = pK == 3.0 ? 0.8 : 1.35; w = mix(w, textureGrad(uWear, u * k + vP.w * vec2(7.3, 3.1), a * k, b * k).rgb, fd); }
  pG = w.b * 0.6 + w.r * 0.4;
  if (vAt.x > -1.5) {
    if (pK == 1.0) { float sc = smoothstep(0.93, 0.99, w.g) * smoothstep(0.55, 0.75, w.b) * fd, c = smoothstep(0.975, 0.985, w.r + 0.10 * edge + 0.16 * exp(-y0 * 9.0)) * fd * (vAt.x >= -0.5 ? 0.3 : 0.9); // smooth enamel: faint scratches, crisp chips along worn edges and at the foot
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + 0.10 * sc), mix(vec3(0.075, 0.030, 0.012), vec3(0.028, 0.017, 0.012), w.g), c); pM *= 1.0 - c; pR = mix(pR * 0.9 + 0.12 * sc, 0.92, c); pG = 0.5; }
    else if (pK == 4.0) { float c = smoothstep(0.93, 0.965, w.r + 0.30 * exp(-y0 * 7.0) * w.b + 0.32 * w.b) * fd * 0.85; diffuseColor.rgb = mix(diffuseColor.rgb * (0.94 + 0.12 * w.b), mix(vec3(0.075, 0.030, 0.012), vec3(0.028, 0.017, 0.012), w.g), c); pM *= 1.0 - c; pR = mix(pR + 0.16 * (w.r - 0.5), 0.92, c); }
    else if (pK == 2.0) { diffuseColor.rgb *= 0.66 + 0.68 * w.b; pR += 0.28 * (0.5 - w.b); float c = smoothstep(0.80, 1.05, w.r * 0.6 + exp(-y0 * 9.0) * 0.6) * fd * 0.7; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.045, 0.02), c); pM *= 1.0 - c; pR = mix(pR, 0.9, c); }
    else if (pK == 3.0) { float g = mix(0.5, w.g, 0.65); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))) * vec3(1.12, 1.0, 0.88), 0.35 * w.b) * (0.55 + 0.9 * g); pR = 0.62 + 0.3 * g; }
    else if (pR < 0.7) pG = 0.5; /* plastic and print stay clean */ else diffuseColor.rgb *= 0.90 + 0.20 * pG; }
  float gr = GRIME; diffuseColor.rgb *= mix(1.0, 0.84 + 0.28 * pG, gr); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.031, 0.027), base * (0.30 + 0.5 * pG) * gr); diffuseColor.rgb *= 1.0 - 0.25 * uWet * (1.0 - pM); }`;
export function propMaterial(atlas, { side = THREE.FrontSide, fade = false, key = '', heads = false, grime = 1, extraVert = '', extraColor = '', extraNormal = '', extraDefs = '', soak = 1 } = {}) {
  return patch(new THREE.MeshStandardMaterial({ side }), { lamps: false, heads, key: `props${key}${fade ? 'fade' : ''}`, uniforms: { uAtlas: { value: atlas }, uWear: { value: tex('street_grunge') }, uSig: { value: sigTex }, uPropK: fadeRange }, vertDefs: VERT_DEFS + LAMP_VDEFS + (fade ? 'varying float vFd; uniform float uPropK;\n' : ''), vert: VERT + (fade ? FADE_VERT : '') + extraVert + lampVert(0.12),
    defs: /* glsl */ `varying vec3 vC; varying vec4 vP; varying vec2 vAt; varying vec3 vO; varying vec3 vLL; uniform sampler2D uAtlas, uWear; float pG, pR, pM, pK;${fade ? ' varying float vFd;' : ''}\n${extraDefs}`,
    color: (fade ? 'if (vFd < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= vFd) discard;\n' : '') + WEAR.replace('GRIME', grime.toFixed(2)) + extraColor, normal: extraNormal,
    rough: /* glsl */ `metalnessFactor = pM; roughnessFactor = clamp(pR, 0.05, 1.0); { float up = clamp(dot(normalize(vNormal), mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)), 0.0, 1.0); roughnessFactor = mix(roughnessFactor, 0.12, uWet * (0.35 + 0.5 * up) * ${soak.toFixed(2)}); }`,
    emissive: /* glsl */ `totalEmissiveRadiance += (vAt.x >= -0.5 ? diffuseColor.rgb : vC) * vP.z + diffuseColor.rgb * (1.0 - pM) * vLL + diffuseColor.rgb * uLamp * vec3(1.0, 0.72, 0.45) * 0.12 * exp(-max(vFrW.y - 4.0, 0.0) * 0.2);` });
}
