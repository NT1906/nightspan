// Replay: plays the tape back from trackside and riding cameras while the real world stands still. The real car is never touched, so leaving needs no undo;
// AI cars are drawn from a state of ours too: actor.h (model made by game.addActor) or actor.draw(s, dt) (a car drawn by its owner). ctx.vehicles is filled again every frame, so entries can be swapped in it.
import { deckSlope, groundY } from '../../../../shared/layout.js'; import { createTape } from './tape.js'; import { planShots } from './plan.js'; import { createSpace } from './space.js'; import { createHold } from './hold.js';
const RATES = [1, 0.5, 0.25], AWAY = -500, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), VIEWS = ['Directed', 'Chase'];
const slopeAt = (z, h) => (Math.abs(z) < 900 ? Math.atan(deckSlope(z) * -Math.cos(h)) : 0), num = (r) => (r === 1 ? 'Full speed' : r === 0.5 ? 'Half speed' : 'Quarter speed');
export function createReplay(game) {
  const { ctx, camera, input } = game, V = ctx.THREE.Vector3, tape = createTape(), space = createSpace(110), hold = createHold(game), pos = new V(), aim = new V(), piv = new V(), S = {}, probe = {};
  let el = null, ui = {}, t = 0, playing = false, rate = 0, view = 0, shots = [], shot = null, saved = [], idle = 0, pull = 1, seen = 0, crowded = null; const state = { playing: true, rate: 1, riding: false, throttle: 0, car: S };
  const files = import.meta.glob('../../../../shared/obstacles.js');
  function build() {
    el = game.panel('studio-ui replay'); el.innerHTML = '<div class="pad"></div><section><div class="bar"><button class="main"></button><input type="range" min="0" max="1" step="0.001" aria-label="Position in the replay"><output></output><button></button><button></button><button>Close</button></div><small><kbd>Space</kbd> pause <kbd>←</kbd> <kbd>→</kbd> skip <kbd>S</kbd> speed <kbd>C</kbd> camera <kbd>V</kbd> close</small></section>';
    const b = el.querySelectorAll('button'), r = el.querySelector('input'); ui = { play: b[0], speed: b[1], view: b[2], r, out: el.querySelector('output') }; b[0].onclick = toggle; b[1].onclick = slower; b[2].onclick = nextView; b[3].onclick = () => close(); for (const x of b) x.addEventListener('click', () => x.blur());
    r.oninput = () => { t = tape.start + +r.value * (tape.end - tape.start); shot = null; }; r.onpointerdown = () => (playing = false); r.onpointerup = () => r.blur(); el.onpointermove = () => (idle = 0);
  }
  const toggle = () => { if (!playing && t >= tape.end - 0.02) t = tape.start; playing = !playing; idle = 0; }, slower = () => { rate = (rate + 1) % 3; idle = 0; }, nextView = () => { view = (view + 1) % 2; shot = null; pull = 1; idle = 0; };
  const show = (a, s, dt) => { if (a.h) a.h.sync(s, dt); else game.guard('replay car', () => a.draw?.(s, dt)); };
  function close() {
    if (!hold.on) return; hold.release(); el.hidden = true; delete game.visualDt; game.replay = null; playing = false;
    for (const o of saved) { if (o.a.h) o.a.h.root.visible = true; if (o.gone) ctx.scene.remove(o.a.h.root); else show(o.a, o.a.s, 0); } saved = []; game.hero.sync(game.car, 0); ctx.focus.set(game.car.x, game.car.y, game.car.z);
  }
  for (const ev of ['mode', 'reset']) game.on(ev, () => { close(); if (ev === 'mode') tape.trim(); }); // a mode may change the traffic: other cars under the same numbers
  const traffic = game.setTraffic; if (traffic) game.setTraffic = (o) => { close(); tape.trim(); return traffic(o); };
  // An AI car with a model can still be shown after it left the game; one drawn by its owner (police) cannot, so the tape starts again after it.
  const remove = game.removeActor; game.removeActor = (a) => { close(); remove(a); if (!a.h && tape.slots.some((s) => s.a === a)) tape.trim(); };
  const api = {
    get on() { return hold.on; }, tape, close, get shots() { return shots; }, get time() { return t; }, seek(x) { t = clamp(x, tape.start, tape.end); shot = null; }, toggle,
    record(f) { if (f.sdt > 0 && !f.online) tape.push(f.sdt, game.car, f.inp.throttle, f.cars, game.actors, f.now); if (!crowded && tape.count === 60) { crowded = () => false; Object.values(files)[0]?.().then((m) => { crowded = (x, z, r) => m.obstaclesNear(x, z, r).some((o) => o.kind !== 'pit'); }).catch(() => {}); } },
    open(f) {
      if (hold.on || game.photo) return; if (game.online) return game.toast('Replay is only available in solo play'); if (tape.end - tape.start < 3) return game.toast('Drive a little first, then watch it again');
      if (!el) build(); el.hidden = false; saved = tape.slots.filter((s) => s.a && s.until >= tape.start && (s.a.h || (!s.a.gone && s.a.draw))).map((s) => ({ a: s.a, j: tape.slots.indexOf(s), gone: s.a.gone, s: { len: s.a.s.len, y: 0, pitch: 0 } })); for (const o of saved) if (o.gone) ctx.scene.add(o.a.h.root);
      const at = (u) => { tape.player(u, probe); probe.v = Math.hypot(probe.vx, probe.vz); return { x: probe.x, y: probe.y, z: probe.z, h: probe.h, v: probe.v }; }; shots = planShots(at, tape.start, tape.end, space, crowded || undefined);
      hold.take((render, dt) => render(dt)); t = tape.start; rate = 0; view = 0; shot = null; idle = 0; playing = true; game.replay = state; this.update(0);
    },
    update(dt) {
      hold.keep(); if (dt > 0 && (input.pressed('KeyV') || input.pressed('Escape'))) return close();
      if (input.pressed('Space') || input.pressed('Enter')) toggle(); if (input.pressed('KeyC')) nextView(); if (input.pressed('KeyS') || input.pressed('ArrowDown')) slower(); for (const [k, s] of [['ArrowLeft', -2], ['ArrowRight', 2]]) if (input.pressed(k)) { this.seek(t + s); idle = 0; }
      const step = playing ? dt * RATES[rate] : 0; t += step; if (t >= tape.end) { t = tape.end; playing = false; idle = 0; } game.visualDt = step;
      tape.player(t, S); state.playing = playing; state.rate = RATES[rate]; state.throttle = S.throttle;
      idle += dt; el.classList.toggle('idle', playing && idle > 2.5); if (seen++ % 6 === 0) { ui.play.textContent = playing ? 'Pause' : 'Play'; ui.speed.textContent = num(RATES[rate]); ui.view.textContent = VIEWS[view]; ui.out.textContent = `${(t - tape.start).toFixed(1)} / ${(tape.end - tape.start).toFixed(1)} s`; if (document.activeElement !== ui.r) ui.r.value = (t - tape.start) / (tape.end - tape.start); }
    },
    // After all features have run: put the recorded cars where the real ones are drawn.
    apply(step, f) {
      const hv = ctx.vehicles[0]; game.hero.sync(S, step); ctx.focus.set(S.x, S.y, S.z); ctx.trafficTime = S.now; if (hv?.hero) { hv.x = S.x; hv.y = S.y; hv.z = S.z; hv.h = S.h; hv.v = S.speed; hv.vx = S.vx; hv.vz = S.vz; hv.brake = S.brake; }
      tape.cars(t, f.cars); for (const c of f.cars) { c.y = groundY(c.x, c.z); c.pitch = slopeAt(c.z, c.h); }
      for (const o of saved) { const s = o.s, here = tape.actor(t, o.j, s); if (here) { s.y = groundY(s.x, s.z); s.pitch = slopeAt(s.z, s.h); } else { s.y = AWAY; s.v = 0; } if (o.a.h) o.a.h.root.visible = here; if (here || o.a.draw) show(o.a, s, step); const q = f.actors.indexOf(o.a.s); if (q >= 0) f.actors[q] = s; const i = ctx.vehicles.indexOf(o.a.s); if (i >= 0) { if (here) ctx.vehicles[i] = s; else ctx.vehicles.splice(i, 1); } else if (here && o.gone) ctx.vehicles.splice(1, 0, s); }
    },
    camera(dt, f) {
      if (!hold.on) return false; this.apply(game.visualDt || 0, f); let s = shot; if (!s || t < s.t0 || t >= s.t1) { s = view ? { kind: 'chase', t0: -1, t1: 1e12 } : shots.find((q) => t < q.t1) || shots.at(-1); if (s !== shot) ctx.cut = true; shot = s; pull = 1; }
      const fx = Math.sin(S.h), fz = -Math.cos(S.h), at = (o, r, u, d) => o.set(S.x + fx * d - fz * r, S.y + u, S.z + fz * d + fx * r), u = t - s.t0, k = s.side || 1; let fov = 48; state.riding = s.kind !== 'side';
      if (s.kind === 'side') { pos.set(s.x, s.y, s.z); at(aim, 0, 0.85, 0.3); fov = clamp((2 * Math.atan(3.6 / Math.max(3, pos.distanceTo(aim))) * 180) / Math.PI, 10, 58); pos.y += Math.sin(t * 1.3) * 0.012; }
      else if (s.kind === 'low') { at(pos, k * (2.5 - u * 0.12), 0.62, 5.4); at(aim, 0, 0.75, 0); fov = 44; }
      else if (s.kind === 'high') { at(pos, k * (4 - u * 1.4), 6.5 + u * 0.5, -11); at(aim, 0, 0.5, 5); fov = 46; }
      else if (s.kind === 'wheel') { at(pos, k * 1.75, 0.55, -3.1); at(aim, k * 0.95, 0.65, 3); fov = 58; }
      else if (s.kind === 'tail') { at(pos, k * 1.1, 1.0, -6.6 - u * 0.3); at(aim, 0, 0.8, 2); fov = 38; }
      else if (s.kind === 'orbit') { const a = S.h + 0.7 * k + u * 0.12 * k; pos.set(S.x + Math.sin(a) * 7, S.y + 1.5, S.z - Math.cos(a) * 7); at(aim, 0, 0.7, 0); fov = 42; }
      else { at(pos, 0, 2, -8.5); at(aim, 0, 1.1, 5); fov = 62; }
      if (s.kind !== 'side') { piv.set(S.x, S.y + 1.3, S.z); const c = space.clip(piv, pos, 0.45); pull = c < pull ? c : Math.min(c, pull + (game.visualDt || 0) * 0.5); if (pull < 1) pos.lerpVectors(piv, pos, pull); pos.y = Math.max(pos.y, space.floor(pos.x, pos.z, S.y + 1)); }
      camera.position.copy(pos); camera.lookAt(aim); camera.fov = fov; camera.updateProjectionMatrix(); return true;
    },
  };
  return api;
}
