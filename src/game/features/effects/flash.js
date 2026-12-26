// Lightning timing (pure): one soft double flash every 8-20 s of storm, brightness 0..1. Two gentle pulses 0.24 s apart stay far below the three flashes a second that can trigger seizures.
const pulse = (t, up, down) => (t <= 0 ? 0 : t < up ? t / up : Math.exp(-(t - up) / down));
export const flashAt = (t) => (t < 0 || t > 2.2 ? 0 : Math.min(1, 0.7 * pulse(t, 0.07, 0.11) + 0.92 * pulse(t - 0.24, 0.09, 0.3)) * Math.min(1, Math.max(0, (2.2 - t) / 0.6)));
export function createStorm(rand = Math.random) {
  const s = { wait: 5 + 7 * rand(), t: -1, k: 0, az: 0, near: 0, strike: null }; // strike: set for the one step in which a flash begins
  s.step = (dt, on) => {
    s.strike = null; if (s.t >= 0) { s.t += dt; if (s.t > 2.2) s.t = -1; } s.k = s.t < 0 ? 0 : flashAt(s.t) * (0.45 + 0.55 * s.near);
    if (!on) { s.wait = Math.max(s.wait, 4); return s; } if ((s.wait -= dt) > 0) return s;
    s.wait = 8 + 12 * rand(); s.t = 0; s.az = rand() * 2 * Math.PI; s.near = rand(); const km = 0.7 + 2.9 * (1 - s.near); s.strike = { delay: km / 0.343, near: s.near }; return s;
  };
  s.clear = () => { s.t = -1; s.k = 0; s.wait = 8; };
  return s;
}
