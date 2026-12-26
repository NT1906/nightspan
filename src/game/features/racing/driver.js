// AI driver (pure). It only turns the same pedals and wheel as the player: stepCar() moves the car, and difficulty changes how well it is driven.
import { createCarState, stepCar, collideCars, STOCK, LIMITS } from '../../../../shared/physics.js';
import { CAR_TYPES } from '../../../../shared/traffic.js';
import { STEP, nearest, speeds } from './line.js'; import { wrap } from './circuits.js';
// corner / brake: share of the physical limit used. power: how hard the throttle is pushed. wobble: metres off the line. plan: seconds between decisions.
export const SKILL = { easy: { corner: 0.66, brake: 0.5, power: 0.8, wobble: 0.8, plan: 0.16 }, medium: { corner: 0.82, brake: 0.68, power: 0.92, wobble: 0.45, plan: 0.12 }, hard: { corner: 0.93, brake: 0.86, power: 1, wobble: 0.2, plan: 0.09 } };
const TICKS = 11, MEET = 600, F = (n) => new Float64Array(n), PX = F(TICKS), PZ = F(TICKS), PH = F(TICKS), PS = F(TICKS), FX = F(TICKS), FZ = F(TICKS), PI = new Int32Array(TICKS), MB = F(MEET), MN = F(MEET), ML = F(MEET), MC = new Int32Array(MEET), MT = new Int32Array(MEET); // scratch, shared by all drivers
const DT = 0.28, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const halfOf = (o) => (o.type === undefined ? 2.3 : CAR_TYPES[o.type].len / 2);
export function createDriver(L, p, { skill = SKILL.medium, seed = 0.5, tune = STOCK } = {}) {
  const s = Object.assign(createCarState(p), { len: 4.6, v: 0 }), k = 1 + (seed - 0.5) * 0.05, inp = { throttle: 0, brake: 0, steer: 0, hand: 0, boost: 0 };
  let prof = null, wetAt = -1, i = nearest(L, p.x, p.z), aim = off(i), want = aim, wait = seed * 0.1, limit = 99, stuck = 0, back = 0, tries = 0, lost = 0, idle = 0, clock = seed * 50;
  const near = [], wide = [];
  function off(j) { return (s.x - L.x[j]) * Math.cos(L.h[j]) + (s.z - L.z[j]) * Math.sin(L.h[j]); } // metres to the right of the line
  // Pick the sideways offset from the line that stays clear of everybody for the next three seconds; brake only when none does.
  function plan(cars) {
    let v = Math.max(s.speed, 3), d = 0; const lat0 = off(i), rate = Math.min(5.5, 1 + 0.16 * v), urge = clamp((idle - 0.7) / 1.5, 0, 1); // standing nose to nose with a car that waits too: squeeze past at walking pace
    for (let t = 0; t < TICKS; t++) { const j = L.id(i + Math.round(d / STEP)); v = Math.min(v + 7 * DT, Math.max(prof[j], 3)); d += v * DT; const q = L.id(i + Math.round(d / STEP)); PI[t] = q; FX[t] = Math.sin(L.h[q]); FZ[t] = -Math.cos(L.h[q]); PX[t] = L.x[q]; PZ[t] = L.z[q]; PH[t] = L.h[q]; PS[t] = d; }
    const reach = PS[TICKS - 1] + 100; near.length = 0; for (const o of cars) if (o !== s && Math.abs(o.x - s.x) < reach && Math.abs(o.z - s.z) < reach) near.push(o);
    let best = 1e9; limit = 99; const hi = L.hi[i], was = want; wide.length = 0; wide.push(0, was); for (let o = Math.min(L.lo[i], lat0); o <= hi; o += 1.5) wide.push(o);
    // Moving sideways does not change how far along the road two cars are apart, so each car first leaves only the moments when it is level with us.
    let m = 0;
    for (let e = 0; e < near.length; e++) {
      const c = near[e], vx = c.vx ?? Math.sin(c.h) * c.v, vz = c.vz ?? -Math.cos(c.h) * c.v, hl = halfOf(c), beside = (c.x - s.x) * Math.sin(s.h) - (c.z - s.z) * Math.cos(s.h) < 2.5 && Math.hypot(c.x - s.x, c.z - s.z) < 8; // never brake for a car alongside: both would, for ever
      for (let t = 0; t < TICKS && m < MEET; t++) {
        const T = (t + 1) * DT, dx = c.x + vx * T - PX[t], dz = c.z + vz * T - PZ[t], a = dx * FX[t] + dz * FZ[t]; if (Math.abs(a) > 3.8 + hl) continue;
        const cs = Math.abs(Math.cos(c.h - PH[t])), sn = Math.sqrt(1 - cs * cs), len = 2.8 - 0.5 * urge + hl * cs + sn; if (Math.abs(a) > len) continue;
        const along = Math.max(0, vx * FX[t] + vz * FZ[t]); MC[m] = e; MT[m] = t; MB[m] = dz * FX[t] - dx * FZ[t]; MN[m] = 2.45 - 0.45 * urge + sn * (hl - 1); ML[m++] = beside ? 99 : Math.sqrt(along * along + 2 * 8 * Math.max(0, PS[t] - along * T - len)); // side offset, room needed, speed that still stops short
      }
    }
    for (const o of wide) {
      let cost = Math.abs(o) * 0.12 + Math.abs(o - was) * 0.16 + Math.abs(o - lat0) * 0.05, lim = 99, hit = -1;
      for (let e = 0; e < m; e++) {
        if (MC[e] === hit) continue; const t = MT[e], T = (t + 1) * DT, q = PI[t], b = Math.abs(MB[e] - clamp(lat0 + clamp(o - lat0, -rate * T, rate * T), L.lo[q], L.hi[q])); if (b > MN[e] + 0.7) continue;
        if (b > MN[e]) cost += 0.6 / (T + 0.3); else { cost += 26 / (T + 0.25); lim = Math.min(lim, ML[e]); hit = MC[e]; } // only the first meeting with a car counts
      }
      if (cost < best) { best = cost; want = o; limit = lim; }
    }
    limit = Math.max(limit, 4 * urge);
  }
  const clear = (j, cars) => { for (const o of cars) if (o !== s && Math.hypot(o.x - L.x[j], o.z - L.z[j]) < 13) return false; return true; };
  // Same as the player's reset key: back on the line, standing, never further ahead.
  function rescue(cars) { for (let q = 0; q < 40; q++) { if (L.open && i - q * 3 < 0) break; const j = L.id(i - q * 3); if (!clear(j, cars)) continue; Object.assign(s, createCarState({ x: L.x[j], z: L.z[j], h: L.h[j] }), { v: 0 }); i = j; aim = want = 0; stuck = back = tries = lost = 0; api.rescues++; return; } }
  const api = { s, inp, rescues: 0, get index() { return i; }, get offset() { return off(i); },
    // cars: everybody on the road; pace: target speed multiplier (mild rubber band); cruise: speed cap, e.g. after the finish
    think(dt, cars, { wet = 0, held = false, pace = 1, cruise = 99 } = {}) {
      if (!prof || Math.abs(wet - wetAt) > 0.08) { wetAt = wet; prof = speeds(L, { corner: skill.corner * k * k, brake: skill.brake, wet, grip: tune.grip, top: 90 }); }
      clock += dt; i = nearest(L, s.x, s.z, i); const lat = off(i), v = s.speed;
      if (held) { aim = want = lat; inp.throttle = inp.brake = inp.steer = 0; inp.hand = 1; }
      else {
        inp.hand = 0; idle = Math.abs(v) < 2.5 ? idle + dt : Math.max(0, idle - dt * 1.5); if ((wait -= dt) <= 0) { wait = skill.plan; plan(cars); }
        const rate = Math.min(6.5, 1.2 + 0.2 * Math.abs(v)); aim += clamp(want - aim, -rate * dt, rate * dt);
        const tyres = LIMITS.lat * (1 - (1 - LIMITS.wetLat) * wet) * tune.grip; // m/s2 the tyres give
        // Pure pursuit from where the car will be once the steering has answered (wheel, yaw and tyres each lag a little).
        const lag = 0.24, px = s.x + s.vx * lag, pz = s.z + s.vz * lag, ph = s.h + s.yaw * lag, D = clamp(4.5 + 0.32 * Math.abs(v), 7, 36), j = L.id(i + Math.round((D + Math.abs(v) * lag) / STEP));
        const wob = skill.wobble * Math.sin(clock * 0.7) * Math.sin(clock * 0.31 + 2), o = clamp(aim + wob, L.lo[j], L.hi[j]), tx = L.x[j] + Math.cos(L.h[j]) * o - px, tz = L.z[j] + Math.sin(L.h[j]) * o - pz;
        const al = wrap(Math.atan2(tx, -tz) - ph), bend = (2 * Math.sin(clamp(al, -1.5, 1.5))) / Math.max(5, Math.hypot(tx, tz)); inp.steer = clamp(Math.atan(2.8 * bend) / Math.min(0.6 / (1 + (Math.abs(v) / 17) ** 1.5), Math.atan((1.12 * tyres * 2.8) / Math.max(16, v * v))), -1, 1); // full lock as in stepCar
        const ahead = L.id(i + 1 + Math.round((Math.abs(v) * 0.12) / STEP)), end = L.open ? Math.sqrt(2 * 8 * Math.max(0, L.len - i * STEP - 25)) : 99, band = Math.min(pace, Math.sqrt(1 / Math.max(0.5, skill.corner * k * k)));
        const grip = Math.sqrt((tyres * (0.4 + 0.6 * skill.corner)) / Math.max(1e-3, Math.abs(bend))); // off the line the bend is tighter than planned: slow down for the one actually driven
        const target = Math.min(grip, prof[ahead] * band * (Math.abs(al) > 1 ? 0.3 : 1), limit, cruise, end), e = target - v;
        inp.throttle = e > 0.4 ? skill.power * k * Math.min(1, 0.3 + e * 0.5) * Math.min(1.04, pace) : 0; inp.brake = e < -0.6 ? Math.min(1, -e * 0.3) : 0; if (target < 0.6 && v < 1) { inp.throttle = 0; inp.brake = 0; inp.hand = 1; }
        // Wedged against something: back out with the wheel turned the other way; after two attempts, or far from the road, start again from the line.
        lost = Math.abs(lat) > 22 || Math.abs(wrap(s.h - L.h[i])) > 2.2 ? lost + dt : 0; stuck = Math.abs(v) < 1.2 && cruise > 90 ? stuck + dt : Math.max(0, stuck - dt * 2);
        if (back > 0) { back -= dt; inp.throttle = 0; inp.brake = 1; inp.steer = -Math.sign(al || 1); } else if (stuck > (limit < 4 ? 4 : 1.4)) { stuck = 0; back = 1.1; if (++tries > 2) rescue(cars); } else if (v > 12) tries = 0;
        if (lost > 3) rescue(cars);
      }
      return inp;
    },
    update(dt, cars, o = {}) { api.think(dt, cars, o); const wet = o.wet || 0;
      near.length = 0; for (const o of cars) if (o !== s && Math.abs(o.x - s.x) < 14 && Math.abs(o.z - s.z) < 14) near.push(o);
      const wheel = s.wheel, n = Math.ceil(dt * 120 - 1e-6); for (let q = 0; q < n; q++) stepCar(s, inp, dt / n, wet, tune); s.wheel = wheel; // whole frame time like the player's car; the loop spins the wheels of every extra car
      if (near.length) collideCars(s, near, halfOf); s.v = s.speed; return s;
    } };
  return api;
}
