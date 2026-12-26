// Recipes: what a slide, a scrape, a crash or a broken lamp post throws into the pools of particles.js.
import { SMOKE, WATER, DUST, SPARK, CHIP, FLAME } from './particles.js'; import { groundY } from '../../../../shared/layout.js';
const R = Math.random, S = (a) => (R() - 0.5) * 2 * a;
// Colours of what street furniture is made of (linear). Unknown kinds use dark painted metal.
const BITS = { tree: [0.05, 0.06, 0.025], plant: [0.05, 0.07, 0.025], planter: [0.2, 0.17, 0.14], bin: [0.05, 0.07, 0.06], bench: [0.16, 0.09, 0.045], cone: [0.55, 0.13, 0.02], barrier: [0.5, 0.45, 0.4], sign: [0.4, 0.4, 0.38], bollard: [0.12, 0.12, 0.12], glass: [0.3, 0.36, 0.36], shelter: [0.3, 0.36, 0.36], box: [0.3, 0.05, 0.03], news: [0.25, 0.12, 0.03] };
const colour = (k) => { const s = String(k || '').toLowerCase(); for (const n in BITS) if (s.includes(n)) return BITS[n]; return [0.09, 0.09, 0.095]; };
export function recipes(P) {
  const { soft, hard } = P;
  return {
    // one puff from a tyre: c = {vx, vz} of the car, k = how hard it slides, wet 0..1
    tyre(now, x, y, z, vx, vz, k, wet, big) {
      if (R() < wet) { const s = 0.22 + 0.2 * R(); soft.add(now - R() * 0.02, x + S(0.12), y + 0.08, z + S(0.12), vx * (0.42 + 0.3 * R()) + S(1.3), 0.7 + (1.2 + 1.6 * k) * R(), vz * (0.42 + 0.3 * R()) + S(1.3), (0.5 + 0.45 * R()), s, (0.9 + 0.7 * R()) * big, (0.10 + 0.16 * k) * (0.7 + 0.6 * R()), WATER, R(), R(), S(0.8), 0); return; }
      soft.add(now - R() * 0.02, x + S(0.1), y + 0.07, z + S(0.1), vx * (0.16 + 0.22 * R()) + S(0.7), 0.15 + 0.5 * R() * (0.4 + k), vz * (0.16 + 0.22 * R()) + S(0.7), 0.95 + 1.1 * R() * (0.5 + 0.5 * k), 0.16 + 0.1 * R() + Math.min(0.24, 0.008 * Math.hypot(vx, vz)) * big, (0.75 + 0.85 * R() * (0.4 + 0.6 * k)) * big, (0.07 + 0.25 * k) * (0.7 + 0.6 * R()) / big, SMOKE, R(), R(), S(0.7), 0);
    },
    dust(now, x, y, z, vx, vz, n, a = 0.16, s = 0.8) { for (let i = 0; i < n; i++) soft.add(now, x + S(0.2), y + S(0.15), z + S(0.2), vx * 0.25 * R() + S(1), 0.2 + 0.6 * R(), vz * 0.25 * R() + S(1), 0.7 + 0.8 * R(), 0.14, s * (0.6 + 0.6 * R()), a * (0.6 + 0.6 * R()), DUST, R(), R(), S(0.6), 0); },
    // n sparks from (x,y,z), flying along the car's motion and away from the wall (nx, nz)
    sparks(now, x, y, z, vx, vz, nx, nz, n) {
      for (let i = 0; i < n; i++) { const f = 0.25 + 0.75 * R(), o = 0.3 + 3.2 * R() * R(), h = R(); hard.add(now - R() * 0.016, x + S(0.06), y + S(0.12), z + S(0.06), vx * f + nx * o + S(1.1), -0.6 + 3.6 * h * h + S(0.6), vz * f + nz * o + S(1.1), 0.18 + 0.62 * R() * R(), 0.0022 + 0.0022 * R(), 0.5 + 0.7 * R(), 0.25 + 0.25 * R(), SPARK, 0, 0, 0, 0); }
    },
    chips(now, x, y, z, vx, vz, n, kind, spread = 1.6) {
      const c = colour(kind); for (let i = 0; i < n; i++) { const f = 0.2 + 0.65 * R(), b = 1 + 0.8 * R(), s = R(); hard.add(now, x + S(0.25), y + S(0.25), z + S(0.25), vx * f + S(spread), 0.6 + 2.8 * R(), vz * f + S(spread), 1.3 + 1.4 * R(), 0.012 + 0.045 * s * s, 0, 0.2 + 0.15 * R(), CHIP, c[0] * b, c[1] * b, c[2] * b, R()); }
    },
    flame(now, x, y, z, dx, dy, dz, w, I) { hard.add(now, x, y, z, dx, dy, dz, 0.001, w, I, R(), FLAME, 0, 0, 0, 0); },
    ground: groundY,
  };
}
