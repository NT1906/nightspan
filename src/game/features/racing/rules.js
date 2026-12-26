// Race bookkeeping (pure): gates in order, laps, distance covered, hints.
import { crossed, wrap } from './circuits.js'; import { STEP } from './line.js';
// Follows one car. The start line is gate 0 and is crossed once at the start and once per lap.
export function createTracker(c, L, laps, p) {
  const G = c.gates.length, total = c.open ? G : laps * G + 1, A = { i: 0, j: 0, d: 0 }, B = { i: 0, j: 0, d: 0 }; let x = p.x, z = p.z, off = 0, wrong = 0, away = 0, missed = 0;
  const abs = (n) => (n < 0 ? L.start - 70 / STEP : L.gate[n % G] + Math.floor(n / G) * L.n); // sample number of the n-th gate, counted over all laps
  function search(from, to, best) { best.d = 1e12; for (let i = Math.round(from); i <= to; i++) { if (L.open && (i < 0 || i >= L.n)) continue; const j = ((i % L.n) + L.n) % L.n, d = (L.x[j] - x) ** 2 + (L.z[j] - z) ** 2; if (d < best.d) { best.d = d; best.i = i; best.j = j; } } best.d = Math.sqrt(best.d); }
  const T = { n: 0, laps, total, G, done: false, time: 0, progress: 0, hint: '', splits: [], // splits[n]: when gate n was crossed
    get gate() { return T.done ? null : c.gates[T.n % G]; }, get after() { return T.n + 1 < total ? c.gates[(T.n + 1) % G] : null; }, get lap() { return Math.max(0, Math.floor((T.n - 1) / G)); }, get last() { return T.n ? c.gates[(T.n - 1) % G] : null; },
    // Returns 'gate', 'lap', 'finish' or '' for this frame.
    update(car, t, dt) {
      let ev = ''; const x0 = x, z0 = z; x = car.x; z = car.z; if (T.done) return ev;
      const u = crossed(T.gate, x0, z0, x, z); if (u) { t -= dt * (1 - u); /* the moment on the line, not the end of the frame */ T.n++; T.splits.push(t); ev = T.n >= total ? 'finish' : T.n > 1 && (T.n - 1) % G === 0 ? 'lap' : 'gate'; if (ev === 'finish') { T.done = true; T.time = t; T.progress = abs(total - 1) * STEP; T.hint = ''; return ev; } }
      search(abs(T.n - 1), abs(T.n), A); T.progress = A.i * STEP; off = A.d;
      const v = Math.hypot(car.vx || 0, car.vz || 0), dir = v > 6 ? Math.cos(wrap(Math.atan2(car.vx, -car.vz) - L.h[A.j])) : 1;
      wrong = off < 25 && dir < -0.4 ? wrong + dt : 0; away = off > 32 ? away + dt : 0;
      search(abs(T.n) + 10, abs(T.n) + 90, B); missed = B.d < 9 && B.d < off - 6 && T.n + 1 < total ? missed + dt : 0;
      T.hint = missed > 0.3 ? 'missed' : wrong > 0.7 ? 'wrong' : away > 1.2 ? 'away' : ''; return ev;
    },
    jump(q) { x = q.x; z = q.z; wrong = away = missed = 0; T.hint = ''; }, // after a reset: do not count gates between the two places
  };
  return T;
}
// Order: finished cars by time, then distance covered.
export const ranking = (list) => list.slice().sort((a, b) => (a.done && b.done ? a.time - b.time : a.done ? -1 : b.done ? 1 : b.progress - a.progress));
export const fmt = (t) => { const c = Math.floor(t * 100 + 1e-6); return `${Math.floor(c / 6000)}:${((c % 6000) / 100).toFixed(2).padStart(5, '0')}`; };
const PRIZE = [1000, 650, 400, 200, 100, 50], LEVEL = { easy: 0.7, medium: 1, hard: 1.5 };
export const prize = (c, laps, level, place) => Math.round(((PRIZE[place - 1] || 0) * LEVEL[level] * Math.min(3, 0.5 + (c.len * laps) / 5000)) / 10) * 10;
