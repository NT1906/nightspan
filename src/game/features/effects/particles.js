// Two pools: soft puffs (tyre smoke, water spray, dust) and hard bits (sparks, chips, exhaust flame). Lit per particle by wxLight from the weather system: sky, street lamps, vehicle beams, plus tail lights and the sun.
import * as THREE from 'three'; import { G } from '../../../render/globals.js'; import { wxMaterial } from '../../../render/weather/common.js'; import { createPool } from './pool.js';
export const TAILS = 4, SMOKE = 0, WATER = 1, DUST = 2, SPARK = 0, CHIP = 1, FLAME = 2;
const COMMON = /* glsl */ `
attribute vec4 aP, aV, aS, aK; uniform float fxNow; uniform vec4 fxTail[${TAILS}]; uniform vec3 uSunColor, uSunDir;
float fxCity(vec3 p){ return p.z < 0.0 ? smoothstep(-900.0, -960.0, p.z) * smoothstep(780.0, 710.0, abs(p.x)) : 0.35 * smoothstep(905.0, 950.0, p.z); }
vec3 fxLight(vec3 p, vec3 V){ // no shadow map here: streets between towers count as mostly shaded
  float ci = fxCity(p); vec3 c = wxLight(p, V) * mix(1.0, 0.6, ci * step(0.5, uSunColor.r)) + uSunColor * (0.075 + 0.10 * pow(max(dot(V, uSunDir), 0.0), 6.0)) * (1.0 - 0.8 * ci);
  for (int i = 0; i < ${TAILS}; i++) { float I = fxTail[i].w; if (I <= 0.0) break; vec3 d = p - fxTail[i].xyz; c += vec3(1.0, 0.045, 0.016) * I / (dot(d, d) * 1.6 + 0.7); } return c; }`;
// aS = start size, end size, opacity, kind. aK = seed, seed, spin, -
const SOFT_V = COMMON + /* glsl */ `varying vec2 vQ; varying vec4 vN; varying vec4 vC; varying vec3 vH;
void main(){
  float a = fxNow - aP.w, t = a / aV.w; if (t < 0.0 || t >= 1.0) { gl_Position = WX_CULL; return; }
  bool water = aS.w > 0.5 && aS.w < 1.5; float k = water ? 2.6 : aS.w > 1.5 ? 3.0 : 2.0, e = (1.0 - exp(-k * a)) / k; vec3 p = aP.xyz + aV.xyz * e + uWind * a * (water ? 0.2 : 0.35); p.y += water ? -1.3 * a * a : 0.10 * a;
  float road = wxRoadY(p.z), S = mix(aS.x, aS.y, 1.0 - exp(-2.6 * t)); p.y = max(p.y, road + S * 0.32); vec3 V = p - cameraPosition; float d = length(V); V /= d;
  S = min(S, 0.28 * d); // never larger than the view, whatever it does near the lens
  float al = aS.z * smoothstep(0.0, 0.06, t) * (1.0 - t) * (1.0 - 0.55 * t) * smoothstep(2.0, 6.5, d) * (1.0 - smoothstep(90.0, 130.0, d)); if (al < 0.003) { gl_Position = WX_CULL; return; }
  float an = aK.x * 6.283 + aK.z * a, c = cos(an), s = sin(an); vQ = position.xy; vN = vec4(mat2(c, s, -s, c) * vQ * (water ? 0.30 : 0.19) + aK.xy * 7.0, t, water ? 1.0 : 0.0);
  vec3 L = fxLight(p + VU * S * 0.3, V) * (aS.w > 1.5 ? vec3(0.62, 0.55, 0.46) : water ? vec3(1.1) : vec3(0.92, 0.95, 1.0));
  p += (VR * vQ.x + VU * vQ.y * 0.88) * S; vH = vec3((p.y - road) / (0.10 + 0.25 * S), 1.0 / (0.25 + 0.5 * S), 0.0); vC = vec4(frFog(L, p) * al, al * (water ? 0.8 : 1.0)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); vH.z = gl_Position.w;
}`;
const SOFT_F = /* glsl */ `uniform sampler2D uNoise; uniform highp sampler2D fxDepth; uniform vec3 fxNF; varying vec2 vQ; varying vec4 vN; varying vec4 vC; varying vec3 vH;
void main(){
  float r = dot(vQ, vQ); if (r > 1.0) discard; float e = 1.0 - r, n = texture2D(uNoise, vN.xy).r, m = texture2D(uNoise, vN.xy * 2.7 + vN.z * 0.25).r, q = n * 0.68 + m * 0.32;
  float a = smoothstep(0.30 + 0.22 * vN.z, 0.78, q + e * 0.34 - 0.10) * e * clamp(vH.x, 0.0, 1.0);
  if (fxNF.z > 0.5) { float z = texelFetch(fxDepth, ivec2(gl_FragCoord.xy), 0).r; z = fxNF.x * fxNF.y / (fxNF.y - z * (fxNF.y - fxNF.x)); a *= clamp((z - vH.z) * vH.y, 0.0, 1.0); } // depth of the previous frame: close enough for a soft edge
  gl_FragColor = vec4(vC.rgb * (0.78 + 0.34 * vQ.y + 0.5 * (q - 0.5)), vC.a) * a;
}`;
// Sparks: aS = width, heat, bounce, 0. Chips: aS = size, -, bounce, 1 with aK = rgb, seed. Flame: aS = half width, strength, seed, 2 and aV = direction * length.
const HARD_V = COMMON + /* glsl */ `varying vec2 vQ; varying vec4 vC; varying vec2 vK;
vec3 at(float a, float road){ vec3 p = aP.xyz + vec3(aV.x, 0.0, aV.z) * (1.0 - exp(-1.1 * a)) / 1.1; float h = max(aP.y - road, 0.0), vy = aV.y, th = (vy + sqrt(vy * vy + 19.62 * h)) / 9.81, b = a - th; p.y = aP.y + vy * a - 4.905 * a * a; if (b > 0.0) { float u = aS.z * (9.81 * th - vy); p.y = road + max(0.0, u * b - 4.905 * b * b); } return p; }
void main(){
  float a = fxNow - aP.w, t = a / aV.w; if (t < 0.0 || t >= 1.0) { gl_Position = WX_CULL; return; } vQ = position.xy; vK = vec2(aS.w, aK.w); float road = wxRoadY(aP.z + aV.z * a * 0.6) + 0.01; vec3 p;
  if (aS.w < 0.5) {
    vec3 q = at(a, road), o = at(max(a - 0.016, 0.0), road); p = mix(o, q, vQ.y * 0.5 + 0.5); vec3 V = q - cameraPosition; float d = length(V), w = max(aS.x, 0.75 * uPx * d); vec3 x = cross(V, q - o + vec3(0.0, 1e-3, 0.0)); p += x / max(length(x), 1e-4) * vQ.x * w;
    float h = aS.y * (1.0 - t) * (1.0 - t); vC = vec4(mix(vec3(1.0, 0.20, 0.03), vec3(1.0, 0.66, 0.30), clamp(h, 0.0, 1.0)) * h * 26.0 * min(1.0, aS.x * 1.5 / w) * smoothstep(0.8, 2.5, d) * frFogT(q), 0.0);
  } else if (aS.w < 1.5) {
    p = at(a, road + aS.x * 0.4); vec3 V = p - cameraPosition; float d = length(V), w = max(aS.x, 0.6 * uPx * d), an = aK.w * 40.0 + (9.0 + 14.0 * aK.w) * min(a, 0.9), c = cos(an), s = sin(an); vec2 r = mat2(c, s, -s, c) * vQ * vec2(1.0, 0.45 + 0.5 * aK.w) * w;
    float f = min(1.0, (1.0 - t) * 4.0) * min(1.0, aS.x / w) * smoothstep(0.8, 2.0, d); vC = vec4(frFog(aK.rgb * fxLight(p, V / d) * 1.4, p) * f, f); p += VR * r.x + VU * r.y * (0.4 + 0.6 * abs(sin(an * 1.7)));
  } else {
    float u = vQ.y * 0.5 + 0.5; p = aP.xyz + aV.xyz * u; vec3 V = p - cameraPosition, x = cross(V, aV.xyz); float l = length(x) / max(length(V) * length(aV.xyz), 1e-4); p += (x / max(length(x), 1e-4) * vQ.x + VU * (vQ.y) * (1.0 - l)) * aS.x * (0.75 + 0.6 * u); vC = vec4(vec3(aS.y * frFogT(p)), l);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const HARD_F = /* glsl */ `varying vec2 vQ; varying vec4 vC; varying vec2 vK;
void main(){
  if (vK.x < 0.5) gl_FragColor = vec4(vC.rgb * (1.0 - vQ.x * vQ.x) * smoothstep(-1.0, 0.7, vQ.y), 0.0);
  else if (vK.x < 1.5) { vec2 q = abs(vQ + vec2(0.25 * (vK.y - 0.5), 0.0)); if (q.x + q.y * (0.5 + vK.y) > 1.05) discard; gl_FragColor = vC; }
  else { float u = mix(length(vQ), vQ.y * 0.5 + 0.5, vC.a), x = vQ.x * vQ.x + (1.0 - vC.a) * vQ.y * vQ.y, b = max(1.0 - x, 0.0); b *= b * smoothstep(0.0, 0.06, u + 1.0 - vC.a) * (1.0 - u); vec3 c = mix(vec3(0.10, 0.28, 1.0), vec3(1.0, 0.36, 0.08), smoothstep(0.08, 0.6, u)); gl_FragColor = vec4(vC.rgb * c * b * (0.7 + 1.6 * exp(-u * 7.0)), 0.0); }
}`;
export function createParticles(ctx) {
  const now = { value: 0 }, tail = { value: Array.from({ length: TAILS }, () => new THREE.Vector4()) }, dummy = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), dep = { value: dummy }, nf = { value: new THREE.Vector3(0.1, 9000, 0) }; dummy.needsUpdate = true;
  const U = { fxNow: now, fxTail: tail, fxDepth: dep, fxNF: nf, uSunColor: G.uSunColor, uSunDir: G.uSunDir }, soft = createPool(ctx, wxMaterial(SOFT_V, SOFT_F, U), 220, 13), hard = createPool(ctx, wxMaterial(HARD_V, HARD_F, U), 224, 15); soft.mesh.name = 'fxSoft'; hard.mesh.name = 'fxHard';
  // The depth texture is replaced whenever the internal resolution changes: look it up at draw time.
  soft.mesh.onBeforeRender = () => { const d = ctx.depthTex; dep.value = d || dummy; nf.value.set(ctx.camera.near, ctx.camera.far, d ? 1 : 0); };
  return { soft, hard, tail: tail.value, update(t) { now.value = t; soft.update(t); hard.update(t); }, clear() { soft.clear(); hard.clear(); } };
}
