import test from 'node:test'; import assert from 'node:assert/strict';
import { createCarState, stepCar, collideCars, STOCK } from '../shared/physics.js'; import { buildingsNear, buildings } from '../shared/layout.js';
const I = (o) => ({ throttle: 0, brake: 0, steer: 0, hand: 0, ...o }), V = (s) => Math.hypot(s.vx, s.vz), near = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v.toFixed(2)} not in ${a}..${b}`);
const car = (v, h = 0, x = 60, z = -1230) => { const s = createCarState({ x, z, h }); s.vx = Math.sin(h) * v; s.vz = -Math.cos(h) * v; s.speed = v; return s; };
const road = (s) => { s.x = 60; s.z = -1230; }; // an endless straight: back to the same spot after each step
const drive = (s, inp, secs, each = road, { hz = 120, wet = 0, tune = STOCK } = {}) => { for (let i = 1; i <= Math.round(secs * hz); i++) { stepCar(s, typeof inp === 'function' ? inp(i / hz, s) : inp, 1 / hz, wet, tune); if (each(s, i / hz) === false) return i / hz; } return secs; };
const slipAngle = (s) => (Math.atan2(s.slip, Math.abs(s.speed)) * 180) / Math.PI;
test('envelope: 0-100, top speed, braking distance and cornering limit stay where the AI expects them', () => {
  near(drive(car(0), I({ throttle: 1 }), 9, (s) => (road(s), s.speed < 27.78)), 2.6, 3, '0-100 km/h'); const s = car(60); drive(s, I({ throttle: 1 }), 30); near(s.speed, 68, 78, 'top speed');
  for (const [wet, lo, hi] of [[0, 20, 23.5], [1, 26, 31]]) { let d = 0; drive(car(27.78), I({ brake: 1 }), 6, (s) => { d += V(s) / 120; road(s); return s.speed > 0.3; }, { wet }); near(d, lo, hi, `braking distance, wet ${wet}`); }
  for (const [wet, lat] of [[0, 13], [1, 9.75]]) { const s = car(30); drive(s, (t, s) => I({ steer: 1, throttle: s.speed < 30 ? 1 : 0 }), 5, road, { wet }); near(s.yaw * V(s), lat - 0.6, lat + 0.6, `cornering, wet ${wet}`); assert.ok(s.drift < 0.05); }
});
test('steering: a short tap barely turns the car at speed, the wheel returns faster than it turns in', () => {
  const tap = (v) => { const s = car(v); drive(s, (t) => I({ steer: t < 0.12 ? 1 : 0, throttle: 0.6 }), 1.5); return (s.h * 180) / Math.PI; }; assert.ok(tap(15) > tap(30) && tap(30) > tap(70)); near(tap(70), 0.2, 1.5, 'tap at 70 m/s');
  const s = car(30), max = 13 / 30, up = drive(s, I({ steer: 1, throttle: 0.6 }), 2, (s) => (road(s), s.yaw < max * 0.85)); drive(s, I({ steer: 1, throttle: 0.6 }), 1); const down = drive(s, I({ throttle: 0.6 }), 2, (s) => (road(s), s.yaw > max * 0.15)); assert.ok(up < 0.45 && down < up + 0.05, `in ${up} s, out ${down} s`);
});
test('player steering (tune.turn): quick to answer, settles without weaving, still drifts and grips', () => {
  for (const turn of [1.35, 1.7, 2.2]) { const tune = { ...STOCK, turn };
    const s = car(27.8), t = drive(s, I({ steer: 1, throttle: 0.4 }), 1, (s) => (road(s), s.yaw < 0.35), { tune }); assert.ok(t < 0.25, `turn ${turn}: ${t} s to 20 deg/s at 100 km/h`);
    const c = car(60); let flips = 0, was = 0; drive(c, (t) => I({ steer: t < 0.3 ? 1 : 0, throttle: 0.6 }), 2, (s, t) => { road(s); const g = Math.abs(s.yaw) > 0.01 ? Math.sign(s.yaw) : was; if (t > 0.3 && g !== was) flips++; was = g; }, { tune }); assert.ok(flips <= 1 && Math.abs(c.yaw) < 0.02 && c.drift < 0.05, 'straightens out after a flick at 216 km/h');
    const d = car(25); drive(d, (t) => I({ steer: 1, hand: t < 0.5 ? 1 : 0, throttle: 1 }), 1.5, road, { tune }); near(slipAngle(d), 15, 45, 'drift angle'); }
});
test('drift: the handbrake starts one, throttle holds it, countersteer and lifting off end it', () => {
  for (const v of [15, 25, 40]) {
    const s = car(v), start = (t) => I({ steer: 1, hand: t < 0.5 ? 1 : 0, throttle: 1 }); let top = 0; drive(s, start, 1.5, (s) => { road(s); top = Math.max(top, slipAngle(s)); }); near(slipAngle(s), 18, 42, `held angle from ${v} m/s`); assert.ok(top < 50); assert.ok(V(s) > v * 0.8, 'keeps its speed');
    const a = { ...s }; drive(a, I({ steer: -1, throttle: 1 }), 0.8); assert.ok(slipAngle(a) < 9 && a.drift < 0.3, `countersteer: ${slipAngle(a)}`); const b = { ...s }; drive(b, I({}), 1); assert.ok(slipAngle(b) < 4, `lift off: ${slipAngle(b)}`);
  }
  const s = car(30); drive(s, I({ hand: 1 }), 0.6); assert.ok(slipAngle(s) < 1 && Math.abs(s.h) < 0.01, 'straight handbrake stays straight');
});
test('walls: shallow hits deflect and keep most of the speed, only a square hit stops the car', () => {
  const rail = (deg, v = 30) => { const s = car(v, (deg * Math.PI) / 180, 9, 0); drive(s, I({ throttle: 0.4 }), 1.2, () => {}); assert.ok(Math.abs(s.x) < 12.3); return s; };
  assert.ok(V(rail(5)) > 28); assert.ok(V(rail(15)) > 25); assert.ok(V(rail(30)) > 19); const s = rail(30); assert.ok(Math.abs(s.h) < 0.35, 'nose along the rail'); assert.ok(V(rail(90)) < 5);
  const g = car(30, 0, 11.9, 0); drive(g, I({ throttle: 1, steer: 1 }), 2, () => {}); assert.ok(V(g) > 26, `leaning on the rail: ${V(g)}`);
});
test('building corners do not hold the car', () => {
  const b = buildings.find((q) => q.x1 - q.x0 > 20 && q.z1 - q.z0 > 20 && !buildingsNear(q.x0 - 3, q.z0 + 5).some((o) => q.x0 - 3 > o.x0 && q.x0 - 3 < o.x1 && q.z0 + 5 > o.z0 && q.z0 + 5 < o.z1));
  for (let k = -2; k <= 1.0; k += 0.25) { const s = car(12, 0, b.x0 + k, b.z1 + 8); let far = b.z1 + 8; drive(s, (t) => I({ throttle: 1, steer: k < 0 ? -0.3 : 0 }), 2.5, () => { far = Math.min(far, s.z); }); if (k < -0.2) assert.ok(far < b.z1 - 5, `offset ${k}: got to ${(far - b.z1).toFixed(1)}`); assert.ok(Number.isFinite(s.x + s.h)); }
});
test('same path at 30, 60 and 120 fps', () => {
  const end = (hz) => { const s = car(20, 0, 0, 400); drive(s, (t) => I({ throttle: 1, steer: t < 0.5 ? 0.5 : t < 1.1 ? -0.5 : 0 }), 2.5, () => {}, { hz }); return s; }; const a = end(120);
  for (const hz of [30, 60]) { const b = end(hz); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 2.2, `${hz} fps ends ${Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)} m away`); }
});
test('car to car: pushed plausibly, turned a little, never launched, never held', () => {
  for (const [dx, v, ov] of [[0, 40, 0], [0.9, 40, 0], [-1.2, 30, 12], [1.5, 60, -20], [0, 0, 22]]) { // offset, own speed, other's speed along -z
    const s = car(v, 0, 0, 200), o = { x: dx, z: v > ov ? 180 : 215, h: ov < 0 ? Math.PI : 0, v: Math.abs(ov) }, top = Math.max(v, Math.abs(ov)) + 3; let yaw = 0, jump = 0, turn = 0;
    for (let i = 0; i < 180; i++) { stepCar(s, I({}), 1 / 60); const x = s.x, z = s.z; collideCars(s, [o]); jump = Math.max(jump, Math.hypot(s.x - x, s.z - z)); yaw = Math.max(yaw, Math.abs(s.yaw)); turn = Math.max(turn, Math.abs(s.h)); assert.ok(V(s) <= top, `launched to ${V(s)}`); o.x += Math.sin(o.h) * o.v / 60; o.z -= Math.cos(o.h) * o.v / 60; }
    assert.ok(jump < 0.7 && yaw < 2.5, `shifted ${jump}, yaw ${yaw}`); if (Math.abs(dx) > 0.5) assert.ok(turn > 0.05, 'an off-centre hit turns the car');
  }
  const s = car(0, 0, 0, 200), o = { x: 0, z: 195.4, h: 0, v: 0 }; for (let i = 0; i < 120; i++) { stepCar(s, I({ brake: 1 }), 1 / 60); collideCars(s, [o]); } assert.ok(s.z > 203, 'can reverse away');
});
// ---- street furniture (shared/obstacles.js) ----
import { obstacles, obstaclesNear, sweepObstacles } from '../shared/obstacles.js'; import { blockAt, collideWorld, CIRCUIT, spawnPoint, DOWNTOWN, HEADLAND } from '../shared/layout.js';
// an item with a free 14 m run-up from +z: no building, nothing else on the way
const lone = (kind) => { obstaclesNear(0, 0); return obstacles.find((o) => o.kind === kind && [2, 4, 6, 8, 10, 12, 14, 16].every((d) => !collideWorld(o.x, o.z + d, 1.2) && obstaclesNear(o.x, o.z + d, 2.2).every((q) => q.item === o.item))); };
const ram = (o, v, off, hz = 60, inp = I({})) => { const s = car(v, 0, o.x + off, o.z + 14), felled = []; let gap = 9, through = false; for (let i = 0; i < 1.2 * hz; i++) { const { x, z } = s; stepCar(s, inp, 1 / hz); sweepObstacles(s, x, z, (q) => felled.push(q)); for (const k of [1.4, 0, -1.4]) gap = Math.min(gap, Math.hypot(s.x + Math.sin(s.h) * k - o.x, s.z - Math.cos(s.h) * k - o.z) - o.r - 0.98); const a = Math.sign(o.z - z), b = Math.sign(o.z - s.z); if (a !== b && Math.abs(s.x - o.x) < 0.7) through = true; } for (const q of felled) q.down = false; return { s, gap, through }; };
test('furniture stands beside the road, never on it', () => {
  obstaclesNear(0, 0); assert.ok(obstacles.length > 10000);
  for (const o of obstacles) for (const g of [DOWNTOWN, HEADLAND]) { const inside = o.z >= Math.min(...g.zs) && o.z <= Math.max(...g.zs) && o.x >= g.xs[0] && o.x <= g.xs.at(-1); if (inside) assert.ok(blockAt(o.x, o.z), `${o.kind} on the road at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`); }
  for (const p of [...CIRCUIT, spawnPoint(0), spawnPoint(1), spawnPoint(2)]) assert.equal(obstaclesNear(p.x, p.z, 3).length, 0);
});
test('lamp posts and grown trees stop the car at any speed and frame rate, and turn it aside when hit off-centre', () => {
  for (const kind of ['lampCity', 'tree0', 'bollard']) { const o = lone(kind); assert.ok(o, kind); for (const v of [10, 40, 78]) for (const hz of [30, 60, 120]) { const r = ram(o, v, 0.02, hz); assert.ok(!r.through && r.gap > -0.06, `${kind}: ${r.gap.toFixed(2)} m deep at ${v} m/s, ${hz} fps`); assert.ok(V(r.s) < Math.max(4, v * 0.75)); } }
  const o = lone('lampCity'), r = ram(o, 30, 0.8); assert.ok(V(r.s) > 10 && r.s.x > o.x + 0.8, `glancing: ${V(r.s).toFixed(1)} m/s`);
});
test('light things fall over and cost little speed, heavy ones hold a slow car', () => {
  for (const kind of ['bin', 'sign', 'aframe', 'bags']) { const o = lone(kind); assert.ok(o, kind); const s = car(25, 0, o.x, o.z + 5), got = []; for (let i = 0; i < 9; i++) { const { x, z } = s; stepCar(s, I({}), 1 / 60); sweepObstacles(s, x, z, (q, v) => got.push([q, v])); } for (const [q] of got) q.down = false; assert.ok(got.some(([q]) => q === o), `${kind} fell`); assert.ok(V(s) > 20, `${kind}: ${V(s)}`); }
  const h = obstacles.find((q) => q.kind === 'hydrant'), s = car(2, 0, h.x, h.z + 4), got = []; for (let i = 0; i < 120; i++) { const { x, z } = s; stepCar(s, I({ throttle: s.speed < 2 ? 0.3 : 0 }), 1 / 60); sweepObstacles(s, x, z, (q) => got.push(q)); } for (const q of got) q.down = false; assert.ok(!got.includes(h) && s.z > h.z, 'a hydrant holds at walking pace');
});
test('sweeping costs next to nothing', () => { const s = car(30, 0, 245, -1172); const t = performance.now(); for (let i = 0; i < 20000; i++) { const z = s.z; s.z = z < -1850 ? -950 : z - 0.5; sweepObstacles(s, s.x, z); } assert.ok((performance.now() - t) / 20000 < 0.05, 'under 0.05 ms per frame'); });
