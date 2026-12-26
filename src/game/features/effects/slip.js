// How hard a car's rear tyres are sliding, from its motion alone: works for the player, for AI cars that use stepCar and for ones that only report x, z, h, v, vx, vz.
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const createSlip = () => ({ mark: 0, smoke: 0, lat: 0, long: 0, v: null, acc: 0 }); // mark, smoke: 0..1
export function wheelSlip(m, s, dt, hand = 0) {
  if (dt <= 0) return m;
  const sn = Math.sin(s.h), cs = Math.cos(s.h), vx = s.vx || 0, vz = s.vz || 0, still = !vx && !vz && s.v;
  const long = still ? s.v : vx * sn - vz * cs, lat = still ? 0 : vx * cs + vz * sn, sp = Math.hypot(long, lat);
  const a = m.v === null ? 0 : Math.max(-40, Math.min(40, (Math.abs(long) - m.v) / dt)); m.v = Math.abs(long); m.acc += (a - m.acc) * Math.min(1, dt * 14); // smoothed: one contact is not a locked wheel
  const slide = sp > 2 ? ss(1.4, 4.6, Math.abs(lat)) : 0, lock = s.brake && sp > 5 ? ss(10.5, 16, -m.acc) : 0, drag = hand && sp > 3 ? 1 : 0, spin = long > 0.3 && !s.brake ? ss(8.5, 11, m.acc) * (1 - ss(4, 9, long)) : 0;
  m.lat = lat; m.long = long; m.mark = Math.max(slide, lock * 0.5, drag * 0.65, spin * 0.55);
  m.smoke = Math.max(ss(2.4, 7, Math.abs(lat)), lock * 0.22 * ss(10, 30, sp), drag * 0.4 * ss(5, 22, sp), spin * 0.35); return m;
}
// Shares one spawn budget (puffs per second) between the cars that want smoke: the player's part is never cut below half.
export function shareBudget(want, total) { let rest = 0; for (let i = 1; i < want.length; i++) rest += want[i]; const own = want[0] || 0, forAI = Math.max(total - own, total * 0.5), k = rest > forAI ? forAI / rest : 1; for (let i = 1; i < want.length; i++) want[i] *= k; if (want.length) want[0] = Math.min(own, Math.max(total * 0.5, total - rest * k)); return want; }
