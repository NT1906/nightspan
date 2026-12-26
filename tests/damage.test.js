import test from 'node:test'; import assert from 'node:assert/strict';
import { fresh, hit, scrape, effect, zoneAt, MAX, word } from '../src/game/features/damage/model.js'; import { createCarState, stepCar, collideCars, STOCK } from '../shared/physics.js';
const seeded = () => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }, O = (o) => ({ rand: seeded(), ...o });
test('contacts land in the zone that was hit', () => { assert.equal(zoneAt(0, -2.2), 0); assert.equal(zoneAt(0.3, 2.2), 1); assert.equal(zoneAt(-0.95, 0.2), 2); assert.equal(zoneAt(0.95, -0.4), 3); assert.equal(zoneAt(0.7, -2.1), 0); });
test('a touch scratches, a knock dents, a big crash breaks things', () => {
  const a = fresh(); hit(a, { x: 0.3, z: -2.2, v: 2 }, O()); assert.equal(a.dents.length, 0); assert.ok(a.scrape[0] > 0); assert.equal(effect(a).power, 1);
  const b = fresh(); hit(b, { x: 0.3, z: -2.2, v: 8 }, O()); assert.equal(b.dents.length, 1); assert.deepEqual(b.lamps, [0, 0, 0, 0]); assert.equal(effect(b).power, 1);
  const c = fresh(); const r = hit(c, { x: 0.7, z: -2.2, v: 26 }, O()); assert.ok(c.level > 0.5 && word(c.level)); assert.equal(c.lamps[1], 1); assert.ok(c.loose[1] > 0 && c.crack[0] > 0.3); assert.ok(r.broke.includes('lamp') && r.broke.includes('bumper')); assert.equal(c.lamps[2] + c.lamps[3], 0);
});
test('damage has a floor: a wreck still drives, and every value stays in range', () => {
  const s = fresh(), rand = seeded(); for (let i = 0; i < 300; i++) { hit(s, { x: rand() * 2 - 1, z: rand() * 4.4 - 2.2, v: rand() * 60 }, { rand }); scrape(s, 1, 0, 0.1, 40); }
  const e = effect(s); assert.ok(e.power >= 0.85 && e.top >= 0.89 && e.grip >= 0.94 && Math.abs(e.pull) <= 0.13); assert.ok(s.dents.length <= MAX && s.level <= 1);
  for (const d of s.dents) { assert.ok(Math.hypot(d.dx, d.dy, d.dz) < 0.6, 'dent depth'); assert.ok(Object.values(d).every(Number.isFinite)); } for (const l of [s.zone, s.scrape, s.crack, s.lamps, s.loose, s.mirrors]) for (const v of l) assert.ok(v >= 0 && v <= 1);
});
test('a dent goes into the car, whichever side is hit; a tougher car takes less', () => {
  for (const [x, z] of [[0.95, 0], [-0.95, 0.5], [0, -2.2], [0.5, 2.2]]) { const s = fresh(); hit(s, { x, z, v: 20 }, O()); const d = s.dents[0]; assert.ok(d.x * d.dx + d.z * d.dz < 0, `${x},${z}`); }
  const a = fresh(), b = fresh(); hit(a, { x: 0, z: -2.2, v: 18 }, O()); hit(b, { x: 0, z: -2.2, v: 18 }, O({ tough: 2.2 })); assert.ok(b.level < a.level * 0.65); assert.ok(b.dents[0].deep < a.dents[0].deep);
});
test('physics reports where the car was hit and pulls a bent car aside; an undamaged one is untouched', () => {
  const s = createCarState({ x: 60, z: -1230, h: 0 }); s.vz = -20; collideCars(s, [{ x: 60.6, z: -1233.5, h: 0, v: 0 }]); assert.ok(s.hv > 10 && s.hz < -1, `front hit: ${s.hv} at ${s.hz}`);
  const run = (tune) => { const c = createCarState({ x: 60, z: -1230, h: 0 }); c.vz = -25; for (let i = 0; i < 120; i++) stepCar(c, { throttle: 0.4, brake: 0, steer: 0, hand: 0 }, 1 / 120, 0, tune); return c.h; };
  assert.equal(run(STOCK), 0); const h = run({ ...STOCK, pull: 0.1 }); assert.ok(h > 0.02 && h < 0.3, `pull ${h}`); assert.equal(run({ ...STOCK, pull: -0.1 }), -h);
});
