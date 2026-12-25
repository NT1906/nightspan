// Light in the air: glow around street lamps with a faint fan of lit haze below, glow around vehicle lamps, headlight beams. All additive.
import { quads, wxMaterial } from './common.js'; import { MAX_HL } from '../globals.js'; import { lampTint } from '../materials.js'; import { lampPositions } from '../../world/props.js'; import { CAR_TYPES } from '../../../shared/traffic.js';
// Line of sight through 1/r^2 light in thin haze integrates to ~1/b (b = distance from the lamp on screen): that is the profile used here.
const LAMP_V = /* glsl */ `attribute vec4 aP; attribute vec3 aB; varying vec2 vQ; varying vec4 vE; varying vec3 vC;
void main(){
  float d = distance(aP.xyz, cameraPosition), nr = 1.0 - smoothstep(60.0, 150.0, d), px = uPx * d, R = max(mix(1.5, 3.4, nr), 2.6 * px), dn = mix(R, aP.w, nr);
  if (uLamp < 0.02 || d > 2600.0) { gl_Position = WX_CULL; return; }
  vec2 e = vec2(R, position.y > 0.0 ? min(R, 2.2 + 2.6 * px) : dn); vQ = position.xy * e; vE = vec4(e.x, min(R, 2.2 + 2.6 * px), dn, max(0.1, 0.55 * px));
  vec3 up = normalize(mix(VU, vec3(0.0, 1.0, 0.0), nr)), p = aP.xyz + VR * vQ.x + up * vQ.y;
  vC = aB * uLamp * uHaze * frFogT(aP.xyz) * smoothstep(2.0, 8.0, d) * mix(0.36, 0.28, nr) * vE.w * 5.0 * mix(1.0, 0.6, smoothstep(300.0, 1500.0, d));
  gl_Position = wxPull(p, 1.2);
}`;
const LAMP_F = /* glsl */ `varying vec2 vQ; varying vec4 vE; varying vec3 vC;
void main(){ float b = length(vQ) + vE.w, dir = vQ.y / b; vec2 q = vec2(vQ.x / vE.x, vQ.y > 0.0 ? vQ.y / vE.y : -vQ.y / vE.z); float e = max(1.0 - dot(q, q), 0.0); gl_FragColor = vec4(vC * (mix(0.22, 1.0, smoothstep(0.1, -0.75, dir)) * e * e * e / b), 0.0); }`;
const CAR_V = /* glsl */ `attribute vec4 aP; attribute vec4 aD; varying vec2 vQ; varying vec3 vC; varying float vH; uniform float uCarOn;
void main(){ // aD: facing direction xz, intensity, 0 head / 1 tail
  vec3 v = cameraPosition - aP.xyz; float d = length(v); v /= d; float c = dot(v.xz, aD.xy), px = uPx * d, F = aD.w < 0.5 ? 0.05 + 0.95 * pow(max(c, 0.0), 5.0) : 0.25 + 0.75 * max(c, 0.0);
  if (c < -0.05 || d > 1800.0 || uCarOn < 0.01) { gl_Position = WX_CULL; return; }
  float R = max(aP.w, 2.6 * px); vQ = position.xy; vec3 p = aP.xyz + (VR * vQ.x + VU * vQ.y) * R; vH = (p.y - aP.y + 0.7) / max(0.55, 1.5 * px);
  vC = (aD.w < 0.5 ? vec3(1.0, 0.94, 0.84) : vec3(1.0, 0.035, 0.012)) * aD.z * F * uCarOn * smoothstep(-0.05, 0.12, c) * smoothstep(1.0, 5.0, d) * mix(0.45, 1.0, smoothstep(8.0, 60.0, d)) * (0.55 + 0.45 * uHaze) * frFogT(aP.xyz) * mix(1.0, 0.45, smoothstep(300.0, 1500.0, d));
  gl_Position = wxPull(p, min(0.5, aP.w * 0.6));
}`;
const CAR_F = /* glsl */ `varying vec2 vQ; varying vec3 vC; varying float vH; void main(){ float r = length(vQ), e = max(1.0 - r * r, 0.0); gl_FragColor = vec4(vC * (e * e * clamp(vH, 0.0, 1.0) * e * 0.05 / (r + 0.05)), 0.0); }`;
const BEAM_V = /* glsl */ `attribute float aI; varying vec2 vQ; varying vec4 vC; varying float vH;
void main(){
  int i = int(aI); vec4 P = uHLPos[i]; vec3 D = normalize(uHLDir[i].xyz + vec3(0.0, 0.01, 0.0)); if (P.w <= 0.0) { gl_Position = WX_CULL; return; }
  float t = position.y, z = t * t * 22.0, w = 0.75 + z * 0.17; vec3 c = P.xyz + D * z, V = normalize(c - cameraPosition), s = cross(D, V); float sl = length(s);
  vec3 p = c + s / max(sl, 1e-3) * position.x * w; vQ = vec2(position.x, t); vH = p.y - wxRoadY(p.z);
  float ph = 0.25 + 0.9 * pow(max(-dot(D, V), 0.0), 3.0);
  vC = vec4(uHLCol[i] / 1150.0 * ph * uHaze * (0.5 + uRain) * 0.036 / w * smoothstep(0.3, 2.6, z) * (i == 0 ? 0.45 : 1.0) * smoothstep(0.1, 0.5, sl) * smoothstep(1.5, 5.0, distance(p, cameraPosition)) * frFogT(p), 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const BEAM_F = /* glsl */ `varying vec2 vQ; varying vec4 vC; varying float vH; void main(){ float x = 1.0 - vQ.x * vQ.x, t = 1.0 - vQ.y; gl_FragColor = vec4(vC.rgb * (x * x * x * t * t * smoothstep(0.0, 0.05, vQ.y) * smoothstep(0.0, 0.5, vH)), 0.0); }`;
export default function create(ctx) {
  const ps = lampPositions(), P = new Float32Array(ps.length * 4), B = new Float32Array(ps.length * 3); ps.forEach((p, i) => { P.set([p.x + p.ax * 1.6, p.y + p.h - 0.1, p.z + p.az * 1.6, p.h - 0.6], i * 4); B.set(lampTint(p.x + p.ax * (p.bridge ? 2 : 1.6), p.z + p.az * 1.6), i * 3); });
  const lamps = quads(ctx, wxMaterial(LAMP_V, LAMP_F), { aP: [P, 4], aB: [B, 3] }, ps.length, { reflect: true, order: 8 });
  const MAX = 1200, cp = new Float32Array(MAX * 4), cd = new Float32Array(MAX * 4), uCarOn = { value: 0 }, cars = quads(ctx, wxMaterial(CAR_V, CAR_F, { uCarOn }), { aP: [cp, 4, true], aD: [cd, 4, true] }, 0, { reflect: true, order: 9 });
  const beams = quads(ctx, wxMaterial(BEAM_V, BEAM_F), { aI: [Float32Array.from({ length: MAX_HL }, (_, i) => i), 1] }, MAX_HL, { y0: 0, seg: 8, order: 9 });
  return { meshes: [lamps, cars, beams], update(night) {
    lamps.visible = night > 0.02 && ctx.on('halos'); beams.visible = night > 0.2 && ctx.on('beams'); uCarOn.value = Math.max(night, 0.35 * Math.min(1, ctx.weather.rain + Math.max(0, ctx.weather.fog - 1.5))); cars.visible = uCarOn.value > 0.02 && ctx.on('halos'); if (!cars.visible) return;
    let n = 0; const add = (x, y, z, R, dx, dz, I, t) => { if (n >= MAX) return; cp.set([x, y, z, R], n * 4); cd.set([dx, dz, I, t], n * 4); n++; };
    for (const v of ctx.vehicles) { const fx = Math.sin(v.h), fz = -Math.cos(v.h), T = CAR_TYPES[v.type], w = v.hero ? 0.68 : (T ? T.wid : 1.9) * 0.38, l = v.len / 2 + (v.hero ? -0.08 : 0.05), tl = v.brake ? 1 : 0.4; // hero lamps have their own geometry and bloom: keep its glow small
      for (const s of [-w, w]) { add(v.x + fx * l - fz * s, v.y + (v.hero ? 0.8 : 0.7), v.z + fz * l + fx * s, v.hero ? 0.34 : 1.1, fx, fz, v.hero ? 0.9 : 4, 0); if (!v.hero) add(v.x - fx * l - fz * s, v.y + 0.8, v.z - fz * l + fx * s, 0.6, -fx, -fz, 1.8 * tl, 1); } }
    cars.geometry.instanceCount = n; for (const k of ['aP', 'aD']) { const a = cars.geometry.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  } };
}
