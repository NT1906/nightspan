// Police pursuit rules and driving (pure, no rendering). Units are full physics cars driven through stepCar, so they obey the same grip and walls as the player.
// const sim = createPursuit({ difficulty }); sim.step(dt, player, traffic, { wet, fog }) -> events [{ type: 'heat'|'lost'|'spotted'|'roadblock'|'busted'|'evaded', ... }]
import { stepCar, createCarState, collideCars, LIMITS } from '../../../../shared/physics.js';
import { CAR_TYPES } from '../../../../shared/traffic.js';
import { collideWorld, blockAt, rng } from '../../../../shared/layout.js';
import { obstaclesNear } from '../../../../shared/obstacles.js';
import { nodes, roadAt, field, route, sight, clear, spots } from './roads.js';
const { abs, hypot, min, max, sin, cos, sign, sqrt, atan, atan2, ceil, PI } = Math, clamp = (v, a, b) => min(b, max(a, v));

export const MAX_UNITS = 11; // 7 chasing + 4 in a roadblock
export const HEAT_AT = [0, 30, 75, 135, 210]; // heat points (about seconds) needed for level 1..5
const COUNT = [2, 3, 4, 6, 7], TOP = [0.68, 0.76, 0.84, 0.92, 1], POWER = [1.2, 1.35, 1.5, 1.7, 1.9], GRIP = [1.05, 1.1, 1.18, 1.26, 1.34];
export const DIFF = { easy: { heat: 0.7, skill: 0.92, bust: 0.75, hide: 1.3, pay: 0.7 }, normal: { heat: 1, skill: 1, bust: 1, hide: 1, pay: 1 }, hard: { heat: 1.4, skill: 1.06, bust: 1.3, hide: 0.8, pay: 1.5 } };
const SIGHT = 170, OFFS = [0, -2.3, 2.3, -4.6, 4.6, -6.9, 6.9];
const SLOTS = [[-6.4, 0], [0.6, -2.75], [0.6, 2.75], [8.5, 0], [-11, -2.8], [-11, 2.8], [-16, 0]]; // places around the player [forward, right]: behind, left, right, in front, second row
export function payout({ t, top, result, difficulty = 'normal' }) { const won = result === 'evaded'; return Math.round((((t * 3 + 120 * (top - 1)) * (won ? 1 : 0.5) + (won ? 200 * top : 0)) * (DIFF[difficulty] || DIFF.normal).pay) / 10) * 10; }

export function createPursuit({ difficulty = 'normal', seed = 1 } = {}) {
  const K = DIFF[difficulty] || DIFF.normal, rand = rng(seed), units = [], near = [], events = [], D = new Float32Array(nodes.length), DF = new Float32Array(nodes.length);
  const sim = { units, t: 0, points: 0, level: 1, top: 1, phase: 'chase', busted: 0, evaded: 0, result: null, unseen: -6, close: 0, known: { x: 0, z: 0, dx: 0, dz: 1 }, step, crash, spotNear };
  let goal = null, goalF = null, fieldT = 0, spawnT = 0, blockT = 8, crashT = 0, slotT = 0, ids = 0, P = null, pv = 0, pdx = 0, pdz = 1;

  // ---- where units appear ----
  const dist = (s) => hypot(s.x - P.x, s.z - P.z), ahead = (s) => (s.x - P.x) * pdx + (s.z - P.z) * pdz;
  const hidden = (s) => { const d = dist(s); return d > 330 || (ahead(s) < -0.3 * d && d > 85) || !sight(P.x, P.z, s.x, s.z); };
  const free = (x, z, cars, r) => { for (const c of cars) if (abs(c.x - x) < r && abs(c.z - z) < r) return false; for (const u of units) if (abs(u.s.x - x) < r && abs(u.s.z - z) < r) return false; return hypot(x - P.x, z - P.z) > 14; };
  function spawnSpot(cars, lo, hi) {
    const search = sim.phase === 'search', from = search ? sim.known : P; let best = null, bc = -1e9;
    for (const q of spots) {
      const d = hypot(q.x - from.x, q.z - from.z); if (d < lo || d > hi || dist(q) < (search ? 150 : 80)) continue;
      const c = rand() * 2 + (ahead(q) > 0 ? 0.6 : 0) - d / 300; if (c <= bc || !hidden(q) || !free(q.x, q.z, cars, 11)) continue; bc = c; best = q;
    }
    if (!best) return null;
    // Far ahead of a fast player: face the same way and be caught up with. Otherwise towards the player.
    const along = best.dx * pdx + best.dz * pdz, away = pv > 25 && ahead(best) > 0 && abs(along) > 0.8, s = away ? sign(along) : D[best.b.i] < D[best.a.i] ? 1 : -1, dx = best.dx * s, dz = best.dz * s;
    return { x: best.x - dz * 3.2, z: best.z + dx * 3.2, h: atan2(dx, -dz), v: 16 };
  }
  function reset(u, p) { const s = u.s, wheel = s.wheel || 0; Object.assign(s, createCarState(p), { len: 4.7, wheel, v: p.v, speed: p.v, vx: sin(p.h) * p.v, vz: -cos(p.h) * p.v }); u.stuck = u.rev = u.revs = u.far = u.off = u.wait = u.turn = 0; u.sees = false; u.path.length = 0; u.hunting = false; }
  function add(p, mode) {
    const u = { id: ids++, s: {}, mode, sees: false, d: 1e9, path: [], near: [], slot: 0, thinkT: rand() * 0.1, limit: 99, flank: false, dodge: false, age: 0, goal: null, goalT: 0, D: new Float32Array(nodes.length), tune: { power: 1, top: 1, grip: 1, brake: 1.1, boost: 0 }, inp: { throttle: 0, brake: 0, steer: 0, hand: 0, boost: 0 } };
    reset(u, p); units.push(u); return u;
  }

  // ---- roadblock: a row of parked units across the road ahead, always with a gap at one side ----
  function roadblock(cars) {
    const r = goal, along = r.dx * pdx + r.dz * pdz; if (abs(along) < 0.9 || r.off > r.half) return false;
    const sx = r.dx * sign(along), sz = r.dz * sign(along), bridge = r.a.x === 0 && r.a.z * r.b.z < 0, n = bridge ? sim.level - 1 : 2;
    for (let d = bridge ? 340 : 230; d < (bridge ? 520 : 390); d += 20) {
      const x = r.x + sx * d, z = r.z + sz * d, q = roadAt(x, z); if (q.off > 1 || q.half !== r.half || abs(q.dx * sx + q.dz * sz) < 0.9) continue;
      if (min(hypot(q.a.x - x, q.a.z - z), hypot(q.b.x - x, q.b.z - z)) < (bridge ? 60 : 28)) continue;
      const side = rand() < 0.5 ? 1 : -1, put = []; for (let k = 0; k < n; k++) { const o = side * (-q.half + 2.9 + k * 5.05); put.push({ x: x - sz * o, z: z + sx * o, h: atan2(sx, -sz) + (side * PI) / 2 + (k % 2 ? 0.22 : -0.22), v: 0 }); }
      if (!put.every((p) => free(p.x, p.z, cars, 6))) continue;
      for (const p of put) Object.assign(add(p, 'block'), { bx: x, bz: z, sx, sz }); events.push({ type: 'roadblock', x, z, d }); return true;
    }
    return false;
  }

  // ---- driving ----
  function drive(u, ax, az, vt, dt, wet) { // pedals and wheel for reaching (ax, az) at vt m/s
    const s = u.s, i = u.inp, v = max(0, s.speed), fx = sin(s.h), fz = -cos(s.h), dx = ax - s.x, dz = az - s.z, a = atan2(-dx * fz + dz * fx, dx * fx + dz * fz), g = LIMITS.lat * u.tune.grip * (1 - (1 - LIMITS.wetLat) * wet);
    i.hand = i.throttle = i.brake = 0;
    if (u.rev > 0) { u.rev -= dt; i.brake = 1; i.steer = u.turn ? -u.turn : -sign(a || 1) * (abs(a) > 0.25 ? 1 : 0.4); return; } u.turn = 0;
    const L = abs(a) > 1.6 ? 6 : max(5, min(hypot(dx, dz), 8 + v * 0.55)), k = (2 * (abs(a) > PI / 2 ? sign(a) : sin(a))) / L, lock = min(0.6 / (1 + (v / 17) ** 1.5), atan((1.12 * g * 2.8) / max(16, v * v))); i.steer = clamp(atan(2.8 * k) / lock, -1, 1); // lock: see stepCar
    vt = min(vt, max(5, sqrt((g * 0.85) / max(1e-4, abs(k))))); if (abs(a) > 1.4 && v > 15) i.hand = 1;
    const e = vt - v; if (e > 0) i.throttle = min(1, e * 0.6); else if (e < -0.8) i.brake = min(1, -e * 0.22); if (vt < 0.5 && v < 1.5) { i.throttle = 0; i.brake = v > 0.5 ? 1 : 0; i.hand = 1; }
    if (vt > 3 && abs(s.speed) < 1.2) u.stuck += dt; else u.stuck = max(0, u.stuck - dt * 2);
    if (u.stuck > 0.9) { u.stuck = 0; u.rev = 0.9 + rand() * 0.6; u.revs++; } if (s.speed > 9) u.revs = 0;
  }
  // Side-step slower cars and other units: try a few parallel lines and keep the cheapest. Sets u.off (metres to the right) and u.limit (speed when no line is free).
  function weave(u, dx, dz) {
    const s = u.s, v = max(0, s.speed), reach = 16 + v * 1.5, C = max(14, min(42, v * 0.9)); near.length = 0;
    const look = (o, len, ov) => { const ex = o.x - s.x, ez = o.z - s.z, al = ex * dx + ez * dz; if (al < 1 || al > reach + 6) return; const la = -ex * dz + ez * dx; if (abs(la) > 11) return; const c = sin(o.h) * dx - cos(o.h) * dz, q = sqrt(max(0, 1 - c * c)); near.push([al - 2.3 - (abs(c) * len) / 2 - q * 0.95, la, 1.35 + abs(c) * 0.95 + (q * len) / 2, ov * c]); };
    for (const c of u.near) look(c, CAR_TYPES[c.type]?.len || 4.7, c.v); for (const o of units) if (o !== u) look(o.s, 4.7, o.s.speed); if (u.dodge) look(P, 4.6, pv);
    if (abs(s.z) > 880) { const m = min(26, reach * 0.6); for (const o of obstaclesNear(s.x + dx * m, s.z + dz * m, m)) if (o.solid) { const ex = o.x - s.x, ez = o.z - s.z, al = ex * dx + ez * dz, R = o.r + max(o.hx, o.hz); if (al > 1) near.push([al - 2.4 - R, -ex * dz + ez * dx, 1.15 + R, 0, 1]); } } // poles, masts, trees
    let bc = 1e9, bo = 0, bl = 99, bp = 0;
    for (const o of OFFS) {
      let c = abs(o) * 0.05 + abs(o - u.off) * 0.09, l = 99, post = 0; const ex = s.x + dx * C - dz * o, ez = s.z + dz * C + dx * o;
      if (!clear(s.x, s.z, ex, ez, 1.3)) c += 30; else if (blockAt(ex, ez)) c += 1.2;
      for (const [gap, la, w, ov, fixed] of near) { if (abs(la - o * min(1, max(0, gap) / (C * 0.6))) > w) continue; const cl = v - ov; if (cl < 0.5 && gap > 3) continue; c += 1 + 3 * (1 - clamp(gap / reach, 0, 1)); const q = sqrt(max(0, ov) ** 2 + 18 * max(0, gap - 1.5)); if (q < l) { l = q; post = fixed ? (la > 0 ? -1 : 1) : 0; } }
      if (c < bc) { bc = c; bo = o; bl = l; bp = post; }
    }
    u.off = bo; u.limit = bl; if (bp && bl < 3 && v < 1.5 && u.rev <= 0) { u.rev = 1 + rand() * 0.5; u.turn = bp; u.revs++; } // nose against a pole: back off at once, swinging the nose away from it
  }
  function assign() { // from heat 3 on, units take places around the player; below that they only follow
    const order = sim.level < 3 ? [0, 4, 5, 6, 4, 5, 6] : sim.level === 3 ? [0, 1, 2, 3, 4, 5, 6] : [3, 1, 2, 0, 4, 5, 6], left = units.filter((u) => u.mode === 'direct');
    for (const k of order) { if (!left.length) break; const [f, r] = SLOTS[k], x = P.x + pdx * f - pdz * r, z = P.z + pdz * f + pdx * r; let b = 0, bd = 1e9; for (let i = 0; i < left.length; i++) { const d = hypot(left[i].s.x - x, left[i].s.z - z); if (d < bd) { bd = d; b = i; } } left[b].slot = k; left.splice(b, 1); }
  }
  function think(u, cars, sightR) { // about ten times a second per unit
    const s = u.s; u.d = dist(s); u.sees = u.d < 14 || (u.d < sightR && sight(s.x, s.z, P.x, P.z)); u.near.length = 0; for (const c of cars) if (abs(c.x - s.x) < 75 && abs(c.z - s.z) < 75) u.near.push(c);
    if (u.mode === 'block') return;
    const chase = sim.phase === 'chase';
    if (chase && u.d < 95 && clear(s.x, s.z, P.x, P.z, u.d < 28 ? 1.35 : 4.9)) { u.mode = 'direct'; u.hunting = false; u.dodge = ahead(s) < 4 && u.slot >= 1 && u.slot <= 3 && u.d < 40; return; }
    u.dodge = false;
    // Far ahead on the same road as a fast player: roll along in front instead of turning round.
    if (chase && pv > 22 && ahead(s) > 25 && u.d < 330 && abs((s.x - P.x) * pdz - (s.z - P.z) * pdx) < 14 && sin(s.h) * pdx - cos(s.h) * pdz > 0.5) { u.mode = 'lead'; return; }
    u.mode = 'road'; let F = D, G = goal;
    if (!chase) { if (!u.hunting || hypot(u.goal.x - s.x, u.goal.z - s.z) < 30 || u.age > u.goalT) hunt(u); F = u.D; G = u.goal; } else { u.hunting = false; if (u.flank && u.d > 70) { F = DF; G = goalF; } }
    route(s.x, s.z, F, G, u.path, (n) => { const ex = n.x - s.x, ez = n.z - s.z, d = hypot(ex, ez); return d > 1 && (ex * sin(s.h) - ez * cos(s.h)) / d < -0.3 ? 25 + max(0, s.speed) * 2 : 0; });
    if (chase && F === D) u.path.push(P);
  }
  function hunt(u) { // search phase: first the last known position (every third unit), then junctions around it, further out with time
    const k = sim.known; let q = k; if (u.hunting || u.id % 3) { const reach = 160 + sim.unseen * 9; for (let i = 0; i < 12; i++) { q = nodes[Math.floor(rand() * nodes.length)]; if (hypot(q.x - k.x - k.dx * reach * 0.4, q.z - k.z - k.dz * reach * 0.4) < reach) break; q = k; } }
    u.goal = roadAt(q.x, q.z); field(u.goal, u.D); u.goalT = u.age + 14; u.hunting = true;
  }
  function steer(u, dt, wet, now) {
    const s = u.s; let ax, az, vt = 99;
    if (u.mode === 'direct') {
      const [f, r] = SLOTS[u.slot], along = ahead(s), lead = clamp(u.d / 45, 0, 0.7);
      if (pv < 5) { // the player has stopped: close in and stand still next to the car
        const ff = clamp(f, -4.9, 4.9), rr = u.slot > 3 ? sign(r || 1) * 4 : r * 0.85; ax = P.x + pdx * ff - pdz * rr; az = P.z + pdz * ff + pdx * rr; if (u.d < 7) { ax = P.x; az = P.z; } vt = u.d < 5.6 ? 0 : clamp((u.d - 4.5) * 0.75, 2, 30);
      } else {
        const rr = sim.level >= 4 && u.slot < 3 && u.d < 8 ? r * 0.7 : r, same = sin(s.h) * pdx - cos(s.h) * pdz; // at high heat the units alongside lean on the player
        ax = P.x + P.vx * lead + pdx * f - pdz * rr; az = P.z + P.vz * lead + pdz * f + pdx * rr; vt = same > 0.3 ? max(6, pv + clamp((f - along) * 0.8, -14, 24)) : 14;
        if (same > 0.3 && along > f - 6) { ax += pdx * (12 + pv * 0.45); az += pdz * (12 + pv * 0.45); } // level with the place: hold the line, do not turn back
      }
      if (!clear(s.x, s.z, ax, az, 1.2)) { ax = P.x; az = P.z; }
    } else if (u.mode === 'lead') {
      const la = -(s.x - P.x) * pdz + (s.z - P.z) * pdx, b = clamp(-la, -3, 3); ax = s.x + pdx * 40 - pdz * b; az = s.z + pdz * 40 + pdx * b; vt = clamp(pv - (ahead(s) - 14) * 0.25, 14, pv + 6);
      if (!clear(s.x, s.z, ax, az, 1.2)) { const r = roadAt(ax, az); ax = r.x; az = r.z; vt = min(vt, 15); }
    } else { // follow the way points: aim for the furthest one in plain view, brake for the corner there
      const p = u.path; if (!p.length) return drive(u, s.x + sin(s.h) * 20, s.z - cos(s.h) * 20, 5, dt, wet);
      while (p.length > 1 && hypot(p[0].x - s.x, p[0].z - s.z) < 9) p.shift();
      let k = -1; for (const m of [5.2, 3.4, 1.5]) { for (let i = p.length - 1; i >= 0 && k < 0; i--) if (clear(s.x, s.z, p[i].x, p[i].z, m)) k = i; if (k >= 0) break; }
      if (k < 0) { const r = roadAt(s.x, s.z); ax = r.x + r.dx * 6 * sign(p[0].x - r.x); az = r.z + r.dz * 6 * sign(p[0].z - r.z); vt = 9; } // off the road behind a corner: back to the centre line first
      else { ax = p[k].x; az = p[k].z; const d = hypot(ax - s.x, az - s.z), n = p[k + 1]; if (n) { const c = ((n.x - ax) * (ax - s.x) + (n.z - az) * (az - s.z)) / (hypot(n.x - ax, n.z - az) * d + 1e-6), vc = c > 0.9 ? 60 : c > 0.5 ? 24 : 12.5 * sqrt(u.tune.grip) * (1 - 0.12 * wet); vt = sqrt(vc * vc + 19 * max(0, d - 13)); } }
      if (sim.phase === 'search') vt = min(vt, 26);
    }
    if (u.revs > 1 && u.d > 12) { const r = roadAt(s.x, s.z), q = r.dx * (ax - s.x) + r.dz * (az - s.z) < 0 ? -9 : 9; ax = r.x + r.dx * q; az = r.z + r.dz * q; vt = min(vt, 9.5); } // wedged among poles: out to the middle of the road first
    const dx = ax - s.x, dz = az - s.z, d = hypot(dx, dz) || 1; if (now) { if (u.mode === 'direct' && u.d < 12) { u.off = 0; u.limit = 99; } else weave(u, dx / d, dz / d); }
    if (u.off) { const c = min(d, max(14, min(42, s.speed * 0.9))); ax = s.x + (dx / d) * c - (dz / d) * u.off; az = s.z + (dz / d) * c + (dx / d) * u.off; }
    // Held up behind something that does not move: after a moment push on anyway (and back off if that fails), like a car with its siren on.
    u.wait = u.limit < 3 && vt > 3 && abs(s.speed) < 1.5 ? u.wait + dt : max(0, u.wait - dt * 0.4); drive(u, ax, az, min(vt, u.wait > 0.8 ? max(6, u.limit) : u.limit), dt, wet);
  }

  // ---- contact: car outlines are capsules (axis +-1.4 m, together 1.9 m thick) ----
  const seg = (s, x, z) => { const fx = sin(s.h), fz = -cos(s.h), f = clamp((x - s.x) * fx + (z - s.z) * fz, -1.4, 1.4); return [s.x + fx * f, s.z + fz * f]; };
  function bump(a, b, player) {
    if (abs(a.x - b.x) > 6 || abs(a.z - b.z) > 6) return; let bd = 1.9, nx = 0, nz = 0;
    for (const k of [1.4, -1.4]) { const ax = a.x + sin(a.h) * k, az = a.z - cos(a.h) * k, q = seg(b, ax, az), d = hypot(ax - q[0], az - q[1]); if (d < bd && d > 1e-3) { bd = d; nx = (ax - q[0]) / d; nz = (az - q[1]) / d; } const bx = b.x + sin(b.h) * k, bz = b.z - cos(b.h) * k, w = seg(a, bx, bz), e = hypot(w[0] - bx, w[1] - bz); if (e < bd && e > 1e-3) { bd = e; nx = (w[0] - bx) / e; nz = (w[1] - bz) / e; } }
    if (bd >= 1.9) return; const pen = 1.9 - bd, vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    // Some of a hard hit is left for the main loop, which pushes the player out of the rest: that is what makes a ram felt.
    const share = player ? (vn < -1.5 ? 0.6 : 1) : 0.5; a.x += nx * pen * share; a.z += nz * pen * share; if (!player) { b.x -= nx * pen * 0.5; b.z -= nz * pen * 0.5; }
    if (vn < 0) { const j = 0.6 * vn; a.vx -= j * nx; a.vz -= j * nz; if (!player) { b.vx += j * nx; b.vz += j * nz; } }
  }
  const walls = (s) => { for (const o of [1.4, 0, -1.4]) { const x = s.x + sin(s.h) * o, z = s.z - cos(s.h) * o, c = collideWorld(x, z, 0.98); if (c) { s.x += c.x - x; s.z += c.z - z; } } };

  // Lamp posts, masts, trees: solid for the police too. They drive through the light things, which only the player knocks over.
  function posts(s) {
    if (abs(s.z) < 885) return;
    for (const o of obstaclesNear(s.x, s.z, 2.5)) if (o.solid) for (const e of [1.4, 0, -1.4]) {
      const cx = s.x + sin(s.h) * e, cz = s.z - cos(s.h) * e, dx = cx - o.x, dz = cz - o.z, a = clamp(dx * o.c - dz * o.s, -o.hx, o.hx), b = clamp(dx * o.s + dz * o.c, -o.hz, o.hz), ex = cx - (o.x + a * o.c + b * o.s), ez = cz - (o.z - a * o.s + b * o.c), d = hypot(ex, ez), R = 0.98 + o.r; if (d >= R || d < 1e-3) continue;
      const nx = ex / d, nz = ez / d, vn = s.vx * nx + s.vz * nz; s.x += nx * (R - d); s.z += nz * (R - d); if (vn < 0) { s.vx -= 1.12 * vn * nx; s.vz -= 1.12 * vn * nz; }
    }
  }

  function crash(lost = 5) { if (crashT > 0 || sim.result) return; crashT = 1.2; sim.points += K.heat * min(9, 2 + lost * 0.35); }
  // Free spot on the road next to the player, for the reset key.
  function spotNear(p) { const r = roadAt(p.x, p.z), s = r.dx * sin(p.h) - r.dz * cos(p.h) < 0 ? -1 : 1, dx = r.dx * s, dz = r.dz * s; for (let k = 0; k < 14; k++) for (const w of k ? [k * 5, -k * 5] : [0]) { const x = r.x + dx * w - dz * 3, z = r.z + dz * w + dx * 3; if (units.every((u) => hypot(u.s.x - x, u.s.z - z) > 7) && !collideWorld(x, z, 1.5)) return { x, z, h: atan2(dx, -dz) }; } return { x: r.x, z: r.z, h: p.h }; }

  function step(dt, player, cars, { wet = 0, fog = 1 } = {}) {
    events.length = 0; if (sim.result || dt <= 0) return events;
    P = player; pv = hypot(P.vx, P.vz); if (pv > 2) { pdx = P.vx / pv; pdz = P.vz / pv; } else { pdx = sin(P.h); pdz = -cos(P.h); }
    sim.t += dt; crashT -= dt;
    if (sim.phase === 'chase') sim.points += dt * K.heat; while (sim.level < 5 && sim.points >= HEAT_AT[sim.level]) { sim.level++; sim.top = max(sim.top, sim.level); events.push({ type: 'heat', level: sim.level }); }
    const L = sim.level - 1, sightR = (abs(P.z) < 900 ? 320 : SIGHT) * clamp(1.15 - fog * 0.08, 0.6, 1.1);
    if ((fieldT -= dt) <= 0 || !goal) { // two fields: straight to the player, and to a point ahead while avoiding the junction behind the player
      fieldT = 0.25; goal = roadAt(P.x, P.z); field(goal, D); const look = clamp(pv * 4, 90, 260), al = goal.dx * pdx + goal.dz * pdz, back = (goal.b.x - goal.a.x) * pdx + (goal.b.z - goal.a.z) * pdz > 0 ? goal.a : goal.b; goalF = roadAt(P.x + pdx * look, P.z + pdz * look); field(goalF, DF, abs(al) > 0.5 ? back.i : -1);
    }
    const chasers = units.reduce((n, u) => n + (u.mode !== 'block'), 0);
    if ((spawnT -= dt) <= 0 && chasers < COUNT[L] && units.length < MAX_UNITS) { const p = sim.t < 1 ? spawnSpot(cars, 88, 170) || spawnSpot(cars, 88, 420) : spawnSpot(cars, 110, 330); spawnT = sim.t < 1 ? 0.4 : 2.2; if (p) { const u = add(p, 'road'); u.flank = L >= 1 && u.id % 2 === 1; } }
    if (sim.level >= 4 && sim.phase === 'chase' && (blockT -= dt) <= 0) { blockT = 1; if (pv > 14 && !units.some((u) => u.mode === 'block') && units.length + 4 <= MAX_UNITS && roadblock(cars)) blockT = sim.level === 5 ? 20 : 28; }
    if ((slotT -= dt) <= 0) { slotT = 0.2; assign(); }
    const n = max(1, ceil(dt * 120 - 1e-6)), h = dt / n; let seen = false, close = 0;
    for (const u of units) {
      u.age += dt; const T = u.tune; T.top = TOP[L] * K.skill; T.power = POWER[L] * K.skill; T.grip = GRIP[L]; const now = (u.thinkT -= dt) <= 0; if (now) { u.thinkT = 0.1; think(u, cars, sightR); }
      if (u.mode === 'block') { u.inp.throttle = u.inp.brake = u.inp.steer = 0; u.inp.hand = 1; } else steer(u, dt, wet, now);
      for (let k = 0; k < n; k++) stepCar(u.s, u.inp, h, wet, T); collideCars(u.s, u.near, (o) => CAR_TYPES[o.type].len / 2);
    }
    for (let i = 0; i < units.length; i++) { bump(units[i].s, P, true); for (let j = i + 1; j < units.length; j++) bump(units[i].s, units[j].s); }
    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i], s = u.s; posts(s); walls(s); s.v = s.speed; u.d = dist(s); if (u.sees) seen = true; if (u.d < 9.5 && abs(s.speed) < 7) close++;
      if (u.mode === 'block') { if ((P.x - u.bx) * u.sx + (P.z - u.bz) * u.sz > 6 || u.age > 30) { if (chasers < COUNT[L]) u.mode = 'road'; else if (u.d > 90 && hidden(s)) units.splice(i, 1); } continue; }
      // Hopelessly far, or wedged: come back in somewhere out of sight. Nobody is moved while the player is out of view, so breaking away stays possible.
      u.far = u.d > 300 || (u.d > 190 && !u.sees) ? u.far + dt : 0;
      if (sim.phase === 'chase' && sim.unseen < 0.6 && (u.far > (u.d > 300 ? 2.5 : 7) || u.revs > 4) && u.d > 70 && hidden(s)) { const p = spawnSpot(cars, 120, 330); if (p) reset(u, p); else u.far = 0; }
      else if (chasers > COUNT[L] && u.d > 150 && hidden(s)) units.splice(i, 1);
    }
    if (seen || !units.length) { sim.unseen = 0; const k = sim.known; k.x = P.x; k.z = P.z; k.dx = pdx; k.dz = pdz; } else sim.unseen += dt;
    if (sim.phase === 'chase' && sim.unseen > 3) { sim.phase = 'search'; events.push({ type: 'lost' }); } else if (sim.phase === 'search' && seen) { sim.phase = 'chase'; events.push({ type: 'spotted' }); }
    if (sim.phase === 'search') { let d = 1e9; for (const u of units) d = min(d, u.d); sim.evaded += (dt / ((13 + 2.4 * sim.level) * K.hide)) * clamp(d / 120, 0.35, 1.5); } else sim.evaded = max(0, sim.evaded - dt * 0.8);
    if (pv < 4 && close && sim.t > 5) sim.busted += (dt * K.bust) / (close > 1 ? 3.4 : 5); else sim.busted = max(0, sim.busted - dt * (pv > 9 ? 0.5 : 0.12)); sim.close = close;
    if (sim.busted >= 1) { sim.busted = 1; sim.result = 'busted'; events.push({ type: 'busted' }); } else if (sim.evaded >= 1) { sim.evaded = 1; sim.result = 'evaded'; events.push({ type: 'evaded' }); }
    return events;
  }
  return sim;
}
