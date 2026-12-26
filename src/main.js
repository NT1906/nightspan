// Boot + game loop. Each visual system is an isolated module: default export create(ctx) -> {update(dt), setQuality?(q)}; a failing one is logged and skipped.
import * as THREE from 'three'; import { G } from './render/globals.js'; import { TIERS } from './render/quality.js'; import { SHOTS } from './bench/shots.js'; import { useOptimised, prefetchSkies } from './render/post/hdr.js';
import { groundY, deckSlope, spawnPoint, CIRCUIT, GATE_R } from '../shared/layout.js'; import { createTraffic, CAR_TYPES } from '../shared/traffic.js'; import { createCarState, stepCar, collideCars } from '../shared/physics.js'; import { createRace } from '../shared/race.js';
import { makeHero } from './vehicles/hero.js'; import { PLAYER_COLORS } from './vehicles/paint.js'; import { createInput } from './game/input.js'; import { connect } from './game/net.js'; import { createAudio } from './game/audio.js'; import { createHud } from './ui/hud.js'; import { createGame } from './game/game.js'; import { CARS, carOf, share, TRAFFIC_MASS } from '../shared/cars.js';
const Q = new URLSearchParams(location.search), BENCH = Q.has('bench'), canvas = document.getElementById('view'), hud = createHud(document.getElementById('ui')); if (BENCH) document.body.classList.add('bench');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: BENCH }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 9000), off = new Set((Q.get('off') || '').split(',').filter(Boolean)); let tier = Object.hasOwn(TIERS, Q.get('q') ?? '') ? Q.get('q') : 'high';
const ctx = { THREE, renderer, scene, camera, G, q: TIERS[tier], bench: BENCH, on: (n) => !off.has(n), off, noReflect: [], focus: new THREE.Vector3(), weather: { wet: 0, rain: 0, fog: 1 }, vehicles: [], traffic: [], time: 0, trafficTime: 0, exposure: 1, cut: true }; window.ctx = ctx;
const MODS = [['sky', () => import('./render/sky.js')], ['reflections', () => import('./render/reflections.js')], ['pipeline', () => import('./render/pipeline.js')], ['weather', () => import('./render/weather.js')], ['headlights', () => import('./render/headlights.js')], ['road', () => import('./world/road.js')], ['buildings', () => import('./world/buildings.js')], ['skyline', () => import('./world/skyline.js')], ['bridge', () => import('./world/bridge.js')], ['props', () => import('./world/props.js')], ['water', () => import('./world/water.js')], ['traffic', () => import('./vehicles/traffic.js')]];
let loading = false; THREE.DefaultLoadingManager.onStart = () => (loading = true); THREE.DefaultLoadingManager.onLoad = () => (loading = false);
useOptimised();
const systems = [], owned = {}; async function loadSystems() { const mods = await Promise.allSettled(MODS.map(([, f]) => f())); for (let i = 0; i < MODS.length; i++) { const n = MODS[i][0]; try { if (mods[i].status === 'rejected') throw mods[i].reason; const had = new Set(scene.children); systems.push([n, await mods[i].value.default(ctx)]); owned[n] = scene.children.filter((o) => !had.has(o)); } catch (e) { console.error(`[system ${n}] failed to start`, e); } } }
const guard = (n, f) => { try { f(); } catch (e) { if (!guard[n]) { guard[n] = 1; console.error(`[system ${n}]`, e); } } };
// `tier` is the preset that was chosen, `shown` the one on screen. In the running game the old one keeps drawing while the shaders of a new one are built in the background
// (low has its own road, and each kind of anti-aliasing its own final form of every shader): built during a frame, they stopped the game for up to 2.5 s.
let shown = tier, turn = 0; const built = new Set(), kindOf = (q) => `${q.msaa}|${!q.roadRefl}|${!!q.taa}`;
async function changeTier(t) {
  if (!Object.hasOwn(TIERS, t)) t = 'high'; tier = t; const my = ++turn, q = TIERS[t], road = systems.find(([n]) => n === 'road')?.[1];
  if (window.__fr?.ready && !built.has(kindOf(q))) {
    const swap = (on) => { if (!q.roadRefl === !ctx.q.roadRefl && on) return; const was = ctx.q; if (on) ctx.q = q; guard('road', () => road?.update(0)); ctx.q = was; }; // the road picks its materials in update()
    await Promise.race([ctx.pipeline.prepare(q, swap, () => my !== turn).catch((e) => console.warn('[quality]', e)), sleep(10000)]); if (my !== turn) return;
  }
  setTier(t);
}
function setTier(t) { if (!Object.hasOwn(TIERS, t)) t = 'high'; tier = shown = t; built.add(kindOf(TIERS[t])); ctx.q = TIERS[t]; Object.assign(dyn, { k: BENCH ? 1 : firstScale(), t: 0, n: 0, slow: 0, long: 0, wait: 0.6, good: 0, retry: 4, since: 99, before: 0, fails: 0, hold: 0 }); ctx.pipeline?.setScale(dyn.k); resize(); for (const [n, s] of systems) guard(n, () => s.setQuality?.(ctx.q)); }
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, ctx.q.pr)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); ctx.pipeline?.resize(); ctx.reflections?.resize?.(); }
addEventListener('resize', resize);

const ENVS = ['dusk', 'night', 'day', 'sunset', 'overcast'], WX = { clear: { wet: 0, rain: 0, fog: 1 }, 'light rain': { wet: 1, rain: 0.5, fog: 1.3 }, storm: { wet: 1, rain: 1, fog: 2 }, fog: { wet: 0.3, rain: 0, fog: 6 } }; let env = 0, wx = 1, camMode = 0;
let car = createCarState(spawnPoint(0)), hero, sim = createTraffic({}), localRace = createRace(), net = null; const input = createInput(), audio = createAudio(), remotes = new Map(), v3 = () => new THREE.Vector3(), camPos = v3(), camLook = v3();
// Both lists are rebuilt in place every frame from pooled objects (no per-frame garbage): read them, do not keep references to their entries.
let spec = CARS[0], swap = 0; const fit = (c) => Object.assign(c, { reach: spec.body.reach, rad: spec.body.rad, mass: spec.body.mass }), newCar = (p) => fit(createCarState(p)); // the player's car takes its body size with it
const give = { share: (o) => share(spec.body.mass, TRAFFIC_MASS[o.type] || 1.6), push(o, vx, vz, x, z) { const k = Math.min(1.1, spec.body.mass / (TRAFFIC_MASS[o.type] || 1.6)) * 0.75; sim.shove(o, vx * k, vz * k, x, z); } }; // solo: traffic is knocked aside
const vehList = [], heroV = { len: 4.6, hero: true }, pool = [], drawn = [];
const vehicles = (list) => { heroV.x = car.x; heroV.y = car.y; heroV.z = car.z; heroV.h = car.h; heroV.v = car.speed; heroV.vx = car.vx; heroV.vz = car.vz; heroV.brake = car.brake; vehList.length = 0; vehList.push(heroV); for (const r of remotes.values()) if (r.s) vehList.push(r.s); for (const a of game.actors) vehList.push(a.s); for (const c of list) vehList.push(c); ctx.vehicles = vehList; };
const withY = (cs) => { drawn.length = 0; for (let i = 0; i < cs.length; i++) { const c = cs[i], o = (pool[i] ||= {}); o.id = c.id ?? i; /* server snapshots carry no id: the index is the id */ o.type = c.type; o.color = c.color; o.x = c.x; o.z = c.z; o.y = groundY(c.x, c.z); o.h = c.h; o.v = c.v; o.brake = c.brake; o.pitch = Math.abs(c.z) < 900 ? Math.atan(deckSlope(c.z) * -Math.cos(c.h)) : 0; o.len = CAR_TYPES[c.type].len; drawn.push(o); } return drawn; };
// What feature modules see (see src/game/game.js).
const game = createGame({ ctx, scene, camera, input, audio, hud, makeHero, PLAYER_COLORS, get spec() { return spec; },
  // Drive another car (id from shared/cars.js). The old one stays until the new one is ready.
  async setCar(id) { const n = ++swap, want = carOf(id); if (want === spec && hero) return; const h = await makeHero(PLAYER_COLORS[0], want); if (n !== swap) return; scene.remove(hero.root); hero = h; spec = want; fit(car); heroV.len = spec.body.len; heroV.w = spec.model === 'hero' ? 0 : spec.body.W * 2; heroV.top = spec.model === 'vault' ? 2.5 : 1.5; scene.add(h.root); hero.sync(car, 0); game.emit('car', spec); },
  root: document.getElementById('ui'), query: Q, get car() { return car; }, get hero() { return hero; }, get traffic() { return ctx.traffic; }, get sim() { return sim; }, setTraffic(opts = {}) { sim = createTraffic(opts); }, /* solo only; no arguments = the default traffic */ get online() { return !!net?.ok; }, get tier() { return tier; }, get envName() { return ENVS[env]; }, get weatherName() { return Object.keys(WX)[wx]; }, get cameraMode() { return camMode; }, envs: ENVS, weathers: Object.keys(WX), tiers: Object.keys(TIERS),
  place(p) { car = newCar(p); chase(0, true); game.emit('reset', p); }, setTier(t) { changeTier(t); game.emit('quality', tier); }, setCamera(m) { camMode = m % 3; chase(0, true); },
  setEnv(n) { env = Math.max(0, ENVS.indexOf(n)); game.emit('env', ENVS[env]); const to = env; return ctx.setEnv(ENVS[to]).catch((e) => { console.warn('[sky]', e.message); if (env !== to) return; env = Math.max(0, ENVS.indexOf(ctx.envName)); game.emit('env', ENVS[env]); game.toast('That time of day could not be downloaded'); }); }, setWeather(n) { wx = Math.max(0, Object.keys(WX).indexOf(n)); game.emit('weather', n); } }); window.game = game;
async function loadFeatures() { const all = await Promise.allSettled(Object.entries(import.meta.glob('./game/features/*.js')).map(async ([f, load]) => { const n = f.split('/').pop().slice(0, -3); if (off.has(`feat:${n}`)) return null; return { n, ...(await (await load()).default(game)) }; })); for (const a of all) { if (a.status === 'rejected') console.error('[feature] failed to start', a.reason); else if (a.value) game.features.push(a.value); } game.features.sort((a, b) => (a.order || 0) - (b.order || 0)); game.emit('ready'); }
const gate = new THREE.Mesh(new THREE.TorusGeometry(9, 0.12, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.8, 0.3), transparent: true, opacity: 0.8 })); gate.visible = false; scene.add(gate);
// With no sun (dusk, night, overcast) both sun lights leave the scene: the shaders without shadow coordinates and shadow code save 1-1.5 ms.
// Behind the loading screen: compile everything for both light setups and draw the sunny one once, so no time of day compiles a shader later.
async function warmUp() {
  ctx.focus.set(car.x, car.y, car.z); chase(0, true); for (let i = 0; i < 3; i++) { frameSystems(1 / 60); await sleep(30); } guard('warm', () => ctx.pipeline.warm()); // the first frames also create late materials (local reflection probe)
  const all = []; for (const on of [true, false]) { sunState(on); renderer.setRenderTarget(ctx.pipeline.target); all.push(renderer.compileAsync(scene, camera).catch(() => {})); } renderer.setRenderTarget(null); await Promise.race([Promise.all(all), sleep(20000)]);
  sunState(); if (BENCH) return;
  // Then really draw every time of day (each with another weather) with culling off: shader pipelines, shadow casters, sky maps and uploads all happen here and not on the first key press.
  const list = [1, 2, 3, 4, 0].filter((e) => e !== env).concat(env), sky = Object.values(WX), home = car, tour = [[6.5, -955, Math.PI], [6.5, -880, 0], [6.5, 0, Math.PI], [245, -1172, 0], [6.5, 955, 0]];
  gate.visible = true; gate.position.set(car.x, car.y, car.z + 20);
  for (const e of list) {
    await ctx.setEnv(ENVS[e], true); Object.assign(ctx.weather, sky[e === env ? wx : Math.max(0, e - 1)]); const culled = []; scene.traverse((o) => { if (o.frustumCulled && (o.isMesh || o.isPoints || o.isLine)) { o.frustumCulled = false; culled.push(o); } });
    // day and night also visit the bridge ends, mid-span, a side avenue and the headland, where systems switch on their near detail
    for (const q of e === 1 || e === 2 ? [null, ...tour] : [null]) { car = q ? createCarState({ x: q[0], z: q[1], h: q[2] }) : home; hero.sync(car, 0); vehicles(ctx.traffic); ctx.focus.set(car.x, car.y, car.z); chase(0, true); for (let i = 0; i < 2; i++) { ctx.cut = true; frameSystems(1 / 60); sync(); await sleep(0); } }
    if (e === 1 || e === 2) { guard('warm', () => ctx.pipeline.warmDraws()); sync(); await sleep(0); } // once without the sun, once with it
    car = home; for (const o of culled) o.frustumCulled = true;
  }
  gate.visible = false; hero.sync(car, 0); chase(0, true);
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
let last = 0, fps = 60, wasPhase = 'free';
// Adaptive resolution (live game only): keeps frames within 60 Hz by changing the internal resolution between 1 and the preset's `dyn`. Far off target it measures for a quarter of a
// second and jumps straight to the size that should fit; near it, 0.8 s windows and small steps. It creeps back when there has been slack, and stops when lowering does not help
// (CPU-bound, or a display locked to a lower rate). The pixel count a preset settled on is remembered, so the next start or preset change begins there.
const dyn = { k: 1, t: 0, n: 0, slow: 0, long: 0, wait: 2, good: 0, retry: 4, since: 99, before: 0, from: 1, fails: 0, hold: 0 };
const pixels = () => innerWidth * innerHeight * Math.min(devicePixelRatio, ctx.q.pr) ** 2, fit60 = (k) => Math.min(1, Math.max(ctx.q.dyn ?? 1, Math.round(k * 40) / 40));
function firstScale() { let px = 0; try { px = +localStorage.getItem(`nightspan.px.${shown}`); } catch {} return fit60(px > 0 ? Math.sqrt(px / pixels()) : ctx.q.start ?? 1); }
function adapt(raw) {
  if (raw > 0.25 || document.hidden) { dyn.t = dyn.n = dyn.slow = 0; dyn.wait = 0.5; return; } if (raw <= 0.06) dyn.long = 0; else if (++dyn.long < 3) return; // a lone hitch says nothing about the GPU load
  if (dyn.wait > 0) { dyn.wait -= raw; return; } dyn.t += raw; dyn.n++; if (raw > 0.0185) dyn.slow++; const m = dyn.t / dyn.n, far = m > 0.0215; if (dyn.t < (far ? 0.25 : 0.8)) return;
  const busy = m > 0.0172 && dyn.slow > 2, lo = ctx.q.dyn ?? 1, set = (k) => { dyn.k = fit60(k); dyn.wait = 0.15; ctx.pipeline.setScale(dyn.k); }; dyn.since += dyn.t; dyn.hold -= dyn.t; const secs = dyn.t; dyn.t = dyn.n = dyn.slow = 0; if (dyn.hold > 0) return;
  if (dyn.before) { dyn.fails = m > dyn.before * 0.97 ? dyn.fails + 1 : 0; dyn.before = 0; if (dyn.fails >= 2) { dyn.fails = 0; dyn.hold = 45; set(dyn.from); return; } }
  if (busy) { dyn.good = 0; if (dyn.k > lo + 1e-3) { if (dyn.since < 6) dyn.retry = Math.min(60, dyn.retry * 2); if (!dyn.fails) dyn.from = dyn.k; dyn.before = m; set(Math.min(dyn.k - 0.05, dyn.k * Math.sqrt(0.0158 / m))); } }
  else { dyn.good += secs; if (dyn.good > 3 && dyn.saved !== `${shown}${dyn.k}`) { dyn.saved = `${shown}${dyn.k}`; try { localStorage.setItem(`nightspan.px.${shown}`, Math.round(pixels() * dyn.k ** 2)); } catch {} } if (dyn.k < 1 && dyn.good > dyn.retry) { dyn.good = 0; dyn.since = 0; set(dyn.k + 0.05); } }
}
const IDLE = { throttle: 0, brake: 0, steer: 0, hand: 0, boost: 0 };
function loop(ms) {
  requestAnimationFrame(loop); const raw = (ms - last) / 1000 || 0.016, dt = Math.min(0.05, raw); last = ms; adapt(raw); fps += (1 / dt - fps) * 0.05;
  const online = game.online, sdt = online ? dt : game.paused ? 0 : dt * game.timeScale; game.clock += sdt; const now = online ? net.time() : game.clock;
  if (!game.inputLock) keys(online, now);
  const me = online ? net.id : 'me', st = online ? net.race : localRace.update(now, { me: car }), mine = st?.racers?.[me]; if (st && st.phase === 'count' && wasPhase !== 'count' && mine) { car = newCar(mine.spawn); chase(0, true); } wasPhase = st?.phase || 'free';
  if (!game.inputLock && input.pressed('Backspace')) game.place(game.mode?.respawn?.() || (mine && !mine.time ? CIRCUIT[(mine.gate + CIRCUIT.length - 1) % CIRCUIT.length] : spawnPoint(0)));
  const inp = game.inputLock ? IDLE : input.read(), hold = (mine && st.phase === 'count') || game.hold, smp = online ? net.sample() : null, actors = game.actors.map((a) => a.s); if (!online && sdt > 0) sim.step(sdt, now, [car, ...actors]); ctx.trafficTime = online ? now - 0.12 : now; if (smp) syncRemotes(smp.players, dt); else if (!online && remotes.size) syncRemotes([], dt); // 0.12 = the interpolation delay of the cars on screen (net.js)
  const cars = smp ? smp.cars : sim.cars, v0 = Math.hypot(car.vx, car.vz), hit0 = car.hit, steps = Math.ceil(sdt * 120 - 1e-6), ctl = hold ? { ...IDLE, hand: 1 } : inp; for (let i = 0; i < steps; i++) stepCar(car, ctl, sdt / steps, ctx.weather.wet, game.tune); /* whole frame time, no remainder: a leftover would make the car jitter against traffic */ if (sdt > 0) { collideCars(car, cars, (o) => CAR_TYPES[o.type].len / 2, smp ? undefined : give); if (smp) collideCars(car, smp.players); collideCars(car, actors); } if (online) net.sendState(car);
  if (car.hit > hit0 + 0.2) game.emit('hit', { speed: v0, lost: Math.max(0, v0 - Math.hypot(car.vx, car.vz)), x: car.x, z: car.z });
  game.syncActors(sdt); ctx.traffic = withY(cars); vehicles(ctx.traffic); hero.sync(car, sdt); ctx.focus.set(car.x, car.y, car.z);
  const f = { sdt, now, online, inp, cars: ctx.traffic, actors }; for (const m of game.features) if (m.update) game.guard(`feature ${m.n}`, () => m.update(dt, f)); let shot = false; for (const m of game.features) if (!shot && m.camera) shot = !!game.guard(`camera ${m.n}`, () => m.camera(dt, f)); if (!shot) chase(dt);
  const g = mine && !mine.time ? CIRCUIT[mine.gate] : null; gate.visible = !!g; if (g) { gate.position.set(g.x, groundY(g.x, g.z), g.z); gate.rotation.y = -g.h; }
  audio.update(car, inp.throttle, ctx.weather.rain, f, game); frameSystems(Math.max(game.visualDt ?? sdt, 1e-4)); hud.update({ car, others: smp ? smp.players : [], traffic: ctx.traffic, st, me, now, fps: Math.round(fps), game, status: online ? `Online · ${net.roster.length} driver${net.roster.length === 1 ? '' : 's'}` : net?.full ? 'Room full, driving offline' : 'Solo' }); input.endFrame();
  const W = Object.values(WX)[wx]; for (const k of ['wet', 'rain', 'fog']) ctx.weather[k] += (W[k] - ctx.weather[k]) * Math.min(1, dt * 0.6);
}
function keys(online, now) {
  if (input.pressed('KeyT')) game.setEnv(ENVS[(env + 1) % ENVS.length]); if (input.pressed('KeyY')) game.setWeather(Object.keys(WX)[(wx + 1) % 4]); if (input.pressed('KeyC')) game.setCamera(camMode + 1); if (input.pressed('KeyQ')) { const k = Object.keys(TIERS); game.setTier(k[(k.indexOf(tier) + 1) % k.length]); } if (input.pressed('KeyM')) audio.toggle();
  if (input.pressed('KeyR')) { if (online) net.send({ k: 'start' }); else if (game.mode?.restart) game.mode.restart(); else if (!game.startMode(game.mode?.id || 'race')) localRace.start(['me'], now); /* R restarts the running event */ }
}
// ---- benchmark API (tools/shot.mjs) ----
const sleep = (n) => new Promise((r) => setTimeout(r, n));
function pose(S) { const h = S.hero; car = createCarState(h); car.speed = h.v; car.vx = Math.sin(h.h) * h.v; car.vz = -Math.cos(h.h) * h.v; car.pitch = Math.abs(h.z) < 900 ? Math.atan(-deckSlope(h.z) * Math.cos(h.h)) : 0; const f = [Math.sin(h.h), -Math.cos(h.h)], T = ([r, u, d]) => v3().set(h.x - f[1] * r + f[0] * d, car.y + u, h.z + f[0] * r + f[1] * d); hero.sync(car, 0); ctx.focus.set(car.x, car.y, car.z); camera.position.copy(S.abs ? v3().set(...S.cam) : T(S.cam)); camera.lookAt(S.abs ? v3().set(...S.look) : T(S.look)); camera.fov = S.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
const px = new Uint8Array(4), sync = () => { const g = renderer.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); };
window.__fr = { shots: Object.keys(SHOTS),
  async shot(name) { const S = SHOTS[name]; await ctx.setEnv(S.env); Object.assign(ctx.weather, { wet: S.wet, rain: S.rain, fog: S.fog }); sim = createTraffic({}); for (let i = 0; i < 900; i++) sim.step(1 / 30, i / 30, [{ x: S.hero.x, z: S.hero.z, vx: Math.sin(S.hero.h) * S.hero.v, vz: -Math.cos(S.hero.h) * S.hero.v }]); pose(S); ctx.traffic = withY(sim.cars.filter((c) => Math.hypot(c.x - S.hero.x, c.z - S.hero.z) > 6.5 && Math.hypot(c.x - camera.position.x, c.z - camera.position.z) > 5)); vehicles(ctx.traffic); ctx.trafficTime = 899 / 30; ctx.time = 100; ctx.cut = true; for (let i = 0; i < 8; i++) { frameSystems(1 / 60); ctx.cut = false; sync(); await sleep(i < 2 ? 150 : 10); } return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tex: renderer.info.memory.textures, geo: renderer.info.memory.geometries }; },
  async perf(name, frames = 40, offList = []) { off.clear(); offList.forEach((o) => o.split('+').forEach((f) => off.add(f))); await this.shot(name); if (!offList.length) prof = {}; owned.hero = [hero.root]; owned.dome = [ctx.skyDome]; owned.sun = [ctx.sun, ctx.sunWide]; const gone = offList.join('+').split('+').filter((f) => f.startsWith('sys:')).flatMap((f) => owned[f.slice(4)] || []).filter((o) => o.parent === scene); gone.forEach((o) => scene.remove(o)); /* --ab sys:<system> takes a whole system out of the scene */ const t = [], u = []; for (let i = 0; i < frames + 5; i++) { const a = performance.now(); frameSystems(1 / 60); if (i >= 5) u.push(performance.now() - a); sync(); if (i >= 5) t.push(performance.now() - a); if (i % 10 === 9) await sleep(0); } off.clear(); gone.forEach((o) => scene.add(o)); t.sort((a, b) => a - b); u.sort((a, b) => a - b); const js = prof && Object.fromEntries(Object.entries(prof).map(([k, v]) => [k, +(v / (frames + 5)).toFixed(2)]).filter((e) => e[1] >= 0.05)); prof = null; return { js, cpu: +u[u.length >> 1].toFixed(2), ms: +t[t.length >> 1].toFixed(2), p95: +t[Math.floor(t.length * 0.95)].toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; } };
(async () => { try {
  if (!BENCH && !Q.has('q') && Object.hasOwn(TIERS, game.settings.quality ?? '')) ctx.q = TIERS[(tier = game.settings.quality)]; /* the saved preset, so nothing is built or warmed up for another one */ await loadSystems(); if (!BENCH) env = Math.max(0, ENVS.indexOf(game.settings.env)); /* the saved time of day */ await ctx.setEnv(ENVS[env]).catch(() => ctx.setEnv(ENVS[(env = 0)])); hero = await makeHero(PLAYER_COLORS[0]); scene.add(hero.root); setTier(tier); Object.assign(ctx.weather, Object.values(WX)[wx]); if (!BENCH) await loadFeatures();
  for (let i = 0; i < 80 && loading; i++) await sleep(100); // textures first, so nothing pops in and uploads do not hitch the drive
  await warmUp();
  if (BENCH) { window.__fr.ready = true; return; }
  if (Q.has('room') && Q.get('room') !== 'offline') { /* no ?room= in the link: solo */ net = connect(Q.get('room') || 'public', Q.get('name') || `Driver ${1 + Math.floor(Math.random() * 99)}`); for (let i = 0; i < 20 && !net.ok && !net.closed; i++) await sleep(100); if (net.ok) car = newCar(net.spawn); }
  chase(0, true); ctx.focus.set(car.x, car.y, car.z); frameSystems(0.016); hud.ready(); window.__fr.ready = true; game.emit('start'); requestAnimationFrame(loop); prefetchSkies();
} catch (e) { console.error(e); hud.fail(`Nightspan could not start: ${e.message}`); } })();
