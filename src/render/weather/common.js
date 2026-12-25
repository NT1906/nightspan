// Shared by every weather effect: uniforms (W + G by reference), GLSL helpers, the noise texture and the material factory.
import * as THREE from 'three'; import { G, MAX_HL } from '../globals.js'; import { FOG_GLSL, LAMP_GLSL } from '../materials.js';
import { BRIDGE as B, DOWNTOWN as D, HEADLAND as H, GROUND_Y, STREET_LAMP as S } from '../../../shared/layout.js';
export const W = {
  uAmb: { value: new THREE.Color() }, // light a drop picks up from the sky
  uHaze: { value: 1 }, // how strongly the air glows around lamps
  uPx: { value: 0.001 }, // metres per pixel at 1 m
  uHero: { value: new THREE.Vector4(0, -1e4, 0, 0) }, // hero x,y,z,heading: no drops or splashes inside the body
  uCamV: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3(1.6, 0, 0.7) }, uFwd: { value: new THREE.Vector3(0, 0, -1) }, uT: { value: 0 }, uNoise: { value: null },
};
const f = (n) => Number(n).toFixed(4);
export const WX_GLSL = /* glsl */ `
${FOG_GLSL}
uniform float uTime, uLamp, uT, uWet, uRain, uHaze, uPx; uniform vec3 uAmb, uCamV, uWind, uFwd; uniform vec4 uHero; uniform vec4 uHLPos[${MAX_HL}], uHLDir[${MAX_HL}]; uniform vec3 uHLCol[${MAX_HL}];
${LAMP_GLSL}
float wxRoadY(float z){ return ${f(GROUND_Y)} + ${f(B.rise / 2)} * (1.0 + cos(3.14159265 * clamp(z, -900.0, 900.0) / 900.0)); }
float wxLampE(vec3 l, vec3 p, vec3 V){ vec3 d = l - p; float r2 = dot(d, d); d *= inversesqrt(r2); return smoothstep(-0.05, 0.9, d.y) / (r2 + 2.0) * (0.35 + 1.6 * pow(max(dot(d, V), 0.0), 6.0)); }
// Light scattered towards the camera by a small water drop at p (V = unit vector camera -> p): sky, nearest street lamps, vehicle beams.
vec3 wxLight(vec3 p, vec3 V){
  vec3 c = uAmb;
  if (uLamp > 0.01) {
    if (abs(p.z) < 912.0) { float z = floor(p.z / ${f(B.lampSpacing)} + 0.5) * ${f(B.lampSpacing)}; vec3 l = vec3(sign(p.x) * ${f(B.lampX - 2)}, wxRoadY(z) + ${f(B.lampH)}, z); c += frLampCol(l.xz) * 60.0 * uLamp * wxLampE(l, p, V); }
    else { bool dn = p.z < 0.0; float gx = dn ? ${f(D.xs[0])} : ${f(H.xs[0])}, zl = dn ? ${f(D.zs.at(-1))} : ${f(H.zs[0])}, y = ${f(GROUND_Y + 0.15 + S.h)};
      float ax = floor((p.x - gx) / 120.0 + 0.5) * 120.0 + gx, hw = abs(ax) < 1.0 ? 12.4 : 8.2, z = zl + (floor((p.z - zl) / ${f(S.aveSpacing)}) + 0.5) * ${f(S.aveSpacing)};
      float sz = floor((p.z - zl) / 100.0 + 0.5) * 100.0 + zl, x = gx + (floor((p.x - gx) / 30.0) + 0.5) * 30.0;
      vec3 a = vec3(ax + (p.x > ax ? hw : -hw), y, z), b = vec3(x, y, sz + (p.z > sz ? 8.2 : -8.2)); c += 48.0 * uLamp * (frLampCol(a.xz) * wxLampE(a, p, V) + frLampCol(b.xz) * wxLampE(b, p, V)); }
  }
  for (int i = 0; i < 6; i++) { float rg = uHLPos[i].w; if (rg <= 0.0) break; vec3 d = p - uHLPos[i].xyz; float r2 = dot(d, d); if (r2 > 1600.0) continue; d *= inversesqrt(r2);
    float sp = 0.4 * smoothstep(0.86, 0.96, dot(d, uHLDir[i].xyz)) * (0.12 + 0.88 * smoothstep(0.1, -0.02, d.y - uHLDir[i].y)); c += uHLCol[i] * sp * (1.0 - r2 / 1600.0) / (r2 + 8.0) * (0.05 + 0.5 * pow(max(-dot(d, V), 0.0), 4.0)); }
  return c;
}
// Clip position of p, depth-tested as if it were 'pull' metres closer: soft sprites then never cut through the thing they surround.
vec4 wxPull(vec3 p, float pull){ vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.0); vec3 v = p - cameraPosition; float L = length(v); vec4 b = projectionMatrix * viewMatrix * vec4(p - v / L * min(pull, L * 0.4), 1.0); a.z = b.z / b.w * a.w; return a; }
bool wxInCar(vec3 p){ vec3 d = p - uHero.xyz; float s = sin(uHero.w), c = cos(uHero.w); return d.y < 1.45 && d.y > -0.3 && abs(d.x * c + d.z * s) < 1.2 && abs(d.x * s - d.z * c) < 2.55; }
const vec4 WX_CULL = vec4(2.0, 2.0, 2.0, 1.0);
#define VR vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])
#define VU vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])
`;
// Premultiplied blending: rgb adds light, alpha hides what is behind (0 = purely additive).
export function wxMaterial(vertexShader, fragmentShader, uniforms = {}) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...G, ...W, ...uniforms }, vertexShader: WX_GLSL + vertexShader, fragmentShader });
}
// Instanced quads: position.x in -1..1, position.y in y0..1. attrs = { name: [Float32Array, itemSize, dynamic?] }
export function quads(ctx, mat, attrs, count, { y0 = -1, seg = 1, order = 10, reflect = false } = {}) {
  const g = new THREE.InstancedBufferGeometry(), v = [], ix = []; for (let i = 0; i <= seg; i++) { const y = y0 + (1 - y0) * i / seg; v.push(-1, y, 0, 1, y, 0); if (i < seg) { const k = i * 2; ix.push(k, k + 1, k + 3, k, k + 3, k + 2); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
  for (const [n, [a, s, dyn]] of Object.entries(attrs)) { const at = new THREE.InstancedBufferAttribute(a, s); if (dyn) at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at); }
  g.instanceCount = count; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; ctx.scene.add(m); if (!reflect) ctx.noReflect.push(m); return m;
}
export const rand = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const randoms = (n, seed) => { const r = rand(seed); return Float32Array.from({ length: n }, r); };
// Tiling fbm noise, 128 x 128.
export function noiseTexture() {
  const N = 128, d = new Uint8Array(N * N), r = rand(7), oct = [4, 8, 16, 32].map((p) => ({ p, v: Float32Array.from({ length: p * p }, r) }));
  let lo = 1e9, hi = -1e9; const h = new Float32Array(N * N), s = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, w = 0.5; for (const { p, v } of oct) { const u = x / N * p, q = y / N * p, i = u | 0, j = q | 0, fx = s(u - i), fy = s(q - j), g = (a, b) => v[(b % p) * p + (a % p)]; a += w * ((g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy); w *= 0.55; } h[y * N + x] = a; lo = Math.min(lo, a); hi = Math.max(hi, a); }
  for (let i = 0; i < N * N; i++) d[i] = 255 * (h[i] - lo) / (hi - lo);
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
