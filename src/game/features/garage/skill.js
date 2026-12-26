// Recognises skilled driving (pure): drifts, near misses and sustained speed build a chain; the chain is banked after a calm moment and lost in a hard hit.
// createSkills({score(kind, points, combo), bank(total, combo), lost(total)}).step(dt, car, cars, halfLen)
export const RULES = {
  drift: { speed: 9, angle: 0.14, min: 0.5, grace: 0.4, rate: 5, tire: 6 }, // m/s, rad, s, s, points per metre at a small angle, seconds until a drift pays less and less (no endless doughnuts)
  near: { speed: 14, rel: 9, gap: 1.05, again: 6 }, // own and relative m/s, metres between the bodies, seconds before the same car counts again
  fast: { speed: 50, warm: 1.5, rate: 18, chunk: 4 }, // m/s (180 km/h), s, points/s, s
  calm: 4, // seconds without anything new before the chain is banked
  hard: 4, // m/s lost in a hit that breaks the chain
  steps: [1, 2, 3, 5, 8], // number of tricks needed for x1, x2, x3 ...
};
const MAX = 256, BODY = 1.9; // most cars followed at once; two bodies touch when their centre lines are 1.9 m apart (shared/physics.js)
export function createSkills(on = {}) {
  const D = RULES.drift, N = RULES.near, F = RULES.fast, min = new Float32Array(MAX).fill(99), rel = new Float32Array(MAX), last = new Float32Array(MAX).fill(-99), onc = new Uint8Array(MAX), seen = new Uint8Array(MAX);
  const s = { time: 0, pot: 0, tricks: 0, combo: 1, calm: 0, kind: '', live: 0, drifting: false, angle: 0, fast: false, near: 0 }; // near: near misses in this step
  let drift = 0, dpts = 0, slack = 0, fast = 0, fpts = 0, bump = -9;
  const comboFor = (n) => { let c = 1; while (c < RULES.steps.length && n >= RULES.steps[c]) c++; return c; };
  const commit = (kind, pts, trick) => { if (trick) s.tricks++; s.combo = comboFor(s.tricks); s.pot += pts; s.kind = kind; s.calm = 0; on.score?.(kind, pts, s.combo); };
  const endDrift = () => { if (drift >= D.min) commit('drift', Math.round(dpts), true); drift = dpts = 0; };
  const endFast = () => { if (fpts >= 1) commit('speed', Math.round(fpts), false); fpts = 0; };
  const clear = () => { drift = dpts = fast = fpts = 0; s.pot = s.tricks = s.calm = s.live = 0; s.combo = 1; s.kind = ''; s.drifting = s.fast = false; for (let i = 0; i < MAX; i++) if (seen[i]) { seen[i] = 0; min[i] = 99; } };
  const bank = () => { endDrift(); endFast(); const total = Math.round(s.pot * s.combo), c = s.combo; clear(); if (total > 0) on.bank?.(total, c); return total; };
  return {
    state: s, bank, clear,
    hit(lost) { // a brush only ends the trick in progress; a real crash costs the chain
      bump = s.time; if (lost < RULES.hard) { drift = dpts = 0; return false; }
      const total = Math.round((s.pot + dpts + fpts) * s.combo); clear(); if (total > 0) on.lost?.(total); return total > 0;
    },
    step(dt, car, cars, halfLen) {
      if (!(dt > 0)) return; s.time += dt; s.near = 0;
      const fx = Math.sin(car.h), fz = -Math.cos(car.h), v = Math.hypot(car.vx, car.vz), vf = car.vx * fx + car.vz * fz, vl = Math.abs(car.vz * fx - car.vx * fz), t = s.time;
      s.angle = v > 3 ? Math.atan2(vl, vf) : 0; s.drifting = v > D.speed && s.angle > D.angle && s.angle < 1.75;
      if (s.drifting) { slack = 0; drift += dt; dpts += dt * v * D.rate * (0.6 + 1.6 * Math.min(0.9, s.angle)) * (drift < D.tire ? 1 : D.tire / drift) ** 2; }
      else if (drift > 0 && (slack += dt) > D.grace) endDrift();
      if (v > F.speed) { fast += dt; if (fast > F.warm) { fpts += dt * F.rate * (1 + (v - F.speed) / 15); if (fpts > F.rate * F.chunk) endFast(); } } else if (fast > 0) { fast = 0; endFast(); }
      s.fast = fast > F.warm;
      // Near misses: remember the smallest gap while a car is close and judge it once the car is clearly moving away again.
      for (let i = 0; i < cars.length; i++) {
        const o = cars[i], id = o.id ?? i, dx = car.x - o.x, dz = car.z - o.z; if (id >= MAX) continue;
        const far = dx * dx + dz * dz > 200; if (far && !seen[id]) continue;
        let gap = 99; if (!far) { const ox = Math.sin(o.h), oz = -Math.cos(o.h), hl = (halfLen ? halfLen(o) : 2.3) - 0.9;
          for (let k = -1.4; k < 2; k += 1.4) { const ax = dx + fx * k, az = dz + fz * k, a = Math.max(-hl, Math.min(hl, ax * ox + az * oz)); gap = Math.min(gap, Math.hypot(ax - ox * a, az - oz * a) - BODY); }
          if (gap < min[id]) { min[id] = gap; seen[id] = 1; rel[id] = Math.hypot(car.vx - ox * o.v, car.vz - oz * o.v); onc[id] = fx * ox + fz * oz < -0.5 && o.v > 3 ? 1 : 0; } }
        if (seen[id] && (far || gap > min[id] + 1.2)) {
          const g = min[id]; seen[id] = 0; min[id] = 99;
          if (g < N.gap && g > -0.35 && v > N.speed && rel[id] > N.rel && t - last[id] > N.again && t - bump > 0.8) { last[id] = t; s.near++; commit('nearmiss', Math.round(((90 + 90 * (1 - Math.max(0, g) / N.gap) + Math.min(60, rel[id])) * (onc[id] ? 1.4 : 1)) / 10) * 10, true); }
        }
      }
      s.live = (drift >= D.min ? dpts : 0) + fpts; if (drift >= D.min) s.kind = 'drift'; else if (s.fast) s.kind = 'speed';
      if (s.pot > 0 || s.live > 0) { if (drift > 0 || s.fast) s.calm = 0; else if ((s.calm += dt) > RULES.calm) bank(); }
    },
  };
}
