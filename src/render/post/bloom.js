// Energy-conserving mip-chain bloom: 13-tap downsample (Karis average on the first step kills fireflies), tent upsample blended up the chain.
// No threshold: the result is a normalised blur, so the composite is mix(scene, bloom, small k) and nothing gets brighter overall.
import * as THREE from 'three'; import { pass, target } from './common.js';
export function createBloom(draw) {
  let mips = [];
  const tS = { value: null }, uPx = { value: new THREE.Vector2() };
  const down = (karis) => pass({ tS, uPx }, /* glsl */ `
    varying vec2 u; uniform sampler2D tS; uniform vec2 uPx;
    vec3 s(float x, float y){ return clamp(textureLod(tS, u + vec2(x, y) * uPx, 0.0).rgb, 0.0, 400.0); }
    ${karis ? 'vec4 g(vec3 a, vec3 b, vec3 c, vec3 d, float w){ vec3 m = (a + b + c + d) * 0.25; w *= 1.0 / (1.0 + dot(m, vec3(0.2126, 0.7152, 0.0722)) * 0.5); return vec4(m, 1.0) * w; }' : 'vec4 g(vec3 a, vec3 b, vec3 c, vec3 d, float w){ return vec4((a + b + c + d) * 0.25, 1.0) * w; }'}
    void main(){
      vec3 a = s(-2., 2.), b = s(0., 2.), c = s(2., 2.), d = s(-2., 0.), e = s(0., 0.), f = s(2., 0.), h = s(-2., -2.), i = s(0., -2.), j = s(2., -2.);
      vec4 r = g(s(-1., 1.), s(1., 1.), s(-1., -1.), s(1., -1.), 0.5) + g(a, b, d, e, 0.125) + g(b, c, e, f, 0.125) + g(d, e, h, i, 0.125) + g(e, f, i, j, 0.125);
      gl_FragColor = vec4(r.rgb / r.a, 1.0);
    }`);
  const first = down(true), next = down(false), uW = { value: 0.64 };
  const up = pass({ tS, uPx, uW }, /* glsl */ `
    varying vec2 u; uniform sampler2D tS; uniform vec2 uPx; uniform float uW;
    vec3 s(float x, float y){ return textureLod(tS, u + vec2(x, y) * uPx, 0.0).rgb; }
    void main(){ gl_FragColor = vec4((s(0., 0.) * 4.0 + (s(-1., 0.) + s(1., 0.) + s(0., 1.) + s(0., -1.)) * 2.0 + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) / 16.0, uW); }`,
  { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  return {
    get texture() { return mips[0]?.texture; }, get small() { return mips.at(-1)?.texture; }, // small: the last step on the way down (the upsampling does not write it)
    resize(w, h, levels) { mips.forEach((m) => m.dispose()); mips = []; for (let i = 0; i < levels && Math.min(w, h) > 12; i++) { w = Math.ceil(w / 2); h = Math.ceil(h / 2); mips.push(target(w, h, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type })); } },
    render(src) {
      for (let i = 0; i < mips.length; i++) { const s = i ? mips[i - 1] : src; tS.value = s.texture; uPx.value.set(1 / s.width, 1 / s.height); draw(i ? next : first, mips[i]); }
      for (let i = mips.length - 1; i > 0; i--) { tS.value = mips[i].texture; uPx.value.set(1 / mips[i].width, 1 / mips[i].height); draw(up, mips[i - 1], true); }
    },
  };
}
