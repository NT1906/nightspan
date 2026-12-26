// Falling rain (three nested boxes of streaks around the camera) and splash crowns on the road. Lit per drop in the vertex shader.
import { quads, wxMaterial, randoms } from './common.js'; import { BRIDGE as B } from '../../../shared/layout.js';
const RAIN_V = /* glsl */ `attribute vec4 aR; varying vec2 vQ; varying vec4 vC;
void main(){
  float k = fract(aR.w * 3.0), ly = floor(aR.w * 3.0); vec3 box = ly < 0.5 ? vec3(10.0, 8.0, 10.0) : ly < 1.5 ? vec3(26.0, 18.0, 26.0) : vec3(64.0, 34.0, 64.0);
  vec3 h = fract(vec3(aR.x * 97.3 + aR.y * 31.7, aR.y * 71.9 + aR.z * 17.3, aR.z * 53.1 + aR.x * 41.9)); // per drop: length, brightness, drift
  vec3 vel = vec3(uWind.x + (h.z - 0.5) * 3.2, -6.0 - 4.0 * k, uWind.z + (fract(h.z * 7.31) - 0.5) * 2.4), C = cameraPosition + uFwd * box * 0.42, p = mod(aR.xyz * box + vel * uT - C, box) - 0.5 * box + C;
  vec3 v = p - cameraPosition; float d = length(v); vec3 V = v / d, s = (vel - uCamV * 0.55) * (0.007 + 0.024 * h.x * h.x), x = cross(V, s); float xl = length(x);
  if (dot(v, uFwd) < 0.3 || p.y < wxRoadY(p.z) * step(abs(p.x), 17.0) || wxInCar(p) || wxInCar(p + s)) { gl_Position = WX_CULL; return; }
  float px = uPx * d, w = max(0.0011, 0.62 * px); p += x / max(xl, 1e-4) * position.x * w + s * position.y; vQ = position.xy;
  vec3 e = abs(p - C) / box; float edge = 1.0 - smoothstep(0.4, 0.5, max(e.x, max(e.y, e.z)));
  float a = smoothstep(1.2, 4.0, d) * edge * min(1.0, 0.0024 / w) * (0.22 + 1.5 * h.y * h.y * h.y) * mix(0.05, 0.8, uRain) * (0.45 + 0.8 * smoothstep(-0.5, 0.6, sin(p.x * 0.8 + p.y * 0.35 + uT * 0.9) * sin(p.z * 0.6 - uT * 0.7)));
  float sky = smoothstep(0.0, 0.3, V.y) * (abs(p.z) < 912.0 ? 1.0 : 0.45); vec3 L = wxLight(p, V) - uAmb * 0.85 * sky; L /= 1.0 + 0.7 * max(L.r, L.b); vC = vec4(frFog(L, p) * a, a * 0.2);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const RAIN_F = /* glsl */ `varying vec2 vQ; varying vec4 vC; void main(){ float t = vQ.y; gl_FragColor = vC * ((1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.3, t) * smoothstep(1.0, 0.55, t)); }`;
const SPL_V = /* glsl */ `attribute vec4 aR; varying vec2 vQ; varying vec4 vC; varying float vF;
float h1(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  float T = 0.2 + 0.14 * aR.z, u = uT / T + aR.w, c = mod(floor(u), 977.0), f = fract(u), box = 26.0; vec2 C = cameraPosition.xz + normalize(uFwd.xz + 1e-4) * box * 0.45;
  vec2 q = vec2(h1(aR.x * 91.7 + c * 1.37), h1(aR.y * 57.3 + c * 2.11)) * box; q = mod(q - C, box) - 0.5 * box + C; vec3 p = vec3(q.x, 0.0, q.y);
  bool br = abs(p.z) < 900.0; float ax = br ? 0.0 : floor(p.x / 120.0 + 0.5) * 120.0, hw = br || ax == 0.0 ? ${B.halfWidth.toFixed(1)} : 9.0, sz = p.z < 0.0 ? floor((p.z + 930.0) / 100.0 + 0.5) * 100.0 - 930.0 : floor((p.z - 930.0) / 100.0 + 0.5) * 100.0 + 930.0;
  bool road = abs(p.x - ax) < hw || (!br && abs(p.z - sz) < 9.0); p.y = wxRoadY(p.z) + (road ? 0.0 : 0.15) + 0.004;
  vec3 v = p - cameraPosition; float d = length(v), S = (0.016 + 0.026 * aR.z) * (0.45 + 0.9 * sqrt(f)); if ((br && abs(p.x) > 16.0) || dot(v, uFwd) < 0.4 || wxInCar(p) || cameraPosition.y > p.y + 9.0) { gl_Position = WX_CULL; return; }
  float px = uPx * d; vQ = position.xy; vF = f; float cv = length(uCamV.xz), fast = smoothstep(12.0, 40.0, cv); vec3 up = mix(vec3(0.0, 1.0, 0.0), vec3(uCamV.x, 0.0, uCamV.z) / max(cv, 0.1), 0.8 * fast); // at speed a splash is on screen as a short smear along the road, not as a crown
  p += VR * position.x * max(S * (1.0 - 0.5 * fast), px) + up * position.y * max(S * 1.5 + 0.006 * cv * fast, px);
  float a = smoothstep(0.7, 1.8, d) * (1.0 - smoothstep(12.0, 22.0, d)) * (1.0 - f) * (1.0 - 0.55 * fast); vC = vec4((wxLight(p, v / d) * 0.5) * a, a * 0.25); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const SPL_F = /* glsl */ `varying vec2 vQ; varying vec4 vC; varying float vF;
float bd(vec2 c, float r){ vec2 q = (vQ - c) / r; return exp(-dot(q, q) * 2.5); }
void main(){ float h = 3.4 * vF * (1.0 - vF), x = vQ.x * vQ.x, e = (1.0 - x) * (1.0 - vQ.y); gl_FragColor = vC * (e * (exp(-x * 4.0 - vQ.y * vQ.y * 30.0) + 0.6 * exp(-x * 9.0 - vQ.y * 4.0) * (1.0 - vF) + 0.5 * bd(vec2(-0.5 * vF, 0.7 * h), 0.2) + 0.5 * bd(vec2(0.45 * vF, 0.55 * h), 0.18))); }`;
export default function create(ctx) {
  const N = 12000, rain = quads(ctx, wxMaterial(RAIN_V, RAIN_F), { aR: [randoms(N * 4, 11), 4] }, 0, { y0: 0, order: 14 }), S = 900, spl = quads(ctx, wxMaterial(SPL_V, SPL_F), { aR: [randoms(S * 4, 23), 4] }, 0, { y0: 0, order: 11 });
  return { meshes: [rain, spl], update() { const r = ctx.weather.rain, q = ctx.q.rain; rain.geometry.instanceCount = Math.min(N, q * Math.pow(r, 0.8)) | 0; rain.visible = r > 0.01 && ctx.on('rain'); spl.geometry.instanceCount = Math.min(S, q * 0.11 * r) | 0; spl.visible = r > 0.01 && ctx.on('splashes'); } };
}
