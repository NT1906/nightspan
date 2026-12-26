// Glue between the loop in main.js and the feature modules in src/game/features/*.js (loaded automatically, not in bench mode).
// A feature's default export is create(game) -> { update?(dt, f), camera?(dt, f) -> true when it placed the camera, order? }.
//   dt = real seconds, f = { sdt: game seconds (0 while paused), now, online, inp, cars, actors }
// Modes (race, pursuit, ...) are solo only: the server owns traffic and races in online rooms.
import { groundY, deckSlope } from '../../shared/layout.js';
export function createGame(host) {
  const subs = new Map(), guard = (n, f) => { try { return f(); } catch (e) { if (!guard[n]) { guard[n] = 1; console.error(`[${n}]`, e); } } };
  const store = { get(k, d) { try { const v = localStorage.getItem(`nightspan.${k}`); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(`nightspan.${k}`, JSON.stringify(v)); } catch { /* private window: keep playing without saving */ } } };
  const game = {
    features: [], modes: [], mode: null, actors: [], marks: [], // marks: minimap markers {x, z, color, r}
    paused: false, inputLock: false, timeScale: 1, clock: 0,
    tune: { power: 1, top: 1, grip: 1, brake: 1, boost: 0, turn: 1.7, lean: 1, pull: 0 }, // multipliers for the player's car; boost = extra acceleration in m/s2
    store, guard,
    on(ev, f) { (subs.get(ev) || subs.set(ev, new Set()).get(ev)).add(f); return () => subs.get(ev).delete(f); },
    emit(ev, d) { for (const f of subs.get(ev) || []) guard(`event ${ev}`, () => f(d)); },
    settings: { ...store.get('settings', {}) },
    set(k, v) { game.settings[k] = v; store.set('settings', game.settings); game.emit('setting', { k, v }); },
    panel(cls) { const d = document.createElement('div'); d.className = cls; host.root.append(d); return d; },
    toast(text, o = {}) { game.emit('toast', { text, ...o }); },
    // mode: { id, title, blurb, options?: [{ k, label, values: [[value, label]], value }], start(opts), stop(), respawn?() -> {x, z, h} }
    registerMode(m) { game.modes.push(m); },
    startMode(id, opts = {}) { if (game.online) { game.toast('Only available in solo play'); return false; } const m = game.modes.find((x) => x.id === id); if (!m) return false; game.stopMode(); game.mode = m; game.paused = false; guard(`mode ${id}`, () => m.start(opts)); game.emit('mode', { id }); return true; },
    stopMode() { const m = game.mode; if (!m) return; game.mode = null; guard(`mode ${m.id} stop`, () => m.stop?.()); game.emit('mode', { id: null, was: m.id }); },
    // Extra cars (AI racers, police). The caller moves s = { x, z, h, v, vx?, vz?, steer?, brake? }; main.js adds y, pitch and wheel spin, lights, collisions and traffic avoidance.
    // color: a PLAYER_COLORS entry draws the hero model; without it the caller draws the car itself.
    addActor(s, { color } = {}) { const a = { s: Object.assign(s, { len: s.len || 4.6, wheel: 0 }), h: null, gone: false }; game.actors.push(a); if (color !== undefined) host.makeHero(color).then((h) => { if (a.gone) return; a.h = h; host.scene.add(h.root); }); return a; },
    removeActor(a) { a.gone = true; const i = game.actors.indexOf(a); if (i >= 0) game.actors.splice(i, 1); if (a.h) host.scene.remove(a.h.root); },
    syncActors(dt) { for (const { s, h } of game.actors) { s.y = groundY(s.x, s.z); s.pitch = Math.abs(s.z) < 900 ? Math.atan(deckSlope(s.z) * -Math.cos(s.h)) : 0; s.wheel += (s.v / 0.36) * dt; s.vx ??= 0; s.vz ??= 0; h?.sync(s, dt); } },
  };
  const steer = () => { game.tune.turn = ({ calm: 1.35, quick: 2.2 }[game.settings.steering] || 1.7) * (game.spec?.tune.turn || 1); }; game.on('setting', ({ k }) => { if (k === 'steering') steer(); }); game.on('car', steer);
  Object.defineProperties(game, Object.getOwnPropertyDescriptors(host)); steer(); return game;
}
