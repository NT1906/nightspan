// Arcade-sim vehicle model (pure). Input: {throttle, brake, steer(-1..1, + = right), hand}.
import { groundY, collideWorld, deckSlope } from './layout.js';
export const createCarState = (p) => ({ x: p.x, z: p.z, h: p.h, y: groundY(p.x, p.z), vx: 0, vz: 0, yaw: 0, steer: 0, speed: 0, slip: 0, wheel: 0, pitch: 0, roll: 0, gear: 1, rpm: 0.2, brake: false, hit: 0 });
const TOP = 78, GEARS = [0, 13, 24, 36, 49, 63, 80];
export function stepCar(s, inp, dt, wet = 0) {
  const fx = Math.sin(s.h), fz = -Math.cos(s.h), rx = -fz, rz = fx;
  let vf = s.vx * fx + s.vz * fz, vl = s.vx * rx + s.vz * rz;
  const grip = (inp.hand ? 2.2 : 9.5) * (1 - 0.3 * wet), slopeA = Math.abs(s.z) < 900 ? -9.81 * deckSlope(s.z) * fz : 0;
  let a = slopeA; const sp = Math.abs(vf);
  if (inp.throttle) a += vf < -0.5 ? 14 * inp.throttle : inp.throttle * 11.5 * Math.max(0, 1 - (sp / TOP) ** 1.6);
  if (inp.brake) a += vf > 0.5 ? -17 * (1 - 0.25 * wet) * inp.brake : vf > -14 ? -5 * inp.brake : 0;
  a -= vf * 0.02 + Math.sign(vf) * (sp > 0.2 ? 0.35 : 0) + (inp.hand ? Math.sign(vf) * Math.min(6, sp * 2) : 0);
  vf += a * dt; if (!inp.throttle && !inp.brake && Math.abs(vf) < 0.15) vf = 0;
  const maxSteer = 0.6 / (1 + (sp / 17) ** 1.5); s.steer += (inp.steer * maxSteer - s.steer) * Math.min(1, dt * 9);
  const wantYaw = (vf * Math.tan(s.steer)) / 2.8, lim = (13 * (1 - 0.25 * wet)) / Math.max(4, sp);
  s.yaw += (Math.max(-lim, Math.min(lim, wantYaw)) * (inp.hand ? 1.35 : 1) - s.yaw) * Math.min(1, dt * 8);
  s.h += s.yaw * dt; vl *= Math.exp(-grip * dt); vl -= s.yaw * vf * dt * (inp.hand ? 0.75 : 0.12);
  const gx = Math.sin(s.h), gz = -Math.cos(s.h); s.vx = gx * vf - gz * vl; s.vz = gz * vf + gx * vl;
  s.x += s.vx * dt; s.z += s.vz * dt; s.hit = Math.max(0, s.hit - dt * 3);
  for (const o of [1.4, -1.4]) { // two circles along the body
    const cx = s.x + gx * o, cz = s.z + gz * o, c = collideWorld(cx, cz, 0.98);
    if (c) { s.x += c.x - cx; s.z += c.z - cz; const vn = s.vx * c.nx + s.vz * c.nz; if (vn < 0) { s.vx -= 1.25 * vn * c.nx; s.vz -= 1.25 * vn * c.nz; s.vx *= 0.985; s.vz *= 0.985; if (vn < -3) s.hit = 1; } }
  }
  const gy = groundY(s.x, s.z); s.y += (gy - s.y) * Math.min(1, dt * (Math.abs(s.z) < 899 ? 60 : 18));
  const slope = Math.abs(s.z) < 900 ? deckSlope(s.z) * gz : 0;
  s.speed = s.vx * gx + s.vz * gz; s.slip = Math.abs(vl); s.brake = inp.brake > 0 && s.speed > 0.5;
  s.pitch += (Math.atan(slope) + Math.max(-0.03, Math.min(0.02, a * 0.0016)) - s.pitch) * Math.min(1, dt * 8); s.roll += (Math.max(-0.05, Math.min(0.05, s.yaw * sp * 0.0032)) - s.roll) * Math.min(1, dt * 7);
  s.wheel += (s.speed / 0.36) * dt; s.gear = 1; while (s.gear < 6 && sp > GEARS[s.gear]) s.gear++;
  s.rpm = 0.25 + (0.75 * (sp - GEARS[s.gear - 1] * 0.55)) / (GEARS[s.gear] - GEARS[s.gear - 1] * 0.55); if (s.speed < -0.5) s.gear = -1;
  return s;
}
export function collideCars(s, cars, halfLen) { // player vs traffic/remote cars
  for (const o of cars) {
    const dx = s.x - o.x, dz = s.z - o.z; if (dx * dx + dz * dz > 100) continue;
    const fx = Math.sin(o.h), fz = -Math.cos(o.h), hl = halfLen ? halfLen(o) : 2.3, f = Math.max(-hl + 0.9, Math.min(hl - 0.9, dx * fx + dz * fz));
    for (const k of [1.4, -1.4]) {
      const cx = s.x + Math.sin(s.h) * k, cz = s.z - Math.cos(s.h) * k, ex = cx - (o.x + fx * f), ez = cz - (o.z + fz * f), d = Math.hypot(ex, ez), R = 1.9;
      if (d < R && d > 1e-3) { const nx = ex / d, nz = ez / d; s.x += nx * (R - d); s.z += nz * (R - d); const vn = (s.vx - fx * o.v) * nx + (s.vz - fz * o.v) * nz; if (vn < 0) { s.vx -= 1.3 * vn * nx; s.vz -= 1.3 * vn * nz; if (vn < -2) s.hit = 1; } }
    }
  }
}
