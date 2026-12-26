// Start screen, pause menu, settings and controls. Solo starts on the start screen; ?menu=0 and rooms go straight to the road.
import { spawnPoint, groundY } from '../../../shared/layout.js'; import { createView } from './menu/view.js';
const cap = (s) => String(s)[0].toUpperCase() + String(s).slice(1), ONOFF = [[true, 'On'], [false, 'Off']], DEF = { volume: 0.7, music: true, units: 'kmh', shake: true, fps: false, steering: 'normal', damage: 'full', city: true };
export default (game) => {
  const { hud, input, query, root, camera } = game, has = (...n) => game.features.some((f) => n.includes(f.n)), set = (k) => game.settings[k] ?? DEF[k], calm = matchMedia('(prefers-reduced-motion: reduce)'); hud.attach(game);
  let kind = null, took = {}, child = null, wasLocked = false, t = 0, applying = false, cutNext = false;
  const view = createView(root, { device: () => input.device, onRootBack: () => { if (kind === 'pause') close(); } });

  // ---- open and close: only what was free is taken, and only that is given back ----
  function open(k, label) {
    if (kind === k) return; if (kind) close(true); kind = k; took = { lock: !game.inputLock, pause: k === 'pause' && !game.online && !game.paused, hold: k === 'start' && !game.hold };
    if (took.lock) game.inputLock = true; if (took.pause) game.paused = true; if (took.hold) game.hold = true; root.classList.add('menu-open'); view.el.dataset.kind = k; t = 0; cutNext = true; view.show(k === 'start' ? home : pause, label); game.emit('pause', { on: true, screen: k });
  }
  function close(silent) {
    if (!kind) return; const k = kind; kind = null; view.hide(); root.classList.remove('menu-open'); if (took.lock) game.inputLock = false; if (took.pause) game.paused = false; if (took.hold) game.hold = false; took = {};
    if (k === 'start') game.setCamera(game.cameraMode); if (!silent) game.emit('pause', { on: false, screen: k });
  }
  const drive = () => { close(); hud.hint(input.device === 'pad'); };
  const goHome = () => { game.stopMode(); game.place(spawnPoint(0)); open('start'); };
  // Garage and photo mode bring their own screen and lock; this menu returns when they let go of it.
  const visit = (what) => { const from = kind, label = view.label; close(); child = { from, label, t: 0, seen: false }; game.emit('open', { what }); };

  // ---- modes: options are read when a screen is drawn, so a mode may declare them late, as a function, or with plain values ----
  const optsOf = (m) => { const l = game.guard(`options ${m.id}`, () => (typeof m.options === 'function' ? m.options() : m.options)) || []; return l.filter((x) => x?.k && x.values?.length).map((x) => ({ ...x, label: x.label || cap(x.k), values: x.values.map((v) => (Array.isArray(v) ? [v[0], String(v[1] ?? v[0])] : v && typeof v === 'object' ? [v.value, String(v.label ?? v.value)] : [v, cap(v)])) })); };
  const picked = (m) => { const saved = game.store.get(`mode.${m.id}`, {}), o = {}; for (const x of optsOf(m)) { const v = x.k === 'difficulty' ? game.settings.difficulty ?? saved[x.k] : saved[x.k]; o[x.k] = x.values.some((y) => y[0] === v) ? v : x.value ?? x.values[0][0]; } return o; };
  const pick = (m, k, v) => { game.store.set(`mode.${m.id}`, { ...game.store.get(`mode.${m.id}`, {}), [k]: v }); if (k === 'difficulty') game.set('difficulty', v); };
  let lastOpts = {}; const start0 = game.startMode; game.startMode = (id, o) => { const m = game.modes.find((x) => x.id === id), was = lastOpts; lastOpts = o && Object.keys(o).length ? o : m ? picked(m) : {}; const ok = start0(id, lastOpts); if (!ok) lastOpts = was; return ok; }; // key R uses the choices made in the menu
  const go = (m, o) => { close(); game.startMode(m.id, o); };

  // ---- screens ----
  const extras = () => [{ label: 'Settings', note: 'Picture, sound, time of day and weather.', act: () => view.push(settings) }, { label: 'Controls', note: 'Keyboard and gamepad.', act: () => view.push(controls) }];
  const garage = () => (has('garage') ? [{ label: 'Garage', note: 'Paint and upgrades.', act: () => visit('garage') }] : []);
  const home = () => { const modes = game.modes.map((m) => ({ label: m.title || cap(m.id), note: m.blurb, act: () => (optsOf(m).length ? view.push(() => setup(m)) : go(m, {})) })); return { home: true, title: 'Nightspan', rows: [{ label: 'Free drive', note: 'The whole city, the bridge and the headland. No clock.', act: drive }, ...modes, ...garage(), ...extras()], gap: modes.length + 1 }; };
  const setup = (m) => { const o = optsOf(m); return { title: m.title || cap(m.id), sub: m.blurb, rows: [...o.map((x) => ({ label: x.label, note: x.note, values: x.values, get: () => picked(m)[x.k], set: (v) => pick(m, x.k, v) })), { label: 'Start', act: () => go(m, picked(m)) }], focus: o.length, gap: o.length }; };
  const pause = () => {
    const m = game.mode, name = m && (m.title || cap(m.id)); return { title: game.online ? 'Menu' : 'Paused', sub: game.online ? 'The room keeps running while this is open.' : name || 'Free drive', rows: [{ label: 'Resume', act: () => close() },
      ...(m ? [{ label: 'Restart', note: 'From the beginning, with the same choices.', act: () => go(m, lastOpts) }, { label: `End ${name.toLowerCase()}`, note: 'Back to free drive, right where you are.', act: () => { close(); game.stopMode(); } }] : []),
      ...(game.online ? [] : garage()), ...(!game.online && has('photo', 'camera') ? [{ label: 'Photo mode', note: 'Move the camera and take a picture.', act: () => visit('photo') }] : []), ...extras(),
      ...(game.online || query.has('room') ? [] : [{ label: 'Main menu', note: m ? `Ends the ${name.toLowerCase()}.` : 'Choose another way to drive.', act: goHome }])] };
  };
  const opt = (label, k, values, note, more) => ({ label, note, values, get: () => set(k), set: (v) => game.set(k, v), ...more });
  const settings = () => ({ title: 'Settings', rows: [
    { label: 'Picture quality', note: () => (game.tier === 'cinematic' ? 'Heavy: meant for photo mode and strong graphics cards. Expect a low frame rate on a laptop.' : 'Lower it if the game does not feel smooth.'), values: game.tiers.map((q) => [q, cap(q)]), get: () => game.tier, set: (v) => game.set('quality', v) },
    { label: 'Time of day', values: game.envs.map((e) => [e, cap(e)]), get: () => game.envName, set: (v) => game.set('env', v) },
    { label: 'Weather', values: game.weathers.map((w) => [w, cap(w)]), get: () => game.weatherName, set: (v) => game.set('weather', v) },
    { label: 'Volume', note: 'M mutes at any time.', values: Array.from({ length: 11 }, (_, i) => [i / 10, i ? `${i * 10}%` : 'Off']), get: () => Math.round(set('volume') * 10) / 10, set: (v) => game.set('volume', v), ticks: true }, opt('Music', 'music', ONOFF), opt('Speed units', 'units', [['kmh', 'km/h'], ['mph', 'mph']]),
    opt('Steering', 'steering', [['calm', 'Calm'], ['normal', 'Normal'], ['quick', 'Quick']], 'How sharply the car answers left and right.'), opt('Crash damage', 'damage', [['full', 'Looks and handling'], ['looks', 'Looks only'], ['off', 'Off']], 'Backspace or the garage repairs the car.'), opt('City reacts', 'city', ONOFF, 'Solo: smooth driving brings green lights, lit windows and fuller music. A crash hushes it all.'), opt('Camera shake', 'shake', ONOFF, 'Turn it off if the motion bothers you.'), opt('Show frame rate', 'fps', ONOFF)] });
  const controls = () => {
    const cam = has('camera'), rows = [['Accelerate, brake', 'W S', 'RT LT'], ['Steer', 'A D', 'Left stick'], ['Handbrake', 'Space', 'A'], ...(has('garage') ? [['Boost', 'Shift', 'B']] : []), ['Back to the road', 'Backspace', 'Back'], ['Change camera', 'C', 'Y'], ...(cam ? [['Look back', 'B', 'LB'], ['Horn', 'H', 'X'], ['Photo mode', 'F', ''], ['Replay', 'V', '']] : []), ...(game.online || game.modes.some((m) => m.id === 'race') ? [['Start a race', 'R', '']] : []), ...(has('garage') ? [['Garage', 'G', '']] : []), ['Time of day, weather', 'T Y', ''], ['Picture quality, mute', 'Q M', ''], ['Menu', 'Esc P', 'Start']];
    const tb = document.createElement('table'); tb.innerHTML = '<thead><tr><th></th><th>Keyboard</th><th>Gamepad</th></tr></thead>'; const b = tb.createTBody(); for (const [a, k, p] of rows) { const r = b.insertRow(); r.insertCell().textContent = a; for (const l of [k.split(' '), p === 'Left stick' ? [p] : p.split(' ')]) { const c = r.insertCell(); for (const x of l) if (x) { const e = document.createElement('kbd'); e.textContent = x; c.append(e); } } }
    return { title: 'Controls', body: tb, rows: [{ label: 'Back', act: () => view.back() }] };
  };

  // ---- settings: applied now and on change; the T, Y and Q keys are remembered too, but not what a mode sets for itself ----
  const apply = (f) => { applying = true; try { f(); } finally { applying = false; } }, keep = (k, v) => { if (!applying && !game.mode && game.settings[k] !== v) game.set(k, v); };
  game.on('quality', (v) => keep('quality', v)); game.on('env', (v) => keep('env', v)); game.on('weather', (v) => keep('weather', v));
  game.on('setting', ({ k, v }) => apply(() => { if (k === 'quality' && game.tier !== v) game.setTier(v); else if (k === 'env' && game.envName !== v) game.setEnv(v); else if (k === 'weather' && game.weatherName !== v) game.setWeather(v); }));
  apply(() => { const s = game.settings; if (!query.has('q') && game.tiers.includes(s.quality) && s.quality !== game.tier) game.setTier(s.quality); if (game.weathers.includes(s.weather)) game.setWeather(s.weather); });

  // ---- touch-only devices ----
  if (matchMedia('(any-pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) { const d = game.panel('touch-note'); d.textContent = 'Nightspan needs a keyboard or a gamepad. Connect one to drive.'; const off = () => d.remove(); addEventListener('keydown', off, { once: true }); addEventListener('gamepadconnected', off, { once: true }); }

  game.on('start', () => { if (game.envs.includes(game.settings.env) && game.settings.env !== game.envName) apply(() => game.setEnv(game.settings.env)); /* the warm-up behind the loading screen ends at dusk, so this has to come after it */ if (query.get('menu') !== '0' && !query.has('room')) open('start'); else hud.hint(false); });
  return {
    order: -100, // first, so its start-screen camera wins
    update(dt) {
      t += dt; input.ui = game.inputLock; if (kind) view.tick();
      else if (child) { child.t += dt; if (game.inputLock) child.seen = true; else if (child.seen || child.t > 1) { const c = child; child = null; if (c.seen) open(c.from, c.label); } }
      else if (!game.inputLock && !wasLocked && (input.pressed('Escape') || input.pressed('KeyP'))) open('pause'); // wasLocked: the same Esc may just have closed another panel
      wasLocked = game.inputLock;
    },
    // Slow drift in front of the parked car, which stands right of the menu column with the avenue behind it.
    camera() {
      if (kind !== 'start') return false; const c = game.car, y = groundY(c.x, c.z), a = c.h - 0.5 + (calm.matches ? 0 : Math.sin(t * 0.09) * 0.16), R = 8.6, sx = Math.sin(a), sz = -Math.cos(a), off = 2.5;
      camera.position.set(c.x + sx * R, y + 1.25, c.z + sz * R); camera.lookAt(c.x - sz * off, y + 1.35, c.z + sx * off); camera.fov = 40; camera.updateProjectionMatrix(); if (cutNext) { game.ctx.cut = true; cutNext = false; } return true;
    },
  };
};
