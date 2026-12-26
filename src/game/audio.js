// Game sound: owns the AudioContext (woken by the first key or click), volume, mute and pause. The sounds are computed in audio/synth.js and played by audio/mixer.js. M toggles.
import { createMixer } from './audio/mixer.js';
export function createAudio() {
  const bufs = {}; let c = null, mx = null, game = null, muted = false, wanted = false, off = 0, was = 0, horn = false;
  const add = (m) => { if (!m.ch) return; const b = new AudioBuffer({ length: m.ch[0].length, numberOfChannels: m.ch.length, sampleRate: m.rate }); m.ch.forEach((d, i) => b.copyToChannel(d, i)); bufs[m.name] = b; };
  // Opening the context and building the graph take long enough to be seen, so both happen behind the loading screen; the first key press only wakes them.
  const open = () => { c = new AudioContext({ latencyHint: 'interactive' }); }, build = () => { mx = createMixer(c, bufs); mx.warm(); };
  const done = () => { build(); level(); if (!wanted) c.suspend(); /* a browser that allows sound without a gesture would wake it when the loops start */ };
  // Without a worker the sounds are made here, one per timer tick.
  const slow = async () => { const { SOUNDS, make } = await import('./audio/synth.js'); for (const name of Object.keys(SOUNDS)) if (!bufs[name]) { add({ name, ...make(name) }); await new Promise((r) => setTimeout(r, 0)); } done(); };
  function prepare() { if (typeof AudioContext === 'undefined') return; open(); try { const w = new Worker(new URL('./audio/synth.worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { if (data.done) { w.terminate(); done(); } else add(data); }; w.onerror = () => { w.terminate(); slow(); }; w.postMessage(0); } catch { slow(); } }
  const silent = () => muted || !(volume() > 0) || document.hidden, volume = () => { const v = Number(game?.settings.volume ?? 0.7); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.7; };
  // Muted, at volume zero or in a hidden tab the context sleeps after a short fade, so it costs nothing and never drones on.
  function level() { if (!mx) return; clearTimeout(off); const s = silent(); mx.volume(s ? 0 : volume() ** 1.5); if (s) off = setTimeout(() => c.suspend(), document.hidden ? 0 : 250); else if (wanted) c.resume(); } // always asked for: c.state still says 'running' while an earlier suspend() is under way
  function start() { const first = !wanted; wanted = true; if (mx && (first || c.state !== 'running')) level(); }
  // Capture phase: an open menu keeps key events to itself, and Enter on the start screen is usually the very first one.
  addEventListener('keydown', start, true); addEventListener('pointerdown', start, true); document.addEventListener('visibilitychange', level);
  const ui = (e) => { if (mx && !silent() && e.target?.closest?.('button,[role=button],select,input,a')) mx.event('click'); };
  document.addEventListener('click', ui); addEventListener('keydown', (e) => { if (mx && game?.inputLock && !silent() && !game.replay && !game.photo && !e.repeat && /^(Arrow|Enter|Escape)/.test(e.code)) mx.event('click'); }, true);
  function attach(g) { game = g; for (const n of ['hit', 'smash', 'siren', 'boost', 'race', 'thunder', 'score', 'award', 'pause', 'honk', 'birds']) g.on(n, (d) => mx?.event(n, d || {})); g.on('setting', ({ k }) => { if (k === 'volume') level(); }); }
  if (!new URLSearchParams(location.search).has('bench')) prepare(); // the fixed benchmark pictures stay silent
  return {
    toggle() { muted = !muted; level(); return muted; }, get muted() { return muted; }, get context() { return c; }, get mixer() { return mx; },
    update(car, throttle, rain, f, g) {
      if (g && !game) attach(g);
      const h = !!game && !game.inputLock && !game.paused && !!game.input.held('KeyH'); if (h !== horn) { horn = h; game.emit('horn', { on: h }); }
      const now = performance.now(), dt = Math.min(0.1, (now - was) / 1000); was = now; if (!mx || c.state !== 'running') return;
      mx.update(car, throttle, rain, f, game, dt, horn);
    },
  };
}
