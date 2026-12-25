// Low-resolution height map of the whole city, sampled by facade shaders for canyon occlusion, long-range sun shadows and reflections of neighbouring towers in glass.
// Texel: r = roof height above ground, g = mean wall luminance, b = night lit fraction, a = height blurred over ~20 m.
import * as THREE from 'three'; import { GROUND_Y } from '../../../shared/layout.js';
export const CITY = { x0: -930, z0: -2020, cell: 3, nx: 620, nz: 1160 };
export function buildCityMap(rects) {
  const { x0, z0, cell, nx, nz } = CITY, H = new Float32Array(nx * nz), L = new Float32Array(nx * nz).fill(0.12), O = new Float32Array(nx * nz);
  for (const r of rects) { const a = Math.max(0, Math.round((r.x0 - x0) / cell)), b = Math.min(nx, Math.round((r.x1 - x0) / cell)), c = Math.max(0, Math.round((r.z0 - z0) / cell)), d = Math.min(nz, Math.round((r.z1 - z0) / cell));
    for (let j = c; j < d; j++) for (let i = a; i < b; i++) { const k = j * nx + i; if (r.h > H[k]) { H[k] = r.h; L[k] = r.lum; O[k] = r.occ; } } }
  const blur = (src, R, sx, n, m, sy) => { const o = new Float32Array(src.length); for (let j = 0; j < m; j++) { let s = 0; const at = (i) => src[j * sy + Math.max(0, Math.min(n - 1, i)) * sx]; for (let i = -R; i <= R; i++) s += at(i); for (let i = 0; i < n; i++) { o[j * sy + i * sx] = s / (2 * R + 1); s += at(i + R + 1) - at(i - R); } } return o; };
  const B = blur(blur(H, 4, 1, nx, nz, nx), 4, nx, nz, nx, 1), data = new Uint16Array(nx * nz * 4), hf = THREE.DataUtils.toHalfFloat;
  for (let k = 0; k < nx * nz; k++) { data[k * 4] = hf(H[k]); data[k * 4 + 1] = hf(L[k]); data[k * 4 + 2] = hf(O[k]); data[k * 4 + 3] = hf(B[k]); }
  const t = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const f = (n) => Number(n).toFixed(3);
export const CITY_GLSL = /* glsl */ `
uniform sampler2D tCity; uniform vec3 uBFocus;
vec4 cityAt(vec2 xz){ return textureLod(tCity, (xz - vec2(${f(CITY.x0)}, ${f(CITY.z0)})) / vec2(${f(CITY.nx * CITY.cell)}, ${f(CITY.nz * CITY.cell)}), 0.0); }
// Fraction of the sky a vertical wall sees over the roofs opposite.
float canyonAO(vec3 wp, vec3 n){ float hb = cityAt(wp.xz + n.xz * 36.0).a * 1.15; float e = (hb + ${f(GROUND_Y)} - wp.y) / 26.0; e = max(e, 0.0) / sqrt(1.0 + e * e); return 1.0 - 0.64 * e; }
// Sun shadow for everything outside the shadow map (which only follows the player).
float citySun(vec3 wp, vec3 n, vec3 sd){ vec2 dx = abs(wp.xz - uBFocus.xz); if (max(dx.x, dx.y) < 150.0 || dot(n, sd) <= 0.0 || sd.y > 0.98) return 1.0;
  vec3 o = wp + n * 4.0; float s = 1.0, t = 5.0; for (int i = 0; i < 6; i++) { vec3 q = o + sd * t; if (q.y > 290.0 || s <= 0.0) break; s = min(s, clamp((q.y - ${f(GROUND_Y)} - cityAt(q.xz).r) / (0.9 + t * 0.012) + 0.5, 0.0, 1.0)); t = t * 1.75 + 5.0; } return s; }
float cH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Reflection of the surrounding city: rgb radiance, a = hit.
vec4 cityRefl(vec3 o, vec3 d, vec3 amb){
  if (uLamp > 0.6 || distance(o, cameraPosition) > 380.0) { vec3 q = o + d * 34.0; vec4 k = cityAt(q.xz); float a = smoothstep(-7.0, 7.0, k.a * 1.1 + 4.0 - q.y); return vec4(amb * mix(max(k.g, 0.12) * 0.65, 0.1, uLamp) + mix(vec3(1.0, 0.68, 0.4), vec3(0.85, 0.92, 1.0), 0.3) * (0.012 + 0.03 * k.b) * uLamp, a); } // at night one soft sample: no torn window reflections
  float t = 9.0, pt = 0.0; bool hit = false; vec4 c = vec4(0.0); vec3 p;
  for (int i = 0; i < 11; i++) { p = o + d * t; if (p.y > 290.0) break; if (p.y < ${f(GROUND_Y)}) { return vec4(amb * 0.10 + vec3(1.0, 0.7, 0.42) * 0.05 * uLamp, 1.0); } c = cityAt(p.xz); if (p.y - ${f(GROUND_Y)} < c.r) { hit = true; break; } pt = t; t = t * 1.32 + 3.0; }
  if (!hit) return vec4(0.0);
  for (int i = 0; i < 4; i++) { float m = 0.5 * (pt + t); p = o + d * m; vec4 k = cityAt(p.xz); if (p.y - ${f(GROUND_Y)} < k.r) { t = m; c = k; } else pt = m; }
  p = o + d * t; vec2 q = vec2((p.x + p.z) / 2.8, p.y / 3.7), id = floor(q), w = abs(fract(q) - 0.5); float win = smoothstep(0.42, 0.22, w.x) * smoothstep(0.40, 0.2, w.y), far = max(smoothstep(120.0, 320.0, t), min(1.0, uLamp * 1.5)); win = mix(win, 0.35, far);
  float lit = mix(step(1.0 - c.b, cH(id)), c.b, far);
  vec3 col = amb * c.g * mix(1.0, 0.35, win) * 0.8 + win * lit * uLamp * mix(vec3(1.0, 0.66, 0.36), vec3(0.85, 0.92, 1.0), cH(id.yy + 3.0) * 0.6) * 0.1;
  return vec4(col, 1.0);
}`;
