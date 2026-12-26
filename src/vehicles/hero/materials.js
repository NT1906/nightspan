// Everything on the car that is not paint: one uber material for trim, cabin and lamps, one for wheels/brakes, glass, and the ground contact shadow.
import * as THREE from 'three'; import { patch } from '../../render/materials.js'; import { G } from '../../render/globals.js'; import { ENV_GLSL, DROPS_GLSL, DIRT_GLSL, withEnv } from './env.js';
const VD = 'attribute vec4 aM; attribute vec3 aCol; attribute vec2 aUv; varying vec4 vM; varying vec3 vCol, vLoc, vLocN; varying vec2 vTuv;', V = 'vM = aM; vCol = aCol; vTuv = aUv; vLoc = position; vLocN = normal;', FD = 'varying vec4 vM; varying vec3 vCol, vLoc, vLocN; varying vec2 vTuv; float frOcc = 1.0;';
export function makeUber(model, uniforms, paint) {
  const m = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), {
    key: 'caruber', canyon: false, uniforms: { ...uniforms, uAO: { value: model.tx.ao }, uPlate: { value: model.tx.plate }, uPaint: { value: paint } }, vertDefs: VD, vert: V,
    defs: `${FD} uniform sampler2D uAO, uPlate; uniform vec3 uPaint; ${ENV_GLSL} ${DIRT_GLSL}`,
    color: /* glsl */ `
  float kd_ = floor(vM.z + 0.5); diffuseColor.rgb = vCol; vec4 pl_ = texture2D(uPlate, vTuv); float ao_ = texture2D(uAO, vTuv).r;
  if (kd_ == 7.0) diffuseColor.rgb = pl_.rgb * 0.75; else if (kd_ == 8.0) diffuseColor.rgb = min(uPaint * (1.0 + 0.1 / max(dot(uPaint, vec3(0.33)), 0.02)), vec3(0.9));
  frOcc = mix(1.0, 0.3 + 0.7 * ao_, vM.w); if (kd_ == 4.0 || kd_ == 5.0) { frOcc *= 0.6; diffuseColor.rgb *= 2.0; } if (kd_ != 8.0) frOcc *= mix(0.5, 1.0, smoothstep(0.06, 0.5, vLoc.y));
  frOcc *= 1.0 - 0.8 * smoothstep(0.3, 1.1, length(fwidth(vLocN))); // thin edges smaller than a pixel do not spark
  if (kd_ == 0.0 && vLoc.y < 0.85 && vLoc.z > -2.05 && vLoc.z < 1.95) { float g_ = frDirt(vLoc, vLocN); if (vM.y < 0.5) { diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.045, 0.043, 0.04)); frOcc = max(frOcc, 0.55); } /* arch liners and undertray: grey plastic with road film */ diffuseColor.rgb = mix(diffuseColor.rgb, FR_DIRT * mix(1.0, 0.4, uCarD.y), min(g_ + 0.12, 0.8) * 0.7); }
  diffuseColor.rgb *= frOcc;`,
    rough: 'roughnessFactor = vM.x; metalnessFactor = vM.y;',
    emissive: /* glsl */ `
  if (kd_ >= 1.0 && kd_ <= 3.0) { vec3 vw_ = frToW(normalize(vViewPosition)); float nv_ = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), fx_ = fwidth(vLoc.x) * 28.0, ax_ = abs(vLoc.x), px_ = clamp((vw_.x * cos(uCarP.w) + vw_.z * sin(uCarP.w)) / max(nv_, 0.3), -1.6, 1.6) * sign(vLoc.x);
    ax_ -= px_ * 0.012; float rib_ = 1.0 - 0.35 * clamp(1.2 - fx_ * 2.5, 0.0, 1.0) * smoothstep(0.30, 0.5, abs(fract((ax_ + px_ * 0.012) * 84.0) - 0.5)); // the light sits 12 mm behind a finely ribbed lens and shifts against it
    if (kd_ == 1.0) { float seg_ = abs(fract(ax_ * 28.0) - 0.5), cell_ = mix(1.0 - smoothstep(0.30, 0.46, seg_), 0.62, clamp(fx_ * 1.4, 0.0, 1.0)); totalEmissiveRadiance = vec3(0.86, 0.94, 1.0) * uLights.y * mix(0.42, 1.0, uLamp) * (0.10 + 1.08 * cell_ * cell_) * (0.35 + 0.65 * nv_) * rib_; }
    else if (kd_ == 2.0) { float seg_ = abs(fract(ax_ * 34.0) - 0.5), cell_ = mix(1.0 - smoothstep(0.26, 0.44, seg_), 0.6, clamp(fx_ * 1.4, 0.0, 1.0)), hot_ = cell_ * uLights.x; totalEmissiveRadiance = vec3(1.0, 0.022, 0.012) * uLights.x * (0.14 + 0.98 * cell_ * cell_) * (0.4 + 0.6 * nv_) * rib_ + vec3(0.0, 0.05, 0.03) * max(hot_ - 4.0, 0.0); }
    else totalEmissiveRadiance = vec3(0.10, 0.028, 0.002); }
  else if (kd_ == 6.0) totalEmissiveRadiance = vec3(1.0, 0.022, 0.012) * uLights.x * 0.55 * (0.45 + 0.55 * smoothstep(0.0, 0.32, abs(vLoc.x)));
  else if (kd_ == 5.0) totalEmissiveRadiance = vec3(0.02, 0.012, 0.006); else if (kd_ == 7.0) totalEmissiveRadiance = pl_.rgb * vec3(1.0, 0.95, 0.85) * 0.10 * uLamp * (1.3 - vTuv.y);`,
  });
  return withEnv(m, uniforms, 'frOcc', 'uber', false, [0, 0.45, 0, 0]);
}
export function makeWheel(model, uniforms) {
  const m = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), {
    key: 'carwheel', canyon: false, uniforms: { ...uniforms, uTread: { value: model.tx.tread } }, vertDefs: `${VD} varying vec3 vAx, vRad, vCar;`,
    vert: `${V} vec3 ax_ = vec3(1.0, 0.0, 0.0), rd_ = vec3(0.0, position.yz), cp_ = position;\n#ifdef USE_INSTANCING\nax_ = mat3(instanceMatrix) * ax_; rd_ = mat3(instanceMatrix) * rd_; cp_ = (instanceMatrix * vec4(position, 1.0)).xyz;\n#endif\nvAx = (modelViewMatrix * vec4(ax_, 0.0)).xyz; vRad = (modelViewMatrix * vec4(rd_, 0.0)).xyz; vCar = cp_;`,
    defs: `${FD} varying vec3 vAx, vRad, vCar; uniform sampler2D uTread; ${ENV_GLSL} ${DIRT_GLSL}`,
    color: /* glsl */ `
  float kd_ = floor(vM.z + 0.5), rr_ = length(vLoc.yz), an_ = atan(vLoc.y, vLoc.z), px_ = max(length(dFdx(vLoc)), length(dFdy(vLoc))); diffuseColor.rgb = vCol; float hole_ = 0.0;
  if (kd_ == 14.0) { float ring_ = (rr_ - 0.10) / 0.022, rw_ = floor(ring_); vec2 hc_ = vec2(fract(an_ * 5.7296 + rw_ * 0.37) - 0.5, fract(ring_) - 0.5) * vec2(rr_ / 5.7296, 0.022); hole_ = (1.0 - smoothstep(0.0028 - px_, 0.0028 + px_, length(hc_))) * clamp(1.5 - px_ / 0.004, 0.0, 1.0) * step(0.115, rr_); diffuseColor.rgb *= (0.8 + 0.2 * sin(rr_ * 2600.0) * clamp(1.0 - px_ * 900.0, 0.0, 1.0)) * (1.0 - 0.93 * hole_); }
  bool rub_ = kd_ == 10.0 || kd_ == 11.0; if (rub_) diffuseColor.rgb *= kd_ == 10.0 ? 0.34 : 0.5; else if (kd_ == 12.0 || kd_ == 13.0) diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.25))) * vec3(1.02, 1.0, 0.97); // satin metal, not blue
  float du_ = uCarD.x * (0.15 + 1.0 * texture2D(uDirtMap, vLoc.zy * 1.7 + 0.3).r) * mix(1.0, 0.35, uCarD.y) * (rub_ ? 0.4 + 0.4 * smoothstep(0.29, 0.34, rr_) : 0.2); // dust in the rubber, brake dust on the metal
  float in_ = smoothstep(0.95, 0.70, abs(vCar.x)) * (kd_ >= 14.0 ? 0.45 : 1.0), top_ = smoothstep(0.22, 0.70, vCar.y); // inboard and up under the arch = darker
  frOcc = (1.0 - mix(0.25, 0.92, in_) * top_) * (1.0 - 0.6 * in_) * smoothstep(-0.05, 0.10, vCar.y); if (kd_ == 12.0 || kd_ == 13.0) frOcc *= mix(0.45, 1.0, smoothstep(-0.02, 0.08, -vLoc.x)); frOcc = 0.12 + 0.88 * frOcc; diffuseColor.rgb = mix(diffuseColor.rgb, FR_DIRT * (rub_ ? 1.0 : 0.45), min(du_, 0.8) * 0.5) * mix(0.3, 1.0, frOcc);`,
    rough: 'roughnessFactor = vM.x; metalnessFactor = vM.y * (1.0 - 0.6 * du_); if (rub_) roughnessFactor = mix(kd_ == 10.0 ? 0.5 : 0.8, 0.4, uCarD.y * 0.8); else if (kd_ < 14.0) roughnessFactor = max(roughnessFactor, 0.33) + 0.25 * du_;',
    normal: /* glsl */ `
  if (kd_ == 11.0) { vec3 tn_ = texture2D(uTread, vTuv).xyz * 2.0 - 1.0, A_ = normalize(vAx), C_ = normalize(cross(normal, A_)); normal = normalize(normal * max(tn_.z, 0.2) + A_ * tn_.x * 0.9 + C_ * tn_.y * 0.9); diffuseColor.rgb *= 0.35 + 0.65 * smoothstep(0.55, 1.0, tn_.z); }
  if (kd_ == 10.0) { vec3 Rd_ = normalize(vRad), T_ = normalize(cross(vAx, Rd_)); float f1_ = clamp(1.4 - px_ / 0.0016, 0.0, 1.0), f2_ = clamp(1.4 - px_ / 0.0035, 0.0, 1.0); // relief as slopes along the radius (x) and round the wheel (y)
    vec2 s_ = vec2(0.22 * sin(rr_ * 1500.0) * smoothstep(0.324, 0.327, rr_) * smoothstep(0.342, 0.339, rr_) + 0.9 * sin((rr_ - 0.283) * 700.0) * smoothstep(0.0046, 0.0, abs(rr_ - 0.283)), 0.0) * f1_; // fine rings under the shoulder, rim guard bead
    float bd_ = smoothstep(0.292, 0.294, rr_) * smoothstep(0.319, 0.317, rr_), sec_ = abs(fract(an_ * 0.477465) - 0.5); s_.x += 0.55 * (smoothstep(0.003, 0.0, abs(rr_ - 0.2915)) - smoothstep(0.003, 0.0, abs(rr_ - 0.3195))) * f2_; // a raised band with three hatched fields
    s_.y += 0.55 * sin(an_ * 210.0) * bd_ * smoothstep(0.24, 0.22, sec_) * f1_ + 0.5 * sin(an_ * 72.0) * smoothstep(0.343, 0.349, rr_) * f2_; normal = normalize(normal - Rd_ * s_.x - T_ * s_.y); diffuseColor.rgb *= 1.0 + 0.9 * clamp(s_.x + s_.y, -0.7, 0.9); }
  if (kd_ == 14.0) { vec3 T_ = normalize(cross(vAx, vRad)), H_ = normalize(normalize(vViewPosition) + (viewMatrix * vec4(normalize(uSunDir * (1.0 - uLamp) + vec3(0.0, 0.8, 0.0)), 0.0)).xyz); float th_ = dot(T_, H_); diffuseColor.rgb *= 0.38 + 1.6 * pow(1.0 - th_ * th_, 14.0); } // turned metal: the sheen runs along the radius`,
  });
  return withEnv(m, uniforms, 'frOcc', 'wheel', false, [0.2, 0.75, 0, 0]);
}
export function makeGlass(uniforms) { // dark tint; alpha rises with Fresnel so reflections stay crisp while the cabin stays faintly visible
  const m = patch(new THREE.MeshPhysicalMaterial({ color: 0x020303, roughness: 0.02, metalness: 0, transparent: true, depthWrite: false, ior: 1.52 }), {
    key: 'carglass', canyon: false, lamps: false, heads: false, /* lamps and traffic already come from frEnv */ uniforms, vertDefs: 'attribute vec4 aM; varying vec3 vLoc, vLocN; varying float vSide;', vert: 'vLoc = position; vLocN = normal; vSide = aM.z;', defs: `varying vec3 vLoc, vLocN; varying float vSide; ${ENV_GLSL} ${DROPS_GLSL}`,
    normal: /* glsl */ `float fw_ = max(length(dFdx(vLoc)), length(dFdy(vLoc))); vec4 dr_ = frDrops(vLoc + 3.1, normalize(vLocN), fw_); if (dr_.w > 0.0) { float ch_ = cos(uCarP.w), sh_ = sin(uCarP.w); normal = normalize(normal + (viewMatrix * vec4(dr_.x * ch_ - dr_.z * sh_, dr_.y, dr_.x * sh_ + dr_.z * ch_, 0.0)).xyz * 0.6); }`,
    post: /* glsl */ `{ float fv_ = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0), al_ = clamp(mix(0.42, 0.58, vSide) + 0.55 * fv_, 0.0, 1.0); gl_FragColor = vec4(gl_FragColor.rgb / al_, al_); }`,
  });
  return withEnv(m, uniforms, '1.0', 'glass', true, [0, 0.4, 0.5, 0]);
}
// Analytic ambient occlusion on the road: body slab + four tyre patches, in car space.
export const makeBlob = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uLamp: G.uLamp, uWet: G.uWet, uWide: { value: 0 } }, // uWide 1: soft surround for tiers without ambient occlusion
  vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `varying vec2 p; uniform float uLamp, uWet, uWide;
  float box(vec2 q, vec2 b, float r){ vec2 d = abs(q) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
  void main(){ float d = box(p - vec2(0.0, -0.02), vec2(0.93, 2.14), 0.42); float a = 0.80 * (1.0 - smoothstep(-0.42, 0.03, d)); // the only contact shadow under the hero: never wider than the car
    vec2 w = vec2(abs(p.x) - WX, min(abs(p.y - WF), abs(p.y - WR))); float t = box(w, vec2(0.12, 0.11), 0.05); a = max(a, 0.85 * (1.0 - smoothstep(-0.03, 0.06, t))); a = max(a, uWide * 0.6 * (1.0 - smoothstep(-0.3, 0.7, d))); gl_FragColor = vec4(0.0, 0.0, 0.0, a); }` });
