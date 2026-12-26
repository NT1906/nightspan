// Mode "pursuit": outrun the police. Rules and driving are in pursuit/ai.js (pure), cars and lights in pursuit/look.js, HUD and end screen in pursuit/panel.js.
import { createPursuit, payout, DIFF } from './pursuit/ai.js'; import { createLook } from './pursuit/look.js'; import { createPanel } from './pursuit/panel.js';
export default function create(game) {
  const look = createLook(game.ctx), cond = { wet: 0, fog: 1 }, siren = { level: 0, x: 0, z: 0 }; game.on('start', look.hide);
  let sim = null, panel = null, opts = {}, off = null, sirenT = 0, time = 0, over = false, live = new Map(); // unit -> { actor, mark }
  const drop = (u, l) => { game.removeActor(l.actor); const i = game.marks.indexOf(l.mark); if (i >= 0) game.marks.splice(i, 1); live.delete(u); };
  function copy(u, l) { const s = u.s, a = l.actor.s, stop = over ? 0 : 1; a.x = l.mark.x = s.x; a.z = l.mark.z = s.z; a.y = s.y; a.h = s.h; a.v = s.speed * stop; a.vx = s.vx * stop; a.vz = s.vz * stop; a.steer = s.steer; a.brake = s.brake; }
  // Replays (media feature) place the cars through actor.draw while time stands still. The cars are one batch, so each call draws them all again; it is only a dozen matrices.
  function replay(u, p, dt) { u.pose = { x: p.x, y: p.y, z: p.z, h: p.h, pitch: p.pitch || 0, roll: 0, steer: p.steer || 0, brake: p.brake, speed: p.v || 0 }; u.spin = ((u.spin || 0) + ((p.v || 0) / 0.33) * (dt || 0)) % 6.28318; if (sim) look.draw(sim.units, time, 0); }
  function finish(result) {
    over = true; const credits = payout({ t: sim.t, top: sim.top, result, difficulty: opts.difficulty }); game.hold = true; game.inputLock = true;
    game.emit('award', { credits, reason: result === 'evaded' ? 'Pursuit evaded' : 'Pursuit survived' }); const o = opts; panel.end({ result, t: sim.t, top: sim.top, credits }, () => game.startMode('pursuit', o), () => game.stopMode());
  }
  game.registerMode({
    id: 'pursuit', title: 'Pursuit', blurb: 'The police are after you. Lose them, or last as long as you can.',
    options: [{ k: 'difficulty', label: 'Difficulty', values: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], value: 'normal' }],
    get sim() { return sim; }, // for tests
    start(o = {}) {
      opts = { difficulty: DIFF[o.difficulty] ? o.difficulty : DIFF[game.settings.difficulty] ? game.settings.difficulty : 'normal' }; over = false; sirenT = 0;
      sim = createPursuit({ ...opts, seed: (Math.random() * 1e9) | 0 }); panel = createPanel(game); off = game.on('hit', (h) => sim?.crash(h.lost)); game.toast('Police pursuit: lose them', { ms: 2600 });
    },
    stop() { off?.(); off = null; for (const [u, l] of [...live]) drop(u, l); look.hide(); panel?.remove(); panel = null; if (over) { game.hold = false; game.inputLock = false; } over = false; sim = null; siren.level = 0; game.emit('siren', siren); },
    respawn() { if (!sim) return null; sim.busted = Math.min(0.9, sim.busted + 0.25); return sim.spotNear(game.car); }, // back on the road close by; the police get closer to an arrest for it
  });
  return { update(dt, f) {
    if (!sim) return; const s = sim, W = game.ctx.weather;
    if (game.replay) { time += game.visualDt ?? dt; if (siren.level) { siren.level = 0; game.emit('siren', siren); } return; } for (const u of s.units) u.pose = null;
    if (f.sdt > 0 && !over) {
      cond.wet = W.wet; cond.fog = W.fog;
      for (const e of s.step(f.sdt, game.car, f.cars, cond)) { if (e.type === 'heat') game.toast(`Heat ${e.level}`, { ms: 1800 }); else if (e.type === 'roadblock') game.toast('Roadblock ahead', { ms: 2200 }); else if (e.type === 'spotted') game.toast('Spotted', { ms: 1400 }); else if (e.type === 'busted' || e.type === 'evaded') finish(e.type); }
      for (const u of s.units) if (!live.has(u)) { const mark = { x: u.s.x, z: u.s.z, color: '#5f93ff', r: 13 }; game.marks.push(mark); const actor = game.addActor({ x: u.s.x, z: u.s.z, h: u.s.h, v: 0, len: 4.7 }); actor.draw = (p, d) => replay(u, p, d); live.set(u, { mark, actor }); }
      for (const [u, l] of live) if (!s.units.includes(u)) drop(u, l);
    }
    for (const [u, l] of live) copy(u, l); time += f.sdt; look.draw(s.units, time, over ? 0 : f.sdt); if (!over) panel.update(s);
    if ((sirenT -= dt) <= 0) { sirenT = 0.1; let d = 1e9; siren.level = 0; for (const u of s.units) if (u.mode !== 'block' && u.d < d) { d = u.d; siren.x = u.s.x; siren.z = u.s.z; } if (!over && f.sdt > 0 && d < 260) siren.level = (1 - d / 260) ** 1.4 * (s.phase === 'search' ? 0.7 : 1); game.emit('siren', siren); }
  } };
}
