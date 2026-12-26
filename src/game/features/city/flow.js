// How the city feels about your driving (pure): -1 hushed after a crash, 0 indifferent, 1 fully with you. Builds over half a minute of flowing, clean driving and is lost in an instant.
export const RISE = 1 / 34, FALL = 1 / 14, WAKE = 1 / 7, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const start = () => ({ mood: 0, calm: 0 });
export function step(s, dt, { v = 0, slide = 0, near = 0 }) { // v m/s, slide 0..1 (tyres letting go), near: metres to a car brushed past
  if (s.calm > 0) { s.calm -= dt; return s.mood; } if (s.mood < 0) return (s.mood = Math.min(0, s.mood + WAKE * dt));
  const go = clamp((v - 8) / 8, 0, 1); s.mood = clamp(s.mood + (go > 0 ? RISE * go * (1 - 0.7 * slide) * (near ? 1.5 : 1) : -FALL * clamp(1 - v / 8, 0, 1)) * dt, 0, 1); return s.mood;
}
export function crash(s, lost) { // lost: speed given up, m/s
  if (lost < 1.5) return s.mood; if (lost < 5) return (s.mood = s.mood > 0 ? s.mood * (1 - lost / 8) : s.mood); s.mood = -clamp(0.45 + lost / 25, 0, 1); s.calm = 2 + lost / 12; return s.mood;
}
