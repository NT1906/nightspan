// Turns the state of the car and the world into sound. Loops are created when they become audible and dropped again when silent, so only about a dozen run at a time.
import { ENGINE_RPM } from './synth.js'; import { createMusic } from './music.js';
const clamp = (v, a = 0, b = 1) => (v > a ? (v < b ? v : b) : a), LOG = ENGINE_RPM.map(Math.log), SND = { engine: 1, pitch: 1, whine: 0 }, HEAVY = [0, 0, 0, 0, 0.35, 1, 1]; // by traffic type: van, bus, truck
// Deck joints as drawn by world/road/carriageway.js: every 150 m, at the towers and at the abutments.
const JOINTS = [-899.4, -825, -675, -525, -450, -375, -225, -75, 75, 225, 375, 450, 525, 675, 825, 899.4];
export function createMixer(c, bufs) {
  const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
  const vol = gain(0, c.destination), lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.18; lim.connect(vol);
  const sum = gain(0.62, lim), world = gain(1, sum), amb = gain(1, sum), ui = gain(1, sum), tone = c.createBiquadFilter(), eng = gain(0, world); tone.type = 'lowpass'; tone.frequency.value = 800; tone.Q.value = 0.4; tone.connect(eng);
  // A parameter that is only touched when it really changed: automation calls are what costs time on the main thread.
  const par = (p, tc = 0.05, eps = 0.004) => { let was = p.value; return (v, k = tc) => { if (!Number.isFinite(v) || (Math.abs(v - was) <= eps * Math.max(Math.abs(was), 0.02) && (v !== 0 || was === 0))) return; was = v; p.setTargetAtTime(v, c.currentTime, k); }; };
  const loops = [];
  function loop(name, bus, { pan = false, tc = 0.05 } = {}) {
    const g = gain(0, bus), pn = pan ? c.createStereoPanner() : null, G = par(g.gain, tc), P = pn && par(pn.pan, 0.06, 0.02); if (pn) { g.disconnect(); g.connect(pn).connect(bus); }
    const l = { src: null, R: null, quiet: 0, now: 0, set(v, rate = 1, p = 0) { v = v > 0.0006 ? v : 0; l.now = v; if (v && !l.src && bufs[name]) { const s = (l.src = c.createBufferSource()); s.buffer = bufs[name]; s.loop = true; s.playbackRate.value = rate; s.connect(g); s.start(0, Math.random() * s.buffer.duration); l.R = par(s.playbackRate, 0.03, 0.002); } if (v) l.quiet = 0; if (!l.src) return; G(v); if (v) { l.R(rate); P?.(clamp(p, -1, 1)); } }, rest(dt) { if (l.src && !l.now && (l.quiet += dt) > 1.2) { l.src.stop(); l.src.disconnect(); l.src = null; l.quiet = 0; } } };
    loops.push(l); return l;
  }
  let shots = 0; // one-shots in the air
  function play(name, g = 1, rate = 1, pan = 0, bus = world, at = 0, len = 0) { // len: cut it off after so many seconds
    if (!bufs[name] || shots > 22 || !(g > 0.004)) return; const s = c.createBufferSource(), a = c.createGain(); s.buffer = bufs[name]; s.playbackRate.value = rate; a.gain.value = g; s.connect(a); let end = a; if (pan) { end = c.createStereoPanner(); end.pan.value = clamp(pan, -1, 1); a.connect(end); } end.connect(bus); shots++; s.onended = () => { shots--; end.disconnect(); }; const t0 = c.currentTime + Math.max(at, 0); s.start(at > 0 ? t0 : 0); if (len) { a.gain.setValueAtTime(g, t0 + len); a.gain.linearRampToValueAtTime(0, t0 + len + 0.04); s.stop(t0 + len + 0.05); }
  }
  const E = ENGINE_RPM.map((r, i) => [loop(`on${i}`, tone, { tc: 0.03 }), loop(`off${i}`, tone, { tc: 0.03 })]), one = (n, b = world, o) => loop(n, b, o);
  const turbo = one('turbo'), road = one('road'), wetroad = one('wetroad'), wind = one('wind'), squeal = one('squeal', world, { tc: 0.04 }), scrub = one('scrub', world, { tc: 0.04 }), deck = one('bridge'), rain = one('rain', amb, { tc: 0.3 }), roof = one('roof', amb, { tc: 0.3 }), city = one('city', amb, { tc: 0.5 }), boostL = one('boost', world, { tc: 0.07 }), hornL = one('horn', world, { tc: 0.012 }), sirenL = one('siren', world, { pan: true, tc: 0.09 });
  const cars = Array.from({ length: 3 }, () => ({ l: loop('passing', world, { pan: true, tc: 0.07 }), key: null, wait: 0 })), music = createMusic(c, bufs, sum);
  const T = par(tone.frequency, 0.05, 0.01), EG = par(eng.gain, 0.035), WG = par(world.gain, 0.09), AG = par(amb.gain, 0.2);
  // state
  let rpm = 950, load = 0, press = 0, gear = 1, dip = 0, sinceShift = 9, crackle = 0, thr0 = 0, z0 = null, lastHit = -9, clock = 0, menu = null, boosting = false;
  const sir = { level: 0, x: 0, z: 0, t: -9, px: 0, pz: 0, vr: 0 }, L = { x: 0, z: 0, rx: 1, rz: 0, vx: 0, vz: 0 };
  const near = [{ d: 0, k: null, x: 0, z: 0, vx: 0, vz: 0, v: 0, heavy: 0, race: 0 }, {}, {}].map((o) => ({ ...o })); let nNear = 0;
  const panTo = (x, z) => { const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz) || 1; return ((dx * L.rx + dz * L.rz) / d) * Math.min(1, d / 4) * 0.8; };
  const offer = (d, k, s, vx, vz, v, heavy, race) => { let i = nNear < 3 ? nNear++ : 2; if (i === 2 && near[2].k !== null && nNear === 3 && near[2].d <= d) return; const o = near[i]; o.d = d; o.k = k; o.x = s.x; o.z = s.z; o.vx = vx; o.vz = vz; o.v = v; o.heavy = heavy; o.race = race; for (; i > 0 && near[i].d < near[i - 1].d; i--) { const q = near[i]; near[i] = near[i - 1]; near[i - 1] = q; } };

  function traffic(f, dt, slow) {
    nNear = 0; for (const o of near) { o.k = null; o.d = 1e9; }
    if (f?.cars) for (const o of f.cars) { const dx = o.x - L.x, dz = o.z - L.z, d = dx * dx + dz * dz; if (d < 8100) offer(d, o.id, o, Math.sin(o.h) * o.v, -Math.cos(o.h) * o.v, o.v, HEAVY[o.type] || 0, 0); }
    if (f?.actors) for (const a of f.actors) { const dx = a.x - L.x, dz = a.z - L.z, d = dx * dx + dz * dz; if (d < 14400) offer(d * 0.4, a, a, a.vx || 0, a.vz || 0, Math.abs(a.v || 0), 0, 1); }
    for (const v of cars) { let on = null; for (let i = 0; i < nNear; i++) if (near[i].k === v.key && v.key !== null) on = near[i]; if (!on) { v.l.set(0); v.key = null; v.wait -= dt; if (v.wait > 0) continue; for (let i = 0; i < nNear && !on; i++) if (near[i].k !== null && !cars.some((o) => o.key === near[i].k)) on = near[i]; if (!on) continue; v.key = on.k; }
      v.wait = 0.2; // a voice fades out before it moves to another car
      const dx = on.x - L.x, dz = on.z - L.z, d = Math.hypot(dx, dz) || 1, vr = ((on.vx - L.vx) * dx + (on.vz - L.vz) * dz) / d, rel = Math.hypot(on.vx - L.vx, on.vz - L.vz), dop = 343 / (343 + clamp(vr, -90, 90) * 1.25);
      v.l.set((on.race ? 0.62 : 0.5 + 0.3 * on.heavy) * clamp((on.v + rel * 0.6) / 30, 0.1) / (1 + (d / (on.race ? 11 : 7)) ** 2), (on.race ? 1.15 + on.v / 55 : (1 - 0.36 * on.heavy) * (0.75 + on.v / 60)) * dop * slow, panTo(on.x, on.z));
    }
  }
  const api = {
    // Behind the loading screen, while the context still sleeps: start every loop once at zero volume, so the first key press finds all of it ready. Unused loops are dropped a second later.
    warm() { for (const l of loops) { l.set(0.001); l.set(0); } },
    play, volume(v) { vol.gain.cancelScheduledValues(c.currentTime); vol.gain.setTargetAtTime(v, c.currentTime, 0.04); }, get voices() { return loops.filter((l) => l.src).length + shots; },
    event(n, d = {}) {
      const at = d.x === undefined ? 1 : 1 / (1 + (Math.hypot(d.x - L.x, d.z - L.z) / 30) ** 2), pan = d.x === undefined ? 0 : panTo(d.x, d.z) * 0.6, r = 0.9 + 0.2 * Math.random();
      if (n === 'click') play('click', 0.22, r, 0, ui);
      else if (n === 'hit') { if (clock - lastHit < 0.14) return; lastHit = clock; const lost = d.lost ?? 8, k = clamp(lost / 22); if (lost < 2.5) return play('scrape', 0.12 + 0.05 * lost, r, pan); play('thud', 0.35 + 0.65 * k, r * (1.1 - 0.25 * k), pan * 0.4); play('crunch', 0.15 + 0.7 * k, r * (1.15 - 0.3 * k), pan); if (lost > 15) play('glass', 0.35 * k, r, pan, world, 0.03); }
      else if (n === 'smash') { const k = String(d.kind || ''), v = clamp((d.speed ?? 12) / 32, 0.25), g = (0.25 + 0.6 * v) * at; if (/tree|bush|hedge|plant|shrub|leaf/i.test(k)) { play('leaves', g, r, pan); play('wood', g * 0.6, r * 0.8, pan); } else if (/shelter|glass|kiosk|booth|phone|window|ad/i.test(k)) { play('glass', g, r, pan); play('metal', g * 0.4, r * 0.8, pan); } else if (/cone|bin|bag|box|crate|bench|table|chair|wood|plastic|trash|cafe|parasol|aframe|cart|barrier/i.test(k)) play('wood', g, r, pan); else { play('metal', g * 0.8, r * (/lamp|pole|signal|post/i.test(k) ? 0.72 : 1.05), pan); play('thud', g * 0.5, r * 1.2, pan); } }
      else if (n === 'siren') { const dt = clock - sir.t; if (dt > 0.02 && dt < 0.5) { const a = Math.hypot(d.x - L.x, d.z - L.z), b = Math.hypot(sir.x - L.x, sir.z - L.z); sir.vr += (clamp((a - b) / dt, -60, 60) - sir.vr) * 0.3; } else sir.vr = 0; sir.level = clamp(d.level ?? 0); sir.x = d.x ?? L.x; sir.z = d.z ?? L.z; sir.t = clock; }
      else if (n === 'honk') { const big = d.type === 5 || d.type === 6, q = (big ? 0.62 : 0.88) + 0.05 * ((d.id || 0) % 6), v = 0.5 * at * (d.gain ?? 1); play('horn', v, q, pan, world, 0, d.long ? 0.42 / q : 0.13); if (!d.long) play('horn', v, q, pan, world, 0.2, 0.17); }
      else if (n === 'birds') for (let i = 0; i < 5; i++) play('leaves', 0.16 * at, 1.5 + 0.5 * Math.random(), pan, world, 0.01 + i * 0.07);
      else if (n === 'boost') { if (d.on && !boosting) play('whoosh', 0.4, 1.1); boosting = !!d.on; }
      else if (n === 'race') { const p = d.phase; if (p === 'count') play('beep', 0.42, 1, 0, ui); else if (p === 'go') play('beep', 0.55, 1.5, 0, ui); else if (p === 'gate') play('chime', 0.3, 1.12, 0, ui); else if (p === 'lap') [1, 1.335].forEach((q, i) => play('chime', 0.34, q, 0, ui, i * 0.11)); else if (p === 'finish') [1, 1.26, 1.498, 2].forEach((q, i) => play('chime', 0.36, q, 0, ui, i * 0.13)); }
      else if (n === 'thunder') play('thunder', d.gain ?? 0.85, 0.8 + 0.4 * Math.random(), Math.random() - 0.5, amb, Math.max(0.01, d.delay || 0));
      else if (n === 'score') { if (d.kind === 'nearmiss') play('whoosh', 0.3, 1.4, 0); } else if (n === 'award') play('chime', 0.16, 1.498, 0, ui);
      else if (n === 'pause') { menu = d.on ? d.screen || 'pause' : null; play('click', 0.2, 0.8, 0, ui); }
    },
    update(car, throttle, rainNow, f, game, dt, horn = false) {
      clock += dt; const rep = game?.replay, frozen = rep ? !rep.playing : !!game?.paused && !game?.online, cock = !rep && game?.cameraMode === 2, slow = rep ? 0.35 + 0.65 * rep.rate : 1, s = rep ? rep.car : car, thr = rep ? rep.throttle : clamp(+throttle || 0), wet = game?.ctx.weather.wet ?? (rainNow > 0 ? 1 : 0);
      WG(frozen ? 0 : menu === 'start' ? 0.3 : 1); AG(frozen ? 0.45 : cock ? 0.7 : 1); music.update(!!(game && (game.settings.music ?? true)), frozen ? 0.8 : 1, game?.mood || 0);
      // the listener sits at the camera and moves with the car (trackside cameras of the replay stand still)
      const m = game?.ctx.camera.matrixWorld.elements; if (m) { L.x = m[12]; L.z = m[14]; L.rx = m[0]; L.rz = m[2]; const q = Math.hypot(L.rx, L.rz) || 1; L.rx /= q; L.rz /= q; } else { L.x = s.x; L.z = s.z; L.rx = Math.cos(s.h); L.rz = Math.sin(s.h); } const ride = !rep || rep.riding; L.vx = ride ? s.vx : 0; L.vz = ride ? s.vz : 0;
      const far = Math.max(0, Math.hypot(s.x - L.x, s.z - L.z) - 16), by = 1 / (1 + (far / 26) ** 2), v = Math.hypot(s.vx, s.vz) || 0, inCity = clamp((Math.abs(s.z) - 850) / 150);
      rain.set(rainNow * 0.8 * (cock ? 0.45 : 1)); roof.set(rainNow * (cock ? 1.1 : 0.4) * (rep ? 0 : 1)); city.set((0.1 + 0.55 * inCity) * (1 - 0.5 * clamp(v / 50))); for (const l of loops) l.rest(dt);
      if (frozen) { hornL.set(0); return; } // everything on the world bus keeps its last value behind the closed gain
      // --- engine ---
      const snd = game?.spec?.sound || SND, x = game?.hold ? 0.22 + 0.55 * thr : clamp(s.rpm, 0.2, 1.06), g = s.gear; sinceShift += dt;
      if (g !== gear) { if (g > gear && gear > 0 && sinceShift > 0.35) { dip = 0.13; if (thr > 0.6 && rpm > 4000 && !snd.whine) play('pop', 0.22, 0.75, 0, tone, 0.04); } else if (g < gear && g > 0 && thr < 0.3 && rpm > 2500) crackle = Math.max(crackle, 0.25); gear = g; sinceShift = 0; }
      dip = Math.max(0, dip - dt); rpm += (950 + ((x - 0.2) / 0.8) * 6500 - rpm) * (1 - Math.exp(-dt * (sinceShift < 0.3 ? 16 : 24))); load += ((dip ? 0.08 : thr) - load) * (1 - Math.exp(-dt * 14));
      const n = snd.whine ? 0 : clamp((rpm - 950) / 6500), up = game?.tune.power ?? 1; if (thr0 > 0.6 && thr < 0.25 && v > 6) { if (press > 0.35) play('valve', 0.26 * press * by, 0.9 + 0.25 * Math.random()); if (n > 0.42) crackle = 0.5 + 0.9 * n; } thr0 = thr > thr0 ? thr : Math.max(thr, thr0 - dt * 6);
      if (crackle > 0) { crackle -= dt; if (thr > 0.3) crackle = 0; else if (Math.random() < dt * 11 * n) play('pop', (0.16 + 0.34 * Math.random()) * n, 0.75 + 0.6 * Math.random(), 0, tone); }
      press += (thr * n - press) * (1 - Math.exp(-dt * (thr > 0.3 ? 2.4 : 7)));
      const lr = Math.log(Math.max(700, rpm)); let b = 0; while (b < LOG.length - 2 && lr > LOG[b + 1]) b++; const u = clamp((lr - LOG[b]) / (LOG[b + 1] - LOG[b])), on = Math.sqrt(load), of = Math.sqrt(1 - load), dop = rep ? 343 / (343 + clamp(((s.vx - L.vx) * (s.x - L.x) + (s.vz - L.vz) * (s.z - L.z)) / (Math.hypot(s.x - L.x, s.z - L.z) || 1), -90, 90)) : 1;
      const volt = clamp(v / 42); for (let i = 0; i < E.length; i++) { const w = i === b ? Math.cos((u * Math.PI) / 2) : i === b + 1 ? Math.sin((u * Math.PI) / 2) : 0, r = (rpm / ENGINE_RPM[i]) * dop * slow * snd.pitch; E[i][0].set(w * on, r); E[i][1].set(w * of, r); }
      T((420 + 2600 * n + 4200 * load * (0.35 + 0.65 * n)) * (cock ? 0.55 : 1) * (0.4 + 0.6 * by)); EG((0.3 + 0.24 * n + 0.42 * load) * (dip ? 0.45 : 1) * (cock ? 1.15 : 1) * by * 1.15 * snd.engine); if (snd.whine) turbo.set((0.012 + 0.1 * load) * clamp(v / 3) * by, (0.35 + 1.15 * volt) * slow); /* electric: only the motor's whine */ else turbo.set(press * press * 0.13 * (0.6 + 0.6 * up) * by, (0.55 + 0.75 * press) * slow);
      // --- tyres, air ---
      const hand = !rep && f?.inp?.hand ? clamp(v / 15) : 0, drift = clamp(s.drift || 0), side = Math.abs(s.yaw || 0) * v, bite = clamp((side - 9.5) / 4) * 0.14, sl = s.slip || 0, dry = 1 - 0.8 * clamp(wet);
      road.set(clamp((v / 55) ** 1.2) * 0.33 * by * (1 - 0.4 * wet), (0.75 + v / 130) * slow); wetroad.set(wet * clamp((v / 42) ** 1.25) * 0.5 * by, 0.85 + v / 200); wind.set(clamp((v / 74) ** 2, 0, 1.15) * 0.58 * (ride ? 1 : 0), 0.65 + v / 110);
      squeal.set((clamp((sl - 2) / 6) * (0.4 + 0.2 * drift) + bite) * dry * by * clamp(v / 5), (0.86 + clamp(sl / 40) + v / 500) * slow); scrub.set((clamp((sl - 0.9) / 7) * 0.6 + hand * 0.4 + (s.brake && v > 12 ? 0.07 : 0)) * by * clamp(v / 4), 0.8 + v / 140);
      boostL.set(boosting ? 0.5 * by : 0, 0.85 + v / 200); hornL.set(horn ? 0.42 : 0);
      // --- bridge ---
      const br = Math.abs(s.z) < 900 && Math.abs(s.x) < 18; deck.set(br ? (0.05 + 0.34 * clamp(v / 60)) * by : 0, (0.9 + v / 500) * slow);
      const fz = -Math.cos(s.h) * 1.35, za = s.z + fz, zb = s.z - fz; if (z0 && Math.abs(za - z0[0]) < 6 && (br || Math.abs(s.z) < 905)) for (const j of JOINTS) for (let i = 0; i < 2; i++) { const p = z0[i], q = i ? zb : za; if ((p - j) * (q - j) < 0 && v > 1) play('joint', (0.25 + 0.6 * clamp(v / 55)) * (i ? 0.85 : 1) * by, 0.92 + 0.16 * Math.random() - i * 0.05); } if (z0) { z0[0] = za; z0[1] = zb; } else z0 = [za, zb];
      traffic(f, dt, slow);
      if (clock - sir.t > 0.45) sir.level = 0; const sd = Math.hypot(sir.x - L.x, sir.z - L.z); sirenL.set(sir.level ? 0.5 * sir.level * Math.max(0.1, 1 / (1 + (sd / 60) ** 2)) : 0, 343 / (343 + sir.vr) * slow, panTo(sir.x, sir.z));
    },
  };
  return api;
}
