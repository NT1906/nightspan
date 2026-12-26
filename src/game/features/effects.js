// Driving effects: tyre marks, tyre smoke or water, sparks, bits, exhaust flame, lightning. Everything is pooled (four draw calls, only while something is alive) and works for the player and for game.actors.
import { createMarks } from './effects/marks.js'; import { createParticles, TAILS } from './effects/particles.js'; import { recipes } from './effects/emit.js'; import { createSlip, wheelSlip, shareBudget } from './effects/slip.js'; import { createStorm } from './effects/flash.js'; import { createBodyRain } from './effects/bodyrain.js';
import { groundY, collideWorld, deckSlope } from '../../../shared/layout.js';
const MAX = 6, REACH = 130, WHEEL = { x: 0.79, z: 1.527 }; // cars with effects at once, metres from the camera, rear wheel offsets
export default (game) => {
  const { ctx } = game, marks = createMarks(ctx), parts = createParticles(ctx), make = recipes(parts), drops = createBodyRain(ctx, game), storm = createStorm(), calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), mem = new WeakMap(), hero = car();
  let now = 0, boost = false, flameT = 0, hits = [], scrape = 0; const live = [], want = [];
  function car() { return { slip: createSlip(), due: 0, px: null, pz: 0, ph: 0, tracks: [marks.track(), marks.track()] }; }
  const wheel = (s, h, side, x = s.x, z = s.z) => { const sn = Math.sin(h), cs = Math.cos(h), own = s === game.car, hx = own ? game.spec.wheel.x : s.wid ? s.wid * 0.42 : WHEEL.x, hz = own ? game.spec.wheel.z : s.len && s.len !== 4.6 ? s.len * 0.3 : WHEEL.z; P.x = x - sn * hz + cs * hx * side; P.z = z + cs * hz + sn * hx * side; return P; }, P = { x: 0, z: 0 };
  // Where the car touches something: another vehicle nearby, else the wall next to its nose or tail. Null when neither is close.
  function contact(s, f, r, cars) {
    if (cars) { let best = 27, o = null; for (const l of [f.cars, f.actors]) for (const c of l) { if (c === s) continue; const d = (c.x - s.x) ** 2 + (c.z - s.z) ** 2; if (d < best) { best = d; o = c; } } if (o) { const d = Math.sqrt(best) || 1, nx = (s.x - o.x) / d, nz = (s.z - o.z) / d; return { x: (s.x + o.x) / 2, z: (s.z + o.z) / 2, nx, nz, metal: 0.5, vx: Math.sin(o.h) * (o.v || 0), vz: -Math.cos(o.h) * (o.v || 0) }; } }
    for (const k of [1.4, -1.4]) { const c = collideWorld(s.x + Math.sin(s.h) * k, s.z - Math.cos(s.h) * k, r); if (c) { const l = Math.hypot(c.nx, c.nz) || 1, nx = c.nx / l, nz = c.nz / l; return { x: c.x - nx * r + nx * 0.04, z: c.z - nz * r + nz * 0.04, nx, nz, metal: Math.abs(c.z) < 901 ? 1 : 0.18, vx: 0, vz: 0 }; } }
    return null;
  }
  function crash(e, s, f) {
    const c = contact(s, f, 1.4, true); if (!c) return; const k = Math.min(1, Math.max(e.lost, e.speed * 0.15) / 16), y = groundY(s.x, s.z) + 0.5, vx = (s.vx || 0) * 0.8 + c.vx * 0.2, vz = (s.vz || 0) * 0.8 + c.vz * 0.2;
    make.sparks(now, c.x, y, c.z, vx, vz, c.nx * 1.5, c.nz * 1.5, Math.round((6 + 46 * k) * c.metal)); make.chips(now, c.x, y, c.z, vx * 0.6 + c.nx * 2, vz * 0.6 + c.nz * 2, Math.round(2 + 9 * k), c.metal < 0.3 ? 'planter' : ''); make.dust(now, c.x, y, c.z, vx, vz, Math.round((c.metal < 0.3 ? 7 : 2) * k), 0.13, 0.7);
  }
  game.on('hit', (e) => { if (hits.length < 4) hits.push(e); });
  game.on('smash', (e) => { const s = game.car, v = Math.min(1, (e.speed || 10) / 25), y = groundY(e.x, e.z) + 0.45; make.chips(now, e.x, y, e.z, s.vx * 0.7, s.vz * 0.7, 5 + Math.round(9 * v), e.kind, 2.2); make.dust(now, e.x, y - 0.2, e.z, s.vx, s.vz, 2, 0.08 + 0.06 * v, 0.6); if (!/tree|plant|cone|bin|box/i.test(e.kind || '')) make.sparks(now, e.x, y, e.z, s.vx, s.vz, 0, 0, Math.round(8 * v)); });
  game.on('boost', (e) => { boost = !!e?.on; if (boost) flameT = 0; });
  game.on('reset', () => { hero.slip.v = null; hero.px = null; hits.length = 0; });
  game.on('mode', () => { hits.length = 0; boost = false; });
  function slide(c, s, dt, hand, i) { wheelSlip(c.slip, s, dt, hand); live[i] = c; c.s = s; want[i] = c.slip.smoke; }
  function drive(c, s, dt, rate, wet) {
    const m = c.slip, sp = Math.hypot(m.lat, m.long), jump = c.px === null || Math.hypot(s.x - c.px, s.z - c.pz) > 5;
    if (m.mark > 0.03 || c.tracks[0].on || c.tracks[1].on) { const sl = sp > 1 ? Math.min(1, Math.abs(m.lat) / sp) : 0, inner = m.lat > 0.8 ? 1 : m.lat < -0.8 ? -1 : 0; /* weight moves to the outer wheel */ for (let k = 0; k < 2; k++) { const side = k * 2 - 1, w = wheel(s, s.h, side); marks.lay(c.tracks[k], w.x, w.z, m.mark * 0.8 * (inner === -side ? 0.6 : 1), 0.115 + 0.07 * sl, now); } }
    if (rate > 0.5 && !jump) { c.due = Math.min(c.due + rate * dt, 12); const n = Math.floor(c.due); c.due -= n; for (let i = 0; i < n; i++) { const u = (i + Math.random()) / n, side = Math.random() < 0.5 ? -1 : 1, w = wheel(s, c.ph + (s.h - c.ph) * u, side, c.px + (s.x - c.px) * u, c.pz + (s.z - c.pz) * u); make.tyre(now - (1 - u) * dt, w.x, groundY(w.x, w.z), w.z, s.vx ?? Math.sin(s.h) * s.v, s.vz ?? -Math.cos(s.h) * s.v, m.smoke, wet, ctx.q.rain > 3000 ? 1 : 1.35); } }
    c.px = s.x; c.pz = s.z; c.ph = s.h;
  }
  drops.update(true, 0); // built now, so it compiles behind the loading screen
  const api = { order: 5, marks, parts, storm, // reachable from tests as game.features.find((x) => x.n === 'effects')
    update(dt, f) {
      const { sdt } = f, w = ctx.weather, s = game.car, on = ctx.on('fx'); now += sdt;
      storm.step(sdt || dt, sdt > 0 && w.rain > 0.8 && !calm?.matches); ctx.flash = storm; if (storm.strike) game.emit('thunder', storm.strike); drops.update(on && w.rain > 0.1, Math.hypot(s.vx, s.vz)); // while paused a running flash fades out, a new one never starts
      if (sdt <= 0 || !on) { if (!on) { marks.clear(); parts.clear(); } marks.update(now); parts.update(now); return; }
      let n = 1; const cam = ctx.camera.position, wet = Math.min(1, Math.max(0, (w.wet - 0.2) / 0.5)); live.length = want.length = 0; slide(hero, s, sdt, f.inp.hand && game.hold !== true, 0);
      for (const a of f.actors) { if (n >= MAX || (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2 > REACH * REACH) continue; let c = mem.get(a); if (!c) mem.set(a, (c = car())); slide(c, a, sdt, a.hand, n++); }
      const total = ctx.q.rain > 6000 ? 86 : ctx.q.rain > 3000 ? 62 : 34; for (let i = 0; i < n; i++) want[i] *= total * (i ? 0.7 : 0.95); shareBudget(want, total); if (boost && !wet && s.speed > 8) want[0] = Math.max(want[0], 9); // a little dust off the driven wheels
      for (let i = 0; i < n; i++) drive(live[i], live[i].s, sdt, want[i], wet);
      for (const e of hits) crash(e, s, f); hits.length = 0;
      if (Math.hypot(s.vx, s.vz) > 7) { const c = contact(s, f, 1.03, false); if (c) { const vt = Math.abs(s.vx * -c.nz + s.vz * c.nx); scrape += Math.min(1, vt / 32) * (c.metal > 0.5 ? 95 : 16) * sdt; const k = Math.floor(scrape); scrape -= k; if (k && vt > 6) { make.sparks(now, c.x, groundY(s.x, s.z) + 0.45 + 0.15 * Math.random(), c.z, s.vx, s.vz, c.nx, c.nz, k); if (c.metal < 0.5 && Math.random() < 0.5) make.dust(now, c.x, groundY(s.x, s.z) + 0.4, c.z, s.vx, s.vz, 1, 0.09, 0.6); } } }
      const EXHAUST = game.spec.exhaust; if (boost && s.speed > 1 && EXHAUST) { flameT += sdt; const sn = Math.sin(s.h), cs = Math.cos(s.h), sl = Math.abs(s.z) < 900 ? deckSlope(s.z) * -cs : 0; for (const k of [-1, 1]) { const q = Math.random(), L = (0.16 + 0.15 * q + 0.35 * Math.exp(-flameT * 5)) * Math.min(1, flameT * 12); make.flame(now, s.x - sn * EXHAUST.z + cs * EXHAUST.x * k, s.y + EXHAUST.y - sl * EXHAUST.z, s.z + cs * EXHAUST.z + sn * EXHAUST.x * k, -sn * L, 0.02 * q, cs * L, 0.034 + 0.008 * q, 4 + 3 * q); } }
      const lamp = Math.min(1, ctx.G.uLamp.value + 0.25); for (let i = 0; i < TAILS; i++) { const c = live[i]?.s, t = parts.tail[i]; if (!c) { t.w = 0; continue; } t.set(c.x - Math.sin(c.h) * 2.3, groundY(c.x, c.z) + 0.72, c.z + Math.cos(c.h) * 2.3, lamp * (c.brake ? 0.42 : 0.11)); }
      marks.update(now); parts.update(now);
    } };
  return api;
};
