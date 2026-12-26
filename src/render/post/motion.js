// Camera + vehicle motion blur. Half-res velocity (also read by taa.js) from depth reprojection; vehicles are found per pixel with oriented boxes that carry their own
// motion (the hero is locked to the camera and always stays sharp).
// Velocity target: xy = how far this point moved on screen since the last frame (uv), z = linear depth, w = 0 on the hero (no blur). Then an 8-tap jittered gather along the pixel's own velocity.
import * as THREE from 'three'; import { pass, target, DEPTH_GLSL, CARS_GLSL, MAX_CARS } from './common.js';
export function createMotion(ctx, draw, uCam, cars) {
  let rtV, rtC; const tD = { value: null }, tC = { value: null }, tV = { value: null }, uInv = { value: new THREE.Matrix4() }, uPrev = { value: new THREE.Matrix4() }, uShut = { value: 0 }, uAsp = { value: new THREE.Vector2() };
  const { camera } = ctx, { uCarP, uCarV, uCarQ } = cars, uJit = { value: new THREE.Vector2() }, vp = new THREE.Matrix4(), last = new THREE.Vector3(); let have = false, moving = false;
  const vel = pass({ tD, uCam, uInv, uPrev, uCarP, uCarV, uCarQ, uJit }, /* glsl */ `
    varying vec2 u; uniform highp sampler2D tD; uniform mat4 uInv, uPrev; uniform vec2 uJit; ${CARS_GLSL} ${DEPTH_GLSL}
    void main(){
      float z = linZ(textureLod(tD, u, 0.0).r); vec3 W = (uInv * vec4(viewPos(u - uJit, z), 1.0)).xyz; float keep = 1.0;
      if (z < 90.0) for (int i = 0; i < ${MAX_CARS}; i++) { if (uCarP[i].w <= 0.0) break; vec3 d = W - uCarP[i].xyz; vec2 f = uCarV[i].zw; float a = dot(d.xz, f), b = dot(d.xz, vec2(-f.y, f.x));
        if (abs(a) < uCarP[i].w * 0.5 + 0.15 && abs(b) < 1.35 && d.y > 0.06 && d.y < 3.4) { if (i == 0) keep = 0.0; vec2 g = uCarV[i].xy; W = uCarQ[i] + vec3(0.0, d.y, 0.0); W.xz += g * a + vec2(-g.y, g.x) * b; break; } }
      vec4 q = uPrev * vec4(W, 1.0); vec2 v = u - uJit - (q.xy / q.w * 0.5 + 0.5); if (q.w <= 0.0) v = vec2(0.0); gl_FragColor = vec4(v, z, keep);
    }`);
  const gather = pass({ tC, tV, uAsp, uShut }, /* glsl */ `
    varying vec2 u; uniform sampler2D tC, tV; uniform vec2 uAsp; uniform float uShut; ${DEPTH_GLSL}
    vec4 V(vec2 q){ vec4 n = textureLod(tV, q, 0.0); n.xy *= uShut * n.w; n.xy *= min(1.0, 0.022 / max(length(n.xy * uAsp), 1e-6)); return n; }
    void main(){
      vec4 c = textureLod(tC, u, 0.0), m = V(u); float L = length(m.xy * uAsp); if (L < 0.0008) { gl_FragColor = c; return; }
      float j = ign(gl_FragCoord.xy) - 0.5; vec3 s = c.rgb; float w = 1.0;
      for (int i = 0; i < 8; i++) { vec2 q = u + m.xy * ((float(i) + 0.5 + j) / 8.0 - 0.5); vec4 n = V(q); float k = n.z > m.z - 0.4 - m.z * 0.05 ? 1.0 : clamp(length(n.xy * uAsp) / L * 1.5 - 0.5, 0.0, 1.0); s += textureLod(tC, q, 0.0).rgb * k; w += k; }
      gl_FragColor = vec4(s / w, 1.0);
    }`);
  return {
    texture: null, mats: [vel, gather],
    resize(w, h, on, ow = w, oh = h, keep = false) { rtV?.dispose(); rtC?.dispose(); rtV = rtC = null; have &&= keep; if (!on) return; rtV = target(w / 2, h / 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); rtC = target(ow, oh, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type }); uAsp.value.set(1, h / w); },
    warm() { if (rtV) { draw(vel, rtV); draw(gather, rtC); } },
    // Call velocity() first, every frame. blur() returns the blurred target, or src when nothing moves. fake = metres per second along the hero's heading for stills.
    // jit: this frame's sub-pixel shift of the projection (uv). always: also write the velocity while the camera stands (taa.js needs the cars).
    velocity(depth, dt, fake, jit, always) {
      moving = false; if (!rtV) return false; vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const moved = last.distanceTo(camera.position), ok = have && !ctx.cut && moved < 12; if (!ok && !fake) { uPrev.value.copy(vp); last.copy(camera.position); have = true; this.still = false; return false; }
      const step = fake ? 1 / 60 : dt, hero = ctx.vehicles[0];
      if (fake && hero) uPrev.value.copy(vp).multiply(new THREE.Matrix4().makeTranslation(Math.sin(hero.h) * fake * step, 0, -Math.cos(hero.h) * fake * step));
      let turn = 0; for (let i = 0; i < 16; i++) turn += Math.abs(vp.elements[i] - uPrev.value.elements[i]);
      moving = moved > 0.02 || turn > 0.004; this.still = moved < 1e-4 && turn < 1e-4;
      if (moving || always) { uJit.value.copy(jit); tD.value = depth; uInv.value.copy(camera.matrixWorld); uShut.value = Math.min(1, 0.006 / step); draw(vel, rtV); }
      uPrev.value.copy(vp); last.copy(camera.position); have = true; return true;
    },
    blur(src) { if (!moving) return src; tC.value = src.texture; tV.value = rtV.texture; draw(gather, rtC); return rtC; },
    get map() { return rtV?.texture; },
  };
}
