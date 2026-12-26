// Honest numbers for the garage: the real physics model drives each test (dry, flat road), nothing is made up for the panel.
import { createCarState, stepCar } from '../../../../shared/physics.js';
import { setup } from './economy.js'; import { CARS } from '../../../../shared/cars.js';
const DT = 1 / 120, KMH100 = 100 / 3.6, SPOT = { x: 0, z: -1130, h: 0 }, memo = new Map();
const run = (tune, inp, v0, each, max) => { // drive on a rolling road: the car is put back after every step
  const s = createCarState(SPOT), i = { throttle: 0, brake: 0, steer: 0, hand: 0, ...inp }; s.vz = -v0; s.speed = v0; let t = 0, d = 0;
  while (t < max) { stepCar(s, i, DT, 0, tune); d += Math.hypot(s.x - SPOT.x, s.z - SPOT.z); s.x = SPOT.x; s.z = SPOT.z; t += DT; if (each(s, t, d)) break; }
  return { s, t, d };
};
export function measure(levels, car = CARS[0]) { // {sprint s, top m/s, stop m, corner g, boost s, push g}
  const k = car.id + JSON.stringify(levels), q = car.tune; if (memo.has(k)) return memo.get(k);
  const u = setup(levels), tune = { power: u.power * q.power, top: u.top * q.top, grip: u.grip * q.grip, brake: u.brake * q.brake, boost: 0, turn: 1.7 * q.turn }; // turn: the normal steering setting
  let best = 0; const r = { sprint: run(tune, { throttle: 1 }, 0, (s) => s.speed >= KMH100, 30).t, top: run(tune, { throttle: 1 }, 55 * q.top, (s) => { const done = s.speed - best < 1e-5 && best > 0; best = s.speed; return done; }, 90).s.speed,
    stop: run(tune, { brake: 1 }, KMH100, (s) => s.speed < 0.3, 20).d, corner: 0, boost: u.tank, push: u.push / 9.81 };
  let g = 0, n = 0; run(tune, { throttle: 0.5, steer: 1 }, KMH100, (s, t) => { if (t > 0.6) { g += (Math.abs(s.yaw) * Math.hypot(s.vx, s.vz)) / 9.81; n++; } return false; }, 1.6); r.corner = g / n;
  memo.set(k, r); return r;
}
