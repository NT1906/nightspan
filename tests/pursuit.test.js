import test from 'node:test'; import assert from 'node:assert/strict';
import { createPursuit, payout, MAX_UNITS } from '../src/game/features/pursuit/ai.js'; import { nodes, roadAt, sight, clear, solids, field } from '../src/game/features/pursuit/roads.js';
import { createTraffic, CAR_TYPES } from '../shared/traffic.js'; import { createCarState, stepCar, collideCars, LIMITS } from '../shared/physics.js'; import { buildings, buildingsNear, BRIDGE, blocks } from '../shared/layout.js';
const STILL = () => ({ throttle: 0, brake: 0, steer: 0, hand: 1 }), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Drives to a list of points in turn, braking for corners.
const tour = (pts, pace) => { let k = 0; return (p) => { while (k < pts.length - 1 && Math.hypot(pts[k][0] - p.x, pts[k][1] - p.z) < 14) k++; const [x, z] = pts[k], d = Math.hypot(x - p.x, z - p.z), v = Math.abs(p.speed), a = wrap(Math.atan2(x - p.x, -(z - p.z)) - p.h), L = Math.max(5, Math.min(d, 8 + v * 0.5)), lock = Math.min(0.6 / (1 + (v / 17) ** 1.5), Math.atan((1.12 * LIMITS.lat * 2.8) / Math.max(16, v * v))), vt = Math.min(pace, k < pts.length - 1 ? Math.sqrt(260 + 22 * Math.max(0, d - 14)) : 99); return { throttle: v < vt ? 1 : 0, brake: v > vt + 1 ? 1 : 0, hand: 0, steer: Math.max(-1, Math.min(1, Math.atan((5.6 * Math.sin(a)) / L) / lock)) }; }; };
function play({ at, driver, secs, points = 0, difficulty, seed = 1, cars = 110, tune, each, onEvent }) {
  const sim = createPursuit({ difficulty, seed }), tr = createTraffic({ count: cars }), p = createCarState(at), dt = 1 / 60, log = []; sim.points = points; let inside = 0, min = 1e9;
  for (let t = 0; t < secs && !sim.result; t += dt) {
    tr.step(dt, t, [p, ...sim.units.map((u) => u.s)]); const i = driver(p, t); stepCar(p, i, dt / 2, 0, tune); stepCar(p, i, dt / 2, 0, tune); collideCars(p, tr.cars, (o) => CAR_TYPES[o.type].len / 2); collideCars(p, sim.units.map((u) => u.s));
    for (const e of sim.step(dt, p, tr.cars)) { log.push(e.type); onEvent?.(e, sim, p); }
    for (const u of sim.units) { const { x, z } = u.s; assert.ok(Number.isFinite(x + z + u.s.h)); min = Math.min(min, u.d); if (buildingsNear(x, z).some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) || (Math.abs(z) < 900 && Math.abs(x) > BRIDGE.halfWidth)) inside++; }
    each?.(sim, p, t);
  }
  return { sim, p, log, inside, min };
}
const AVE = { x: -4.8, z: -1015, h: Math.PI }, CITY = { x: 243, z: -1280, h: 0 }, HEAD = { x: 60, z: 1033, h: Math.PI / 2 }, LOOP = []; for (let i = 0; i < 6; i++) LOOP.push([240, -1330], [120, -1330], [120, -1130], [240, -1130]);

test('street graph is connected and the block rectangles match the buildings', () => {
  assert.ok(field(roadAt(0, -1000)).every((d) => d < 5000)); assert.equal(solids.length, blocks.filter((b) => !b.park).length);
  for (const b of buildings) assert.ok(solids.some((r) => b.x0 >= r.x0 && b.x1 <= r.x1 && b.z0 >= r.z0 && b.z1 <= r.z1)); for (const n of nodes) assert.ok(clear(n.x, n.z, nodes[n.out[0].to].x, nodes[n.out[0].to].z, 3.4));
});
test('sight: along a street, not through a block, not over the bridge hump; the shortcut over water is not drivable', () => {
  assert.ok(sight(240, -1330, 240, -1130)); assert.ok(!sight(240, -1330, 180, -1180)); assert.ok(!sight(0, -890, 0, 890)); assert.ok(!clear(200, -905, 5, -700)); assert.ok(clear(0, -950, 5, -700));
});
test('a stationary player is busted anywhere, on every difficulty', () => { for (const at of [AVE, CITY, HEAD, { x: 5, z: 100, h: 0 }]) for (const difficulty of ['easy', 'hard']) { const r = play({ at, driver: STILL, secs: 45, difficulty }); assert.equal(r.sim.result, 'busted', JSON.stringify(at)); assert.equal(r.inside, 0); } });
test('units reach a moving target and never end up inside a building or off the deck', () => { for (const [at, pts] of [[CITY, LOOP], [AVE, [[-5, -900], [-5, 900], [-5, 960]]]]) for (const points of [0, 215]) { const r = play({ at, driver: tour(pts, 24), secs: 60, points }); assert.ok(r.min < 9, `closest ${r.min}`); assert.equal(r.inside, 0); assert.ok(r.sim.units.length <= MAX_UNITS); } });
test('a fast player can get away', () => { let won = 0; for (const seed of [1, 2, 3, 4]) won += play({ at: AVE, driver: tour([[-5, -900], [-5, 940], [-120, 1030], [-240, 1130], [-120, 1230], [0, 1130], [0, 940], [5, -900], [5, -1130], [120, -1230]], 75), secs: 110, seed, cars: 0, tune: { power: 1.3, top: 1, grip: 1.1, brake: 1.1, boost: 0 } }).sim.result === 'evaded'; assert.ok(won >= 2, `${won} of 4`); });
test('heat rises with time and crashes', () => { const s = createPursuit(), p = createCarState({ x: 5, z: 0, h: 0 }); p.vx = 0; p.vz = -30; for (let i = 0; i < 300; i++) s.step(0.02, p, []); const a = s.points; s.crash(10); s.crash(10); assert.ok(s.points > a + 4 && s.points < a + 10, 'one crash counts once'); s.points = 220; s.step(0.02, p, []); assert.equal(s.level, 5); });
test('roadblocks leave a gap a car fits through', () => {
  let n = 0; for (const [at, pts] of [[HEAD, [[0, 960], [5, 900], [5, -900], [5, -1500]]], [CITY, [[240, -1330], [240, -1430], [-600, -1430]]]]) for (const seed of [1, 2, 3]) play({ at, driver: tour(pts, 45), secs: 50, points: 215, seed, onEvent(e, sim) {
    if (e.type !== 'roadblock') return; n++; const b = sim.units.filter((u) => u.mode === 'block' && u.bx === e.x && u.bz === e.z), q = roadAt(e.x, e.z), cover = b.map((u) => { const o = (u.s.x - e.x) * -u.sz + (u.s.z - e.z) * u.sx; return [o - 2.4, o + 2.4]; }).sort((x, y) => x[0] - y[0]); let from = -q.half, gap = 0; for (const [l, r] of cover) { gap = Math.max(gap, l - from); from = r; } gap = Math.max(gap, q.half - from); assert.ok(gap > 4.5, `gap ${gap}`); } });
  assert.ok(n >= 3, `${n} roadblocks`);
});
test('nobody appears in plain view close to the player', () => { const seen = new Set(); play({ at: CITY, driver: tour(LOOP, 22), secs: 60, points: 80, each(sim, p) { for (const u of sim.units) if (!seen.has(u)) { seen.add(u); const f = ((u.s.x - p.x) * Math.sin(p.h) - (u.s.z - p.z) * Math.cos(p.h)) / u.d; assert.ok(u.d > 75 && (f < 0 || !sight(p.x, p.z, u.s.x, u.s.z) || u.d > 200), `appeared at ${u.d}`); } } }); assert.ok(seen.size >= 4); });
test('credits: escaping pays more, harder pays more', () => { const a = { t: 90, top: 3 }; assert.ok(payout({ ...a, result: 'evaded' }) > payout({ ...a, result: 'busted' })); assert.ok(payout({ ...a, result: 'busted', difficulty: 'hard' }) > payout({ ...a, result: 'busted', difficulty: 'easy' })); });
