// Ground-truth style ambient occlusion at half (or full) resolution from the resolved depth buffer: 2 slices x 2 sides x 3 steps, 4x4 noise, depth-aware 4x4 blur.
// Output: r = visibility, g = linear depth (the composite uses it for a depth-aware upsample).
import * as THREE from 'three'; import { pass, target, DEPTH_GLSL } from './common.js';
// Reads the result at a point of the depth image, blending only samples at the same distance. Needs tA, tD, uAOSize, uAO and DEPTH_GLSL.
export const AO_GLSL = /* glsl */ `float ao(vec2 u){
      float z = linZ(textureLod(tD, u, 0.0).r); if (z > 420.0) return 1.0; vec2 p = u * uAOSize - 0.5, f = fract(p); ivec2 i = ivec2(floor(p)), hi = ivec2(uAOSize) - 1; float s = 0.0, w = 0.0;
      for (int k = 0; k < 4; k++) { ivec2 o = ivec2(k & 1, k >> 1); vec2 t = texelFetch(tA, clamp(i + o, ivec2(0), hi), 0).rg; float b = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) + 0.02; b *= 1.0 / (0.02 + abs(t.g - z) / z); s += t.r * b; w += b; }
      return s / w;
    }
    float aoFor(float a, float l){ return mix(mix(1.0, a, uAO), 1.0, smoothstep(0.35, 1.6, l)); } // bright pixels are emissive or directly lit: leave them alone`;
export function createAO(draw, uCam) {
  let rtZ, rtA, rtB; const tD = { value: null }, tZ = { value: null }, tA = { value: null }, uSize = { value: new THREE.Vector2() }, uK = { value: 2 }, uSpin = { value: 0 };
  const zPass = pass({ tD, uCam, uK }, `uniform highp sampler2D tD; uniform int uK; ${DEPTH_GLSL} void main(){ gl_FragColor = vec4(linZ(texelFetch(tD, ivec2(gl_FragCoord.xy) * uK, 0).r), 0.0, 0.0, 1.0); }`);
  const main = pass({ tZ, uCam, uSize, uSpin }, /* glsl */ `
    uniform highp sampler2D tZ; uniform vec2 uSize; uniform float uSpin; ${DEPTH_GLSL}
    float zAt(ivec2 p){ return texelFetch(tZ, clamp(p, ivec2(0), ivec2(uSize) - 1), 0).r; }
    vec3 at(ivec2 p){ return viewPos((vec2(p) + 0.5) / uSize, zAt(p)); }
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy); float z = zAt(p); if (z > 420.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
      vec3 P = at(p), l = P - at(p - ivec2(1, 0)), r = at(p + ivec2(1, 0)) - P, d = P - at(p - ivec2(0, 1)), t = at(p + ivec2(0, 1)) - P;
      vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(t.z) ? d : t)), V = normalize(-P);
      float R = 1.4 + z * 0.035, px = R / (z * 2.0 * uCam.w) * uSize.y; px = min(px, uSize.y * 0.13); R = px * z * 2.0 * uCam.w / uSize.y;
      if (px < 1.5) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
      ivec2 q = p & 3; float n = (float((q.x + q.y * 2) & 3) * 4.0 + float((q.x * 2 + q.y) & 3)) / 16.0 + 0.03125; n = fract(n + uSpin); float m = fract(float(((q.y - q.x) & 3)) * 0.25 + n * 0.25);
      float vis = 0.0;
      for (int s = 0; s < 2; s++) {
        float phi = (float(s) + n) * 1.5707963; vec2 w = vec2(cos(phi), sin(phi));
        vec3 D = vec3(w, 0.0), oD = D - dot(D, V) * V, ax = normalize(cross(D, V)), pN = N - ax * dot(N, ax);
        float pl = max(length(pN), 1e-4), cN = clamp(dot(pN, V) / pl, -1.0, 1.0), g = sign(dot(oD, pN)) * acos(cN), sg = sin(g);
        for (int k = 0; k < 2; k++) {
          float dir = k == 0 ? -1.0 : 1.0, lo = cos(g + dir * 1.5707963), hc = lo;
          for (int j = 0; j < 3; j++) {
            float a = (float(j) + m) / 3.0; vec2 o = w * dir * max(a * a * px, float(j) + 1.0);
            vec3 S = at(p + ivec2(round(o))) - P; float L = length(S), c = dot(S / L, V);
            hc = max(hc, mix(lo, c, clamp(1.6 - 1.6 * L / R, 0.0, 1.0)));
          }
          float h = dir * acos(clamp(hc, -1.0, 1.0)); h = g + clamp(h - g, -1.5707963, 1.5707963);
          vis += pl * 0.25 * (cN + 2.0 * h * sg - cos(2.0 * h - g));
        }
      }
      float o = clamp(vis * 0.5, 0.0, 1.0); o *= sqrt(o);
 gl_FragColor = vec4(mix(o, 1.0, smoothstep(120.0, 420.0, z)), z, 0.0, 1.0);
    }`);
  const blur = pass({ tA, uSize }, /* glsl */ `
    uniform highp sampler2D tA; uniform vec2 uSize;
    void main(){ ivec2 p = ivec2(gl_FragCoord.xy), hi = ivec2(uSize) - 1; float z = texelFetch(tA, p, 0).g, s = 0.0, w = 0.0;
      if (z > 420.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
      // slope-aware tolerance so grazing road surfaces still blur
      float gx = abs(texelFetch(tA, min(p + ivec2(1, 0), hi), 0).g - z), gy = abs(texelFetch(tA, min(p + ivec2(0, 1), hi), 0).g - z), tol = 1.0 / (0.02 * z + 2.0 * min(max(gx, gy), 0.12 * z) + 0.02);
      for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 t = texelFetch(tA, clamp(p + ivec2(x, y), ivec2(0), hi), 0).rg; float k = max(1.0 - abs(t.g - z) * tol, 0.001); s += t.r * k; w += k; }
      gl_FragColor = vec4(s / w, z, 0.0, 1.0); }`);
  return {
    get texture() { return rtB.texture; }, size: uSize.value,
    resize(w, h, k) { rtZ?.dispose(); rtA?.dispose(); rtB?.dispose(); rtZ = rtA = rtB = null; if (!k) return; uK.value = k >= 1 ? 1 : 2; w = Math.ceil(w / uK.value); h = Math.ceil(h / uK.value); uSize.value.set(w, h); const N = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      rtZ = target(w, h, { ...N, format: THREE.RedFormat, type: THREE.FloatType }); rtA = target(w, h, { ...N, format: THREE.RGFormat }); rtB = target(w, h, { ...N, format: THREE.RGFormat }); },
    mats: [zPass, main, blur], get ready() { return !!rtZ; },
    render(depth, spin = 0) { uSpin.value = spin; tD.value = depth; draw(zPass, rtZ); tZ.value = rtZ.texture; draw(main, rtA); tA.value = rtA.texture; draw(blur, rtB); },
  };
}
