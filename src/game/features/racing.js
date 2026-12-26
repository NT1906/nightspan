// Solo racing: mode "race" (rivals on four courses) and mode "trial" (against the clock and your own ghost).
import { CIRCUITS, circuitById, gridSlots } from './racing/circuits.js'; import { buildLine, nearest, STEP } from './racing/line.js'; import { createDriver, SKILL } from './racing/driver.js'; import { createTracker, ranking, prize, fmt } from './racing/rules.js';
import { createRecorder, openGhost } from './racing/ghost.js'; import { createGates, createGarage, createGhostCar } from './racing/view.js'; import { createRaceHud, ordinal } from './racing/hud.js';
const hex = (c, up) => `#${[16, 8, 0].map((b) => Math.round(((c >> b) & 255) * (1 - up) + 255 * up).toString(16).padStart(2, '0')).join('')}`; // paint made light enough for the map
// Who drives, the length of the countdown, cars in traffic.
const NAMES = ['Vega', 'Marlow', 'Okafor', 'Lindqvist', 'Sato'], COUNT = 3.6, TRAFFIC = { none: 0, light: 40, normal: 110 };
export default function create(game) {
  const store = game.store, lines = new Map(), lineOf = (c) => lines.get(c.id) || lines.set(c.id, buildLine(c)).get(c.id), hud = createRaceHud(game), garage = createGarage(game); let gates = null, R = null, prev = '', ghost = null;
  const say = (phase, d = {}) => game.emit('race', { phase, mode: R.trial ? 'trial' : 'race', ...d });
  // Course setup shared by both modes.
  function open(c, laps, slot) {
    gates ||= createGates(game); const L = lineOf(c), slots = gridSlots(c, slot + 1), p = slots[slot]; R = { c, L, laps, slot: p, slots, t: -COUNT, beat: 4, T: createTracker(c, L, laps, p), field: [], cars: [], view: { x: 0, z: 0, h: 0, v: 0, vx: 0, vz: 0 }, tick: 0, end: 0, trail: [] }; prev = '';
    game.hold = true; game.place(p); hud.open(); for (let i = 0; i < 12; i++) R.trail.push({ x: 0, z: 0, color: i ? '#ffb02066' : '#ffb020', r: i ? 5 : 16 }); game.marks.push(...R.trail); return R;
  }
  function close() { if (!R) return; for (const a of R.field) { if (a.actor) { game.removeActor(a.actor); garage.free(a.car); } } game.hold = false; gates.hide(); hud.close(); ghost?.show(false); unmark(); game.setTraffic?.(); sweep(game.car.x, game.car.z, 25); R = null; }
  const mark = (m, on) => { const i = game.marks.indexOf(m); if (on && i < 0) game.marks.push(m); else if (!on && i >= 0) game.marks.splice(i, 1); }, unmark = () => { for (const m of R.trail) mark(m, false); if (R.gmark) mark(R.gmark, false); };
  // Take traffic off a spot where cars are about to be put.
  function sweep(x, z, r) { const l = game.sim?.cars; if (!l) return; for (let i = l.length - 1; i >= 0; i--) if (Math.hypot(l[i].x - x, l[i].z - z) < r) { const q = l[i].e.cars, k = q.indexOf(l[i]); if (k >= 0) q.splice(k, 1); l.splice(i, 1); } }
  function clock(dt) { // true while the cars are held
    const was = R.t; R.t += dt; if (R.t >= 0) { if (was < 0) { game.hold = false; hud.count('Go'); say('go'); } else if (was < 0.9 && R.t >= 0.9) hud.count(null); return false; }
    const n = Math.ceil(-R.t); if (n < R.beat) { R.beat = n; hud.count(n); say('count', { n }); } return true;
  }
  function guide() { // gates in the world and on the map, next corner, hints
    const T = R.T, g = T.gate, c = R.c; gates.show(g, g && T.after, c.open ? (T.n === T.total - 1 ? g : T.after === c.gates.at(-1) ? T.after : T.n ? null : g) : c.gates[0]); gates.update();
    if (R.tick % 6 === 0 && !T.done) {
      const i0 = Math.round(T.progress / STEP); const tr = R.trail; tr[0].x = g.x; tr[0].z = g.z; for (let k = 1; k < tr.length; k++) { const j = R.L.id((((i0 + k * 10) % R.L.n) + R.L.n) % R.L.n), last = R.L.open && i0 + k * 10 >= R.L.n; tr[k].x = last ? g.x : R.L.x[j]; tr[k].z = last ? g.z : R.L.z[j]; }
      // the next corner after the car: first leg end with a turn
      const j = (((i0 % R.L.n) + R.L.n) % R.L.n) * (c.len / R.L.len) * STEP; let li = c.legs.findIndex((l) => j < l.s + l.len - 12); if (li < 0) li = c.open ? c.legs.length - 1 : 0; const l = c.legs[li], nx = c.open && li === c.legs.length - 1 ? null : c.legs[(li + 1) % c.legs.length], left = (l.s + l.len - j + c.len) % c.len; const final = T.n >= T.total - 1 && left > toFinish(i0);
      hud.corner(!nx || final ? 0 : Math.sign(Math.sin(nx.h - l.h)), left);
    }
    if (T.hint !== prev) { prev = T.hint; hud.hint(prev); } R.tick++;
  }
  const toFinish = (i0) => { const G = R.T.G, n = R.T.total - 1; return (R.L.gate[n % G] + Math.floor(n / G) * R.L.n - i0) * STEP; }; // metres to the finish line
  game.on('reset', (p) => { if (R) R.T.jump(p); });
  const respawn = () => { if (!R) return null; const g = R.T.last; if (!g) return { ...R.slot }; if (R.T.done) { const i = nearest(R.L, game.car.x, game.car.z); return { x: R.L.x[i], z: R.L.z[i], h: R.L.h[i] }; } const p = { x: g.x + Math.cos(g.h) * 3, z: g.z + Math.sin(g.h) * 3, h: g.h }; sweep(p.x, p.z, 9); return p; }; // right-hand side, facing along the course

  const course = (d) => ({ k: 'course', label: 'Course', values: CIRCUITS.map((c) => [c.id, c.title]), value: d });
  game.registerMode({
    id: 'race', title: 'Race', blurb: 'Four courses against drivers who obey the same physics as you.', respawn,
    // read by the menu each time it draws: the laps on offer depend on the course picked there
    options: () => [course('downtown'), ((c) => ({ k: 'laps', label: 'Laps', values: c.open ? [[1, 'One way']] : [[1, '1'], [2, '2'], [3, '3']], value: c.laps }))(circuitById(store.get('mode.race', {}).course)), { k: 'level', label: 'Difficulty', values: [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], value: 'medium' }, { k: 'rivals', label: 'Rivals', values: [[3, '3'], [4, '4'], [5, '5']], value: 4 }, { k: 'traffic', label: 'Traffic', values: [['none', 'None'], ['light', 'Light'], ['normal', 'Normal']], value: 'light' }],
    start(o = {}) {
      const c = circuitById(o.course), laps = c.open ? 1 : +o.laps || c.laps, level = SKILL[o.level] ? o.level : SKILL[game.settings.difficulty] ? game.settings.difficulty : 'medium', n = Math.max(3, Math.min(5, +o.rivals || 4)), wear = o.traffic in TRAFFIC ? o.traffic : 'light';
      game.setTraffic?.({ count: TRAFFIC[wear], seed: 1 + Math.floor(Math.random() * 1e6) }); const slot = n; open(c, laps, slot); R.level = level; for (const s of R.slots) sweep(s.x, s.z, 14);
      // Rivals bring cars tuned part of the way towards yours, so upgrades still pay off.
      const near = { easy: 0, medium: 0.35, hard: 0.7 }[level], tune = { boost: 0 }; for (const k of ['power', 'top', 'grip', 'brake']) tune[k] = 1 + (Math.max(1, game.tune[k]) - 1) * near;
      const mine = game.settings.paint, paints = game.PLAYER_COLORS.filter((h, i) => i && h !== mine && i !== mine); R.me = { T: R.T, name: 'You', me: true };
      const quick = [0.9, 0.1, 0.7, 0.3, 0.5]; // who is fast is mixed over the grid
      for (let i = 0; i < n; i++) { const d = createDriver(R.L, R.slots[i], { skill: SKILL[level], seed: quick[i], tune }), color = paints[i % paints.length], a = { d, T: createTracker(c, R.L, laps, R.slots[i]), name: NAMES[i], color, wait: 0.08 + 0.3 * Math.random() }; d.s.mapColor = hex(color, 0.5); a.actor = game.addActor(d.s); a.car = garage.take(color); a.actor.draw = (q, dt) => a.car.h?.sync(q, dt); /* replays move the picture, never the car */ R.field.push(a); }
    },
    stop: close,
  });
  function race(dt, f) {
    const { view: v, field, T, cars } = R, car = game.car, sdt = f.sdt;
    if (sdt > 0) {
      const held = clock(sdt), t = R.t;
      v.x = car.x; v.z = car.z; v.h = car.h; v.v = car.speed; v.vx = car.vx; v.vz = car.vz; cars.length = 0; cars.push(v); for (const a of field) cars.push(a.d.s); for (const c of f.cars) cars.push(c);
      for (const a of field) {
        const lead = (T.done ? 0 : T.progress) - a.T.progress, pace = T.done || a.T.done ? 1 : 1 + Math.max(-0.04, Math.min(0.03, lead / 2500)); // mild: 100 m behind or ahead of you is worth 4 %
        const s = a.d.s; s.pitch = a.pitch ?? s.pitch; /* the loop flattens it: keep the body's spring going */ a.d.update(sdt, cars, { wet: game.ctx.weather.wet, held: held || t < a.wait, pace, cruise: a.T.done ? 17 : 99 }); if (a.T.update(s, t, sdt) === 'finish' && T.done) R.dirty = true; a.pitch = s.pitch; a.car.h?.sync(s, sdt);
      }
      const ev = T.update(car, t, sdt), order = ranking([T, ...field.map((a) => a.T)]), place = order.indexOf(T) + 1; R.order = order; R.place = place;
      if (ev === 'gate') { if (T.n > 1) say('gate', { n: T.n - 1, total: T.total - 1, place }); } else if (ev === 'lap') { const l = T.splits.length, G = T.G; say('lap', { lap: T.lap + 1, laps: R.laps, time: T.splits[l - 1] - T.splits[l - 1 - G], place }); game.toast(T.lap + 1 === R.laps ? 'Last lap' : `Lap ${T.lap + 1}`, { ms: 1600 }); }
      else if (ev === 'finish') finish(place);
    }
    if (!T.done) { guide(); if (R.tick % 4 === 1) panel(); }
    if (T.done) { R.end += dt; if (R.dirty) { R.dirty = false; results(); } if (!game.inputLock && (game.input.pressed('Enter') || R.end > 45)) game.stopMode(); }
  }
  function panel() {
    const T = R.T; if (T.done) return; const n = R.field.length + 1, o = R.order || [], i = o.indexOf(T); hud.status(ordinal(R.place || n), `of ${n}`, R.c.open ? `${Math.round(Math.max(0, T.progress / R.L.len) * 100)}%` : `${Math.min(R.laps, T.lap + 1)} / ${R.laps}`, R.c.open ? 'Course' : 'Lap', `${Math.max(0, T.n - 1)} / ${T.total - 1}`, fmt(Math.max(0, R.t)), 'Time');
    // Seconds to the car in front (or behind, when leading), from the distance at the chaser's speed.
    if (R.t > 4 && i >= 0) { const q = i ? o[i - 1] : o[1], a = R.field.find((x) => x.T === q), d = Math.abs(q.progress - T.progress), sp = Math.max(12, i ? game.car.speed : a?.d.s.v || 12); if (a) hud.gap(i ? `${a.name} +${(d / sp).toFixed(1)} s ahead` : `${a.name} ${(d / sp).toFixed(1)} s behind`); } else hud.gap(R.c.title);
  }
  function finish(place) {
    const c = R.c, T = R.T, key = `race.best.${c.id}.${R.laps}`, best = store.get(key, null), pay = prize(c, R.laps, R.level, place); R.record = !best || T.time < best; if (R.record) store.set(key, T.time); R.best = best; R.pay = pay; R.place = place; gates.hide(); unmark(); hud.hint(''); hud.count(null);
    say('finish', { place, time: T.time, field: R.field.length + 1, laps: R.laps, course: c.id }); if (pay) game.emit('award', { credits: pay, reason: `${ordinal(place)} place, ${c.title}` }); results();
  }
  function results() {
    const all = [R.me, ...R.field], list = ranking(all.map((a) => a.T)).map((T) => all.find((a) => a.T === T)), first = list[0].T.time;
    hud.results(R.place === 1 ? 'You won' : `${ordinal(R.place)} place`, `${R.c.title}, ${R.c.open ? 'one way' : `${R.laps} lap${R.laps > 1 ? 's' : ''}`}. ${R.record ? (R.best ? `New record, ${fmt(R.best)} before.` : 'First time on the board.') : `Your record is ${fmt(R.best)}.`}`, list.map((a, i) => ({ place: i + 1, name: a.name, color: a.color, me: a.me, time: a.T.done ? (i ? `+${(a.T.time - first).toFixed(2)}` : fmt(a.T.time)) : 'on course' })), [['R', 'Race again'], ['', R.pay ? `${R.pay} credits` : ''], ['Enter', 'Drive on']]);
  }

  // ---- time trial ----
  const MEDAL = ['Gold', 'Silver', 'Bronze'], PAY = [600, 350, 200], keyOf = (c) => `trial.${c.id}`;
  game.registerMode({
    id: 'trial', title: 'Time trial', blurb: 'Empty roads, your own best lap as a ghost, a medal time to beat. Enter starts again.', respawn, restart: () => begin(R.c, R.ghostOn),
    options: [course('downtown'), { k: 'ghost', label: 'Ghost', values: [['best', 'Best lap'], ['off', 'Off']], value: 'best' }],
    start(o = {}) { begin(circuitById(o.course), o.ghost !== 'off'); }, stop: close,
  });
  function begin(c, on) {
    if (R) close(); game.setTraffic?.({ count: 0 }); open(c, Infinity, 0); Object.assign(R, { trial: true, ghostOn: on, rec: createRecorder(), lap0: null, lastLap: 0, runs: 0, show: 8 }); hud.gap('Enter starts again'); load(); R.gmark = { x: 0, z: 0, color: '#c9d6e2', r: 7 };
  }
  function load() { const b = store.get(keyOf(R.c), null); R.best = b?.time > 0 ? b : null; R.play = R.ghostOn && b?.data ? openGhost(b.data) : null; if (R.ghostOn) (ghost ||= createGhostCar(game)).show(true); } // made even without a lap to show: the first record should not cause a hitch
  function trial(dt, f) {
    const { T, c, rec } = R, car = game.car, sdt = f.sdt;
    if (game.input.pressed('Enter') && !game.inputLock) { begin(c, R.ghostOn); return; }
    if (sdt > 0) {
      const held = clock(sdt), ev = T.update(car, R.t, sdt), at = T.splits.at(-1);
      if (ev) {
        const first = T.n === 1, k = first ? 0 : (T.n - 2) % T.G; if (!first) { const time = at - R.lap0, ref = R.best?.splits?.[k]; if (ref) { const d = time - ref; hud.gap(`${d < 0 ? '\u2212' : '+'}${Math.abs(d).toFixed(2)}`, d < 0 ? 'up' : 'dn'); } else hud.gap(fmt(time)); R.show = 4; R.cuts.push(time); }
        if (first) lapStart(at); else if (ev === 'gate') say('gate', { n: T.n - 1, total: c.open ? T.total - 1 : T.G }); else lapDone(at, ev);
      }
      if (R.lap0 !== null && !T.done) { const lt = R.t - R.lap0; rec.update(car, lt); if (R.play) { const s = ghost.state, on = R.play.at(lt, s); ghost.draw(sdt, on ? Math.min(1, lt * 2) : 0); R.gmark.x = s.x; R.gmark.z = s.z; mark(R.gmark, on); } } else if (held && R.play) R.play.at(0, ghost.state);
    }
    if (game.replay) ghost?.still(); // the recording has no ghost
    if (T.done) { R.end += dt; return; } guide();
    if (R.show > 0 && (R.show -= dt) <= 0) hud.gap(R.best ? '' : c.title);
    if (R.tick % 3 === 1) hud.status(R.best ? fmt(R.best.time) : '-', 'Best', R.lastLap ? fmt(R.lastLap) : '-', 'Last', `${T.n ? (T.n - 1) % T.G : 0} / ${c.open ? T.total - 1 : T.G}`, fmt(R.lap0 === null ? 0 : Math.max(0, R.t - R.lap0)), c.open ? 'Run' : `Lap ${R.runs + 1}`);
  }
  function lapStart(at) { R.lap0 = at; R.cuts = []; R.rec.reset(); }
  function lapDone(at, ev) {
    const c = R.c, time = at - R.lap0, old = R.best, rec = !old || time < old.time, m = c.medals.findIndex((x) => time <= x), had = store.get(keyOf(c), {}).medal ?? 3, medal = m < 0 ? 3 : m; R.lastLap = time; R.runs++; let pay = 0, why = '';
    for (let k = medal; k < had; k++) pay += PAY[k]; if (pay) why = `${MEDAL[medal]} time, ${c.title}`; else if (rec && old) { pay = 80; why = `New record, ${c.title}`; }
    if (rec) { store.set(keyOf(c), { time, splits: R.cuts, medal: Math.min(medal, had), data: R.rec.ok ? R.rec.pack() : null }); load(); } else if (medal < had) store.set(keyOf(c), { ...store.get(keyOf(c), {}), medal });
    say(ev === 'finish' ? 'finish' : 'lap', { lap: R.runs, time, best: R.best.time, record: rec, course: c.id }); if (pay) game.emit('award', { credits: pay, reason: why });
    const next = c.medals.map((x, i) => [x, MEDAL[i]]).filter(([x]) => x < R.best.time).pop(), text = pay && medal < had ? `${MEDAL[medal]} medal` : rec ? 'New record' : `Lap ${fmt(time)}`;
    if (ev !== 'finish') { game.toast(text === `Lap ${fmt(time)}` ? text : `${text}, ${fmt(time)}`, { ms: 2600 }); lapStart(at); return; }
    gates.hide(); hud.hint(''); ghost?.show(false); unmark(); const row = (a, b, me) => ({ place: '', name: a, time: b, me });
    hud.results(rec ? 'New record' : fmt(time), c.title, [row('This run', fmt(time), true), ...(old ? [row('Record before', fmt(old.time))] : []), ...c.medals.map((x, i) => row(`${MEDAL[i]}${time <= x ? ', beaten' : ''}`, fmt(x)))], [['Enter', 'Again'], ['', pay ? `${pay} credits` : next ? `${next[1]} is ${(R.best.time - next[0]).toFixed(2)} s away` : ''], ['R', 'Race']]);
  }
  return { order: 5, update(dt, f) { if (R) (R.trial ? trial : race)(dt, f); } };
}
