// What a crash leaves on the road: torn scraps of bodywork that tumble and stay where they land, and steam from a broken radiator. One draw call, only while something lies there.
import * as THREE from 'three'; import { patch } from '../../../render/materials.js'; import { groundY, collideWorld } from '../../../../shared/layout.js'; import { quads, wxMaterial } from '../../../render/weather/common.js';
const N = 36, PUFFS = 48, UP = new THREE.Vector3(0, 1, 0), R = Math.random, S = (a) => (R() - 0.5) * 2 * a;
function scrap() { // a bent, torn piece of sheet about 30 cm long
  const g = new THREE.PlaneGeometry(0.34, 0.2, 5, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), e = Math.sin(i * 7.3) * 0.016; p.setXYZ(i, x + e, 0.05 * Math.sin(x * 11) + 0.03 * Math.cos(y * 17 + x * 6), y + Math.cos(i * 4.1) * 0.018); } g.computeVertexNormals(); return g;
}
const PV = /* glsl */ `attribute vec4 aB, aD; varying vec2 vQ; varying vec4 vC; void main(){ float t = (uT - aD.x) / aD.y; if (t < 0.0 || t > 1.0) { gl_Position = WX_CULL; return; } vec3 p = aB.xyz + vec3(sin(aD.w * 40.0 + t * 3.0) * 0.18 * t, 1.5 * t - 0.4 * t * t, cos(aD.w * 23.0 + t * 2.0) * 0.18 * t), v = p - cameraPosition; float d = length(v); v /= d; vec3 s = normalize(cross(v, vec3(0.0, 1.0, 0.0))), u = cross(s, v); float r = 0.12 + 0.75 * t; vQ = position.xy; vC = vec4(wxLight(p, v) * 0.9, aD.z * smoothstep(0.0, 0.12, t) * (1.0 - t) * smoothstep(0.6, 2.5, d)); gl_Position = projectionMatrix * viewMatrix * vec4(p + (s * position.x + u * position.y) * r, 1.0); }`;
const PF = 'varying vec2 vQ; varying vec4 vC; void main(){ float r = dot(vQ, vQ); gl_FragColor = vec4(vC.rgb, 1.0) * vC.a * max(0.0, 1.0 - r) * max(0.0, 1.0 - r); }';
export function createDebris(game) {
  const { ctx } = game, mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.45, side: THREE.DoubleSide }), { key: 'scrap' }), mesh = new THREE.InstancedMesh(scrap(), mat, N), col = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), one = new THREE.Vector3();
  mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'scrap'; mesh.setColorAt(0, col.set(0xffffff)); ctx.noReflect.push(mesh); ctx.scene.add(mesh);
  const bits = Array.from({ length: N }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1), still: true })); let next = 0, live = 0, puff = 0, due = 0;
  const aB = new Float32Array(PUFFS * 4), aD = new Float32Array(PUFFS * 4).fill(-1e3), steam = quads(ctx, wxMaterial(PV, PF, {}), { aB: [aB, 4], aD: [aD, 4] }, PUFFS, { order: 12 }); steam.visible = false; steam.name = 'steam'; let last = -1e3;
  function shed(o, r, c) {
    const n = Math.round(r.power * 9) + r.broke.length * 2; if (!n) return; const ch = Math.cos(c.h), sh = Math.sin(c.h), x = c.x + o.x * ch - o.z * sh, z = c.z + o.x * sh + o.z * ch, paint = game.settings.paint ?? 0x272729;
    for (let i = 0; i < n; i++) { const b = bits[next], k = next; next = (next + 1) % N; b.on = true; b.still = false; b.p.set(x + S(0.3), groundY(x, z) + 0.35 + 0.3 * R(), z + S(0.3)); const f = 0.3 + 0.5 * R(); b.v.set(c.vx * f + S(2.4), 1 + 3 * R() * (0.4 + r.power), c.vz * f + S(2.4)); b.w.set(S(12), S(8), S(12)); b.q.set(S(1), S(1), S(1), 1).normalize(); const a = 0.25 + 0.75 * R() * R() * (0.5 + r.power); b.s.set(a * (0.7 + R()), a, a * (0.7 + 0.6 * R())); mesh.setColorAt(k, R() < 0.6 ? col.set(paint) : col.setRGB(0.02, 0.02, 0.022)); }
    mesh.instanceColor.needsUpdate = true; live = 1;
  }
  function update(dt) {
    steam.visible = ctx.time - last < 3; if (!live || dt <= 0) return; live = 0; const c = game.car; let n = 0;
    for (let i = 0; i < N; i++) { const b = bits[i]; if (!b.on) { M.makeScale(0, 0, 0); mesh.setMatrixAt(i, M); continue; } n = i + 1;
      if (Math.hypot(b.p.x - c.x, b.p.z - c.z) > 220) { b.on = false; live = 1; continue; }
      if (!b.still) { live = 1; b.v.y -= 9.81 * dt; b.p.addScaledVector(b.v, dt); const l = b.w.length(); if (l > 1e-3) b.q.premultiply(Q.setFromAxisAngle(A.copy(b.w).divideScalar(l), l * dt)); const w = collideWorld(b.p.x, b.p.z, 0.1); if (w) { b.p.x = w.x; b.p.z = w.z; b.v.x *= -0.3; b.v.z *= -0.3; }
        const y = groundY(b.p.x, b.p.z) + 0.03; if (b.p.y < y) { b.p.y = y; const f = Math.exp(-dt * 9); b.v.y = b.v.y < -1 ? -0.3 * b.v.y : 0; b.v.x *= f; b.v.z *= f; b.w.multiplyScalar(Math.exp(-dt * 7)); A.copy(UP).applyQuaternion(b.q); if (A.y < 0) A.negate(); b.q.premultiply(Q.setFromUnitVectors(A, UP).slerp(new THREE.Quaternion(), Math.exp(-dt * 8))).normalize(); if (b.v.lengthSq() < 0.02 && A.y > 0.995) b.still = true; } }
      mesh.setMatrixAt(i, M.compose(b.p, b.q, one.copy(b.s))); }
    if (!live) for (const b of bits) if (b.on) { live = 2; break; } // still there: keep checking the distance, cheaply
    mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true;
  }
  return { shed, update, clear() { for (const b of bits) b.on = false; live = 1; last = -1e3; },
    steam(dt, c, k, z) { due += dt * (5 + 12 * k); while (due > 1) { due--; const i = puff; puff = (puff + 1) % PUFFS; const x = S(0.35), l = -(z.L - 0.75), y = 0.72, ch = Math.cos(c.h), sh = Math.sin(c.h); aB.set([c.x + x * ch - l * sh, c.y + y, c.z + x * sh + l * ch, 0], i * 4); aD.set([ctx.time, 1.1 + 0.9 * R(), 0.1 + 0.2 * k, R()], i * 4); last = ctx.time; const g = steam.geometry.attributes; g.aB.needsUpdate = g.aD.needsUpdate = true; } } };
}
