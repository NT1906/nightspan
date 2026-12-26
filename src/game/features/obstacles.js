// Street furniture you can hit: solid things stop or deflect the player's car, light ones are knocked over, tumble, and are back in place once you are far away.
// Purely local (your own car, your own screen), so it is the same in solo play and in online rooms. Rules and positions: shared/obstacles.js.
import * as THREE from 'three'; import { sweepObstacles, obstaclesNear, KINDS } from '../../../shared/obstacles.js'; import { groundY, collideWorld } from '../../../shared/layout.js';
const MAX = 28, UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), W = new THREE.Vector3(), OFF = new THREE.Vector3(), Y = new THREE.Vector3();
export default function create(game) {
  const { ctx, scene } = game, F = ctx.propField, meshes = new Map(), down = []; if (!F) return {};
  const bodies = Array.from({ length: MAX }, () => ({ on: false, o: null, mesh: null, p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), lie: 0.2, age: 0, still: true }));
  for (const [n, k] of Object.entries(KINDS)) { // one small instanced mesh per kind that can fall: same geometry and material as the standing ones, only its own instance data
    const src = k.m && F.types.get(n)?.meshes[0]; if (!src) continue; const g = new THREE.BufferGeometry(); for (const [a, b] of Object.entries(src.geometry.attributes)) if (a !== 'iA') g.setAttribute(a, b); g.setIndex(src.geometry.index);
    const m = new THREE.InstancedMesh(g, src.material, MAX), a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute('iA', a); m.iA = a; m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true; m.name = 'prop:fallen'; ctx.noReflect.push(m); scene.add(m); meshes.set(n, m);
  }
  let next = 0, dirty = false, moving = 0, car = null, x = 0, z = 0, check = 0;
  const drop = (b) => { b.on = false; b.o = null; dirty = true; };
  function smash(o, speed, nx, nz) {
    const it = o.item, c = game.car, b = bodies[next]; next = (next + 1) % MAX; if (b.on) drop(b); // the oldest one makes room
    const h = it.at, i = h.i * 4, m = meshes.get(o.kind); if (m) {
      b.on = true; b.o = o; b.mesh = m; M.fromArray(h.c.m, h.i * 16).decompose(b.p, b.q, b.s); b.p.addScaledVector(Y.set(0, 1, 0).applyQuaternion(b.q), o.hc); b.iA = h.c.a.slice(i, i + 4); b.age = 0; b.still = false; moving++;
      const light = 1 / (1 + o.m / 60), go = 0.45 + 0.5 * light, r = Math.random; b.v.set(c.vx * go - nx * speed * 0.12 * light, Math.min(5.5, 0.8 + speed * 0.13 * light), c.vz * go - nz * speed * 0.12 * light); b.v.x += (r() - 0.5) * speed * 0.12; b.v.z += (r() - 0.5) * speed * 0.12;
      W.set(b.v.z, (r() - 0.5) * 6, -b.v.x).multiplyScalar(0.35 + 0.35 * light); b.w.copy(W).clampLength(0, 11); b.lie = Math.max(0.08, Math.min(0.45, KINDS[o.kind].hz || KINDS[o.kind].r || 0.2)); }
    F.hide(h); if (o.decals) for (const d of o.decals) F.hide(d.at); down.push(o); game.emit('smash', { x: o.x, z: o.z, kind: o.kind, speed });
  }
  function step(b, dt, c) {
    b.age += dt; if (b.still) { // lying around: driving into it kicks it on
      const dx = b.p.x - c.x, dz = b.p.z - c.z; if (Math.abs(c.speed) > 3 && b.age > 0.6 && dx * dx + dz * dz < 4) { b.v.set(c.vx * 0.7 + dx, 1.2, c.vz * 0.7 + dz); b.w.set(b.v.z, 1, -b.v.x).multiplyScalar(0.5).clampLength(0, 8); b.still = false; b.age = 0.01; moving++; } else return; }
    b.v.y -= 9.81 * dt; b.p.addScaledVector(b.v, dt); const wl = b.w.length(); if (wl > 1e-3) b.q.premultiply(Q.setFromAxisAngle(W.copy(b.w).divideScalar(wl), wl * dt)).normalize();
    const hit = collideWorld(b.p.x, b.p.z, 0.3); if (hit) { b.p.x = hit.x; b.p.z = hit.z; const vn = b.v.x * hit.nx + b.v.z * hit.nz; if (vn < 0) { b.v.x -= 1.4 * vn * hit.nx; b.v.z -= 1.4 * vn * hit.nz; } }
    Y.copy(UP).applyQuaternion(b.q); const up = Math.abs(Y.y), rest = groundY(b.p.x, b.p.z) + up * b.o.hc + (1 - up) * b.lie; // height of the middle while it touches the ground
    if (b.p.y < rest) { b.p.y = rest; const fast = b.v.y < -1.6; b.v.y = fast ? -0.32 * b.v.y : 0; const f = Math.exp(-dt * (fast ? 14 : 2.6)); b.v.x *= f; b.v.z *= f; b.w.multiplyScalar(Math.exp(-dt * 3.5));
      if (up > 0.06) { W.set(Y.x, 0, Y.z); if (W.lengthSq() < 1e-4) W.set(1, 0, 0); W.normalize(); b.w.add(OFF.crossVectors(Y, W).multiplyScalar(26 * dt)); } // it topples until it lies on its side
      if (b.v.x * b.v.x + b.v.z * b.v.z < 0.05 && up < 0.12 && b.w.lengthSq() < 0.6 || b.age > 9) { b.still = true; moving--; } }
    dirty = true;
  }
  function draw() { // rebuilt only while something moves
    dirty = false; for (const m of meshes.values()) m.count = 0; for (const b of bodies) if (b.on) { const m = b.mesh, i = m.count++; OFF.set(0, -b.o.hc, 0).applyQuaternion(b.q); m.setMatrixAt(i, M.compose(P.copy(b.p).add(OFF), b.q, b.s)); m.iA.array.set(b.iA, i * 4); }
    for (const m of meshes.values()) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.iA.needsUpdate = true; } }
  }
  function restore(all) { const c = game.car; for (let i = down.length - 1; i >= 0; i--) { const o = down[i]; if (!all && Math.hypot(o.x - c.x, o.z - c.z) < 170) continue; o.down = false; F.hide(o.item.at, false); if (o.decals) for (const d of o.decals) F.hide(d.at, false); down[i] = down.at(-1); down.pop(); } }
  game.obstaclesNear = obstaclesNear;
  return { order: -10, update(dt, f) {
    const c = game.car; if (c !== car) { car = c; x = c.x; z = c.z; } // replaced by a reset
    if (f.sdt <= 0) return; const v0 = Math.hypot(c.vx, c.vz), n0 = down.length, vn = sweepObstacles(c, x, z, smash); x = c.x; z = c.z;
    if (vn > 0 || down.length !== n0) { game.hero?.sync(c, 0); if (vn > 2) game.emit('hit', { speed: v0, lost: Math.max(0, v0 - Math.hypot(c.vx, c.vz)), x: c.x, z: c.z }); }
    if (down.length) { if (moving || Math.abs(c.speed) > 3) for (const b of bodies) if (b.on) step(b, f.sdt, c); if ((check += dt) > 0.7) { check = 0; restore(); for (const b of bodies) if (b.on && b.age > 1 && Math.hypot(b.p.x - c.x, b.p.z - c.z) > 170) { if (!b.still) moving--; drop(b); } } }
    if (dirty) draw();
  } };
}
