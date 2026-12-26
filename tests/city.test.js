import test from 'node:test'; import assert from 'node:assert/strict'; import { start, step, crash } from '../src/game/features/city/flow.js'; import { threat } from '../src/game/features/streets/react.js'; import { GREEN, signal, signalNodes, createTraffic, CAR_TYPES } from '../shared/traffic.js';
test('mood: clean driving wins the city over in half a minute, a crash loses it and it comes back', () => {
  const s = start(); for (let t = 0; t < 40; t += 0.1) step(s, 0.1, { v: 20 }); assert.ok(s.mood > 0.95); crash(s, 1); assert.ok(s.mood > 0.95); crash(s, 3); assert.ok(s.mood > 0.4 && s.mood < 0.9); crash(s, 15); assert.ok(s.mood < -0.8);
  for (let t = 0; t < 14; t += 0.1) step(s, 0.1, { v: 20 }); assert.ok(s.mood >= 0); const p = start(); for (let t = 0; t < 40; t += 0.1) step(p, 0.1, { v: 0 }); assert.equal(p.mood, 0);
});
test('a held crossing: never green both ways, amber before every red', () => {
  const n = signalNodes[5]; for (const ns of [true, false]) for (let from = 0; from < 26; from += 1.3) { GREEN.set(n.k, { ns, from, until: from + 12 }); let was = null; for (let t = from - 4; t < from + 30; t += 0.05) { const a = signal(n, 0, t), b = signal(n, 1, t); assert.ok(a === 'r' || b === 'r', `${a}${b} at ${t - from} from ${from}`); if (was) { assert.ok(!(was[0] === 'g' && a === 'r') && !(was[1] === 'g' && b === 'r'), `no amber at ${t - from} from ${from}`); } was = [a, b]; if (t > from + 3.1 && t < from + 9.4) assert.equal(ns ? a : b, 'g'); } } GREEN.clear();
});
test('traffic: the default is unchanged, solo gets more buses', () => { const n = (o) => createTraffic(o).cars.filter((c) => c.type === 5).length; assert.ok(n({ buses: 0.08 }) > n({})); assert.deepEqual(createTraffic({}).pack(), createTraffic({ buses: 0 }).pack()); });
test('a driver sees a car coming and swerves the way that opens the gap', () => {
  const B = { L: 2.2, W: 0.95 }, T = CAR_TYPES[0], c = { x: 0, z: -40, h: 0, v: 5 }; assert.equal(threat({ x: 0.5, z: 0, vx: 0, vz: -30 }, c, T, B).side, -1); assert.equal(threat({ x: -0.5, z: 0, vx: 0, vz: -30 }, c, T, B).side, 1); assert.equal(threat({ x: 4, z: 0, vx: 0, vz: -30 }, c, T, B), null); assert.equal(threat({ x: 0, z: -80, vx: 0, vz: -30 }, c, T, B), null);
  const o = { x: 0, z: -40, h: Math.PI, v: 12 }; assert.equal(threat({ x: 0.5, z: 0, vx: 0, vz: -20 }, o, T, B).side, 1); // oncoming: its right is our left
});
