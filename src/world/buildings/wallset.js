// The photographed wall materials of the city and the bridge, in one texture array: one material, one read per wall whatever it is made of.
// Each layer arrives as four grey squares (tools/pack-walls.py) and is packed on the GPU into r brightness, g b normal x y, a hue. Until it arrives the layer is neutral.
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'; import { tex } from '../../render/materials.js';
const S = 1024, SETS = ['brick_old', 'brick_smooth', 'limestone', 'concrete', 'paint', 'plaster', 'granite', 'ribbed', 'boards'];
export const W = Object.fromEntries(SETS.map((n, i) => [n.toUpperCase(), i]));
let rt = null, grime = null;
export function wallSet(renderer) {
  if (rt) return rt.texture; rt = new THREE.WebGLArrayRenderTarget(S, S, SETS.length, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: { t: { value: null }, on: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform float on; float g(float i){ return textureLod(t, vec2(u.x, (3.0 - i + u.y) * 0.25), 0.0).r; } void main(){ gl_FragColor = on < 0.5 ? vec4(0.5) : vec4(g(0.0), g(1.0), g(2.0), g(3.0)); }' })), un = quad.material.uniforms;
  const draw = (layers) => { const old = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), xr = renderer.autoClear; renderer.autoClear = false; layers.forEach(([i, t], k) => { un.t.value = t; un.on.value = t ? 1 : 0; rt.texture.mipmapsAutoUpdate = k === layers.length - 1; renderer.setRenderTarget(rt, i); quad.render(renderer); }); renderer.setRenderTarget(old, face, mip); renderer.autoClear = xr; };
  draw(SETS.map((_, i) => [i, null])); let left = SETS.map((n, i) => { const t = tex(`wall_${n}`); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 1; return [i, t]; });
  const seen = (t) => t.version > 0 && (t.image?.complete ?? true), end = Date.now() + 120000, timer = setInterval(() => { const now = left.filter(([, t]) => seen(t)); if (now.length) { draw(now); now.forEach(([, t]) => t.dispose()); left = left.filter((l) => !now.includes(l)); } if (!left.length || Date.now() > end) { clearInterval(timer); if (!left.length) quad.material.dispose(); } }, 40);
  return rt.texture;
}
// Grime: one picture of brushed concrete, read at large scales. Anisotropic filtering at street angles costs far more than it shows.
export function grimeTex() { if (!grime) { grime = new THREE.TextureLoader().load('/assets/tex/brushed_concrete_diff.jpg'); grime.wrapS = grime.wrapT = THREE.RepeatWrapping; grime.colorSpace = THREE.SRGBColorSpace; } return grime; }
// wallTex(layer, p metres, gradients, seed): x brightness around 1, yz normal slope, w hue around 0 (warm or rusty > 0). Each repeat of a jointed set is shifted sideways, so columns of repeats never line up.
export const WALL_GLSL = /* glsl */ `
uniform highp sampler2DArray tW;
float wallSize(float m){ return m < 0.5 ? 2.85 : m < 1.5 ? 1.65 : m < 2.5 ? 2.5 : m < 3.5 ? 2.71 : m < 4.5 ? 2.2 : m < 5.5 ? 2.6 : m < 6.5 ? 2.4 : m < 7.5 ? 2.0 : 2.4; }
vec4 wallTex(float m, vec2 p, vec2 gx, vec2 gy, float sd){
  float k = 1.0 / wallSize(m); vec2 u = p * k; if (m < 3.5 || abs(m - 6.0) < 0.5) { float r = floor(u.y) + floor(sd); u.x += fract(r * 0.618) * (abs(m - 6.0) < 0.5 ? 0.0 : 1.0) + sd * 0.13; } else u += vec2(sd * 0.37, sd * 0.13);
  vec4 t = textureGrad(tW, vec3(u, m), gx * k, gy * k); t.x *= 2.0; return vec4(t.x * t.x, t.yz * 2.0 - 1.0, (t.w - 0.5) * 4.0); }
vec3 wallHue(float h){ return vec3(1.0 + 0.3 * h, 1.0, 1.0 - 0.42 * h); }`;
