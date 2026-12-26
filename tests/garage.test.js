import test from 'node:test'; import assert from 'node:assert/strict';
import { createSkills, RULES } from '../src/game/features/garage/skill.js'; import { createBoost } from '../src/game/features/garage/boost.js'; import { measure } from '../src/game/features/garage/stats.js';
import * as E from '../src/game/features/garage/economy.js'; import { createCarState, stepCar } from '../shared/physics.js';
const DT = 1 / 60, rig = () => { const log = [], k = createSkills({ score: (kind, points, combo) => log.push([kind, points, combo]), bank: (n, c) => log.push(['bank', n, c]), lost: (n) => log.push(['lost', n]) }); return { log, k }; };
const car = (v, o = {}) => ({ x: 0, z: 0, h: 0, vx: 0, vz: -v, ...o });
// drive straight (towards -z) past other cars for t seconds
const drive = (k, c, cars, t) => { for (let i = 0; i < t / DT; i++) { c.x += c.vx * DT; c.z += c.vz * DT; for (const o of cars) { o.x += Math.sin(o.h) * o.v * DT; o.z -= Math.cos(o.h) * o.v * DT; } k.step(DT, c, cars); } };

test('near miss: close and fast counts once, a full lane apart, slow or level traffic does not', () => {
  const kinds = (v, x, ov = 10, h = 0) => { const { log, k } = rig(); drive(k, car(v), [{ id: 3, x, z: -40, h, v: ov }], 4); return log.filter((e) => e[0] === 'nearmiss').length; };
  assert.equal(kinds(35, 2.4), 1); assert.equal(kinds(35, 3.4), 0); assert.equal(kinds(12, 2.4, 0), 0); assert.equal(kinds(30, 2.4, 25), 0); assert.equal(kinds(30, -2.4, 15, Math.PI), 1);
});
test('touching a car is not a near miss', () => { const { log, k } = rig(), c = car(35), o = [{ id: 1, x: 2.2, z: -20, h: 0, v: 5 }]; drive(k, c, o, 0.55); k.hit(1); drive(k, c, o, 0.6); assert.equal(log.length, 0); });
test('drift needs angle, speed and time; combo grows, banks after a calm moment', () => {
  const { log, k } = rig(), slide = car(20, { vx: 8 }); for (let i = 0; i < 90; i++) k.step(DT, slide, []); assert.ok(k.state.drifting && k.state.live > 50);
  for (let i = 0; i < 40; i++) k.step(DT, car(20), []); assert.equal(log[0][0], 'drift'); assert.equal(log[0][2], 1);
  for (let i = 0; i < 90; i++) k.step(DT, slide, []); for (let i = 0; i < 40; i++) k.step(DT, car(20), []); assert.equal(log[1][2], 2);
  const pot = k.state.pot; for (let i = 0; i < (RULES.calm + 0.1) / DT; i++) k.step(DT, car(20), []); assert.deepEqual(log[2], ['bank', Math.round(pot * 2), 2]); assert.equal(k.state.pot, 0); assert.equal(k.state.combo, 1);
  const n = log.length; for (let i = 0; i < 12; i++) k.step(DT, slide, []); for (let i = 0; i < 200; i++) k.step(DT, car(20), []); assert.equal(log.length, n, 'a twitch is not a drift');
});
test('a hard hit loses the chain, a brush does not', () => {
  const { log, k } = rig(); drive(k, car(35), [{ id: 3, x: 2.4, z: -20, h: 0, v: 5 }], 1.5); const pot = k.state.pot; assert.ok(pot > 0); k.hit(1.5); assert.equal(k.state.pot, pot); assert.ok(k.hit(9)); assert.equal(k.state.pot, 0); assert.equal(log.at(-1)[0], 'lost'); drive(k, car(35), [], 5); assert.equal(log.at(-1)[0], 'lost');
});
test('sustained speed scores without raising the combo; endless doughnuts fade out', () => {
  const { log, k } = rig(); drive(k, car(60), [], 12); assert.ok(log.length >= 2 && log.every((e) => e[0] === 'speed' && e[2] === 1)); const paused = k.state.time; k.step(0, car(60), []); assert.equal(k.state.time, paused);
  const a = rig(), s = car(12, { vx: 8 }); for (let i = 0; i < 6 / DT; i++) a.k.step(DT, s, []); const six = a.k.state.live; for (let i = 0; i < 54 / DT; i++) a.k.step(DT, s, []); assert.ok(a.k.state.live < six * 2.1);
});
test('the real car can drift with the handbrake', () => { const { log, k } = rig(), s = createCarState({ x: 0, z: -1130, h: 0 }); s.vz = -26; for (let i = 0; i < 150; i++) { stepCar(s, { throttle: 1, brake: 0, steer: i < 100 ? 1 : 0, hand: i < 100 ? 1 : 0 }, DT); s.x = 0; s.z = -1130; k.step(DT, s, []); } for (let i = 0; i < 60; i++) k.step(DT, car(15), []); assert.equal(log[0]?.[0], 'drift'); });
test('boost: fills by skill, empties while held, needs a new press when empty, bigger tank lasts longer', () => {
  const stock = E.setup({}), big = E.setup({ tank: 3 }), time = (u) => { const b = createBoost(); b.sec = u.tank; let t = 0, a = 0; do { a = Math.max(a, b.step(DT, { held: 1, throttle: 1, v: 30, near: 0 }, { ...u })); t += DT; } while (b.on); assert.ok(a > 5 && a <= 7); for (let i = 0; i < 300; i++) { b.step(DT, { held: 1, throttle: 1, v: 30, near: 1 }, u); assert.ok(!b.on); } b.step(DT, { held: 0, throttle: 1, v: 30, near: 0 }, u); b.step(DT, { held: 1, throttle: 1, v: 30, near: 0 }, u); assert.ok(b.on); return t; };
  const a = time(stock), b = time(big); assert.ok(Math.abs(a - stock.tank) < 0.1 && b > a + 1.5);
  const f = createBoost(); for (let i = 0; i < 60; i++) f.step(DT, { held: 0, throttle: 1, v: 20, drifting: true, near: 0 }, stock); assert.ok(f.sec > 0.5 && f.sec < 0.6);
});
test('boost adds a little top speed and never runs away', () => { // the real physics on a rolling road
  for (const lv of [0, 3]) { const u = E.setup({ engine: lv, tank: lv }), b = createBoost(), s = createCarState({ x: 0, z: -1130, h: 0 }), plain = measure({ engine: lv, tyres: 0, brakes: 0, tank: lv }).top; s.vz = -50; for (let i = 0; i < 3600; i++) { b.sec = u.tank; const v = Math.hypot(s.vx, s.vz), boost = b.step(DT, { held: 1, throttle: 1, v, near: 0 }, u); for (let j = 0; j < 2; j++) stepCar(s, { throttle: 1, brake: 0, steer: 0, hand: 0 }, DT / 2, 0, { power: u.power, top: u.top * (1 + 0.04 * b.push), grip: 1, brake: 1, boost }); s.x = 0; s.z = -1130; } assert.ok(s.speed > plain * 1.02 && s.speed < plain * 1.12, `${plain} -> ${s.speed}`); }
});
test('every upgrade level really improves what it promises', () => {
  const at = (o) => measure({ engine: 0, tyres: 0, brakes: 0, tank: 0, ...o });
  for (let l = 1; l <= 3; l++) { const a = (k) => [at({ [k]: l - 1 }), at({ [k]: l })]; let [p, q] = a('engine'); assert.ok(q.sprint < p.sprint && q.top > p.top + 0.8); [p, q] = a('tyres'); assert.ok(q.corner > p.corner * 1.02); [p, q] = a('brakes'); assert.ok(q.stop < p.stop * 0.97); [p, q] = a('tank'); assert.ok(q.boost > p.boost); }
});
test('economy: buying, fitting, refunding and broken saves', () => {
  const p = E.loadProfile({ credits: 2300.7, paint: 'copper', levels: { engine: 99, tyres: -4, brakes: 'x' } }); assert.equal(p.credits, 2300); assert.equal(p.paint, 'graphite'); assert.deepEqual(p.levels, { engine: 3, tyres: 0, brakes: 0, tank: 0 });
  assert.ok(!E.buyUpgrade(p, 'engine')); assert.ok(E.buyUpgrade(p, 'tyres')); assert.equal(p.credits, 1500); assert.ok(!E.buyUpgrade(p, 'tyres')); assert.ok(!E.buyLook(p, 'paint', 'copper')); assert.ok(E.buyLook(p, 'paint', 'midnight')); assert.equal(p.credits, 900); assert.ok(E.buyLook(p, 'paint', 'silver') && E.buyLook(p, 'paint', 'midnight') && E.buyLook(p, 'finish', 'gloss')); assert.equal(p.credits, 900);
  assert.deepEqual(E.loadProfile(JSON.parse(JSON.stringify(p))), p); const back = E.stripUpgrades(p); assert.equal(back, 14400 + 800); assert.equal(p.credits, 900 + back); assert.equal(E.refund(p), 0);
  for (const bad of [null, 'x', [], { paints: 'graphite', levels: null }]) assert.equal(E.loadProfile(bad).paint, 'graphite');
  assert.deepEqual((({ power, top, grip, brake }) => ({ power, top, grip, brake }))(E.setup({})), { power: 1, top: 1, grip: 1, brake: 1 });
});
