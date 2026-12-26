// Soft volumes: tyre spray behind vehicles on wet roads, a thin drifting mist on the road, cloud wisps around the bridge towers and tallest skyscrapers.
import * as THREE from 'three'; import { quads, wxMaterial, randoms, rand } from './common.js'; import { BRIDGE as B, buildings } from '../../../shared/layout.js'; import { CAR_TYPES } from '../../../shared/traffic.js';
const CARS = 14, PUFFS = 56;
// Spray is a continuous plume: many small, faint, similar puffs per wheel, stretched along the direction of travel as speed rises (single strong puffs read as ghosts at 150 km/h).
// uCA = x y z heading, uCB = speed, length (negative: the hero, whose plume is packed into the few metres before the chase camera), width, tail light
const SPRAY_V = /* glsl */ `attribute vec4 aR; attribute float aC; uniform vec4 uCA[${CARS}], uCB[${CARS}]; varying vec2 vQ; varying vec2 vN; varying vec4 vC; varying float vH;
void main(){
  vec4 A = uCA[int(aC)], K = uCB[int(aC)]; float v = K.x, me = step(K.y, 0.0), sp = min(v / 24.0, 2.2), T = (0.42 + 0.25 * aR.z) * mix(1.0, min(1.0, 26.0 / max(v, 1.0)), me), u = uT / T + aR.w, age = fract(u), g = fract(sin(floor(u) * 12.99 + aR.x * 78.2 + aC * 3.7) * 43758.5), g2 = fract(g * 57.3), amt = smoothstep(4.0, 26.0, v) * uWet; vec3 F = vec3(sin(A.w), 0.0, -cos(A.w)), R = vec3(-F.z, 0.0, F.x);
  if (amt < 0.01) { gl_Position = WX_CULL; return; }
  float side = aR.x < 0.5 ? -1.0 : 1.0, S = (0.09 + 0.5 * age) * (0.65 + 0.6 * g2) * sqrt(sp), mid = step(aR.y, 0.3);
  vec3 p = A.xyz - F * (abs(K.y) * 0.45 + v * age * T * (0.45 + 0.3 * g)) + R * mix(side * K.z * 0.42 + (g2 - 0.42) * side * (0.2 + 1.0 * age), (g2 - 0.5) * K.z, mid) + vec3(0.0, 0.05 + (0.06 + 0.52 * g * g) * sqrt(age) * sp * mix(1.0, 0.6, mid), 0.0) + uWind * age * 0.15;
  float road = wxRoadY(p.z), d; vec3 c = p; vQ = position.xy; vec3 V = c - cameraPosition; d = length(V); V /= d; float al = length(cross(F, V)); vec3 X = normalize(mix(VR, F * (dot(F, VR) < 0.0 ? -1.0 : 1.0), smoothstep(0.1, 0.6, al))), Y = normalize(cross(X, V)); if (Y.y < 0.0) Y = -Y; S = min(S, 0.2 * d);
  p += (X * vQ.x * (1.0 + (1.2 + 1.5 * sp) * al) + Y * vQ.y * 0.9) * S; vH = (p.y - road) / 0.18; vN = vQ * vec2(0.42, 0.24) * (0.7 + 0.6 * aR.y) + vec2(g, g2) * 7.0 + vec2(0.0, uT * 0.15);
  float tail = 1.0 - smoothstep(0.0, 0.45, age * T * v * 0.12);
  vec3 L = wxLight(c, V) * 1.1 + vec3(1.0, 0.04, 0.015) * min(uLamp + uRain * 0.4, 1.0) * K.w * tail * 0.04;
  float a = amt * smoothstep(0.0, 0.12, age) * (1.0 - age) * (1.0 - age) * (0.5 + 0.5 * g2) * smoothstep(1.2, 5.0, d) * (1.0 - smoothstep(110.0, 160.0, d)) * (0.13 + 0.09 * uRain) * mix(1.5, 2.1, me) / max(1.0, sqrt(sp)); vC = vec4(frFog(L, c) * a, a * 0.8); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const PUFF_F = /* glsl */ `uniform sampler2D uNoise; varying vec2 vQ; varying vec2 vN; varying vec4 vC; varying float vH; void main(){ float e = max(1.0 - dot(vQ, vQ), 0.0); gl_FragColor = vC * (e * smoothstep(0.25, 0.8, texture2D(uNoise, vN).r + e * 0.15) * clamp(vH, 0.0, 1.0)); }`;
const DECK_V = /* glsl */ `attribute vec4 aR; varying vec2 vQ; varying vec2 vN; varying vec4 vC; varying float vH;
void main(){
  float box = 90.0; vec2 C = cameraPosition.xz + normalize(uFwd.xz + 1e-4) * 48.0, q = mod(aR.xy * box + uWind.xz * uT * 0.35 - C, box) - 0.5 * box + C; vec3 p = vec3(q.x, 0.0, q.y); float hw = 12.0;
  float road = wxRoadY(p.z), d; bool br = abs(p.z) < 900.0; float ax = br ? 0.0 : floor(p.x / 120.0 + 0.5) * 120.0, on = 1.0 - smoothstep(9.0, 15.0, abs(p.x - ax));
  p.y = road + 0.45; vec3 V = p - cameraPosition; d = length(V); V /= d; float a = on * smoothstep(5.0, 16.0, d) * (1.0 - smoothstep(32.0, 45.0, length(q - C))) * smoothstep(-0.5, -0.2, V.y) * uWet * (0.35 + uRain) * 0.075; /* upright sheets: from above they would read as bars across the road */ if (a < 0.002) { gl_Position = WX_CULL; return; }
  vec4 L = vec4(wxLight(p, V), 1.0); vQ = position.xy; vec3 w = p + VR * vQ.x * (3.5 + 3.0 * aR.z) + vec3(0.0, 1.0, 0.0) * vQ.y * (0.7 + 0.5 * aR.w); vH = (w.y - wxRoadY(w.z)) / 0.4; vN = vQ * vec2(0.28, 0.07) + aR.zw * 5.0 + uT * 0.02; vC = vec4(frFog(L.rgb, p) * a, a); gl_Position = wxPull(w, 0.6);
}`;
const WISP_V = /* glsl */ `attribute vec4 aP; attribute vec4 aS; varying vec2 vQ; varying vec4 vN; varying vec4 vC; uniform float uWisp;
void main(){
  float ph = aS.z * 6.283; vec3 p = aP.xyz + vec3(sin(uT * 0.021 + ph) * 22.0, sin(uT * 0.033 + ph * 3.0) * 5.0, cos(uT * 0.017 + ph) * 14.0), V = p - cameraPosition; float d = length(V); vQ = position.xy;
  vec3 w = p + VR * vQ.x * aS.x + normalize(vec3(VU.x * 0.3, 1.0, VU.z * 0.3)) * vQ.y * aS.y; vN = vec4(vQ * vec2(0.42, 0.16) + aS.zw * 3.0 + vec2(uT * 0.004, 0.0), vQ * vec2(0.95, 0.4) + aS.wz * 5.0 - vec2(uT * 0.007, 0.0));
  float a = 2.2 * aP.w * uWisp * smoothstep(40.0, 170.0, d); vec3 L = uAmb * 1.5 + uFogGlow * (aP.z < -850.0 ? 4.0 : 1.5) * (0.75 - 0.45 * vQ.y); vC = vec4(frFog(L, p) * a, a); if (a < 0.003) { gl_Position = WX_CULL; return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const WISP_F = /* glsl */ `uniform sampler2D uNoise; varying vec2 vQ; varying vec4 vN; varying vec4 vC; void main(){ float e = max(1.0 - dot(vQ, vQ), 0.0), n = texture2D(uNoise, vN.xy).r * 0.65 + texture2D(uNoise, vN.zw).r * 0.35; gl_FragColor = vC * (e * smoothstep(0.3, 0.75, n)); }`;
export default function create(ctx) {
  const uCA = { value: Array.from({ length: CARS }, () => new THREE.Vector4()) }, uCB = { value: Array.from({ length: CARS }, () => new THREE.Vector4()) }, uWisp = { value: 0 }, n = CARS * PUFFS;
  const spray = quads(ctx, wxMaterial(SPRAY_V, PUFF_F, { uCA, uCB }), { aR: [randoms(n * 4, 31), 4], aC: [Float32Array.from({ length: n }, (_, i) => (i / PUFFS) | 0), 1] }, n, { order: 12 });
  const deck = quads(ctx, wxMaterial(DECK_V, PUFF_F), { aR: [randoms(90 * 4, 41), 4] }, 90, { order: 11 });
  const P = [], S = [], r = rand(5), add = (x, y, z, a, w, h) => { P.push(x, y, z, a); S.push(w, h, r(), r()); };
  for (const z of B.towersZ) for (let i = 0; i < 5; i++) add((r() - 0.5) * 70, B.towerTop - 6 - i * 17 - r() * 10, z + (r() - 0.5) * 50, 0.2 + 0.18 * r(), 55 + 55 * r(), 9 + 9 * r());
  for (const b of [...buildings].sort((a, b) => b.h - a.h).slice(0, 12)) add((b.x0 + b.x1) / 2 + (r() - 0.5) * 60, b.h * (0.72 + 0.3 * r()), (b.z0 + b.z1) / 2 + 30 * r(), 0.24 + 0.2 * r(), 80 + 80 * r(), 13 + 14 * r());
  const wisps = quads(ctx, wxMaterial(WISP_V, WISP_F, { uWisp }), { aP: [new Float32Array(P), 4], aS: [new Float32Array(S), 4] }, P.length / 4, { order: 7 });
  return { meshes: [spray, deck, wisps], update() {
    const w = ctx.weather, f = ctx.camera.position; spray.visible = w.wet > 0.05 && ctx.on('spray'); deck.visible = w.wet > 0.05 && ctx.on('mist'); uWisp.value = Math.min(1, Math.max(0, w.fog - 1) * 1.6 + w.rain * 0.5); wisps.visible = uWisp.value > 0.02 && ctx.on('mist'); if (!spray.visible) return; spray.geometry.instanceCount = PUFFS * (ctx.q.rain > 3000 ? CARS : 5);
    const near = ctx.vehicles.filter((v) => Math.abs(v.v) > 4).map((v) => [v.hero ? -1 : Math.hypot(v.x - f.x, v.z - f.z), v]).filter((a) => a[0] < 160).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < CARS; i++) { const v = near[i]?.[1]; if (!v) { uCB.value[i].x = 0; continue; } uCA.value[i].set(v.x, v.y, v.z, v.h); uCB.value[i].set(Math.abs(v.v), v.hero ? -v.len : v.len, CAR_TYPES[v.type]?.wid ?? 1.95, v.brake ? 2.2 : 1); }
  } };
}
