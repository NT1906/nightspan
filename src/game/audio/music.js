// Slow generative night-drive music: soft pads, a sparse plucked figure with an echo and a round bass, never the same twice. Schedules a quarter of a second ahead; about five notes per second at most.
const CHORDS = [[0, 3, 7, 14], [-4, 0, 3, 10], [3, 7, 10, 14], [-2, 2, 5, 12], [0, 3, 10, 14], [5, 8, 12, 15], [-4, 3, 7, 10], [-5, -2, 2, 10]], ROOT = [0, -4, 3, -2, 0, 5, -4, -5]; // semitones from A
const STEP = 60 / 84 / 2, BARS = 16; // eighth notes, chord length in steps
export function createMusic(c, bufs, out) {
  const g = c.createGain(), echo = c.createDelay(1), back = c.createGain(), send = c.createGain(); g.gain.value = 0; echo.delayTime.value = STEP * 1.5; back.gain.value = 0.38; send.gain.value = 0.5; send.connect(echo); echo.connect(back).connect(echo); echo.connect(g); g.connect(out);
  let mood = 0, vel = 0.5, on = false, next = 0, k = 0, last = 0, was = 0; const rate = (n) => 2 ** (n / 12);
  const note = (name, at, r, v, wet) => { if (!bufs[name]) return; const s = c.createBufferSource(), a = c.createGain(); s.buffer = bufs[name]; s.playbackRate.value = r; a.gain.value = v; s.connect(a); a.connect(g); if (wet) a.connect(send); s.onended = () => a.disconnect(); s.start(at); };
  function step(at) {
    const bar = Math.floor(k / BARS), q = k % BARS, ch = CHORDS[bar % 8], hush = mood < -0.05, calm = hush || (bar % 16 < 2 && mood < 0.35), m = Math.max(0, mood); // the city's mood (features/city.js): more notes, a walking bass and sparkle as it rises, only the pad after a crash
    if (q === 0) ch.forEach((n, i) => note('pad', at + i * 0.05, rate(n - (i === 0 ? 12 : 0)), 0.2)); if (!calm && (q === 0 || q === 10)) note('bass', at, rate(ROOT[bar % 8] + (ROOT[bar % 8] < -3 ? 12 : 0)), q ? 0.28 : 0.42); if (m > 0.35 && q % 4 === 2 && q !== 10) note('bass', at, rate(ROOT[bar % 8] + (ROOT[bar % 8] < -3 ? 12 : 0)), 0.3 * m); if (m > 0.6 && q % 2 === 1) note('pluck', at, rate(ch[(k >> 1) % 4] + 24), 0.07 * m, true);
    if (!calm && Math.random() < (q % 4 === 0 ? 0.7 : 0.42) + 0.4 * m) { let i = Math.floor(Math.random() * 4); if (i === last) i = (i + 1) % 4; last = i; note('pluck', at, rate(ch[i] + (Math.random() < 0.35 ? 24 : 12)), 0.09 + 0.09 * Math.random(), true); }
    k++;
  }
  return { update(want, duck, feel = 0) {
    mood = feel; vel = feel < 0 ? 0.5 + 0.35 * feel : 0.5 + 0.16 * feel; const v = want ? Math.round(vel * duck * 50) / 50 : 0; if (v !== was) { was = v; g.gain.setTargetAtTime(v, c.currentTime, want ? 0.6 : 0.25); }
    if (want !== on) { on = want; if (on) { next = c.currentTime + 0.15; k = 0; } } if (!on) return;
    if (next < c.currentTime - 0.5) next = c.currentTime + 0.05; // the context slept
    while (next < c.currentTime + 0.25) { step(next); next += STEP; }
  } };
}
