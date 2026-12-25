// Aerial perspective / haze GLSL injected into every patched material. Must keep the signature vec3 frFog(vec3 linearHDR, vec3 worldPos).
//   three layers: a thin uniform haze, the main exponential layer (uFogFalloff) and a dense shallow layer over the water (uFogLow, faded out by weather.js once the camera is among buildings)
//   in-scatter: uFogColor + warm city light dome around downtown (uFogGlow) + forward scattering towards a low sun (uFogSunCol, along uFogSunDir)
// frFogT(worldPos) = transmittance alone (for additive sprites). Extra uniforms default to 0 = no effect, so shaders that only bind the original four still work.
import * as THREE from 'three'; import { G } from './globals.js';
G.uFogSunDir ||= { value: new THREE.Vector3(0, 1, 0) }; G.uFogSunCol ||= { value: new THREE.Color(0, 0, 0) }; G.uFogLow ||= { value: 0 };
export const FOG_GLSL = /* glsl */ `
uniform vec3 uFogColor, uFogGlow, uFogSunDir, uFogSunCol; uniform float uFogDensity, uFogFalloff, uFogLow;
float frFogH(float k, float cy, float dy){ float e = k * dy; return exp(-k * cy) * (abs(e) > 1e-3 ? (1.0 - exp(-e)) / e : 1.0); }
vec3 frFogT_(vec3 d, float L){
  float cy = max(cameraPosition.y, 0.0), m = 0.2 + 0.8 * frFogH(uFogFalloff, cy, d.y) + uFogLow * frFogH(0.075, cy, d.y);
  return exp(-uFogDensity * m * L * L / (L + 70.0) * vec3(0.92, 1.0, 1.1));
}
vec3 frFogT(vec3 wp){ vec3 d = wp - cameraPosition; return frFogT_(d, length(d)); }
vec3 frFog(vec3 col, vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d); vec3 T = frFogT_(d, L);
  vec2 q = (wp.xz - vec2(60.0, -1420.0)) * vec2(0.00125, 0.00165);
  float c = max(dot(d, uFogSunDir) / max(L, 0.01), 0.0); c *= c; float c4 = c * c;
  vec3 fc = uFogColor + uFogGlow * (1.7 * exp(-max(wp.y, 0.0) * 0.009 - dot(q, q))) + uFogSunCol * (0.12 * c + 0.33 * c4 + 0.55 * c4 * c4 * c4);
  return col * T + fc * (1.0 - T);
}`;
