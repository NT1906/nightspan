// Camera + vehicle motion blur. Half-res velocity from depth reprojection; vehicles are excluded per pixel with oriented boxes that carry their own
// velocity (the hero is locked to the camera and always stays sharp). Then an 8-tap jittered gather along the pixel's own velocity.
import * as THREE from 'three'; import { pass, target, DEPTH_GLSL, CARS_GLSL, MAX_CARS } from './common.js';
export function createMotion(ctx, draw, uCam, cars) {
  let rtV, rtC; const tD = { value: null }, tC = { value: null }, tV = { value: null }, uInv = { value: new THREE.Matrix4() }, uPrev = { value: new THREE.Matrix4() }, uShut = { value: 0 }, uAsp = { value: new THREE.Vector2() };
  const { camera } = ctx, { uCarP, uCarV } = cars, uStep = { value: 0 }, vp = new THREE.Matrix4(), last = new THREE.Vector3(); let have = false;
  const vel = pass({ tD, uCam, uInv, uPrev, uShut, uStep, uCarP, uCarV, uAsp }, /* glsl */ `
    varying vec2 u; uniform highp sampler2D tD; uniform mat4 uInv, uPrev; uniform float uShut, uStep; uniform vec2 uAsp; ${CARS_GLSL} ${DEPTH_GLSL}
    void main(){
      float z = linZ(textureLod(tD, u, 0.0).r); vec3 W = (uInv * vec4(viewPos(u, z), 1.0)).xyz; float keep = 1.0;
      if (z < 90.0) for (int i = 0; i < ${MAX_CARS}; i++) { if (uCarP[i].w <= 0.0) break; vec3 d = W - uCarP[i].xyz; vec2 f = uCarV[i].zw; float a = dot(d.xz, f), b = dot(d.xz, vec2(-f.y, f.x));
        if (abs(a) < uCarP[i].w * 0.5 + 0.15 && abs(b) < 1.35 && d.y > 0.06 && d.y < 3.4) { if (i == 0) keep = 0.0; W.xz -= uCarV[i].xy * uStep; break; } }
      vec4 q = uPrev * vec4(W, 1.0); vec2 v = (u - (q.xy / q.w * 0.5 + 0.5)) * uShut * keep; if (q.w <= 0.0) v = vec2(0.0);
      float L = length(v * uAsp); v *= min(1.0, 0.022 / max(L, 1e-6)); gl_FragColor = vec4(v, z, 1.0);
    }`);
  const gather = pass({ tC, tV, uAsp }, /* glsl */ `
    varying vec2 u; uniform sampler2D tC, tV; uniform vec2 uAsp; ${DEPTH_GLSL}
    void main(){
      vec4 c = textureLod(tC, u, 0.0), m = textureLod(tV, u, 0.0); float L = length(m.xy * uAsp); if (L < 0.0008) { gl_FragColor = c; return; }
      float j = ign(gl_FragCoord.xy) - 0.5; vec3 s = c.rgb; float w = 1.0;
      for (int i = 0; i < 8; i++) { vec2 q = u + m.xy * ((float(i) + 0.5 + j) / 8.0 - 0.5); vec4 n = textureLod(tV, q, 0.0); float k = n.z > m.z - 0.4 - m.z * 0.05 ? 1.0 : clamp(length(n.xy * uAsp) / L * 1.5 - 0.5, 0.0, 1.0); s += textureLod(tC, q, 0.0).rgb * k; w += k; }
      gl_FragColor = vec4(s / w, 1.0);
    }`);
  return {
    texture: null,
    resize(w, h, on) { rtV?.dispose(); rtC?.dispose(); rtV = rtC = null; have = false; if (!on) return; rtV = target(w / 2, h / 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); rtC = target(w, h); uAsp.value.set(1, h / w); },
    warm() { if (rtV) { draw(vel, rtV); draw(gather, rtC); } },
    // Returns the blurred target, or src when nothing moves. fake = metres per second along the hero's heading for stills.
    render(src, dt, fake) {
      if (!rtV) return src; vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const moved = last.distanceTo(camera.position), ok = have && !ctx.cut && moved < 12; if (!ok && !fake) { uPrev.value.copy(vp); last.copy(camera.position); have = true; return src; }
      const step = fake ? 1 / 60 : dt, hero = ctx.vehicles[0]; let sharp = src;
      if (fake && hero) uPrev.value.copy(vp).multiply(new THREE.Matrix4().makeTranslation(Math.sin(hero.h) * fake * step, 0, -Math.cos(hero.h) * fake * step));
      let turn = 0; for (let i = 0; i < 16; i++) turn += Math.abs(vp.elements[i] - uPrev.value.elements[i]);
      if (moved > 0.02 || turn > 0.004) {
        uStep.value = step; tD.value = src.depthTexture; uInv.value.copy(camera.matrixWorld); uShut.value = Math.min(1, 0.006 / step); draw(vel, rtV); tC.value = src.texture; tV.value = rtV.texture; draw(gather, rtC); sharp = rtC;
      }
      uPrev.value.copy(vp); last.copy(camera.position); have = true; return sharp;
    },
  };
}
