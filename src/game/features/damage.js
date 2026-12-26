// Crash damage: the car dents, scrapes, cracks and sheds parts where it is hit, and a badly bent one is slower and pulls to a side. Rules: damage/model.js, looks: src/vehicles/dents.js.
// Your own car on your own screen. Handling only suffers in solo play (online everybody drives the same car). A reset, the garage or a new event repairs everything.
import './damage/style.css'; import { fresh, hit, scrape, effect, word } from './damage/model.js'; import { KINDS } from '../../../shared/obstacles.js'; import { DENTS } from '../../vehicles/dents.js'; import { createDebris } from './damage/debris.js';
const PART = ['M22 3 C33 3 39 9 39 20 L22 26 L5 20 C5 9 11 3 22 3Z', 'M5 64 L22 58 L39 64 C39 76 34 81 22 81 C10 81 5 76 5 64Z', 'M5 22 L20 27 L20 57 L5 62Z', 'M39 22 L24 27 L24 57 L39 62Z'];
export default function create(game) {
  let s = fresh(), shown = -1, owner = null, blow = 0, t = 0; const debris = createDebris(game), mode = () => game.settings.damage ?? 'full', size = () => game.hero?.size || { L: 2.2, W: 0.95, tough: 1 };
  const box = game.panel('cond'); box.innerHTML = `<svg viewBox="0 0 44 84" aria-hidden="true">${PART.map((d) => `<path d="${d}"/>`).join('')}</svg>`; const parts = [...box.querySelectorAll('path')];
  game.damage = { get state() { return s; }, get level() { return s.level; }, effect: { power: 1, top: 1, grip: 1, pull: 0 }, repair, hit: (o) => take(o) };
  function draw() { // state -> uniforms of the car
    const u = game.hero?.dents; if (!u) return; owner = game.hero; const any = s.level > 0 || s.dents.length; u.uDentN.value = any ? Math.max(1, s.dents.length) : 0; if (any && !s.dents.length) { u.uDent.value[0].set(0, -9, 0, 0.1); u.uPush.value[0].set(0, 0, 0, 0); }
    s.dents.slice(0, DENTS).forEach((d, i) => { u.uDent.value[i].set(d.x, d.y, d.z, d.r); u.uPush.value[i].set(d.dx, d.dy, d.dz, d.seed); });
    u.uScrape.value.fromArray(s.scrape); u.uCrack.value.fromArray(s.crack); u.uDead.value.fromArray(s.lamps); u.uLoose.value.fromArray(s.loose); u.uGone.value.fromArray(s.mirrors);
  }
  function tell() { const e = effect(s), on = mode() === 'full' && !game.online; Object.assign(game.damage.effect, on ? e : { power: 1, top: 1, grip: 1, pull: 0 }); game.tune.pull = game.damage.effect.pull; const l = Math.round(s.level * 50); if (l === shown) return; shown = l; box.classList.toggle('on', s.level > 0.03); parts.forEach((p, i) => { const z = Math.max(s.zone[i], s.scrape[i] * 0.2); p.style.fill = z < 0.04 ? '' : `color-mix(in srgb, #ffb454 ${Math.round(100 - z * 100)}%, #ff3b2a)`; p.style.fillOpacity = z < 0.04 ? '' : 0.35 + 0.6 * z; }); }
  function repair() { if (!s.level && !s.n) return; s = fresh(); draw(); shown = -1; tell(); game.emit('damage', { level: 0, power: 0 }); }
  function take(o) {
    if (mode() === 'off') return; const before = word(s.level), z = size(), r = hit(s, o, z); draw(); tell(); if (!r.power) return;
    debris.shed(o, r, game.car); game.emit('damage', { level: s.level, power: r.power, broke: r.broke, zone: r.zone }); const now = word(s.level); if (now !== before && s.level > 0.5) game.toast(now === 'Wrecked' ? 'Wrecked: Backspace repairs the car' : now);
  }
  game.on('reset', () => { repair(); if (game.car) game.car.hv = 0; debris.clear(); }); game.on('mode', repair); game.on('setting', ({ k }) => { if (k === 'damage') { if (mode() === 'off') repair(); shown = -1; tell(); } });
  game.on('smash', (e) => { const m = KINDS[e.kind]?.m || 0, c = game.car; if (m < 18) return; const dx = e.x - c.x, dz = e.z - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h); take({ x: dx * ch + dz * sh, z: -(dx * sh - dz * ch), v: Math.min(11, (e.speed * m) / 190) }); });
  return { order: -5, // after the obstacles (-10) have added their contacts, before effects and camera
    update(dt, f) {
      if (owner !== game.hero) draw(); const c = game.car, sd = f.sdt; t += sd; blow = Math.max(0, blow - sd); debris.update(sd); if (sd <= 0) return;
      const v = c.hv || 0; if (v > 0) { const ch = Math.cos(c.h), sh = Math.sin(c.h), x = c.hx * ch + c.hz * sh, z = -(c.hx * sh - c.hz * ch); c.hv = 0; if (mode() !== 'off') { if (v > 3 && blow <= 0) { blow = 0.18; take({ x, z, v }); } else { const l0 = Math.round(Math.max(...s.scrape) * 30); scrape(s, x, z, sd, Math.hypot(c.vx, c.vz), size()); if (l0 !== Math.round(Math.max(...s.scrape) * 30)) { draw(); tell(); } } } }
      const u = game.hero?.dents; if (u && s.level > 0) { const w = Math.min(1, Math.abs(c.speed) / 40), a = 1 + 0.22 * w * Math.sin(t * 37) + 0.1 * w * Math.sin(t * 61); u.uLoose.value.set(s.loose[0] * a, s.loose[1] * (2 - a), s.loose[2] * a, s.loose[3] * (2 - a)); /* hanging bumpers rattle in the wind */ if (s.lamps[0] + s.lamps[1] === 1) { const i = s.lamps[0] ? 'x' : 'y'; u.uDead.value[i] = Math.sin(t * 9) + Math.sin(t * 23) > 1.45 ? 0.4 : 1; } }
      if (s.zone[0] > 0.55 && !game.photo) debris.steam(sd, c, (s.zone[0] - 0.45) / 0.55, size());
    } };
}
