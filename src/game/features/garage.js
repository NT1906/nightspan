// Progression: skill scoring and combos, credits, boost, upgrades, paint and the garage screen. Solo only; everything is kept in localStorage ("nightspan.garage").
import './garage/style.css'; import { carOf } from '../../../shared/cars.js'; import { CAR_TYPES } from '../../../shared/traffic.js';
import { RATE, loadProfile, setup, paintOf } from './garage/economy.js'; import { createSkills } from './garage/skill.js'; import { createBoost, TOP_GAIN } from './garage/boost.js'; import { createPopup } from './garage/popup.js'; import { createScreen } from './garage/screen.js';
const WHOLE = { power: 1, top: 1, grip: 1 }; // an undamaged car
export default function create(game) {
  const profile = loadProfile(game.store.get('garage', null)), save = () => game.store.set('garage', profile), popup = createPopup(game), boost = createBoost(), halfLen = (c) => CAR_TYPES[c.type].len / 2, stock = setup({});
  let car = setup(profile.levels), online = false, wasOn = false; const drive = { held: 0, throttle: 0, v: 0, drifting: false, fast: false, near: 0 };
  const share = () => { const hex = paintOf(profile.paint).hex; if (game.settings.paint !== hex) game.set('paint', hex); }; // races keep rivals out of this colour
  const money = (amount, reason) => { save(); game.emit('credits', { amount, total: profile.credits, reason }); };
  const earn = (n, reason) => { const amount = Math.round(n); if (!(amount > 0)) return; profile.credits += amount; money(amount, reason); screen.refresh(); };
  const tune = () => { const u = online ? stock : car; const d = (!online && game.damage?.effect) || WHOLE, k = game.spec.tune; Object.assign(game.tune, { power: u.power * d.power * k.power, top: u.top * d.top * k.top, grip: u.grip * d.grip * k.grip, brake: u.brake * k.brake, boost: 0, lean: k.lean }); }; // online rooms: everyone drives the same car

  // Repaint the materials the car already has. The body colour also sits in the uniforms of the simple far-away model; asking its shader hook for them finds the shared colour.
  let paints = null, tints = null, shown = '', owner = null;
  function paint(id = profile.paint, finish = profile.finish) {
    if (!game.hero || (shown === id + finish && owner === game.hero)) return; shown = id + finish; const hex = paintOf(id).hex; if (owner !== game.hero) { owner = game.hero; paints = null; } if (owner.setPaint) return owner.setPaint(hex, finish);
    if (!paints) { paints = new Set(); tints = new Set(); game.hero.root.traverse((o) => { const m = o.material; if (!m) return; if (m.userData.setPaint) paints.add(m.userData.setPaint); else if (m.isMeshStandardMaterial) { const sh = { uniforms: {}, vertexShader: '', fragmentShader: '' }; try { m.onBeforeCompile(sh); } catch { /* not one of ours */ } if (sh.uniforms.uPaint) tints.add(sh.uniforms.uPaint.value); } }); }
    for (const f of paints) f(hex, finish); for (const c of tints) c.set(hex);
  }

  const skills = createSkills({
    score: (kind, points, combo) => game.emit('score', { kind, points, combo }), lost: () => popup.lost(),
    bank: (total) => { const c = Math.round(total * RATE); if (c < 1) return; earn(c, 'skill'); popup.paid(c, 'Clean driving'); },
  });
  const drive_ = (id) => game.setCar(online ? 'coupe' : id); // online everybody drives the coupe
  game.on('car', () => { tune(); paint(); });
  const screen = createScreen(game, { profile, paint, setCar: drive_, changed: (amount) => { share(); car = setup(profile.levels); tune(); amount ? money(amount, 'garage') : save(); } });
  function open() { if (screen.isOpen) return; if (online || game.online) return game.toast('The garage is only available in solo play'); if (game.mode) return game.toast('Finish or leave the current event to open the garage'); skills.bank(); popup.hide(); stop(); screen.open(); }
  const stop = () => { boost.on = false; boost.push = 0; game.tune.boost = 0; if (wasOn) { wasOn = false; game.emit('boost', { on: false }); } };

  game.boostLevel = 0; boost.sec = car.tank / 2;
  game.garage = { get credits() { return profile.credits; }, get levels() { return { ...profile.levels }; }, get car() { return profile.car; }, get isOpen() { return screen.isOpen; }, open };
  game.on('ready', () => { if (!game.query.has('room')) drive_(profile.car); paint(); share(); tune(); game.emit('credits', { amount: 0, total: profile.credits, reason: 'load' }); });
  game.on('open', (o) => { if (o?.what === 'garage') open(); });
  game.on('award', (a) => { const n = Math.round(a?.credits); if (n > 0) earn(n, a.reason || 'reward'); }); // the HUD and the event's own result screen show it
  game.on('hit', (h) => { if (!online) skills.hit(h.lost); });
  game.on('reset', () => { if (!screen.isOpen) skills.bank(); });
  game.on('mode', (m) => { if (m.id) { screen.abort(); skills.bank(); stop(); boost.sec = car.tank / 2; } }); // every event starts with half a tank

  return {
    order: -110, // before the menu (-100), which would otherwise swallow Esc while the garage is open
    camera: (dt) => screen.isOpen && screen.camera(dt),
    update(dt, f) {
      if (f.online !== online) { online = f.online; skills.clear(); popup.hide(); stop(); drive_(profile.car); tune(); game.boostLevel = 0; if (online) screen.abort(); }
      if (online) { if (game.input.pressed('KeyG')) open(); return; }
      if (screen.isOpen) return screen.update(dt);
      if (!game.inputLock && game.input.pressed('KeyG')) return open();
      if (f.sdt > 0) {
        const c = game.car, s = skills.state; skills.step(f.sdt, c, f.cars, halfLen);
        drive.held = f.inp.boost; drive.throttle = game.hold ? 0 : f.inp.throttle; drive.v = Math.hypot(c.vx, c.vz); drive.drifting = s.drifting; drive.fast = s.fast; drive.near = s.near;
        game.tune.boost = boost.step(f.sdt, drive, car); const d = game.damage?.effect || WHOLE, k = game.spec.tune; game.tune.power = car.power * d.power * k.power; game.tune.grip = car.grip * d.grip * k.grip; game.tune.top = car.top * d.top * k.top * (1 + (TOP_GAIN - 1) * boost.push); game.boostLevel = boost.sec / car.tank;
        if (boost.on !== wasOn) { wasOn = boost.on; game.emit('boost', { on: wasOn }); }
        popup.update(f.sdt, s);
      }
    },
  };
}
