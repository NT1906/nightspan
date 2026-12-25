// Everything on the car that is not paint: one uber material for trim, cabin and lamps, one for wheels/brakes, glass, and the ground contact shadow.
import * as THREE from 'three'; import { patch } from '../../render/materials.js'; import { G } from '../../render/globals.js'; import { ENV_GLSL, DROPS_GLSL, withEnv } from './env.js';
const VD = 'attribute vec4 aM; attribute vec3 aCol; attribute vec2 aUv; varying vec4 vM; varying vec3 vCol, vLoc, vLocN; varying vec2 vTuv;', V = 'vM = aM; vCol = aCol; vTuv = aUv; vLoc = position; vLocN = normal;', FD = 'varying vec4 vM; varying vec3 vCol, vLoc, vLocN; varying vec2 vTuv; float frOcc = 1.0;';
export function makeUber(model, uniforms, paint) {
  const m = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), {
    key: 'caruber', canyon: false, uniforms: { ...uniforms, uAO: { value: model.tx.ao }, uPlate: { value: model.tx.plate }, uPaint: { value: paint } }, vertDefs: VD, vert: V,
    defs: `${FD} uniform sampler2D uAO, uPlate; uniform vec3 uPaint; ${ENV_GLSL}`,
    color: /* glsl */ `
  float kd_ = floor(vM.z + 0.5); diffuseColor.rgb = vCol; vec4 pl_ = texture2D(uPlate, vTuv); float ao_ = texture2D(uAO, vTuv).r;
  if (kd_ == 7.0) diffuseColor.rgb = pl_.rgb * 0.75; else if (kd_ == 8.0) diffuseColor.rgb = min(uPaint * (1.0 + 0.1 / max(dot(uPaint, vec3(0.33)), 0.02)), vec3(0.9));
  frOcc = mix(1.0, 0.15 + 0.85 * ao_, vM.w); if (kd_ == 4.0 || kd_ == 5.0) frOcc *= 0.45; if (kd_ != 8.0) frOcc *= mix(0.4, 1.0, smoothstep(0.06, 0.5, vLoc.y)); diffuseColor.rgb *= frOcc;`,
    rough: 'roughnessFactor = vM.x; metalnessFactor = vM.y;',
    emissive: /* glsl */ `
  if (kd_ >= 1.0 && kd_ <= 3.0) { float nv_ = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), fx_ = fwidth(vLoc.x) * 28.0, ax_ = abs(vLoc.x);
    if (kd_ == 1.0) { float seg_ = abs(fract(ax_ * 28.0) - 0.5), cell_ = mix(1.0 - smoothstep(0.30, 0.46, seg_), 0.62, clamp(fx_ * 1.4, 0.0, 1.0)); totalEmissiveRadiance = vec3(0.86, 0.94, 1.0) * uLights.y * (0.18 + 1.0 * cell_) * (0.35 + 0.65 * nv_); }
    else if (kd_ == 2.0) { float seg_ = abs(fract(ax_ * 34.0) - 0.5), cell_ = mix(1.0 - smoothstep(0.26, 0.44, seg_), 0.6, clamp(fx_ * 1.4, 0.0, 1.0)), hot_ = cell_ * uLights.x; totalEmissiveRadiance = vec3(1.0, 0.022, 0.012) * uLights.x * (0.22 + 0.9 * cell_) * (0.4 + 0.6 * nv_) + vec3(0.0, 0.05, 0.03) * max(hot_ - 4.0, 0.0); }
    else totalEmissiveRadiance = vec3(0.10, 0.028, 0.002); }
  else if (kd_ == 6.0) totalEmissiveRadiance = vec3(1.0, 0.022, 0.012) * uLights.x * 0.55 * (0.45 + 0.55 * smoothstep(0.0, 0.32, abs(vLoc.x)));
  else if (kd_ == 5.0) totalEmissiveRadiance = vec3(0.02, 0.012, 0.006); else if (kd_ == 7.0) totalEmissiveRadiance = pl_.rgb * vec3(1.0, 0.95, 0.85) * 0.10 * uLamp * (1.3 - vTuv.y);`,
  });
  return withEnv(m, uniforms, 'frOcc', 'uber');
}
export function makeWheel(model, uniforms) {
  const m = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), {
    key: 'carwheel', canyon: false, uniforms: { ...uniforms, uTread: { value: model.tx.tread } }, vertDefs: `${VD} varying vec3 vAx, vCar;`,
    vert: `${V} vec3 ax_ = vec3(1.0, 0.0, 0.0), cp_ = position;\n#ifdef USE_INSTANCING\nax_ = mat3(instanceMatrix) * ax_; cp_ = (instanceMatrix * vec4(position, 1.0)).xyz;\n#endif\nvAx = (modelViewMatrix * vec4(ax_, 0.0)).xyz; vCar = cp_;`,
    defs: `${FD} varying vec3 vAx, vCar; uniform sampler2D uTread; ${ENV_GLSL}`,
    color: /* glsl */ `
  float kd_ = floor(vM.z + 0.5), rr_ = length(vLoc.yz), an_ = atan(vLoc.y, vLoc.z), px_ = max(length(dFdx(vLoc)), length(dFdy(vLoc))); diffuseColor.rgb = vCol; float hole_ = 0.0;
  if (kd_ == 14.0) { float ring_ = (rr_ - 0.10) / 0.022, rw_ = floor(ring_); vec2 hc_ = vec2(fract(an_ * 5.7296 + rw_ * 0.37) - 0.5, fract(ring_) - 0.5) * vec2(rr_ / 5.7296, 0.022); hole_ = (1.0 - smoothstep(0.0028 - px_, 0.0028 + px_, length(hc_))) * clamp(1.5 - px_ / 0.004, 0.0, 1.0) * step(0.115, rr_); diffuseColor.rgb *= (0.8 + 0.2 * sin(rr_ * 2600.0) * clamp(1.0 - px_ * 900.0, 0.0, 1.0)) * (1.0 - 0.93 * hole_); }
  if (kd_ == 10.0) diffuseColor.rgb *= 1.0 + 0.5 * smoothstep(0.004, 0.0, abs(rr_ - 0.268)); // lighter moulding rib
  float in_ = smoothstep(0.95, 0.70, abs(vCar.x)), top_ = smoothstep(0.22, 0.70, vCar.y); // inboard and up under the arch = darker
  frOcc = (1.0 - mix(0.25, 0.92, in_) * top_) * (1.0 - 0.6 * in_) * smoothstep(-0.05, 0.10, vCar.y); if (kd_ == 12.0 || kd_ == 13.0) frOcc *= mix(0.45, 1.0, smoothstep(-0.02, 0.08, -vLoc.x)); diffuseColor.rgb *= mix(0.3, 1.0, frOcc);`,
    rough: 'roughnessFactor = vM.x; metalnessFactor = vM.y; if (kd_ == 10.0 || kd_ == 11.0) roughnessFactor = mix(roughnessFactor, 0.42, uWet * 0.8);',
    normal: /* glsl */ `
  if (kd_ == 11.0) { vec3 tn_ = texture2D(uTread, vTuv).xyz * 2.0 - 1.0, A_ = normalize(vAx), C_ = normalize(cross(normal, A_)); normal = normalize(normal * max(tn_.z, 0.2) + A_ * tn_.x * 0.9 + C_ * tn_.y * 0.9); diffuseColor.rgb *= 0.35 + 0.65 * smoothstep(0.55, 1.0, tn_.z); }
  if (kd_ == 10.0) { vec3 A_ = normalize(vAx), Rd_ = normalize(cross(A_, cross(normalize((viewMatrix * vec4(vFrW - uCarP.xyz, 0.0)).xyz), A_))); float rb_ = sin(rr_ * 1250.0) * step(0.285, rr_) * step(rr_, 0.335) + 1.6 * sin((rr_ - 0.268) * 700.0) * smoothstep(0.0045, 0.0, abs(rr_ - 0.268)); normal = normalize(normal + (rr_ > 0.0 ? 0.16 : 0.0) * rb_ * clamp(1.3 - px_ / 0.0016, 0.0, 1.0) * Rd_); }`,
  });
  return withEnv(m, uniforms, 'frOcc', 'wheel');
}
export function makeGlass(uniforms) { // dark tint; alpha rises with Fresnel so reflections stay crisp while the cabin stays faintly visible
  const m = patch(new THREE.MeshPhysicalMaterial({ color: 0x020303, roughness: 0.02, metalness: 0, transparent: true, depthWrite: false, ior: 1.52 }), {
    key: 'carglass', canyon: false, lamps: false, heads: false, /* lamps and traffic already come from frEnv */ uniforms, vertDefs: 'attribute vec4 aM; varying vec3 vLoc, vLocN; varying float vSide;', vert: 'vLoc = position; vLocN = normal; vSide = aM.z;', defs: `varying vec3 vLoc, vLocN; varying float vSide; ${ENV_GLSL} ${DROPS_GLSL}`,
    normal: /* glsl */ `float fw_ = max(length(dFdx(vLoc)), length(dFdy(vLoc))); vec4 dr_ = frDrops(vLoc + 3.1, normalize(vLocN), fw_); if (dr_.w > 0.0) { float ch_ = cos(uCarP.w), sh_ = sin(uCarP.w); normal = normalize(normal + (viewMatrix * vec4(dr_.x * ch_ - dr_.z * sh_, dr_.y, dr_.x * sh_ + dr_.z * ch_, 0.0)).xyz * 0.6); }`,
    post: /* glsl */ `{ float fv_ = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0), al_ = clamp(mix(0.62, 0.80, vSide) + 0.38 * fv_, 0.0, 1.0); gl_FragColor = vec4(gl_FragColor.rgb / al_, al_); }`,
  });
  return withEnv(m, uniforms, '1.0', 'glass', true);
}
// Analytic ambient occlusion on the road: body slab + four tyre patches, in car space.
export const makeBlob = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uLamp: G.uLamp, uWet: G.uWet, uWide: { value: 0 } }, // uWide 1: soft surround for tiers without ambient occlusion
  vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `varying vec2 p; uniform float uLamp, uWet, uWide;
  float box(vec2 q, vec2 b, float r){ vec2 d = abs(q) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
  void main(){ float d = box(p - vec2(0.0, -0.02), vec2(0.93, 2.14), 0.42); float a = 0.80 * (1.0 - smoothstep(-0.42, 0.03, d)); // the only contact shadow under the hero: never wider than the car
    vec2 w = vec2(abs(p.x) - WX, min(abs(p.y - WF), abs(p.y - WR))); float t = box(w, vec2(0.12, 0.11), 0.05); a = max(a, 0.85 * (1.0 - smoothstep(-0.03, 0.06, t))); a = max(a, uWide * 0.6 * (1.0 - smoothstep(-0.3, 0.7, d))); gl_FragColor = vec4(0.0, 0.0, 0.0, a); }` });
