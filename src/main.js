// Boot + game loop. Each visual system is an isolated module: default export create(ctx) -> {update(dt), setQuality?(q)}; a failing one is logged and skipped.
import * as THREE from 'three'; import { G } from './render/globals.js'; import { TIERS } from './render/quality.js'; import { SHOTS } from './bench/shots.js'; import { hdrInWorker } from './render/post/hdr.js';
import { groundY, deckSlope, spawnPoint, CIRCUIT, GATE_R } from '../shared/layout.js'; import { createTraffic, CAR_TYPES } from '../shared/traffic.js'; import { createCarState, stepCar, collideCars } from '../shared/physics.js'; import { createRace } from '../shared/race.js';
import { makeHero } from './vehicles/hero.js'; import { PLAYER_COLORS } from './vehicles/paint.js'; import { createInput } from './game/input.js'; import { connect } from './game/net.js'; import { createAudio } from './game/audio.js'; import { createHud } from './ui/hud.js';
const Q = new URLSearchParams(location.search), BENCH = Q.has('bench'), canvas = document.getElementById('view'), hud = createHud(document.getElementById('ui')); if (BENCH) document.body.classList.add('bench');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: BENCH }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 9000), off = new Set((Q.get('off') || '').split(',').filter(Boolean)); let tier = TIERS[Q.get('q')] ? Q.get('q') : 'high';
const ctx = { THREE, renderer, scene, camera, G, q: TIERS[tier], bench: BENCH, on: (n) => !off.has(n), off, noReflect: [], focus: new THREE.Vector3(), weather: { wet: 0, rain: 0, fog: 1 }, vehicles: [], traffic: [], time: 0, trafficTime: 0, exposure: 1, cut: true }; window.ctx = ctx;
const MODS = [['sky', () => import('./render/sky.js')], ['reflections', () => import('./render/reflections.js')], ['pipeline', () => import('./render/pipeline.js')], ['weather', () => import('./render/weather.js')], ['headlights', () => import('./render/headlights.js')], ['road', () => import('./world/road.js')], ['buildings', () => import('./world/buildings.js')], ['skyline', () => import('./world/skyline.js')], ['bridge', () => import('./world/bridge.js')], ['props', () => import('./world/props.js')], ['water', () => import('./world/water.js')], ['traffic', () => import('./vehicles/traffic.js')]];
let loading = false; THREE.DefaultLoadingManager.onStart = () => (loading = true); THREE.DefaultLoadingManager.onLoad = () => (loading = false);
hdrInWorker();
const systems = [], owned = {}; async function loadSystems() { const mods = await Promise.allSettled(MODS.map(([, f]) => f())); for (let i = 0; i < MODS.length; i++) { const n = MODS[i][0]; try { if (mods[i].status === 'rejected') throw mods[i].reason; const had = new Set(scene.children); systems.push([n, await mods[i].value.default(ctx)]); owned[n] = scene.children.filter((o) => !had.has(o)); } catch (e) { console.error(`[system ${n}] failed to start`, e); } } }
const guard = (n, f) => { try { f(); } catch (e) { if (!guard[n]) { guard[n] = 1; console.error(`[system ${n}]`, e); } } };
function setTier(t) { tier = t; ctx.q = TIERS[t]; Object.assign(dyn, { k: 1, t: 0, n: 0, slow: 0, skip: 2, good: 0, before: 0, fails: 0, hold: 0 }); ctx.pipeline?.setScale(1); resize(); for (const [n, s] of systems) guard(n, () => s.setQuality?.(ctx.q)); }
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, ctx.q.pr)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); ctx.pipeline?.resize(); ctx.reflections?.resize?.(); }
addEventListener('resize', resize);

const ENVS = ['dusk', 'night', 'day', 'sunset', 'overcast'], WX = { clear: { wet: 0, rain: 0, fog: 1 }, 'light rain': { wet: 1, rain: 0.5, fog: 1.3 }, storm: { wet: 1, rain: 1, fog: 2 }, fog: { wet: 0.3, rain: 0, fog: 6 } }; let env = 0, wx = 1, camMode = 0;
let car = createCarState(spawnPoint(0)), hero, sim = createTraffic({}), localRace = createRace(), net = null; const input = createInput(), audio = createAudio(), remotes = new Map(), v3 = () => new THREE.Vector3(), camPos = v3(), camLook = v3();
// Both lists are rebuilt in place every frame from pooled objects (no per-frame garbage): read them, do not keep references to their entries.
const vehList = [], heroV = { len: 4.6, hero: true }, pool = [], drawn = [];
const vehicles = (list) => { heroV.x = car.x; heroV.y = car.y; heroV.z = car.z; heroV.h = car.h; heroV.v = car.speed; heroV.vx = car.vx; heroV.vz = car.vz; heroV.brake = car.brake; vehList.length = 0; vehList.push(heroV); for (const r of remotes.values()) if (r.s) vehList.push(r.s); for (const c of list) vehList.push(c); ctx.vehicles = vehList; };
const withY = (cs) => { drawn.length = 0; for (let i = 0; i < cs.length; i++) { const c = cs[i], o = (pool[i] ||= {}); o.id = c.id ?? i; /* server snapshots carry no id: the index is the id */ o.type = c.type; o.color = c.color; o.x = c.x; o.z = c.z; o.y = groundY(c.x, c.z); o.h = c.h; o.v = c.v; o.brake = c.brake; o.pitch = Math.abs(c.z) < 900 ? Math.atan(deckSlope(c.z) * -Math.cos(c.h)) : 0; o.len = CAR_TYPES[c.type].len; drawn.push(o); } return drawn; };
const gate = new THREE.Mesh(new THREE.TorusGeometry(9, 0.12, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.8, 0.3), transparent: true, opacity: 0.8 })); gate.visible = false; scene.add(gate);
// With no sun (dusk, night, overcast) both sun lights leave the scene: the shaders without shadow coordinates and shadow code save 1-1.5 ms.
// Load the next time of day ahead of the key press. setEnv keeps the last request only, so asking for the next one and at once for the current one fills its cache without changing the picture.
function preloadEnv() { if (ctx.envKeep >= ENVS.length) return; /* all baked while loading */ ctx.setEnv(ENVS[(env + 1) % ENVS.length]).catch(() => {}); ctx.setEnv(ENVS[env]); }
// Behind the loading screen: compile everything for both light setups and draw the sunny one once, so no time of day compiles a shader later.
async function warmUp() {
  ctx.focus.set(car.x, car.y, car.z); chase(0, true); for (let i = 0; i < 3; i++) { frameSystems(1 / 60); await sleep(30); } guard('warm', () => ctx.pipeline.warm()); // the first frames also create late materials (local reflection probe)
  const all = []; for (const on of [true, false]) { sunState(on); renderer.setRenderTarget(ctx.pipeline.target); all.push(renderer.compileAsync(scene, camera).catch(() => {})); } renderer.setRenderTarget(null); await Promise.race([Promise.all(all), sleep(20000)]);
  sunState(); if (BENCH) return;
  // Then really draw every time of day (each with another weather) with culling off: shader pipelines, shadow casters, sky maps and uploads all happen here and not on the first key press.
  const list = ctx.envKeep >= ENVS.length ? [1, 2, 3, 4, 0] : [2, 0], sky = Object.values(WX), home = car, tour = [[6.5, -955, Math.PI], [6.5, -880, 0], [6.5, 0, Math.PI], [245, -1172, 0], [6.5, 955, 0]];
  gate.visible = true; gate.position.set(car.x, car.y, car.z + 20);
  for (const e of list) {
    await ctx.setEnv(ENVS[e]); Object.assign(ctx.weather, sky[e ? e - 1 : wx]); const culled = []; scene.traverse((o) => { if (o.frustumCulled && (o.isMesh || o.isPoints || o.isLine)) { o.frustumCulled = false; culled.push(o); } });
    // day and night also visit the bridge ends, mid-span, a side avenue and the headland, where systems switch on their near detail
    for (const q of e === 1 || e === 2 ? [null, ...tour] : [null]) { car = q ? createCarState({ x: q[0], z: q[1], h: q[2] }) : home; hero.sync(car, 0); vehicles(ctx.traffic); ctx.focus.set(car.x, car.y, car.z); chase(0, true); for (let i = 0; i < 2; i++) { ctx.cut = true; frameSystems(1 / 60); sync(); await sleep(0); } }
    car = home; for (const o of culled) o.frustumCulled = true;
  }
  gate.visible = false; hero.sync(car, 0); chase(0, true); if (!ctx.envKeep) preloadEnv();
}
function sunState(on = G.uSunOn.value > 0) { for (const l of [ctx.sun, ctx.sunWide]) if (l) l.visible = on || !ctx.on('sunCull'); }
let prof = null; // per-system update() CPU time while __fr.perf runs
function frameSystems(dt) { ctx.time += dt; G.uTime.value = ctx.time; for (const [n, s] of systems) { const a = prof && performance.now(); guard(n, () => s.update(dt)); if (prof) prof[n] = (prof[n] || 0) + performance.now() - a; } sunState(); renderer.info.reset(); ctx.pipeline.render(dt); ctx.cut = false; }

const want = v3(), look = v3();
function chase(dt, snap) {
  const fx = Math.sin(car.h), fz = -Math.cos(car.h), sp = Math.min(1, Math.abs(car.speed) / 70), cock = camMode === 2, back = cock ? -0.75 : camMode ? 9.5 + sp * 2 : 6.2 + sp * 1.4, up = cock ? 1.24 : camMode ? 3.4 : 2, aim = cock ? 1 : camMode ? 1.2 : 1.15, far = cock ? 30 : 6; if (snap) ctx.cut = true;
  want.set(car.x - fx * back, car.y + up, car.z - fz * back); look.set(car.x + fx * far, car.y + aim + (cock ? Math.sin(car.pitch) * 30 : 0), car.z + fz * far);
  camPos.lerp(want, snap || cock ? 1 : 1 - Math.exp(-dt * 9)); camLook.lerp(look, snap || cock ? 1 : 1 - Math.exp(-dt * 14)); camera.position.copy(camPos); const gy = groundY(camPos.x, camPos.z) + 0.5; if (camera.position.y < gy) camera.position.y = gy;
  if (car.hit > 0.1) camera.position.y += Math.sin(ctx.time * 60) * 0.03 * car.hit; camera.lookAt(camLook); camera.fov = 58 + sp * 14; camera.updateProjectionMatrix();
}
async function syncRemotes(list, dt) { for (const p of list) { let r = remotes.get(p.id); if (!r) { r = { s: null, h: null }; remotes.set(p.id, r); const c = net.roster.find((x) => x.id === p.id)?.color ?? 1; makeHero(PLAYER_COLORS[c % 8]).then((h) => { if (remotes.get(p.id) === r) { r.h = h; scene.add(h.root); } }); } r.wheel = (r.wheel || 0) + (p.v / 0.36) * dt; r.s = { ...p, len: 4.6, y: groundY(p.x, p.z), wheel: r.wheel, pitch: Math.abs(p.z) < 900 ? Math.atan(deckSlope(p.z) * -Math.cos(p.h)) : 0 }; r.h?.sync(r.s, dt); } for (const [id, r] of remotes) if (!list.some((p) => p.id === id)) { if (r.h) scene.remove(r.h.root); remotes.delete(id); } }
let last = 0, acc = 0, fps = 60, wasPhase = 'free';
// Adaptive resolution (live game only): 0.8 s windows; drop the internal resolution when frames run past 60 Hz, creep back when there has been slack, and give up
// when lowering it does not help (CPU-bound, or a display locked to a lower rate).
const dyn = { k: 1, t: 0, n: 0, slow: 0, skip: 5, good: 0, retry: 6, since: 99, before: 0, fails: 0, hold: 0 };
function adapt(raw) {
  if (raw > 0.25 || document.hidden) { dyn.t = dyn.n = dyn.slow = 0; dyn.skip = 1; return; } if (raw > 0.06) return; // a lone hitch says nothing about the GPU load
  dyn.t += raw; dyn.n++; if (raw > 0.0177) dyn.slow++; if (dyn.t < 0.8) return; const m = dyn.t / dyn.n, busy = m > 0.0177 && dyn.slow > dyn.n * 0.4; dyn.since += dyn.t; dyn.hold -= dyn.t; dyn.t = dyn.n = dyn.slow = 0; if (dyn.skip > 0) { dyn.skip--; return; } if (dyn.hold > 0) return;
  const lo = ctx.q.dyn ?? 1, set = (k) => { dyn.k = k; dyn.skip = 1; ctx.pipeline.setScale(k); };
  if (dyn.before) { dyn.fails = m > dyn.before * 0.97 ? dyn.fails + 1 : 0; dyn.before = 0; if (dyn.fails >= 2) { dyn.fails = 0; dyn.hold = 45; if (dyn.k < 1) set(1); return; } }
  if (busy) { dyn.good = 0; if (dyn.k > lo + 1e-3) { if (dyn.since < 6) dyn.retry = Math.min(60, dyn.retry * 2); dyn.before = m; set(Math.max(lo, dyn.k - (m > 0.021 ? 0.15 : 0.08))); } }
  else if (dyn.k < 1 && (dyn.good += 0.8) > dyn.retry) { dyn.good = 0; dyn.since = 0; set(Math.min(1, dyn.k + 0.08)); }
}
function loop(ms) {
  requestAnimationFrame(loop); const raw = (ms - last) / 1000 || 0.016, dt = Math.min(0.05, raw); last = ms; adapt(raw); fps += (1 / dt - fps) * 0.05; const online = net?.ok, now = online ? net.time() : ms / 1000;
  if (input.pressed('KeyT')) { env = (env + 1) % ENVS.length; ctx.setEnv(ENVS[env]).then(preloadEnv); } if (input.pressed('KeyY')) wx = (wx + 1) % 4; if (input.pressed('KeyC')) { camMode = (camMode + 1) % 3; chase(0, true); } if (input.pressed('KeyQ')) { const k = Object.keys(TIERS); setTier(k[(k.indexOf(tier) + 1) % k.length]); } if (input.pressed('KeyM')) audio.toggle();
  if (input.pressed('KeyR')) online ? net.send({ k: 'start' }) : localRace.start(['me'], now);
  const W = Object.values(WX)[wx]; for (const k of ['wet', 'rain', 'fog']) ctx.weather[k] += (W[k] - ctx.weather[k]) * Math.min(1, dt * 0.6);
  const me = online ? net.id : 'me', st = online ? net.race : localRace.update(now, { me: car }), mine = st?.racers?.[me]; if (st && st.phase === 'count' && wasPhase !== 'count' && mine) { car = createCarState(mine.spawn); chase(0, true); } wasPhase = st?.phase || 'free';
  if (input.pressed('Backspace')) { const g = mine && !mine.time ? CIRCUIT[(mine.gate + CIRCUIT.length - 1) % CIRCUIT.length] : spawnPoint(0); car = createCarState(g); chase(0, true); }
  const inp = input.read(), hold = mine && st.phase === 'count'; const smp = online ? net.sample() : null; if (!online) sim.step(dt, now, [car]); ctx.trafficTime = online ? now - 0.12 : now; if (smp) syncRemotes(smp.players, dt); else if (!online && remotes.size) syncRemotes([], dt); // 0.12 = the interpolation delay of the cars on screen (net.js)
  const cars = smp ? smp.cars : sim.cars; acc = Math.min(0.1, acc + dt); while (acc >= 1 / 120) { acc -= 1 / 120; stepCar(car, hold ? { throttle: 0, brake: 0, steer: 0, hand: 1 } : inp, 1 / 120, ctx.weather.wet); } collideCars(car, cars, (o) => CAR_TYPES[o.type].len / 2); if (smp) collideCars(car, smp.players); if (online) net.sendState(car);
  ctx.traffic = withY(cars); vehicles(ctx.traffic); hero.sync(car, dt); ctx.focus.set(car.x, car.y, car.z); chase(dt); const g = mine && !mine.time ? CIRCUIT[mine.gate] : null; gate.visible = !!g; if (g) { gate.position.set(g.x, groundY(g.x, g.z), g.z); gate.rotation.y = -g.h; }
  audio.update(car, inp.throttle, ctx.weather.rain); frameSystems(dt); hud.update({ car, others: smp ? smp.players : [], traffic: ctx.traffic, st, me, now, fps: Math.round(fps), status: online ? `Online · ${net.roster.length} driver${net.roster.length === 1 ? '' : 's'}` : net?.full ? 'Room full, driving offline' : 'Offline' });
}
// ---- benchmark API (tools/shot.mjs) ----
const sleep = (n) => new Promise((r) => setTimeout(r, n));
function pose(S) { const h = S.hero; car = createCarState(h); car.speed = h.v; car.vx = Math.sin(h.h) * h.v; car.vz = -Math.cos(h.h) * h.v; car.pitch = Math.abs(h.z) < 900 ? Math.atan(-deckSlope(h.z) * Math.cos(h.h)) : 0; const f = [Math.sin(h.h), -Math.cos(h.h)], T = ([r, u, d]) => v3().set(h.x - f[1] * r + f[0] * d, car.y + u, h.z + f[0] * r + f[1] * d); hero.sync(car, 0); ctx.focus.set(car.x, car.y, car.z); camera.position.copy(S.abs ? v3().set(...S.cam) : T(S.cam)); camera.lookAt(S.abs ? v3().set(...S.look) : T(S.look)); camera.fov = S.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
const px = new Uint8Array(4), sync = () => { const g = renderer.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); };
window.__fr = { shots: Object.keys(SHOTS),
  async shot(name) { const S = SHOTS[name]; await ctx.setEnv(S.env); Object.assign(ctx.weather, { wet: S.wet, rain: S.rain, fog: S.fog }); sim = createTraffic({}); for (let i = 0; i < 900; i++) sim.step(1 / 30, i / 30, [{ x: S.hero.x, z: S.hero.z, vx: Math.sin(S.hero.h) * S.hero.v, vz: -Math.cos(S.hero.h) * S.hero.v }]); pose(S); ctx.traffic = withY(sim.cars.filter((c) => Math.hypot(c.x - S.hero.x, c.z - S.hero.z) > 6.5 && Math.hypot(c.x - camera.position.x, c.z - camera.position.z) > 5)); vehicles(ctx.traffic); ctx.trafficTime = 899 / 30; ctx.time = 100; ctx.cut = true; for (let i = 0; i < 8; i++) { frameSystems(1 / 60); ctx.cut = false; sync(); await sleep(i < 2 ? 150 : 10); } return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tex: renderer.info.memory.textures, geo: renderer.info.memory.geometries }; },
  async perf(name, frames = 40, offList = []) { off.clear(); offList.forEach((o) => o.split('+').forEach((f) => off.add(f))); await this.shot(name); if (!offList.length) prof = {}; owned.hero = [hero.root]; owned.dome = [ctx.skyDome]; owned.sun = [ctx.sun, ctx.sunWide]; const gone = offList.join('+').split('+').filter((f) => f.startsWith('sys:')).flatMap((f) => owned[f.slice(4)] || []).filter((o) => o.parent === scene); gone.forEach((o) => scene.remove(o)); /* --ab sys:<system> takes a whole system out of the scene */ const t = [], u = []; for (let i = 0; i < frames + 5; i++) { const a = performance.now(); frameSystems(1 / 60); if (i >= 5) u.push(performance.now() - a); sync(); if (i >= 5) t.push(performance.now() - a); if (i % 10 === 9) await sleep(0); } off.clear(); gone.forEach((o) => scene.add(o)); t.sort((a, b) => a - b); u.sort((a, b) => a - b); const js = prof && Object.fromEntries(Object.entries(prof).map(([k, v]) => [k, +(v / (frames + 5)).toFixed(2)]).filter((e) => e[1] >= 0.05)); prof = null; return { js, cpu: +u[u.length >> 1].toFixed(2), ms: +t[t.length >> 1].toFixed(2), p95: +t[Math.floor(t.length * 0.95)].toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; } };
(async () => { try {
  await loadSystems(); await ctx.setEnv(ENVS[env]); hero = await makeHero(PLAYER_COLORS[0]); scene.add(hero.root); setTier(tier); Object.assign(ctx.weather, Object.values(WX)[wx]);
  for (let i = 0; i < 80 && loading; i++) await sleep(100); // textures first, so nothing pops in and uploads do not hitch the drive
  await warmUp();
  if (BENCH) { window.__fr.ready = true; return; }
  if (Q.get('room') !== 'offline') { net = connect(Q.get('room') || 'public', Q.get('name') || `Driver ${1 + Math.floor(Math.random() * 99)}`); for (let i = 0; i < 20 && !net.ok && !net.closed; i++) await sleep(100); if (net.ok) car = createCarState(net.spawn); }
  chase(0, true); ctx.focus.set(car.x, car.y, car.z); frameSystems(0.016); hud.ready(); window.__fr.ready = true; requestAnimationFrame(loop);
} catch (e) { console.error(e); hud.fail(`Nightspan could not start: ${e.message}`); } })();
