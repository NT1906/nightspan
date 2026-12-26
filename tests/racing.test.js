import test from 'node:test'; import assert from 'node:assert/strict';
import { collideWorld, blockAt } from '../shared/layout.js'; import { createTraffic } from '../shared/traffic.js';
import { CIRCUITS, gridSlots, onRoad, crossed } from '../src/game/features/racing/circuits.js'; import { buildLine } from '../src/game/features/racing/line.js'; import { createDriver, SKILL } from '../src/game/features/racing/driver.js'; import { createTracker, ranking, fmt, prize } from '../src/game/features/racing/rules.js';
import { createRecorder, openGhost, RATE } from '../src/game/features/racing/ghost.js';
const lines = new Map(CIRCUITS.map((c) => [c.id, buildLine(c)]));
test('courses: legs, gates, grid and racing line stay on the carriageway', () => {
  assert.ok(CIRCUITS.length >= 3);
  for (const c of CIRCUITS) {
    for (const l of c.legs) { assert.ok(l.dx === 0 || l.dz === 0); for (let t = 0; t <= l.len; t += 2) assert.ok(onRoad(l.a[0] + l.dx * t, l.a[1] + l.dz * t, 1), `${c.id} leg`); }
    for (const g of [...c.gates, ...gridSlots(c, 6)]) { assert.equal(blockAt(g.x, g.z), null, `${c.id} gate on a block`); assert.equal(collideWorld(g.x, g.z, 1), null); }
    const L = lines.get(c.id); for (let i = 0; i < L.n; i++) assert.ok(onRoad(L.x[i], L.z[i], 1.2), `${c.id} line at ${L.x[i]},${L.z[i]}`);
    for (let i = 1; i < L.gate.length; i++) assert.ok(L.gate[i] > L.gate[i - 1]);
  }
});
test('gates count in order, in the right direction, and hints notice mistakes', () => {
  const c = CIRCUITS[0], L = lines.get(c.id), T = createTracker(c, L, 1, gridSlots(c, 1)[0]), g = c.gates, step = (q, k, back) => { const fx = Math.sin(q.h) * (back ? -1 : 1), fz = -Math.cos(q.h) * (back ? -1 : 1); return { x: q.x + fx * k, z: q.z + fz * k, vx: fx * 20, vz: fz * 20 }; };
  T.jump(step(g[2], -5)); T.update(step(g[2], 5), 1, 0.1); assert.equal(T.n, 0); T.jump(step(g[0], -5, 1)); T.update(step(g[0], 5, 1), 1, 0.1); assert.equal(T.n, 0); // wrong gate, wrong way
  const ev = []; for (let n = 0; n <= g.length; n++) { const q = g[n % g.length]; T.jump(step(q, -5)); ev.push(T.update(step(q, 5), n + 1, 0.1)); } assert.equal(T.done, true); assert.equal(ev.at(-1), 'finish'); assert.ok(Math.abs(T.time - (g.length + 0.95)) < 1e-6); // the time is taken on the line
  const U = createTracker(c, L, 1, gridSlots(c, 1)[0]); for (let i = 0; i < 20; i++) U.update(step(g[0], -20 - i, 1), i / 10, 0.1); assert.equal(U.hint, 'wrong');
  const V = createTracker(c, L, 1, gridSlots(c, 1)[0]); V.jump(step(g[0], 40)); for (let i = 0; i < 10; i++) V.update(step(g[0], 60 + i), i / 10, 0.1); assert.equal(V.hint, 'missed');
  assert.ok(!crossed(g[0], g[0].x + 30, g[0].z - 5, g[0].x + 30, g[0].z + 5)); assert.ok(crossed(g[0], g[0].x + 6, g[0].z - 5, g[0].x + 6, g[0].z + 5)); assert.equal(fmt(61.239), '1:01.23'); assert.ok(prize(c, 2, 'hard', 1) > prize(c, 2, 'easy', 1)); assert.deepEqual(ranking([{ done: false, progress: 9 }, { done: true, time: 5 }, { done: true, time: 4 }]).map((r) => r.time), [4, 5, undefined]);
});
// A whole race with the live loop's rules; returns times and how long anybody left the road.
function run(c, level, count, wet = 0, dt = 1 / 40) {
  const L = lines.get(c.id), sim = createTraffic({ count: Math.max(1, count), seed: 3 }), slots = gridSlots(c, 4), D = slots.map((p, i) => createDriver(L, p, { skill: SKILL[level], seed: 0.2 + i * 0.2 })), T = slots.map((p) => createTracker(c, L, 1, p)); let t = -1, off = 0;
  while (t < 300 && T.some((q) => !q.done)) { t += dt; sim.step(dt, t + 1, D.map((d) => d.s)); const cars = [...D.map((d) => d.s), ...sim.cars]; D.forEach((d, i) => { const s = d.update(dt, cars, { wet, held: t < 0, cruise: T[i].done ? 17 : 99 }); T[i].update(s, t, dt); assert.ok(Number.isFinite(s.x + s.z + s.h)); if (!T[i].done && !onRoad(s.x, s.z, -0.5)) off += dt; }); }
  return { times: T.map((q) => q.time), off, rescues: D.reduce((a, d) => a + d.rescues, 0) };
}
test('rivals finish every course in a sensible time, also through traffic and rain, and harder ones are faster', () => {
  for (const c of CIRCUITS) {
    const fair = (r, what) => { for (const t of r.times) assert.ok(t > c.len / 62 && t < c.len / 19, `${c.id} ${what}: ${r.times.map((x) => x.toFixed(1))}`); assert.ok(r.off < 8, `${c.id} ${what}: ${r.off.toFixed(1)} s off the road`); assert.ok(r.rescues <= 3, `${c.id} ${what}: ${r.rescues} rescues`); }, sum = (r) => r.times.reduce((a, b) => a + b);
    const easy = run(c, 'easy', 0), hard = run(c, 'hard', 0); fair(easy, 'easy'); fair(hard, 'hard'); fair(run(c, 'medium', 110), 'traffic'); fair(run(c, 'medium', 40, 1), 'rain'); assert.ok(sum(hard) < sum(easy) * 0.94, `${c.id}: hard ${sum(hard)} easy ${sum(easy)}`);
  }
});
test('ghost: a lap survives saving and loading, stays small and is smooth', () => {
  const r = createRecorder(), at = (t) => ({ x: -240 + 400 * Math.sin(t / 9), z: -1500 + 300 * Math.cos(t / 7), h: 3 + t / 5 }); for (let t = 0; t < 90; t += 1 / 47) r.update(at(t), t);
  const text = r.pack(), g = openGhost(JSON.parse(JSON.stringify(text))), o = {}; assert.ok(text.length < 10000, `${text.length} bytes`); assert.ok(Math.abs(g.len - 90) < 2 / RATE);
  for (let t = 1; t < 88; t += 0.37) { assert.equal(g.at(t, o), true); const q = at(t); assert.ok(Math.hypot(o.x - q.x, o.z - q.z) < 0.25, `${t}`); assert.ok(Math.abs(Math.sin((o.h - q.h) / 2)) < 0.01); }
  assert.equal(g.at(200, o), false); assert.equal(openGhost('?!'), null); assert.equal(openGhost(''), null);
});
