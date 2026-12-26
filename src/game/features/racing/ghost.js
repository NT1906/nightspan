// Lap recording (pure): position and heading 12.5 times a second, kept as base64 text (about 8 kB for a 90 s lap).
import { wrap } from './circuits.js';
export const RATE = 12.5, KX = 20, KZ = 16, KH = 10000; const MAX = 480 * RATE; // no ghost for laps over 8 minutes
export function createRecorder() {
  let d = [], n = 0, full = false; const p = { x: 0, z: 0, h: 0, t: -1 };
  return { reset() { d = []; n = 0; full = false; p.t = -1; }, get ok() { return n > 10 && !full; },
    // t: time since the lap began. Slow frames may owe more than one sample.
    update(c, t) { if (n > MAX) { full = true; return; } 
      // Samples lie exactly on the clock, between two frames; otherwise the ghost would jitter by up to a frame's travel.
      for (; n / RATE <= t && n <= MAX; n++) { const u = p.t < 0 || t <= p.t ? 1 : Math.max(0, Math.min(1, (n / RATE - p.t) / (t - p.t))); d.push(Math.round((p.x + (c.x - p.x) * u) * KX), Math.round((p.z + (c.z - p.z) * u) * KZ), Math.round(wrap(p.h + wrap(c.h - p.h) * u) * KH)); }
      p.x = c.x; p.z = c.z; p.h = c.h; p.t = t; },
    pack() { const b = new Uint8Array(Int16Array.from(d).buffer); let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s); } };
}
export function openGhost(text) {
  let a; try { const s = atob(text), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); a = new Int16Array(b.buffer, 0, Math.floor(b.length / 6) * 3); } catch { return null; } const n = a.length / 3; if (n < 2) return null;
  // Fills o with the pose at time t; false once the recording is over.
  return { n, len: (n - 1) / RATE, at(t, o) {
    const u = Math.max(0, Math.min(n - 1.001, t * RATE)), i = Math.floor(u), f = u - i, p = Math.max(0, i - 1), q = Math.min(n - 1, i + 2), g = (k, s) => { const y0 = a[p * 3 + k] / s, y1 = a[i * 3 + k] / s, y2 = a[(i + 1) * 3 + k] / s, y3 = a[q * 3 + k] / s; return y1 + 0.5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0))); }; // Catmull-Rom hides the coarse steps
    const jump = Math.hypot(a[i * 3 + 3] - a[i * 3], a[i * 3 + 4] - a[i * 3 + 1]) > 250; // the driver used the reset key here
    const h0 = a[i * 3 + 2] / KH, h1 = a[i * 3 + 5] / KH; o.v = jump ? 0 : (Math.hypot((a[i * 3 + 3] - a[i * 3]) / KX, (a[i * 3 + 4] - a[i * 3 + 1]) / KZ) * RATE); o.x = jump ? a[i * 3] / KX : g(0, KX); o.z = jump ? a[i * 3 + 1] / KZ : g(1, KZ); o.h = h0 + wrap(h1 - h0) * f; return t * RATE <= n - 1;
  } };
}
