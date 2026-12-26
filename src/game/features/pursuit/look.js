// The interceptors: the traffic sedan in near-black paint (same geometry, shaders and draw path as traffic), plus one instanced kit (light bar, push bar, lettering)
// and two instanced sprites (light on the road, glow round the bar). Everything is pooled and compiled behind the loading screen; five draw calls in all, none while idle.
import * as THREE from 'three';
import { buildCarSet, instancedVehicle } from '../../../vehicles/traffic/index.js';
import { patch } from '../../../render/materials.js';
import { quads, wxMaterial } from '../../../render/weather/common.js';
import { MAX_UNITS } from './ai.js';
const N = MAX_UNITS, PAINT = new THREE.Color(0x141a26), METAL = 0.45, BAR = { y: 1.5, z: 0.36 }, TEXT = { u: 1.5, y0: 0.5, y1: 0.76 }; // lettering: width and height range on the doors, metres
const KIND = { DARK: 0, RED: 1, BLUE: 2, SIDE: 3 };

function lettering() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 176; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 176px "Helvetica Neue", Arial, sans-serif'; try { g.letterSpacing = '26px'; } catch { /* older browsers: normal spacing */ } g.fillText('POLICE', 525, 96, 1000);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
function kitGeometry(car) {
  const p = [], n = [], k = [], box = (w, h, d, x, y, z, kind) => { const b = new THREE.BoxGeometry(w, h, d).toNonIndexed(); for (let i = 0; i < b.attributes.position.count; i++) { p.push(b.attributes.position.getX(i) + x, b.attributes.position.getY(i) + y, b.attributes.position.getZ(i) + z); n.push(b.attributes.normal.getX(i), b.attributes.normal.getY(i), b.attributes.normal.getZ(i)); k.push(0, 0, kind); } };
  const { y, z } = BAR; box(1.18, 0.035, 0.25, 0, y - 0.02, z, KIND.DARK); box(0.2, 0.075, 0.2, 0, y + 0.03, z, KIND.DARK); for (const s of [-1, 1]) { box(0.45, 0.075, 0.21, s * 0.335, y + 0.035, z, s < 0 ? KIND.RED : KIND.BLUE); box(0.05, 0.06, 0.16, s * 0.42, y - 0.06, z, KIND.DARK); box(0.05, 0.44, 0.05, s * 0.27, 0.53, -2.44, KIND.DARK); box(0.05, 0.05, 0.16, s * 0.27, 0.42, -2.36, KIND.DARK); }
  box(0.86, 0.05, 0.05, 0, 0.7, -2.44, KIND.DARK); box(0.7, 0.05, 0.05, 0, 0.4, -2.44, KIND.DARK);
  // Lettering and side line: the door panels of the car itself, lifted 6 mm, so they follow the bodywork (the depth offset covers the simpler far body).
  const P = car.attributes.position, M = car.attributes.normal, T = car.attributes.aT, I = car.index, v = [0, 0, 0];
  for (let i = 0; i < I.count; i += 3) {
    for (let j = 0; j < 3; j++) v[j] = I.getX(i + j); if (v.some((q) => Math.round(T.getZ(q)) !== 0 || Math.abs(M.getX(q)) < 0.6 || Math.abs(P.getX(q)) < 0.6)) continue;
    const ys = v.map((q) => P.getY(q)), zs = v.map((q) => P.getZ(q)); if (Math.min(...ys) > TEXT.y1 + 0.1 || Math.max(...ys) < TEXT.y0 - 0.12 || Math.max(...zs) < -1.1 || Math.min(...zs) > 1.05) continue;
    for (const q of v) { const x = P.getX(q), nx = M.getX(q); p.push(x + nx * 0.006, P.getY(q) + M.getY(q) * 0.006, P.getZ(q)); n.push(nx, M.getY(q), M.getZ(q)); k.push((-Math.sign(x) * P.getZ(q)) / TEXT.u + 0.5, (P.getY(q) - TEXT.y0) / (TEXT.y1 - TEXT.y0), KIND.SIDE); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 3)); return g;
}
const kitMaterial = () => patch(new THREE.MeshStandardMaterial({ roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -60 }), {
  key: 'police', uniforms: { uText: { value: lettering() } }, vertDefs: 'attribute vec3 aK; attribute vec2 iF; varying vec3 vK; varying vec2 vF;', vert: 'vK = aK; vF = iF;', defs: 'varying vec3 vK; varying vec2 vF; uniform sampler2D uText; vec3 frBar;',
  color: /* glsl */ `int kd = int(vK.z + 0.5); frBar = vec3(0.0); diffuseColor.rgb = vec3(0.012);
if (kd == 1) { diffuseColor.rgb = vec3(0.16, 0.006, 0.006); frBar = vec3(1.0, 0.03, 0.02) * (0.02 + 7.0 * vF.x); } else if (kd == 2) { diffuseColor.rgb = vec3(0.006, 0.02, 0.16); frBar = vec3(0.03, 0.16, 1.0) * (0.03 + 9.0 * vF.y); }
else if (kd == 3) { bool tx = vK.x > 0.0 && vK.x < 1.0 && vK.y > 0.0 && vK.y < 1.0; float a = tx ? texture2D(uText, vK.xy).a : 0.0, ln = step(abs(vK.y + 0.24), 0.05); if (max(a, ln) < 0.5) discard; diffuseColor.rgb = mix(vec3(0.62, 0.64, 0.66), vec3(0.28, 0.32, 0.4), ln); }`,
  rough: 'roughnessFactor = kd == 0 ? 0.55 : kd == 3 ? 0.45 : 0.15; metalnessFactor = 0.0;', emissive: 'totalEmissiveRadiance = frBar + (kd == 3 ? diffuseColor.rgb * 0.05 * uLamp : vec3(0.0));',
});
// Light of the bar on the road: a soft pool that leans red to the left and blue to the right of the car.
const ROAD_V = /* glsl */ `attribute vec4 aP; attribute vec4 aF; varying vec2 vQ; varying vec3 vC; varying float vL;
void main(){ vec2 q = position.xy * 7.5; float s = sin(aP.w), c = cos(aP.w); vec3 p = vec3(aP.x + q.x * c - q.y * s, 0.0, aP.z + q.x * s + q.y * c); p.y = (abs(p.z) < 900.0 ? wxRoadY(p.z) : aP.y) + 0.05; float d = distance(p, cameraPosition);
  if (aF.x + aF.y < 0.01 || d > 260.0) { gl_Position = WX_CULL; return; } vQ = position.xy; vL = mix(0.45, 1.0, uWet); vC = vec3(aF.xy, 0.0) * mix(0.18, 1.0, uLamp) * smoothstep(260.0, 120.0, d) * frFogT(p); gl_Position = wxPull(p, 0.25); }`;
const ROAD_F = /* glsl */ `varying vec2 vQ; varying vec3 vC; varying float vL; void main(){ float r = dot(vQ, vQ), e = max(1.0 - r, 0.0); e *= e * e; float w = smoothstep(-0.55, 0.55, vQ.x); gl_FragColor = vec4((vec3(1.0, 0.035, 0.02) * vC.x * (1.0 - w * 0.8) + vec3(0.03, 0.13, 1.0) * vC.y * (0.2 + 0.8 * w)) * e * 0.042 * vL, 0.0); }`;
const HALO_V = /* glsl */ `attribute vec4 aP; attribute vec4 aF; varying vec2 vQ; varying vec3 vC;
void main(){ float d = distance(aP.xyz, cameraPosition), I = aF.x + aF.y; if (I < 0.01 || d > 900.0) { gl_Position = WX_CULL; return; } float R = max(0.8, 3.2 * uPx * d); vQ = position.xy; vec3 p = aP.xyz + (VR * vQ.x + VU * vQ.y) * R;
  vC = (vec3(1.0, 0.04, 0.02) * aF.x + vec3(0.04, 0.16, 1.0) * aF.y * 1.3) * (0.5 + 0.5 * uHaze) * mix(0.35, 1.0, uLamp) * smoothstep(1.0, 6.0, d) * frFogT(aP.xyz); gl_Position = wxPull(p, 0.7); }`;
const HALO_F = /* glsl */ `varying vec2 vQ; varying vec3 vC; void main(){ float r = length(vQ), e = max(1.0 - r * r, 0.0); gl_FragColor = vec4(vC * (e * e * e * 0.11 / (r + 0.09)), 0.0); }`;

export function createLook(ctx) {
  const sedan = buildCarSet()[0], near = instancedVehicle(sedan, { hi: true, max: N }), far = instancedVehicle(sedan, { hi: false, max: N }), kit = new THREE.InstancedMesh(kitGeometry(sedan.near), kitMaterial(), N), iF = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  iF.setUsage(THREE.DynamicDrawUsage); kit.geometry.setAttribute('iF', iF); kit.instanceMatrix.setUsage(THREE.DynamicDrawUsage); kit.frustumCulled = false; kit.userData.mirror = 'road'; near.mesh.castShadow = false; far.mesh.castShadow = true; far.mesh.userData.mirror = 'road'; ctx.noReflect.push(near.mesh);
  const group = new THREE.Group(); group.name = 'pursuit'; near.mesh.name = 'near'; far.mesh.name = 'far'; kit.name = 'kit'; group.add(near.mesh, far.mesh, kit); ctx.scene.add(group);
  const rP = new Float32Array(N * 4), rF = new Float32Array(N * 4), hP = new Float32Array(N * 8), hF = new Float32Array(N * 8);
  const road = quads(ctx, wxMaterial(ROAD_V, ROAD_F), { aP: [rP, 4, true], aF: [rF, 4, true] }, 0, { order: -4 }), halo = quads(ctx, wxMaterial(HALO_V, HALO_F), { aP: [hP, 4, true], aF: [hF, 4, true] }, 0, { reflect: true, order: 9 }); halo.userData.mirror = 'road';
  // Like traffic: the far mesh carries near cars too, but only for the shadow map and the mirror.
  let nFar = 0, nAll = 0; far.mesh.onBeforeRender = (r, s, cam) => { far.mesh.count = cam === ctx.camera ? nFar : nAll; }; far.mesh.onBeforeShadow = () => { far.mesh.count = nAll; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), fr = new THREE.Frustum(), PV = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 3), body = [0, 0, 0, 0], rgb = [PAINT.r, PAINT.g, PAINT.b, METAL], close = Array.from({ length: N }, () => ({ M: new THREE.Matrix4(), a: [0, 0, 0, 0] })), all = [group, road, halo];
  const show = (on) => { for (const o of all) o.visible = on; };
  // Each colour swells once every 0.8 s, red and blue in turn: 2.5 soft flashes a second. All cars share two opposite phases so that a group never adds up to a faster flicker.
  const pulse = (t) => { t -= Math.floor(t); return t < 0.46 ? Math.sin((t / 0.46) * Math.PI) ** 1.5 : 0; };
  function draw(units, time, dt) { // u.pose, when set, replaces the car's own state (replays)
    const cam = ctx.camera; cam.updateMatrixWorld(); fr.setFromProjectionMatrix(PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const nearD = 24 /  Math.max(0.35, Math.tan((cam.fov * Math.PI) / 360) / 0.45); let nNear = 0, nKit = 0, n = 0; nFar = 0;
    for (const u of units) {
      const s = u.pose || u.s; if (n >= N) break; if (s.y < -400) continue; const t = time / 0.8 + (u.id & 1) * 0.5, red = calm.matches ? 0.4 : pulse(t), blue = calm.matches ? 0.4 : pulse(t + 0.5), sh = Math.sin(s.h), ch = Math.cos(s.h);
      u.spin = ((u.spin || 0) + (s.speed / 0.33) * dt) % 6.28318; u.dive = (u.dive ?? 0.35) + ((s.brake && s.speed > 1 ? 0.95 : 0.35) - (u.dive ?? 0.35)) * (1 - Math.exp(-dt * 5));
      E.set(s.pitch, -s.h, s.roll); Q.setFromEuler(E); P.set(s.x, s.y, s.z); M.compose(P, Q, ONE); sph.center.set(s.x, s.y + 1, s.z); const D = P.distanceTo(cam.position), vis = u.pose ? true : fr.intersectsSphere(sph); /* the replay camera moves after this */ body[0] = u.spin; body[1] = s.steer; body[2] = (s.brake ? 1 : 0) + u.dive; body[3] = 0.32 + (u.id % 5) * 0.011;
      if (vis && D < nearD) { const c = close[nNear]; c.M.copy(M); for (let k = 0; k < 4; k++) c.a[k] = body[k]; near.put(nNear++, M, body, rgb); } else if (vis || D < 60) far.put(nFar++, M, body, rgb);
      if (D < 220 && (vis || D < 60)) { kit.instanceMatrix.array.set(M.elements, nKit * 16); iF.array[nKit * 2] = red; iF.array[nKit * 2 + 1] = blue; nKit++; }
      rP.set([s.x, s.y, s.z, s.h], n * 4); rF[n * 4] = red; rF[n * 4 + 1] = blue; const by = s.y + BAR.y + 0.04; for (const [k, side] of [[0, -0.33], [1, 0.33]]) { const j = (n * 2 + k) * 4; hP.set([s.x + ch * side - sh * BAR.z, by, s.z + sh * side + ch * BAR.z, 0], j); hF[j] = k ? 0 : red; hF[j + 1] = k ? blue : 0; } n++;
    }
    nAll = nFar; for (let i = 0; i < nNear; i++) far.put(nAll++, close[i].M, close[i].a, rgb);
    near.mesh.count = nNear; near.mesh.visible = nNear > 0; far.mesh.count = nAll; far.mesh.visible = nAll > 0; kit.count = nKit; kit.visible = nKit > 0; if (nNear) near.flush(nNear); if (nAll) far.flush(nAll);
    for (const b of [kit.instanceMatrix, iF]) { b.clearUpdateRanges(); b.addUpdateRange(0, nKit * b.itemSize); b.needsUpdate = true; } road.geometry.instanceCount = n; halo.geometry.instanceCount = n * 2; for (const m of [road, halo]) for (const k of ['aP', 'aF']) m.geometry.attributes[k].needsUpdate = true; show(n > 0);
  }
  // Until the game starts one car hides below the ground, so that the loading screen also compiles and draws these shaders.
  { M.makeTranslation(0, -80, 0); near.put(0, M, body, rgb); near.flush(1); near.mesh.count = 1; far.put(0, M, body, rgb); far.flush(1); nFar = nAll = far.mesh.count = 1; kit.setMatrixAt(0, M); kit.count = 1; rP.set([0, -80, 0, 0]); rF.set([1, 1]); hP.set([0, -80, 0, 0]); hF.set([1, 1]); road.geometry.instanceCount = halo.geometry.instanceCount = 1; }
  return { draw, hide: () => show(false) };
}
