// The garage: the car on the bridge in front of the skyline, a slow camera around it, and one panel for paint and upgrades.
import { PAINTS, FINISHES, UPGRADES, LEVELS, paintOf, nextPrice, refund, buyUpgrade, buyLook, stripUpgrades } from './economy.js'; import { measure } from './stats.js'; import { CARS, carOf } from '../../../../shared/cars.js'; import { deckSlope } from '../../../../shared/layout.js';
const SPOT = { x: 5.4, z: -215, h: Math.PI - 0.4 }, CLEAR = 24; // on the approach to the north tower, nose towards the camera, skyline behind; traffic closer than CLEAR metres is not drawn
const num = (n) => n.toLocaleString('en-US'), el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; parent?.append(e); if (tag === 'button') e.tabIndex = -1; return e; };
// Camera per topic: yaw round the car from its nose (rad), distance, height, what it looks at in car space (right, up, forward), field of view, sway (rad)
const TABS = [['Cars', 2], ['Paint', 0], ['Upgrades', 1]], VIEWS = { cars: [0.62, 7, 1.5, [0, 0.62, 0], 38, 0.5], paint: [0.55, 7, 1.4, [0, 0.58, 0], 38, 0.55], engine: [2.5, 5.6, 1.5, [0, 0.62, -0.7], 38, 0.22], tyres: [0.95, 3.9, 0.75, [0.75, 0.4, 1.2], 36, 0.16], brakes: [1.25, 3.1, 0.62, [0.8, 0.38, 1.25], 34, 0.12], tank: [2.95, 5.2, 0.95, [0, 0.55, -1.1], 38, 0.25], reset: [0.55, 7, 1.4, [0, 0.58, 0], 38, 0.55] };
export function createScreen(game, { profile, paint, setCar, changed }) {
  const { ctx, input } = game, P = profile; let phase = '', t = 0, saved = null, took = {}, tab = 0, look = 0, part = 0, sure = 0, col = 0, box = null, ui = null, fade = null;
  const looks = [...PAINTS.map((p) => ['paint', p]), ...FINISHES.map((f) => ['finish', f])], topic = () => (tab === 2 ? 'cars' : tab ? UPGRADES[part]?.id || 'reset' : 'paint'), owned = ([k, it]) => (k === 'paint' ? P.paints : P.finishes).includes(it.id), fitted = ([k, it]) => P[k] === it.id;
  // Show the highlighted look on the car, bought or not; leaving it without buying puts the fitted one back.
  const preview = () => { const [k, it] = looks[look], on = phase && phase !== 'out' && tab === 0; paint(on && k === 'paint' ? it.id : P.paint, on && k === 'finish' ? it.id : P.finish); };

  function build() { // made on first use
    fade = game.panel('garage-fade'); box = game.panel('garage'); const side = el('div', 'side', box); ui = { side };
    const head = el('header', '', side); el('h1', '', head).textContent = 'Garage'; ui.cash = el('span', '', head);
    const nav = el('nav', '', side); ui.tabs = TABS.map(([n, i]) => { const b = el('button', '', nav); b.textContent = n; b.onclick = () => go(i); return b; });
    ui.car = el('div', '', side); const cl = el('div', 'parts', ui.car); ui.cars = CARS.map((c) => { const b = el('button', '', cl); el('span', '', b).textContent = c.name; el('i', '', b); const e = el('em', '', b); b.onclick = () => take_(c.id); return { b, e }; }); ui.about = el('div', 'blurb', ui.car); const cd = el('dl', 'two', ui.car); ui.spec = ['0–100 km/h', 'Top speed', 'Braking', 'Cornering', 'Weight', 'Toughness'].map((n) => { const dt = el('dt', '', cd); dt.textContent = n; return [el('dd', '', cd), dt]; });
    ui.look = el('div', '', side); const grid = el('div', 'paints', ui.look); ui.name = el('div', 'name', ui.look); ui.n1 = el('span', '', ui.name); ui.n2 = el('span', '', ui.name); const fin = el('div', 'finish', ui.look);
    ui.looks = looks.map(([k, it], i) => { const b = el('button', '', k === 'paint' ? grid : fin); b.onclick = () => (look === i ? act() : pick(i)); if (k === 'paint') { const c = `#${it.hex.toString(16).padStart(6, '0')}`; b.style.background = `radial-gradient(circle at 34% 26%,color-mix(in srgb,${c},#fff 42%),${c} 48%,color-mix(in srgb,${c},#000 48%))`; b.title = it.name; } else b.textContent = it.name; return b; });
    ui.part = el('div', '', side); const list = el('div', 'parts', ui.part); ui.parts = [...UPGRADES, { name: 'Back to stock' }].map((u, i) => { const b = el('button', '', list); el('span', '', b).textContent = u.name; const pips = el('div', 'pips', b), price = el('em', '', b); if (u.id) for (let l = 0; l < LEVELS; l++) el('s', '', pips); b.onclick = () => (part === i ? act() : choose(i)); return { b, pips: [...pips.children], price }; });
    ui.blurb = el('div', 'blurb', ui.part); const dl = el('dl', '', ui.part); ui.stats = ['0–100 km/h', 'Top speed', 'Braking', 'Cornering', 'Boost time', 'Boost push'].map((n) => { const dt = el('dt', '', dl); dt.textContent = n; return [el('dd', '', dl), el('dd', '', dl), dt]; });
    const foot = el('footer', '', side); ui.go = el('button', 'go', foot); ui.go.onclick = act; ui.keys = el('div', 'keys', foot); ui.keys.innerHTML = '<kbd>←↑↓→</kbd><span>choose</span><kbd>Enter</kbd><span>buy</span><kbd>Tab</kbd><span>section</span><kbd>Esc</kbd><span>back</span>';
    box.addEventListener('pointerdown', (e) => { if (!side.contains(e.target)) { drag = e.clientX; box.setPointerCapture(e.pointerId); } }); box.addEventListener('pointermove', (e) => { if (drag !== null) { cam.push += (drag - e.clientX) * 0.006; drag = e.clientX; } }); for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => (drag = null));
  }
  const cls = (e, o) => { for (const k in o) e.classList.toggle(k, !!o[k]); };
  function draw() {
    ui.cash.textContent = `${num(P.credits)} credits`; ui.tabs.forEach((b, i) => cls(b, { on: TABS[i][1] === tab })); ui.look.hidden = !!tab; ui.part.hidden = tab !== 1; ui.car.hidden = tab !== 2; ui.go.hidden = tab === 2;
    if (tab === 2) { const c = carOf(P.car), m = measure(P.levels, c), mph = game.settings.units === 'mph'; ui.cars.forEach((r, i) => { const on = CARS[i] === c; cls(r.b, { cur: on }); r.e.textContent = on ? 'Yours' : ''; }); ui.about.textContent = c.blurb; ui.spec[0][1].textContent = mph ? '0–62 mph' : '0–100 km/h'; ui.spec[2][1].textContent = mph ? 'Braking 62–0' : 'Braking 100–0';
      [`${m.sprint.toFixed(1)} s`, mph ? `${Math.round(m.top * 2.23694)} mph` : `${Math.round(m.top * 3.6)} km/h`, `${m.stop.toFixed(0)} m`, `${m.corner.toFixed(2)} g`, `${c.body.mass.toFixed(1)} t`, c.body.tough > 2 ? 'Armoured' : c.body.tough < 0.9 ? 'Fragile' : 'Normal'].forEach((v, i) => { ui.spec[i][0].textContent = v; }); return; }
    let label, can = true;
    if (!tab) {
      const L = looks[look], [k, it] = L, have = owned(L); ui.looks.forEach((b, i) => cls(b, { cur: i === look, lock: looks[i][0] === 'paint' && !owned(looks[i]), fit: fitted(looks[i]) }));
      ui.n1.textContent = k === 'paint' ? it.name : `${it.name} finish`; ui.n2.textContent = have ? (fitted(L) ? 'On the car' : 'Owned') : `${num(it.price)} credits`;
      if (have) { label = fitted(L) ? 'On the car' : 'Fit'; can = !fitted(L); } else { can = P.credits >= it.price; label = can ? `Buy for ${num(it.price)}` : `${num(it.price - P.credits)} credits short`; }
    } else {
      const u = UPGRADES[part], mph = game.settings.units === 'mph', back = refund(P); ui.parts.forEach((r, i) => { const v = UPGRADES[i]; cls(r.b, { cur: i === part }); if (!v) { r.price.textContent = back ? `+${num(back)}` : ''; return; } const l = P.levels[v.id], c = nextPrice(P, v.id); r.pips.forEach((s, j) => cls(s, { has: j < l, next: j === l && i === part })); r.price.textContent = c === null ? 'Fitted' : num(c); });
      const price = u && nextPrice(P, u.id), mine = carOf(P.car), now = measure(P.levels, mine), then = u ? (price === null ? now : measure({ ...P.levels, [u.id]: P.levels[u.id] + 1 }, mine)) : measure({}, mine), sp = (v) => (mph ? `${Math.round(v * 2.23694)} mph` : `${Math.round(v * 3.6)} km/h`);
      const rows = (m) => [`${m.sprint.toFixed(2)} s`, sp(m.top), `${m.stop.toFixed(1)} m`, `${m.corner.toFixed(2)} g`, `${m.boost.toFixed(1)} s`, `${m.push.toFixed(2)} g`], a = rows(now), b = rows(then); ui.stats[0][2].textContent = mph ? '0–62 mph' : '0–100 km/h'; ui.stats[2][2].textContent = mph ? 'Braking 62–0' : 'Braking 100–0'; ui.stats.forEach(([x, y], i) => { x.textContent = a[i]; y.textContent = a[i] === b[i] ? '' : b[i]; y.className = u ? '' : 'less'; });
      ui.blurb.textContent = u ? u.blurb : 'Removes every upgrade and refunds the full price. Paint stays.';
      if (!u) { can = back > 0; label = !can ? 'Nothing to remove' : sure > 0 ? 'Press again to confirm' : `Remove all, get ${num(back)} back`; } else if (price === null) { can = false; label = 'Fully upgraded'; } else { can = P.credits >= price; label = can ? `Fit stage ${P.levels[u.id] + 1} for ${num(price)}` : `${num(price - P.credits)} credits short`; }
    }
    ui.go.textContent = label; cls(ui.go, { no: !can });
  }
  const refresh = () => { preview(); draw(); };
  function pick(i) { look = i; cam.push = 0; if (owned(looks[i]) && !fitted(looks[i])) { buyLook(P, looks[i][0], looks[i][1].id); changed(0); } refresh(); } // owned looks go straight on the car
  function take_(id) { if (P.car !== id) { P.car = id; changed(0); setCar(id); } cam.push = 0; draw(); } // the car changes at once; upgrades and paint go with you
  function choose(i) { part = i; sure = 0; cam.push = 0; refresh(); }
  function go(i) { tab = i; sure = 0; cam.push = 0; if (!tab) look = PAINTS.indexOf(paintOf(P.paint)); refresh(); }
  function act() {
    const before = P.credits; let ok;
    if (!tab) { const [k, it] = looks[look]; if (fitted(looks[look])) return; ok = buyLook(P, k, it.id); } else if (UPGRADES[part]) ok = buyUpgrade(P, UPGRADES[part].id); else if (refund(P)) { if (sure <= 0) { sure = 4; draw(); return; } sure = 0; ok = stripUpgrades(P) > 0; }
    if (ok) changed(P.credits - before); refresh();
  }
  function keys() {
    const hit = (...c) => { let r = false; for (const k of c) r = input.pressed(k) || r; return r; }, x = hit('ArrowRight', 'KeyD') - hit('ArrowLeft', 'KeyA'), y = hit('ArrowDown', 'KeyS') - hit('ArrowUp', 'KeyW');
    if (hit('Escape', 'KeyG')) return close(); if (hit('Tab')) return go((tab + 1) % 3); if (tab === 2) { const i = CARS.indexOf(carOf(P.car)) + y; if (y && i >= 0 && i < CARS.length) take_(CARS[i].id); else if (x > 0) go(0); hit('Enter', 'Space'); return; } if (hit('Enter', 'Space')) return act();
    if (tab) { if (y) { const n = part + y; n < 0 ? go(1) : n <= UPGRADES.length && choose(n); } else if (x < 0) go(0); return; }
    const n = PAINTS.length; // 5 + 5 swatches, then the finishes; right from the last column leads to the upgrades, so a gamepad reaches them without Tab
    if (look < n) { if (x) { if (x > 0 && look % 5 === 4) go(1); else if (x > 0 || look % 5) pick(look + x); else go(2); } else if (y > 0) { col = look % 5; pick(look < 5 ? look + 5 : n + Math.min(FINISHES.length - 1, Math.round(col / 2))); } else if (y < 0 && look >= 5) pick(look - 5); }
    else if (x) { if (look + x === looks.length) go(1); else if (look + x >= n) pick(look + x); } else if (y < 0) pick(5 + Math.min(4, (look - n) * 2));
  }

  // ---- camera ----
  const cam = { v: null, push: 0, yaw: 0, time: 0 }; let drag = null; const at = new ctx.THREE.Vector3(), right = new ctx.THREE.Vector3();
  function camera(dt) {
    if (phase !== 'on' && phase !== 'out') return false; const c = game.car, C = ctx.camera, want = VIEWS[topic()], flat = [want[0] + cam.push, want[1], want[2], ...want[3], want[4], want[5]], k = 1 - Math.exp(-dt * 3.2);
    if (!cam.v) { cam.v = flat; cam.time = 0; } else for (let i = 0; i < flat.length; i++) cam.v[i] += (flat[i] - cam.v[i]) * k; cam.time += dt;
    const [yaw, d0, up, ox, oy, oz, fov, sway] = cam.v, big = game.spec.body.L / 2.2, dist = d0 * (big < 1 ? 0.86 : big), a = c.h + yaw + sway * Math.sin(cam.time * 0.16), fx = Math.sin(c.h), fz = -Math.cos(c.h);
    at.set(c.x + fx * oz - fz * ox, c.y + oy, c.z + fz * oz + fx * ox); C.position.set(at.x + Math.sin(a) * dist, c.y + up * Math.max(1, big), at.z - Math.cos(a) * dist);
    C.fov = fov; right.set(-Math.cos(a), 0, -Math.sin(a)); at.addScaledVector(right, dist * 0.17 * Math.min(1.3, C.aspect / 1.78)); C.lookAt(at); C.updateProjectionMatrix(); return true; // aim beside the car: it stands left of the panel
  }

  // ---- open and close: the world is paused, the car is lent to the show and comes back exactly as it was ----
  const take = () => { if (!game.paused) { game.paused = true; took.paused = true; } if (!game.inputLock) { game.inputLock = true; took.lock = true; } };
  const release = () => { if (took.paused) game.paused = false; if (took.lock) game.inputLock = false; took = {}; };
  function open() {
    if (phase) return; if (!box) build(); phase = 'in'; t = 0; tab = 2; look = PAINTS.indexOf(paintOf(P.paint)); part = 0; sure = 0; take(); fade.classList.add('on');
  }
  function close() { if (phase !== 'on') return; phase = 'out'; t = 0; preview(); box.classList.remove('on'); fade.classList.add('on'); }
  function end(restore) { // restore false: a mode has just put the car somewhere else
    if (!phase) return; phase = ''; preview(); if (saved && restore) { game.place({ x: saved.x, z: saved.z, h: saved.h }); Object.assign(game.car, saved); } saved = null; drag = null; document.body.classList.remove('in-garage'); box.classList.remove('on'); fade.classList.remove('on'); release();
  }
  function update(dt) {
    if (!phase) return; take(); t += dt; ctx.time += dt; // cars stand still, rain and water carry on
    if (sure > 0 && (sure -= dt) <= 0) draw();
    if (phase === 'in' && t > 0.25) { saved = { ...game.car }; game.place(SPOT); game.car.steer = -0.38; game.car.pitch = Math.atan(-deckSlope(SPOT.z) * Math.cos(SPOT.h)); cam.v = null; cam.push = 0; phase = 'on'; document.body.classList.add('in-garage'); refresh(); box.classList.add('on'); t = 0; }
    else if (phase === 'on') { if (t > 0.1) fade.classList.remove('on'); keys(); }
    else if (phase === 'out' && t > 0.25) return end(true);
    if (saved) for (const l of [ctx.traffic, ctx.vehicles]) { let n = 0; for (const c of l) if (c.hero || Math.hypot(c.x - SPOT.x, c.z - SPOT.z) > CLEAR) l[n++] = c; l.length = n; } // rebuilt by the main loop every frame
  }
  return { open, close, abort: () => end(false), update, camera, refresh: () => phase === 'on' && draw(), get isOpen() { return !!phase; } };
}
