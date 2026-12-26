// The one place where linear HDR becomes display sRGB: HDR-aware edge filter -> AO -> bloom -> AgX with a contrast look -> grade, vignette, grain, dither.
import * as THREE from 'three'; import { pass, DEPTH_GLSL } from './common.js'; import { AO_GLSL } from './ao.js'; import { G } from '../globals.js';
export function createFinal(uCam) {
  const U = { tC: { value: null }, tB: { value: null }, tA: { value: null }, tD: { value: null }, uCam, uAOSize: { value: null }, uPx: { value: new THREE.Vector2() }, uExp: { value: 1 }, uBloom: { value: 0 }, uAO: { value: 0 }, uAA: { value: 1 }, uTime: G.uTime, uNight: { value: 0 }, uSharp: { value: 0 }, tE: { value: null }, uAdapt: { value: 0 } };
  const mat = pass(U, /* glsl */ `
    varying vec2 u; uniform sampler2D tC, tB; uniform highp sampler2D tA, tD; uniform vec2 uPx, uAOSize; uniform float uExp, uBloom, uAO, uAA, uTime, uNight, uSharp, uAdapt; uniform sampler2D tE; float E; ${DEPTH_GLSL}
    const vec3 Y = vec3(0.2126, 0.7152, 0.0722);
    // Reversible curve: blending in this space resolves bright-window / lamp edges the way the eye sees them (a linear MSAA resolve leaves them jagged).
    vec3 T(vec2 o){ vec3 c = clamp(textureLod(tC, u + o * uPx, 0.0).rgb * E, 0.0, 2000.0); return c / (1.0 + max(c.r, max(c.g, c.b))); }
    vec3 iT(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
    float lu(vec3 c){ return sqrt(dot(c, Y)); }
    vec3 edge(){
      vec3 m = T(vec2(0.0)); if (uAA < 0.5 && uSharp <= 0.0) return iT(m);
      if (uSharp > 0.0) { // contrast-adaptive sharpening after the temporal upscale: strong in soft areas, nothing where an edge already spans the range
        vec3 a = T(vec2(0.0, 1.0)), b = T(vec2(1.0, 0.0)), c = T(vec2(0.0, -1.0)), d = T(vec2(-1.0, 0.0)), lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d))), w = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0)) * -uSharp;
        return iT(clamp((m + (a + b + c + d) * w) / (1.0 + 4.0 * w), lo * 0.9, min(hi * 1.06, 0.999))); }
      vec3 ca = T(vec2(-0.5, -0.5)), cb = T(vec2(0.5, -0.5)), cc = T(vec2(-0.5, 0.5)), cd = T(vec2(0.5, 0.5)); float a = lu(ca), b = lu(cb), c = lu(cc), d = lu(cd), l = lu(m);
      float hi = max(l, max(max(a, b), max(c, d))), lo = min(l, min(min(a, b), min(c, d))); if (hi - lo < max(0.045, hi * 0.15)) return iT(m); if (uAA > 1.5) return iT(m * 0.5 + (ca + cb + cc + cd) * 0.125); // scaled internal resolution: texels and pixels do not line up, use a plain tent
      vec2 g = vec2((c + d) - (a + b), (a + c) - (b + d)); g = vec2(g.x, -g.y); float r = max((a + b + c + d) * 0.03, 0.008);
      g = clamp(g / (min(abs(g.x), abs(g.y)) + r), -6.0, 6.0);
      vec3 A = 0.5 * (T(g * (1.0 / 3.0 - 0.5)) + T(g * (2.0 / 3.0 - 0.5))), B = A * 0.5 + 0.25 * (T(g * -0.5) + T(g * 0.5)); float lb = lu(B);
      B = lb < lo || lb > hi ? A : B; float iso = abs(l - (a + b + c + d) * 0.25) / (hi - lo); // lone bright pixels (distant lamps, windows, glints) have no edge direction: soften them with a small tent instead
      return iT(mix(B, m * 0.5 + (ca + cb + cc + cd) * 0.125, smoothstep(0.3, 0.5, iso)));
    }
    ${AO_GLSL}
    vec3 agx(vec3 c){
      c = mat3(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956) * c;
      c = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859) * c;
      vec3 x = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0), x2 = x * x, x4 = x2 * x2;
      x = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
      x = pow(max(x, 0.0), vec3(mix(1.34, 1.43, uNight))); float l = dot(x, Y); x = max(l + (x - l) * 1.3, 0.0); // look: contrast + saturation
      x = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405) * x;
      return clamp(mat3(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187) * pow(max(x, 0.0), vec3(2.2)), 0.0, 1.0);
    }
    float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      E = uExp * (uAdapt > 0.5 ? textureLod(tE, vec2(0.5), 0.0).r : 1.0); vec3 c = edge();
      if (uAO > 0.0) c *= aoFor(ao(u), dot(c, Y));
      vec3 b = textureLod(tB, u, 0.0).rgb * E; c = mix(c, b, uBloom);
      vec2 q = (u - 0.5) * vec2(1.0, 0.72); float v = 1.0 / (1.0 + dot(q, q) * 0.9); c *= v * v;
      c = agx(c * 1.9);
      float l = dot(c, Y); c *= mix(mix(vec3(0.94, 0.99, 1.07), vec3(1.0), 1.0 - uNight), vec3(1.025, 1.0, 0.965), smoothstep(0.02, 0.45, l)); // cool shadows, warm lights
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.0031308), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      vec2 s = gl_FragCoord.xy + fract(uTime * vec2(7.13, 3.71)) * 289.0; float n = h1(s) + h1(s + 71.7) - 1.0; // triangular noise: film grain in the mids + 1 LSB dither everywhere
      c += n * (1.0 / 255.0 + 0.011 * uNight * sqrt(l) * (1.0 - l));
      gl_FragColor = vec4(c, 1.0);
    }`);
  return { mat, U };
}
