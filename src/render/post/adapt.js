// Slow, small exposure adaptation, the way eyes and cameras ease between a shaded street and an open square. The smallest bloom image is the whole picture in a few dozen texels;
// its logarithmic mean is eased over about a second in a 1x1 target. The gain never leaves +-0.18 stops, so the calibrated presets keep their look.
import * as THREE from 'three'; import { pass, target } from './common.js';
export function createAdapt(draw) {
  const rt = target(1, 1), U = { tS: { value: null }, uExp: { value: 1 }, uKey: { value: 0.1 }, uW: { value: 1 } }; let fresh = true;
  const mat = pass(U, /* glsl */ `
    uniform sampler2D tS; uniform float uExp, uKey, uW;
    void main(){ float s = 0.0, w = 0.0; for (int y = 0; y < 4; y++) for (int x = 0; x < 6; x++) { vec2 p = (vec2(x, y) + 0.5) / vec2(6.0, 4.0), q = p - vec2(0.5, 0.45); float k = exp(-3.0 * dot(q, q)); s += k * log2(max(dot(textureLod(tS, p, 0.0).rgb, vec3(0.2126, 0.7152, 0.0722)) * uExp, 1e-4)); w += k; }
      float a = s / w; gl_FragColor = vec4(exp2(clamp((log2(uKey) - a) * 0.22, -0.18, 0.18)), a, 0.0, uW); }`,
  { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  return { rt, get texture() { return rt.texture; }, render(src, dt, exposure, key, cut) { U.tS.value = src; U.uExp.value = exposure; U.uKey.value = key; U.uW.value = cut || fresh ? 1 : 1 - Math.exp(-dt * 1.1); fresh = false; draw(mat, rt, true); } };
}
