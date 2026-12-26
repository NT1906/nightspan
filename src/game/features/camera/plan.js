// Cuts a recorded drive into camera shots before it is shown, so jumping about in the clip always gives the same picture. Pure.
// at(t) -> {x, y, z, h, v}. space: see space.js. crowded(x, z, r): street furniture stands within r metres. Shots: {kind, t0, t1, x?, y?, z?, side}
import { blockAt, deckY, groundY, BRIDGE } from '../../../../shared/layout.js';
const RIDES = ['low', 'high', 'wheel', 'tail'];
export function planShots(at, start, end, space, crowded = () => false) {
  const out = [], a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 }; let t = start, ride = 0, want = true, side = 1;
  const offRoad = (x, z) => (Math.abs(z) < 900 ? Math.abs(x) > BRIDGE.halfWidth + 0.7 && Math.abs(x) < 16.4 : !!blockAt(x, z));
  // A post or a signal right in front of the lens, on the way to where the car comes closest.
  const behind = (x, z, m) => { const d = Math.hypot(m.x - x, m.z - z) || 1; for (let k = 1.6; k < Math.min(d - 2, 8); k += 0.8) if (crowded(x + ((m.x - x) / d) * k, z + ((m.z - z) / d) * k, 0.45 + k * 0.1)) return true; return false; };
  // Seconds the car stays in clear view of a fixed camera, from t on.
  const sees = (x, y, z, t) => { let u = t; for (; u < end && u < t + 6; u += 0.2) { const c = at(u), d = Math.hypot(c.x - x, c.z - z); if (d < 2.6) return 0; if (d > 55) break; a.x = x; a.y = y; a.z = z; b.x = c.x; b.y = c.y + 0.9; b.z = c.z; if (space.clip(a, b, 0.25) < 1) break; } return u - t; };
  while (t < end - 0.05) {
    const c = at(t); let cut = end; for (let u = t, q = c; u < end; u += 0.1) { const n = at(u); if (Math.hypot(n.x - q.x, n.z - q.z) > 14) { cut = u; break; } q = n; } // never hold a shot over a reset
    let best = null; if (want && c.v > 6) for (const ahead of [1.5, 1, 2.1]) { const m = at(Math.min(end, t + ahead)), rx = Math.cos(m.h), rz = Math.sin(m.h); for (const s of [side, -side]) for (const off of [8, 10.5, 13, 6.5, 16, 19]) {
      let x = m.x + rx * s * off, z = m.z + rz * s * off; if (Math.abs(z) < 900) { if (off !== 8) continue; x = Math.sign(x || 1) * 15.4; z = (Math.floor(z / 15) + 0.5) * 15; } /* over the railing, between two hangers */ if (!offRoad(x, z) || crowded(x, z, 1.3) || behind(x, z, m)) continue; const y = (Math.abs(z) < 900 ? deckY(z) + 1.5 : groundY(x, z)) + (out.length % 4 === 2 ? 3.4 : 1.15); b.x = x; b.y = y; b.z = z; if (space.inside(b, 0.7)) continue;
      const len = sees(x, y, z, t); if (!best || len > best.len + 0.5) best = { len, x, y, z, side: s }; } if (best?.len > 3.5) break; }
    let len; if (best && best.len >= 1.8) { len = Math.min(best.len, 5.5); out.push({ kind: 'side', t0: t, t1: 0, x: best.x, y: best.y, z: best.z, side: best.side }); side = -best.side; want = false; }
    else { const k = c.v < 3 ? 'orbit' : RIDES[ride++ % RIDES.length]; len = 3.8; if (k === 'orbit') while (len < 9 && t + len < end && at(t + len).v < 5) len += 0.2; out.push({ kind: k, t0: t, t1: 0, side }); side = -side; want = true; }
    let stop = Math.min(cut, t + len, end); if (end - stop < 1.2 && cut >= end) stop = end; out.at(-1).t1 = stop; t = Math.max(stop, t + 0.1);
  }
  return out;
}
