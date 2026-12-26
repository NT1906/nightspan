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
// The same map without filtering: walls stand exactly on cell edges, so a ray meets one plane per wall at every height.
vec2 cityIx(vec2 xz){ return floor((xz - vec2(${f(CITY.x0)}, ${f(CITY.z0)})) / ${f(CITY.cell)}); }
vec4 cityCell(vec2 c){ return texelFetch(tCity, ivec2(clamp(c, vec2(0.0), vec2(${f(CITY.nx - 1)}, ${f(CITY.nz - 1)}))), 0); }
// Does the sun reach this point over the roofs? Two looks: enough for something seen in glass.
float citySee(vec3 p){ float s = 1.0; for (int i = 0; i < 2; i++) { vec3 q = p + uBSun * (i == 0 ? 22.0 : 62.0); s *= smoothstep(-1.5, 1.5, q.y - ${f(GROUND_Y)} - cityAt(q.xz).r); } return s; }
// Reflection of the surrounding city: rgb radiance, a = hit.
vec4 cityRefl(vec3 o, vec3 d, vec3 amb){
  if (uLamp > 0.6 || distance(o, cameraPosition) > 280.0) { vec3 q = o + d * 34.0; vec4 k = cityAt(q.xz); float a = smoothstep(-7.0, 7.0, k.a * 1.1 + 4.0 - q.y); return vec4(amb * mix(max(k.g, 0.12) * 0.65, 0.1, uLamp) + mix(vec3(1.0, 0.68, 0.4), vec3(0.85, 0.92, 1.0), 0.3) * (0.012 + 0.03 * k.b) * uLamp, a); } // at night one soft sample: no torn window reflections
  float t = 9.0, pt = 0.0; bool hit = false; vec4 c = vec4(0.0); vec3 p;
  for (int i = 0; i < 11; i++) { p = o + d * t; if (p.y > 290.0) break; if (p.y < ${f(GROUND_Y)}) { if (uLamp > 0.6) return vec4(amb * 0.10 + vec3(1.0, 0.7, 0.42) * 0.05 * uLamp, 1.0); p = o + d * ((o.y - ${f(GROUND_Y)}) / max(-d.y, 1e-3)); return vec4((amb + uBSunC * 0.318 * uBSun.y * citySee(p)) * (0.085 + 0.05 * cH(floor(p.xz * 0.7))), 1.0); } c = cityCell(cityIx(p.xz)); if (p.y - ${f(GROUND_Y)} < c.r) { hit = true; break; } pt = t; t = t * 1.32 + 3.0; }
  if (!hit) return vec4(0.0);
  for (int i = 0; i < 5; i++) { float m = 0.5 * (pt + t); p = o + d * m; vec4 k = cityCell(cityIx(p.xz)); if (p.y - ${f(GROUND_Y)} < k.r) { t = m; c = k; } else pt = m; }
  bool day = uLamp < 0.6; vec2 ca = cityIx(o.xz + d.xz * pt), cb = cityIx(o.xz + d.xz * t), sg = sign(d.xz); bool fx = ca.x != cb.x; if (fx && ca.y != cb.y) fx = cityCell(vec2(ca.x, cb.y)).r < o.y + d.y * t - ${f(GROUND_Y)}; else if (!fx && ca.y == cb.y) fx = abs(d.x) > abs(d.z);
  vec3 n = fx ? vec3(-sg.x, 0.0, 0.0) : vec3(0.0, 0.0, -sg.y); { vec2 g = (cb + step(sg, vec2(0.0))) * ${f(CITY.cell)} + vec2(${f(CITY.x0)}, ${f(CITY.z0)}); if (ca != cb) t = fx ? (g.x - o.x) / d.x : (g.y - o.z) / d.z; p = o + d * t; } // the wall plane itself: straight windows
  vec2 pw = p.xz - n.xz, fp = (distance(o, cameraPosition) + t) * 0.0014 * vec2(1.0 / max(abs(dot(d, n)), 0.12), 1.0); // footprint of a pixel on that wall, metres
  float hy = p.y - ${f(GROUND_Y)}, big = step(hy, 5.4); // the wall opposite: piers and floors, shopfronts at the foot, sun where the roofs let it through
  vec2 cl = mix(vec2(2.8, 3.7), vec2(6.5, 5.4), big), q = vec2(n.z == 0.0 ? p.z : p.x, hy) / cl, id = floor(q), w = abs(fract(q) - 0.5); vec2 e = 0.01 + 0.7 * fp / cl; float win = smoothstep(0.32 + 0.1 * big + e.x, 0.32 + 0.1 * big - e.x, w.x) * smoothstep(0.3 + e.y, 0.3 - e.y, w.y), far = max(smoothstep(0.12, 0.34, max(fp.x / cl.x, fp.y / cl.y)), min(1.0, uLamp * 1.5)); win = mix(win, 0.42, far);
  if (ca == cb) win = 0.0; // came down onto a roof
  float lit = mix(step(1.0 - c.b, cH(id)), c.b, far), pc = cH(floor(pw / 24.0) + n.xz); vec3 sky = amb;
  float sl = max(dot(n, uBSun), 0.0); if (day && sl * uBSunC.g > 0.02) sky += uBSunC * 0.318 * sl * citySee(p + n * 5.0);
  vec3 wall = c.g * mix(vec3(1.12, 0.98, 0.82), vec3(0.94, 1.0, 1.06), pc) * (0.75 + 0.5 * cH(floor(pw / 24.0) + 7.0)), glz = mix(vec3(0.05, 0.06, 0.07), vec3(0.17, 0.19, 0.21), mix(cH(id + 5.0), 0.5, far));
  vec3 col = day ? mix(wall * sky, glz * mix(sky, amb, 0.6), win) * (1.0 - 0.35 * smoothstep(0.05, 0.0, abs(fract(q.y) - 0.04)) * (1.0 - far)) : amb * c.g * mix(1.0, 0.35, win) * 0.8;
  if (day && hy < 11.0) { float al = (n.z == 0.0 ? p.z : p.x) - 4.0 * (n.z == 0.0 ? d.z / d.x * n.x : d.x / d.z * n.z), ci = floor(al / 12.5), th = cH(vec2(ci, floor(dot(pw, abs(n.xz)) / 9.0))); if (th > 0.28) { // the street trees over there
    vec2 tv = vec2((fract(al / 12.5) - 0.5) * 12.5 + (th - 0.64) * 5.0, hy - 5.9 - th); float lf = textureLod(tCon, vec2(al, hy) * 0.17, 1.0).g * 8.0, cr = smoothstep(0.12, -0.12, length(tv / vec2(2.9, 2.5)) - 1.1 + 0.9 * (lf - 0.8)), tk = smoothstep(0.16, 0.1, abs(tv.x)) * step(hy, 5.5); col = mix(mix(col, sky * 0.09, tk), sky * vec3(0.04, 0.052, 0.02) * (0.3 + lf), cr); } }
  col += win * lit * uLamp * mix(vec3(1.0, 0.66, 0.36), vec3(0.85, 0.92, 1.0), cH(id.yy + 3.0) * 0.6) * 0.1;
  return vec4(col, 1.0);
}`;
