// Arcade-sim vehicle model (pure). Input: {throttle, brake, steer(-1..1, + = right), hand}.
import { groundY, collideWorld, deckSlope } from './layout.js';
// Read by others: x z y h vx vz yaw steer speed slip wheel pitch roll gear rpm brake hit, and drift (0..1: how far the tyres have let go). Model memory: st (steering wheel -1..1), pv, rv (body pitch and roll speed).
export const createCarState = (p) => ({ x: p.x, z: p.z, h: p.h, y: groundY(p.x, p.z), vx: 0, vz: 0, yaw: 0, steer: 0, speed: 0, slip: 0, wheel: 0, pitch: 0, roll: 0, gear: 1, rpm: 0.2, brake: false, hit: 0, drift: 0, st: 0, pv: 0, rv: 0 });
const TOP = 78, GEARS = [0, 13, 24, 36, 49, 63, 80], clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const STOCK = { power: 1, top: 1, grip: 1, brake: 1, boost: 0 };
// tune.pull: a bent car drifts to one side (-1..1, part of full lock).
// tune.turn (1 = what AI drivers are tuned for): how eagerly the car answers the wheel. Raises turn-in speed, nose response and, less, the cornering limit.
export const LIMITS = { lat: 13, brake: 17, wetLat: 0.75, wetBrake: 0.75 }; // m/s2 on a dry road and the factors at wet = 1: what an AI driver can plan with
const REACH = 1.4, RAD = 0.98, INERTIA = 1.9; // three circles along the body (a corner cannot get between them); yaw inertia / mass, m2
// Impulse on the car at a contact r = (ax, az) from its centre, normal n, closing speed taken relative to (ox, oz). Off-centre hits turn the car.
export function bump(s, ax, az, nx, nz, ox, oz, rest, mu, maxYaw) {
  const vx = s.vx - s.yaw * az - ox, vz = s.vz + s.yaw * ax - oz, vn = vx * nx + vz * nz; if (vn >= 0) return 0;
  if (-vn > (s.hv || 0)) { s.hv = -vn; s.hx = ax; s.hz = az; } // hardest contact since somebody last read it (crash damage): closing speed and where on the car
  const arm = ax * nz - az * nx, e = Math.min(rest, 2.5 / -vn), j = (-vn * (1 + e)) / (1 + (arm * arm) / INERTIA), tx = -nz, tz = nx, vt = vx * tx + vz * tz, f = clamp(-vt, -mu * j, mu * j);
  s.vx += nx * j + tx * f; s.vz += nz * j + tz * f; s.yaw = clamp(s.yaw + (arm * j) / INERTIA, -maxYaw, maxYaw); return -vn;
}
export function stepCar(s, inp, dt, wet = 0, tune = STOCK) { // tune: multipliers, boost = extra m/s2
  if (dt > 0.017) { const n = Math.ceil(dt * 90); for (let i = 0; i < n; i++) stepCar(s, inp, dt / n, wet, tune); return s; } // slow frames take several small steps: same path at any frame rate
  const fx = Math.sin(s.h), fz = -Math.cos(s.h), slopeA = Math.abs(s.z) < 900 ? -9.81 * deckSlope(s.z) * fz : 0;
  let vf = s.vx * fx + s.vz * fz, vl = -s.vx * fz + s.vz * fx, d = s.drift || 0; const sp = Math.abs(vf), hand = inp.hand && sp > 0.3 ? inp.hand : 0, beta = Math.atan2(vl, Math.max(sp, 3));
  // Steering wheel: turns in at a limited rate (slower at speed), comes back or changes sides much faster. Full lock asks for a little more than the tyres can give at that speed.
  const turn = tune.turn || 1; let st = s.st || 0; const want = clamp(inp.steer + (tune.pull || 0) * Math.min(1, sp / 12), -1, 1), back = want * st < 0 || Math.abs(want) < Math.abs(st), rate = (back ? 8.5 : 7 - 2.8 * Math.min(1, sp / 60)) * turn * dt; st += clamp(want - st, -rate, rate); s.st = st;
  const latMax = 13 * (1 - 0.25 * wet) * tune.grip * (1 + (turn - 1) * 0.45), lock = Math.min(0.6 / (1 + (sp / 17) ** 1.5), Math.atan((1.12 * latMax * 2.8) / Math.max(16, sp * sp))); s.steer = st * lock;
  // Handbrake while steering lets the rear go. Throttle keeps the slide alive, lifting off or braking ends it.
  const side = Math.abs(beta) > 0.1 ? -Math.sign(beta) : Math.sign(st), angle = Math.abs(beta), into = st * side; // side: +1 = nose turned right of the path
  if (hand && sp > 6 && vf > 0 && (Math.abs(st) > 0.15 || angle > 0.12)) d += 6 * dt; else if (angle > 0.1 && sp > 5) d -= dt * (2.6 - 2.45 * Math.min(1, inp.throttle * 1.3) * clamp(into * 2.5, 0.35, 1) + 2.5 * inp.brake); else d -= 4 * dt; d = clamp(d, 0, 1);
  // Pedals
  let a = slopeA;
  if (inp.throttle) a += vf < -0.5 ? 14 * inp.throttle : inp.throttle * 11.5 * tune.power * Math.max(0, 1 - (sp / (TOP * tune.top)) ** 1.6) + tune.boost;
  if (inp.brake) a += vf > 0.5 ? -17 * (1 - 0.25 * wet) * tune.brake * inp.brake : vf > -14 ? -5 * inp.brake : 0;
  a -= vf * 0.02 + Math.sign(vf) * (sp > 0.2 ? 0.35 : 0) + hand * Math.sign(vf) * Math.min(6 - 3.5 * d * inp.throttle, sp * 2);
  // Yaw. Gripping: the front wheels set it, up to the cornering limit (braking uses up part of the grip). Sliding: steering sets the drift angle, and the car settles there by itself.
  const lim = (latMax * (1 - 0.16 * inp.brake * (vf > 0.5 ? 1 : 0))) / Math.max(4, sp), grip = clamp((vf * Math.tan(s.steer)) / 2.8, -lim, lim) + clamp(beta * 2.2, -0.9, 0.9) * (1 - d) * (angle > 0.09 && vf > 2 ? 1 : 0);
  const mu = latMax * 1.2 * (1 - d) + d * latMax * (0.86 + 0.16 * clamp(into, -1, 1)), v = Math.hypot(vf, vl), tyre = -clamp(vl * (14 - 6 * wet), -mu, mu); // sideways push of the tyres, m/s2
  let slide = 0; if (d > 0) { const goal = -side * (0.22 + 0.28 * hand) - st * (0.42 + 0.08 * hand), hi = 1 / (1 + (sp / 42) ** 2), path = (tyre * Math.cos(beta) - a * Math.sin(beta)) / Math.max(6, v); slide = clamp(path - (goal * (0.35 + 0.65 * hi) - beta) * 4.2, -2.6, 2.6); }
  s.yaw += (grip * (1 - d) + slide * d - s.yaw) * Math.min(1, dt * (8 * turn + 2 * d));
  // The path only bends as far as the tyres push: turn the nose first, then let the tyres pull the speed round.
  const dh = s.yaw * dt, c = Math.cos(dh), k = Math.sin(dh); s.h += dh; [vf, vl] = [vf * c + vl * k, vl * c - vf * k]; const was = Math.abs(vl);
  vl += tyre * dt; vf += a * dt; if (d > 0) { const lost = was * was - vl * vl; if (lost > 0 && vf > 4) vf += (lost * 0.42 * d * inp.throttle) / (2 * vf); } // a driven slide keeps part of the speed that would scrub off
  if (!inp.throttle && !inp.brake && Math.abs(vf) < 0.15) vf = 0; if (sp < 1 && Math.abs(vl) < 0.05) vl = 0; s.drift = d;
  let gx = Math.sin(s.h), gz = -Math.cos(s.h); s.vx = gx * vf - gz * vl; s.vz = gz * vf + gx * vl;
  s.x += s.vx * dt; s.z += s.vz * dt; s.hit = Math.max(0, s.hit - dt * 3);
  const reach = s.reach || REACH, rad = s.rad || RAD; // the body size of this car
  for (let o = reach; o >= -reach; o -= reach) { // walls: slide along them with some friction; hitting one nose first turns the nose along it
    const cx = s.x + gx * o, cz = s.z + gz * o, w = collideWorld(cx, cz, rad); if (!w) continue;
    s.x += w.x - cx; s.z += w.z - cz; const vn = bump(s, gx * o - w.nx * rad, gz * o - w.nz * rad, w.nx, w.nz, 0, 0, 0.1, 0.14, 2.4); if (vn > 2.5) s.hit = Math.max(s.hit, clamp(vn / 10, 0.4, 1));
  }
  const gy = groundY(s.x, s.z), kerb = gy - s.y; s.y += kerb * Math.min(1, dt * (Math.abs(s.z) < 899 ? 60 : 18)); if (Math.abs(kerb) > 0.12 && Math.abs(kerb) < 0.3 && sp > 3) s.pv = (s.pv || 0) + kerb * dt * 14; // a kerb lifts the nose
  const slope = Math.abs(s.z) < 900 ? Math.atan(deckSlope(s.z) * gz) : 0;
  s.speed = s.vx * gx + s.vz * gz; s.slip = Math.abs(-s.vx * gz + s.vz * gx); s.brake = inp.brake > 0 && s.speed > 0.5;
  // Weight transfer: the body leans on damped springs, so it dives, squats and rolls with a little overshoot.
  const lean = clamp((a - slopeA) * 0.0019, -0.034, 0.022) * (0.5 + 0.5 * (tune.lean || 1)), soft = tune.lean || 1, roll = clamp(-tyre * 0.0036, -0.052, 0.052) * soft * (vf < 0 ? -1 : 1), body = s.pitch - (s.slope || 0); s.slope = slope;
  s.pv = (s.pv || 0) + ((lean - body) * 95 - (s.pv || 0) * 11) * dt; s.pitch = slope + body + s.pv * dt; s.rv = (s.rv || 0) + ((-roll - s.roll) * 80 - (s.rv || 0) * 10) * dt; s.roll += s.rv * dt;
  s.wheel += (s.speed / 0.36) * dt; s.gear = 1; while (s.gear < 6 && sp > GEARS[s.gear]) s.gear++;
  s.rpm = 0.25 + (0.75 * (sp - GEARS[s.gear - 1] * 0.55)) / (GEARS[s.gear] - GEARS[s.gear - 1] * 0.55); if (s.speed < -0.5) s.gear = -1;
  return s;
}
// Player vs traffic / remote / AI cars. The other car is never moved (online it belongs to somebody else), so the player takes the whole push:
// eased out of an overlap instead of thrown, a soft rebound of at most 2.5 m/s, and a nudge of the nose when hit off-centre.
// give (solo traffic only): give.share(o) = part of the push the player takes, give.push(o, vx, vz, x, z) = what the other car gets.
export function collideCars(s, cars, halfLen, give) {
  const reach = s.reach || REACH, rad = s.rad || RAD;
  for (const o of cars) {
    const dx = s.x - o.x, dz = s.z - o.z; if (dx * dx + dz * dz > 100) continue;
    const fx = Math.sin(o.h), fz = -Math.cos(o.h), hl = halfLen ? halfLen(o) : 2.3, own = o.vx || o.vz, part = give ? give.share(o) : 1; let left = 0.6; // most the car is shifted per call
    const ox = own ? o.vx : fx * o.v, oz = own ? o.vz : fz * o.v; // a sliding car moves where its velocity says, not where it points
    for (let k = reach; k >= -reach; k -= reach) {
      const gx = Math.sin(s.h) * k, gz = -Math.cos(s.h) * k, f = clamp((s.x + gx - o.x) * fx + (s.z + gz - o.z) * fz, 0.9 - hl, hl - 0.9), ex = s.x + gx - (o.x + fx * f), ez = s.z + gz - (o.z + fz * f), d = Math.hypot(ex, ez), R = 0.92 + rad;
      if (d >= R || d < 1e-3) continue; const nx = ex / d, nz = ez / d, push = Math.min(R - d, left); left -= push; s.x += nx * push * part; s.z += nz * push * part; const bx = s.vx, bz = s.vz;
      const vn = bump(s, gx - nx * 0.95, gz - nz * 0.95, nx, nz, ox, oz, 0.2, 0.12, 1.6);
      if (give) { const jx = s.vx - bx, jz = s.vz - bz; s.vx = bx + jx * part; s.vz = bz + jz * part; give.push(o, -jx, -jz, -nx * push * (1 - part), -nz * push * (1 - part)); } if (vn > 2) s.hit = Math.max(s.hit, clamp(vn / 10, 0.4, 1));
    }
  }
}
