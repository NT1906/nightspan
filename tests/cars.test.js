import test from 'node:test'; import assert from 'node:assert/strict';
import { CARS, carOf, share } from '../shared/cars.js'; import { createCarState, stepCar, collideCars } from '../shared/physics.js'; import { createTraffic } from '../shared/traffic.js';
const run = (c, inp, secs, v0 = 0) => { const s = createCarState({ x: 60, z: -1230, h: 0 }); Object.assign(s, { reach: c.body.reach, rad: c.body.rad }); s.vz = -v0; s.speed = v0; let d = 0, hit50 = 0; for (let i = 1; i <= secs * 120; i++) { stepCar(s, { throttle: 0, brake: 0, steer: 0, hand: 0, ...inp }, 1 / 120, 0, { boost: 0, ...c.tune, turn: 1.7 * c.tune.turn }); if (!hit50 && s.speed > 13.9) hit50 = i / 120; s.x = 60; s.z = -1230; } return { s, hit50 }; };
test('each car has its own character', () => {
  const [a, b, c] = CARS, t = (x) => run(x, { throttle: 1 }, 25), A = t(a), B = t(b), C = t(c);
  assert.ok(B.hit50 < A.hit50 && A.hit50 < C.hit50, `0-50 ${B.hit50} ${A.hit50} ${C.hit50}`); assert.ok(B.s.speed < C.s.speed && C.s.speed < A.s.speed, `top ${B.s.speed} ${C.s.speed} ${A.s.speed}`); assert.ok(B.s.speed > 36);
  const y = (x) => Math.abs(run(x, { steer: 1 }, 0.25, 15).s.yaw); assert.ok(y(b) > y(a) * 1.15 && y(a) > y(c) * 1.15, `yaw ${y(b)} ${y(a)} ${y(c)}`); assert.equal(carOf('nonsense'), CARS[0]);
});
test('the coupe is exactly the stock car', () => { const s = createCarState({ x: 60, z: -1230, h: 0 }), q = createCarState({ x: 60, z: -1230, h: 0 }), i = { throttle: 1, brake: 0, steer: 0.6, hand: 0 }; for (let k = 0; k < 200; k++) { stepCar(s, i, 1 / 120); stepCar(q, i, 1 / 120, 0, { boost: 0, ...CARS[0].tune }); } assert.equal(s.x, q.x); assert.equal(s.roll, q.roll); });
test('the van pushes traffic aside and keeps its speed; a light car does not', () => {
  const crash = (c) => { const s = Object.assign(createCarState({ x: 60, z: -1230, h: 0 }), { reach: c.body.reach, rad: c.body.rad }); s.vz = -20; let got = 0; const o = { x: 60.4, z: -1230 - c.body.L - 2, h: 0, v: 0, type: 0 }; collideCars(s, [o], () => 2.35, { share: () => share(c.body.mass, 1.6), push: (_, vx, vz) => { got += Math.hypot(vx, vz); } }); return [Math.hypot(s.vx, s.vz), got]; };
  const [v, p] = crash(carOf('bulwark')), [l] = crash(carOf('pip')); assert.ok(v > 11, `van keeps ${v}`); assert.ok(p > 5); assert.ok(l < 5, `light car ${l}`); assert.ok(share(4.6, 12) > 0.9);
});
test('a shoved or swerving traffic car returns to its lane, and nothing else changes', () => {
  const a = createTraffic({ count: 30 }), b = createTraffic({ count: 30 }), go = (s, n, t0 = 0) => { for (let i = 0; i < n; i++) s.step(1 / 30, t0 + i / 30, []); }; go(a, 60); go(b, 60); assert.deepEqual(a.pack(), b.pack());
  const c = a.cars[3], x = c.x, z = c.z; a.shove(c, 6, 2); go(a, 20, 2); assert.ok(Math.hypot(c.off.x, c.off.z) > 1); assert.ok(c.v < 8); for (let i = 0; i < 1800 && c.off; i++) a.step(1 / 30, 3 + i / 30, []); assert.equal(c.off, null); assert.ok(Number.isFinite(c.x + c.z + c.h));
  const d = a.cars[5]; a.dodge(d, 1.5, 1); go(a, 45, 70); go(a, 300, 72); assert.ok(!d.off);
});
