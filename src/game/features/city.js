// The city reacts to you (solo): drive smoothly and signals ahead turn green, windows light up around you and the music builds; crash, and it all falls quiet for a while. Rules: city/flow.js.
// Windows read G.uMood in the facade shader, signals ask shared/traffic.js GREEN (visible lamps and traffic alike), the music reads game.mood.
import { start, step, crash } from './city/flow.js'; import { GREEN, signalNodes } from '../../../shared/traffic.js'; import { G } from '../../render/globals.js';
export default function create(game) {
  const s = start(), U = G.uMood.value, nodes = signalNodes; let shown = 0, look = 0, told = 0; game.mood = 0; const on = () => !game.online && (game.settings.city ?? true);
  game.on('hit', (h) => { if (on()) crash(s, h.lost); }); game.on('smash', (e) => { if (on() && e.speed > 12) crash(s, 2.5); }); game.on('reset', () => { s.mood = Math.max(0, s.mood * 0.5); s.calm = 0; GREEN.clear(); }); game.on('mode', () => GREEN.clear()); game.on('setting', ({ k }) => { if (k === 'city') { s.mood = 0; GREEN.clear(); } });
  // The next crossing on the road you are on goes green as you come near: crossing traffic gets its amber first.
  function lights(c, now) {
    for (const [k, g] of GREEN) if (now > g.until) GREEN.delete(k); const fx = Math.sin(c.h), fz = -Math.cos(c.h), ns = Math.abs(fz) > Math.abs(fx), sg = Math.sign(ns ? fz : fx); if (Math.abs(ns ? fz : fx) < 0.9) return; const reach = 60 + 110 * s.mood;
    for (const n of nodes) { const a = (ns ? n.z - c.z : n.x - c.x) * sg, b = Math.abs(ns ? n.x - c.x : n.z - c.z); if (a < 6 || a > reach || b > 15) continue; const g = GREEN.get(n.k); if (g && g.ns === ns) g.until = now + 5; else if (!g) GREEN.set(n.k, { ns, from: now, until: now + 5 }); }
  }
  return { order: 20, update(dt, f) {
    const c = game.car; if (f.sdt > 0) { if (on()) step(s, f.sdt, { v: Math.hypot(c.vx, c.vz), slide: c.drift || 0 }); else s.mood = 0; if ((look -= f.sdt) <= 0) { look = 0.25; if (s.mood > 0.3 && !game.mode && on()) lights(c, f.now); } }
    game.mood = s.mood; shown += (s.mood - shown) * (1 - Math.exp(-dt * (s.mood < shown ? 5 : 1.2))); U.set(c.x, c.z, 80 + 190 * Math.abs(shown), shown);
    if (s.mood > 0.6 && !told && !game.mode) { told = 1; if (!game.store.get('citytold', false)) { game.store.set('citytold', true); game.toast('Smooth driving: the city is with you', { ms: 3200 }); } }
  } };
}
