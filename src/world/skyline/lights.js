// Every distant light in ONE additive Points draw: shore and street lamps, hillside houses, roof lights, red aviation beacons, boats.
// Each light carries energy (radiance x area). Points never shrink below ~1.6 px; their radiance drops instead, so far lights stay stable and correctly dim.
import * as THREE from 'three'; import { G } from '../../render/globals.js'; import { FOG_GLSL } from '../../render/materials.js';
export class Lights {
  constructor() { this.p = []; this.c = []; this.e = []; }
  add(x, y, z, col, energy, phase = -1) { this.p.push(x, y, z); this.c.push(col[0], col[1], col[2]); this.e.push(energy, phase); }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(this.e, 2));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...G, uPx: { value: 900 }, uBoost: { value: 1 } },
      vertexShader: /* glsl */ `attribute vec3 aC; attribute vec2 aE; uniform float uTime, uLamp, uPx, uBoost; varying vec3 vC, vFrW;
        void main() { vFrW = position; vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float d = max(1.0, -mv.z), m = d * 2.0 / (projectionMatrix[1][1] * uPx); // m = metres per pixel here
          float want = 1.1 / m, px = max(want, 2.3); float on = uLamp, bo = uBoost;
          if (aE.y >= 0.0) { float t = fract(uTime / (1.5 + 0.7 * fract(aE.y * 7.31)) + aE.y); bo = 1.0 + (uBoost - 1.0) * 0.12; on = max(uLamp, 0.25) * (0.06 + 0.94 * smoothstep(0.0, 0.08, t) * smoothstep(0.5, 0.36, t)); }
          else on *= 0.9 + 0.1 * sin(uTime * (2.0 + 3.0 * fract(position.x)) + position.z);
          vC = aC * min(aE.x * on * 3.4 * bo / (m * m * px * px), 14.0 * bo); gl_PointSize = px + 0.9; if (on < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: /* glsl */ `uniform float uTime, uWet, uRain; uniform float uLamp; varying vec3 vC, vFrW; ${FOG_GLSL}
        void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; vec3 c = vC * (1.0 - r) * (1.0 - r); gl_FragColor = vec4(max(frFog(c, vFrW) - frFog(vec3(0.0), vFrW), 0.0), 1.0); }` });
    const o = new THREE.Points(g, m); o.name = 'cityLights'; o.frustumCulled = false; o.renderOrder = 3; const v = new THREE.Vector2();
    o.onBeforeRender = (r, s, c) => { const t = r.getRenderTarget(), h = t ? t.height : r.getDrawingBufferSize(v).y; m.uniforms.uPx.value = h; m.uniforms.uBoost.value = c.layers.mask & 4 ? 14 : c.layers.mask & 2 ? 2 : 1; /* lamps are clamped for the eye; mirrors get closer to their true power, which is what makes streaks */ m.uniformsNeedUpdate = true; }; return o;
  }
}
