// Shared helpers for the full-screen passes.
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
export const VERT = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const pass = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: VERT, fragmentShader, ...extra });
export function blitter(renderer) {
  const quad = new FullScreenQuad();
  // keep=true leaves the target's contents in place (for blending); otherwise it is cleared, which is the cheap path on tile-based GPUs.
  return (mat, target, keep = false) => { const ac = renderer.autoClear; renderer.autoClear = !keep; quad.material = mat; renderer.setRenderTarget(target); quad.render(renderer); renderer.autoClear = ac; };
}
export const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, ...o });
// Camera reconstruction shared by AO, motion blur and compositing. uCam = (near, far, tan(fov/2)*aspect, tan(fov/2)).
export const DEPTH_GLSL = /* glsl */ `
uniform vec4 uCam;
float linZ(float d){ return uCam.x * uCam.y / (uCam.y - d * (uCam.y - uCam.x)); }
vec3 viewPos(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0) * uCam.zw * z, -z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

// The vehicles nearest the camera as oriented boxes: uCarP = (x, y, z, length; 0 = unused), uCarV = (last frame's forward x, z, forward x, z), uCarQ = last frame's x, y, z. Entry 0 is the hero.
export const MAX_CARS = 10;
export const CARS_GLSL = `uniform vec4 uCarP[${MAX_CARS}], uCarV[${MAX_CARS}]; uniform vec3 uCarQ[${MAX_CARS}];`;
export function createCars(ctx) {
  const uCarP = { value: Array.from({ length: MAX_CARS }, () => new THREE.Vector4()) }, uCarV = { value: Array.from({ length: MAX_CARS }, () => new THREE.Vector4()) }, uCarQ = { value: Array.from({ length: MAX_CARS }, () => new THREE.Vector3()) }, near = [], c = ctx.camera.position; let was = new Map(), now = new Map();
  const by = (a, b) => (a.hero ? -1 : b.hero ? 1 : (a.x - c.x) ** 2 + (a.z - c.z) ** 2 - (b.x - c.x) ** 2 - (b.z - c.z) ** 2);
  return { uCarP, uCarV, uCarQ, update(dt, fake) { // where each one stood in the last frame; fake: as if it had moved for that many seconds (stills)
    near.length = 0; for (const v of ctx.vehicles) if (v.hero || (v.x - c.x) ** 2 + (v.z - c.z) ** 2 < 8100) near.push(v); near.sort(by);
    for (let i = 0; i < MAX_CARS; i++) { const v = near[i]; if (!v) { uCarP.value[i].w = 0; continue; } const fx = Math.sin(v.h), fz = -Math.cos(v.h), k = v.hero ? 'hero' : v.id === undefined ? v : `${v.type}|${v.id}`; let q = was.get(k); was.delete(k); if (!q || fake || ctx.cut || Math.abs(q.x - v.x) + Math.abs(q.z - v.z) > 8) { const s = fake || (ctx.cut ? 0 : dt); q ||= {}; q.x = v.x - (v.vx ?? fx * v.v) * s; q.z = v.z - (v.vz ?? fz * v.v) * s; q.y = v.y; q.fx = fx; q.fz = fz; }
      uCarP.value[i].set(v.x, v.y, v.z, v.len); uCarV.value[i].set(q.fx, q.fz, fx, fz); uCarQ.value[i].set(q.x, q.y, q.z); q.x = v.x; q.y = v.y; q.z = v.z; q.fx = fx; q.fz = fz; now.set(k, q); }
    was.clear(); [was, now] = [now, was];
  } };
}
