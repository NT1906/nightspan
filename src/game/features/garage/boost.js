// Boost meter (pure). It is kept in seconds, so a bigger tank holds more but does not fill faster.
export const FILL = { drift: 0.55, fast: 0.12, drive: 0.03, near: 0.5 }; // seconds of boost per second of drifting / high speed / plain driving, and per near miss
export const TOP_GAIN = 1.04, TOP = 78; // while boosting the engine runs on a little further; TOP matches shared/physics.js
export function createBoost() {
  const b = { sec: 0, on: false, push: 0, empty: false };
  // Returns the extra acceleration for this frame. It fades in and out quickly, so the car never lurches, and runs out towards the top speed.
  b.step = (dt, { held, throttle, v, drifting, fast, near }, { tank, push, top }) => {
    if (dt > 0) {
      b.sec = Math.min(tank, b.sec + near * FILL.near + (b.on || v < 12 ? 0 : dt * (drifting ? FILL.drift : fast ? FILL.fast : FILL.drive)));
      if (!held) b.empty = false; b.on = !!held && throttle > 0 && !b.empty && b.sec > (b.on ? 0 : 0.2);
      if (b.on && (b.sec -= dt) <= 0) { b.sec = 0; b.on = false; b.empty = true; } // empty: let go of the button before it fires again
      b.push += (+b.on - b.push) * (1 - Math.exp(-dt * (b.on ? 9 : 6))); if (!b.on && b.push < 0.01) b.push = 0;
    }
    return push * b.push * Math.max(0, Math.min(1, (TOP * top - v) / 16));
  };
  return b;
}
