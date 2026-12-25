// One shared material for the whole background city. Windows come from a mip-mapped texture array (6 facade types, 64 bays x 128 floors each), so with distance
// they average into a soft glow by themselves instead of turning into noise. RGB = light leaving the window, A = glass coverage.
import * as THREE from 'three'; import { patch } from '../../render/materials.js'; import { rng } from '../../../shared/layout.js';
export const BAYS = 64, FLOORS = 128;
// w = bay width, f = floor height (m)
export const STYLES = [{ w: 3, f: 4 }, { w: 3, f: 4 }, { w: 3.2, f: 3.8 }, { w: 3.1, f: 3.7 }, { w: 3.4, f: 3.2 }, { w: 3.6, f: 3.1 }];
const W = BAYS * 8, H = FLOORS * 8, WARM = [1, 0.6, 0.27], SOFT = [1, 0.72, 0.42], NEUT = [1, 0.86, 0.66], COOL = [0.82, 0.93, 1], TV = [0.35, 0.55, 1];
function paint(layer, out) {
  const r = rng(4242 + layer * 97), off = layer * W * H * 4, office = layer < 4, pick = () => { const k = r(); return office ? (k < 0.5 ? NEUT : k < 0.8 ? COOL : SOFT) : k < 0.5 ? WARM : k < 0.85 ? SOFT : k < 0.95 ? NEUT : TV; };
  const enc = (v) => Math.min(255, Math.round(255 * Math.pow(Math.max(0, v), 1 / 2.2)));
  // glass rectangle of a cell, in texels
  const G = [[1, 8, 1, 7], [1, 8, 0, 7], [0, 8, 2, 6], [2, 7, 2, 7], [1, 7, 2, 7], [1, 8, 1, 6]][layer], busy = [0.34, 0.2, 0.28, 0.27, 0.32, 0.25][layer];
  for (let f = 0; f < FLOORS; f++) {
    const lit = new Float32Array(BAYS), col = Array(BAYS), wholeFloor = office && r() < 0.045, mech = office && f % 22 === 21, floorBusy = busy * (office ? 0.25 + 1.9 * r() * r() : 0.7 + 0.6 * r());
    for (let b = 0; b < BAYS;) { const run = office ? 1 + Math.floor(r() * r() * 8) : 1 + Math.floor(r() * 3), on = !mech && (wholeFloor ? r() < 0.93 : r() < floorBusy), k = (office ? 0.22 + 0.55 * r() : 0.12 + 0.75 * r() * r()) * (wholeFloor ? 1.1 : 1), c = pick(); for (let i = 0; i < run && b < BAYS; i++, b++) { lit[b] = on && r() > 0.1 ? k * (0.7 + 0.5 * r()) : r() < 0.03 ? 0.05 : 0; col[b] = c; } }
    for (let b = 0; b < BAYS; b++) {
      const blind = r() < 0.4 ? Math.floor(r() * 5) : 0, balcony = layer === 5 && b % 4 < 2, split = layer >= 4 && r() < 0.5;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const inside = x >= G[0] && x < G[1] && y >= G[2] && y < G[3], o = off + ((f * 8 + y) * W + b * 8 + x) * 4; let g = inside ? 1 : layer < 2 ? 0.55 : 0, e = 0;
        if (mech) g = y % 2 ? 0.15 : 0.3; if (layer < 2 && x === 0) g = 0.35; if (split && x === 4) g *= 0.4; if (balcony && y < 3) g = y === 2 ? 0.5 : 0.1;
        if (inside && !mech) { const top = (y - G[2]) / (G[3] - G[2]); e = lit[b] * (0.55 + 0.65 * top) * (7 - y < blind ? 0.45 : 1) * (0.85 + 0.3 * r()); if (split && x === 4) e *= 0.3; if (balcony && y < 3) e *= 0.35; }
        const c = col[b]; out[o] = enc(e * c[0]); out[o + 1] = enc(e * c[1]); out[o + 2] = enc(e * c[2]); out[o + 3] = Math.round(g * 255);
      }
    }
  }
}
export function facadeMaterial(renderer) {
  const n = STYLES.length, data = new Uint8Array(W * H * 4 * n); for (let i = 0; i < n; i++) paint(i, data);
  const t = new THREE.DataArrayTexture(data, W, H, n); t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; };
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), { lamps: false, heads: false, key: 'skyline', uniforms: { uFac: { value: t } },
    vertDefs: 'attribute vec2 aT; attribute vec4 aS; attribute vec4 aC; attribute float aV; varying vec2 vT; varying float vV; varying vec4 vS; varying vec4 vC;', vert: 'vT = aT; vS = aS; vC = aC; vV = aV;',
    defs: 'uniform highp sampler2DArray uFac; varying vec2 vT; varying float vV; varying vec4 vS; varying vec4 vC; vec4 skF;',
    color: /* glsl */ `skF = texture(uFac, vec3(vT, floor(vS.x * 255.0 + 0.5)), -0.35) * (1.0 - vS.w); float skG = skF.a * vC.a; vec3 skB = vC.rgb * vC.rgb;
      diffuseColor.rgb = mix(skB, mix(vec3(0.030, 0.036, 0.042), vec3(0.20, 0.25, 0.30) * (0.55 + skB), vC.a), skF.a);`,
    rough: 'roughnessFactor = mix(0.86, 0.14, skF.a); metalnessFactor = 0.85 * skG;',
    post: /* glsl */ `{ float yb = max(vFrW.y - 4.0, 0.0); gl_FragColor.rgb *= mix(0.42, 1.0, smoothstep(0.0, 60.0, yb));
      vec3 hue = vS.z < 0.2 ? vec3(1.0, 0.66, 0.34) : vS.z < 0.4 ? vec3(1.0, 0.85, 0.66) : vS.z < 0.6 ? vec3(0.62, 0.82, 1.0) : vS.z < 0.8 ? vec3(0.22, 0.45, 1.0) : vec3(1.0, 0.16, 0.10);
      float cr = vS.y * (0.75 * exp(-max(vV, 0.0) * 0.2) + 1.3 * smoothstep(1.4, 0.7, vV));
      gl_FragColor.rgb += uLamp * (skF.rgb * vec3(2.1, 2.0, 1.85) * (vS.y > 0.0 ? 0.9 : 0.3 + 0.9 * vS.z) + hue * cr * (1.0 - 0.6 * skF.a) + (1.0 - vS.w) * vec3(1.0, 0.56, 0.26) * 0.11 * exp(-yb * 0.13)); }` });
}
