// Heads-up display. Text and bars are written only when their value changes. The test tools read .info (first line: status and fps), .speed and .race.
import { CIRCUIT } from '../../shared/layout.js'; import { createLoader } from './parts/loader.js'; import { createMap, gateOf } from './parts/map.js'; import { createToasts } from './parts/toasts.js'; import { meter, revSvg } from './parts/span.js';
const TICKS = 32, NAMES = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' }, cap = (s) => s[0].toUpperCase() + s.slice(1), tm = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
export function createHud(root) {
  root.innerHTML = '<div class="info"><span class="st"></span><span class="fps"></span></div><div class="hint"></div><div class="race"><big hidden></big><span></span></div><div class="cash" hidden><b>0</b> cr<i></i></div><div class="toast" role="status"></div><div class="map"><canvas width="360" height="360"></canvas></div><div class="speed"><div class="row"><em>1</em><b>0</b><span>km/h</span></div><div class="boost" hidden><u></u></div></div>';
  const $ = (s) => root.querySelector(s), last = new Map(), put = (el, s) => { if (last.get(el) !== s) { last.set(el, s); el.textContent = s; } };
  const info = $('.info'), st1 = $('.st'), fpsEl = $('.fps'), hint = $('.hint'), big = $('.race big'), race = $('.race span'), cash = $('.cash'), money = $('.cash b'), gain = $('.cash i'), num = $('.speed b'), unit = $('.speed .row span'), gear = $('.speed em'), boost = $('.boost'), fill = $('.boost u');
  const loader = createLoader(root), map = createMap($('canvas')), toasts = createToasts($('.toast')), revs = meter('revs', revSvg(TICKS)); $('.speed .row').after(revs.el); revs.set(0);
  let game = null, n = 0, prev = 0, quiet = 0, hintT = 0, lvl = -1, hot = null, gainT = 0;
  const say = (text) => { if (performance.now() > quiet && !root.classList.contains('menu-open')) toasts.add({ text, ms: 1300 }); }; // T, Y and Q answer with a short line; a mode that sets the scene stays silent
  const hud = {
    attach(g) {
      if (game) return; game = g; g.on('toast', (o) => toasts.add(o)); g.on('mode', () => (quiet = performance.now() + 800)); g.on('start', () => (quiet = performance.now() + 1500));
      g.on('env', (e) => say(cap(e))); g.on('weather', (w) => say(cap(w))); g.on('quality', (q) => say(`Quality: ${NAMES[q] || q}`));
      g.on('credits', ({ amount = 0, total }) => { if (total === undefined) return; cash.hidden = false; put(money, Math.round(total).toLocaleString('en-US')); if (amount) { gain.textContent = `${amount > 0 ? '+' : '\u2212'}${Math.abs(Math.round(amount)).toLocaleString('en-US')}`; gain.className = ''; void gain.offsetWidth; gain.className = 'on'; gainT = performance.now() + 2500; } });
    },
    // Short reminder when a drive begins; the full list is in the menu under Controls.
    hint(pad) { hint.innerHTML = (pad ? [['RT', 'gas'], ['LT', 'brake'], ['A', 'handbrake'], ['Start', 'menu']] : [['W A S D', 'or arrows to drive'], ['Space', 'handbrake'], ['Esc', 'menu']]).map(([k, l]) => `<span>${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')} ${l}</span>`).join(''); hint.classList.add('on'); hintT = performance.now() + 8000; },
    ready() { loader.done(); }, fail(m) { loader.fail(m); },
    update({ car, others, traffic, st, me, now, fps, game: g, status }) {
      if (!game) hud.attach(g); const t = performance.now(), ms = Math.min(100, t - prev), set = g.settings; prev = t; n++; const menu = root.classList.contains('menu-open'); if (!menu) toasts.update(ms);
      if (hintT && t > hintT) { hintT = 0; hint.classList.remove('on'); } if (gainT && t > gainT) { gainT = 0; gain.className = ''; }
      if (n % 20 === 1) { put(st1, status); put(fpsEl, ` · ${fps} fps`); info.classList.toggle('nofps', !set.fps); info.classList.toggle('solo', !g.online && status === 'Solo'); }
      const r = Math.round(Math.max(0, Math.min(1, car.rpm)) * TICKS) / TICKS; revs.set(r);
      const b = g.boostLevel; if (b !== undefined) { const q = Math.round(b * 100) / 100, on = g.tune.boost > 0; if (q !== lvl) { if (lvl < 0) boost.hidden = false; lvl = q; fill.style.transform = `scaleX(${q})`; } if (on !== hot) { hot = on; boost.classList.toggle('on', on); } }
      if (n % 3) return; const mph = set.units === 'mph'; put(num, String(Math.round(Math.abs(car.speed) * (mph ? 2.23694 : 3.6)))); put(unit, mph ? 'mph' : 'km/h'); put(gear, car.gear < 0 ? 'R' : String(car.gear));
      const m = st?.racers?.[me]; let h = '', l = ''; if (m) { if (st.phase === 'count') h = String(Math.max(1, Math.ceil(st.t0 - now))); else if (m.time) { h = `P${st.order.findIndex((o) => String(o) === String(me)) + 1}`; l = `Finished in ${tm(m.time)}`; } else if (st.phase === 'race') { const gt = CIRCUIT[m.gate]; if (now - st.t0 < 1.2) h = 'GO'; l = `${tm(now - st.t0)} · gate ${(m.gate + CIRCUIT.length - 1) % CIRCUIT.length}/${CIRCUIT.length} · ${Math.round(Math.hypot(gt.x - car.x, gt.z - car.z))} m`; } }
      if (last.get(big) !== h) { put(big, h); big.hidden = !h; } put(race, l); if (!menu || g.online) map(car, traffic, others, g.actors, g.marks, gateOf(m));
    },
  };
  return hud;
}
