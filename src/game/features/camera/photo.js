// Photo mode: the world stands still, the camera is free. Drag turns around the car, right drag looks around, WASD Q E move, the wheel zooms, Enter saves a PNG.
import { createSpace } from './space.js'; import { createHold } from './hold.js';
const WX = { clear: { wet: 0, rain: 0, fog: 1 }, 'light rain': { wet: 1, rain: 0.5, fog: 1.3 }, storm: { wet: 1, rain: 1, fog: 2 }, fog: { wet: 0.3, rain: 0, fog: 6 } }; // as in main.js: here the weather changes at once instead of over seconds
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), REACH = 120, cap = (s) => s[0].toUpperCase() + s.slice(1);
export function createPhoto(game) {
  const { camera, ctx, input } = game, V = ctx.THREE.Vector3, space = createSpace(40), hold = createHold(game), p = new V(), old = new V(), c0 = new V(), fw = new V(), sd = new V(), S = { yaw: 0, pitch: 0, roll: 0, fov: 50, ev: 0 };
  let el = null, first = null, shoot = false, dragged = false, drag = 0, out = {}, note = 0;
  const say = (s) => { out.note.textContent = s; note = 3; };
  function build() {
    el = game.panel('studio-ui photo'); el.innerHTML = '<div class="pad"></div><section><h2>Photo mode</h2></section>'; const box = el.querySelector('section'), pad = el.querySelector('.pad');
    const slider = (k, label, a, b, step, fmt) => { const l = document.createElement('label'), i = document.createElement('input'), o = document.createElement('output'); l.append(label, o, i); i.type = 'range'; i.min = a; i.max = b; i.step = step; i.oninput = () => { S[k] = +i.value; o.textContent = fmt(S[k]); }; i.onpointerup = () => i.blur(); box.append(l); return () => { if (document.activeElement !== i) i.value = S[k]; o.textContent = fmt(S[k]); }; };
    const pick = (label, list, get, set) => { const l = document.createElement('label'), s = document.createElement('select'); l.append(label, s); for (const n of list) s.add(new Option(cap(n), n)); s.onchange = () => { set(s.value); s.blur(); }; box.append(l); return () => { s.value = get(); }; };
    out.sync = [slider('fov', 'Field of view', 12, 100, 1, (v) => `${Math.round(v)}°`), slider('roll', 'Roll', -45, 45, 1, (v) => `${Math.round(v)}°`), slider('ev', 'Exposure', -2, 2, 0.1, (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`),
      pick('Time of day', game.envs, () => game.envName, (n) => game.setEnv(n)), pick('Weather', game.weathers, () => game.weatherName, weather)];
    const row = document.createElement('p'); for (const [t, f, c] of [['Save picture', () => (shoot = true), 'main'], ['Hide panel', hide, ''], ['Close', close, '']]) { const b = document.createElement('button'); b.textContent = t; b.className = c; b.onclick = () => { b.blur(); f(); }; row.append(b); } box.append(row);
    const help = document.createElement('small'); help.innerHTML = '<kbd>Drag</kbd> around the car <kbd>Right drag</kbd> look <kbd>W A S D</kbd> <kbd>Q E</kbd> move <kbd>Wheel</kbd> zoom <kbd>Z X</kbd> roll <kbd>Enter</kbd> save <kbd>Tab</kbd> hide panel <kbd>Esc</kbd> close'; out.note = document.createElement('small'); out.note.className = 'note'; out.note.setAttribute('role', 'status'); box.append(help, out.note);
    pad.addEventListener('contextmenu', (e) => e.preventDefault()); pad.addEventListener('pointerdown', (e) => { drag = e.button === 2 || e.shiftKey ? 2 : 1; pad.setPointerCapture(e.pointerId); }); pad.addEventListener('pointerup', () => (drag = 0)); pad.addEventListener('pointercancel', () => (drag = 0));
    pad.addEventListener('pointermove', (e) => { if (!drag) return; const k = (S.fov / 60) * 0.0035; if (drag === 1) orbit(e.movementX * 0.006, e.movementY * 0.005); else { S.yaw += e.movementX * k; S.pitch = clamp(S.pitch - e.movementY * k, -1.45, 1.45); } });
    pad.addEventListener('wheel', (e) => { e.preventDefault(); S.fov = clamp(S.fov * Math.exp(clamp(e.deltaY, -120, 120) * 0.0012), 12, 100); sync(); }, { passive: false });
  }
  const sync = () => { for (const f of out.sync) f(); }, hide = () => { el.classList.toggle('bare'); };
  function weather(n) { game.setWeather(n); if (WX[n]) Object.assign(ctx.weather, WX[n]); }
  const centre = () => c0.set(game.car.x, game.car.y + 0.8, game.car.z);
  const aim = () => { fw.subVectors(centre(), p).normalize(); S.yaw = Math.atan2(fw.x, -fw.z); S.pitch = Math.asin(clamp(fw.y, -1, 1)); };
  // Every move ends here: no walls, no ground, not too far from the car (the world is only drawn in full detail around it).
  function settle() { centre(); const d = p.distanceTo(c0); if (d > REACH) p.lerpVectors(c0, p, REACH / d); if (!space.push(p, 0.4)) p.copy(old); old.copy(p); }
  function orbit(da, db) { centre(); const dx = p.x - c0.x, dy = p.y - c0.y, dz = p.z - c0.z, r = Math.max(2.6, Math.hypot(dx, dy, dz)), a = Math.atan2(dx, dz) - da, b = clamp(Math.asin(clamp(dy / r, -1, 1)) + db, -0.3, 1.45); p.set(c0.x + Math.sin(a) * Math.cos(b) * r, c0.y + Math.sin(b) * r, c0.z + Math.cos(a) * Math.cos(b) * r); settle(); aim(); }
  function save(canvas) { // the pixels are copied now, but browsers encode a PNG in idle time: that can take seconds
    say('Saving the picture…'); note = 60;
    canvas.toBlob((b) => { if (!b) return say('The picture could not be saved.'); const a = document.createElement('a'), d = new Date(), z = (n) => String(n).padStart(2, '0'); a.href = URL.createObjectURL(b); a.download = `Nightspan ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); api.last = { size: b.size, name: a.download, w: canvas.width, h: canvas.height }; if (hold.on) say(`Saved to your downloads, ${canvas.width} × ${canvas.height}.`); }, 'image/png'); game.audio.mixer?.event('click');
  }
  function draw(render, dt) { // dt: real time while moving, so motion blur stays natural
    const e = ctx.exposure; ctx.exposure = e * 2 ** S.ev; try { if (shoot && ctx.pipeline.scale < 1) { const k = ctx.pipeline.scale; ctx.pipeline.setScale(1); render(1 / 60); render(1 / 60); save(ctx.renderer.domElement); shoot = false; ctx.pipeline.setScale(k); } render(real); if (shoot) { shoot = false; save(ctx.renderer.domElement); } } finally { ctx.exposure = e; }
  }
  let real = 1 / 60;
  function close() {
    if (!hold.on) return; hold.release(); el.hidden = true; drag = 0; shoot = false; removeEventListener('keydown', tab); game.photo = null;
    if (game.envName !== first.env) game.setEnv(first.env); if (game.weatherName !== first.weather) game.setWeather(first.weather); Object.assign(ctx.weather, first.wx); camera.up.set(0, 1, 0);
  }
  const tab = (e) => { if (e.code === 'Tab') { e.preventDefault(); hide(); } };
  for (const ev of ['reset', 'mode']) game.on(ev, () => close());
  const api = {
    get on() { return hold.on; }, last: null, close, state: S,
    open() {
      if (hold.on) return; if (game.online) return game.toast('Photo mode is only available in solo play'); if (game.replay || (game.inputLock && !game.paused)) return;
      if (!el) build(); el.hidden = false; el.classList.remove('bare'); out.note.textContent = ''; first = { env: game.envName, weather: game.weatherName, wx: { ...ctx.weather } }; Object.assign(S, { roll: 0, fov: Math.round(clamp(camera.fov * 0.8, 30, 70)), ev: 0 }); real = 1 / 60;
      const c = game.car; p.copy(camera.position); centre(); if (p.distanceTo(c0) < 3 || p.distanceTo(c0) > 25) p.set(c.x + Math.sin(c.h + 0.6) * 6, c.y + 1.4, c.z - Math.cos(c.h + 0.6) * 6); old.copy(p); if (!space.push(p, 0.4)) p.copy(camera.position); old.copy(p); aim(); hold.take(draw); game.photo = api; ctx.cut = true; sync(); addEventListener('keydown', tab);
    },
    update(dt) {
      hold.keep(); real = dt; if (input.pressed('Escape') || input.pressed('KeyF')) return close(); if (input.pressed('Enter')) shoot = true; if (note > 0 && (note -= dt) <= 0) out.note.textContent = '';
      const h = (a, b) => (input.held(b) ? 1 : 0) - (input.held(a) ? 1 : 0), fast = input.held('ShiftLeft') ? 3 : 1, m = dt * 5 * fast, x = h('KeyA', 'KeyD') * m, y = h('KeyQ', 'KeyE') * m, z = h('KeyS', 'KeyW') * m, a = h('ArrowLeft', 'ArrowRight'), b = h('ArrowDown', 'ArrowUp'), r = h('KeyZ', 'KeyX');
      if (x || y || z) { const cp = Math.cos(S.pitch); fw.set(Math.sin(S.yaw) * cp, Math.sin(S.pitch), -Math.cos(S.yaw) * cp); sd.set(Math.cos(S.yaw), 0, Math.sin(S.yaw)); p.addScaledVector(fw, z).addScaledVector(sd, x); p.y += y; settle(); }
      if (a || b) orbit(-a * dt * 1.2, b * dt * 0.9); if (r) { S.roll = clamp(S.roll + r * dt * 30, -45, 45); sync(); }
    },
    camera() { camera.position.copy(p); camera.rotation.set(S.pitch, -S.yaw, (-S.roll * Math.PI) / 180, 'YXZ'); camera.fov = S.fov; camera.updateProjectionMatrix(); return true; },
  };
  return api;
}
