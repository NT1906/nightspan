// Loading screen. Progress is real: files from three's loading manager, then the warm-up frames main.js draws behind this screen (ctx.time counts them).
import { DefaultLoadingManager } from 'three'; import { bridgeSvg, meter } from './span.js';
export function createLoader(root) {
  const el = document.createElement('div'); el.className = 'load'; el.setAttribute('role', 'status'); el.innerHTML = '<h1>Nightspan</h1><p><span class="stage">Loading the city</span><span class="pct">0%</span></p>'; root.append(el);
  const bar = meter('bridge', bridgeSvg()), stage = el.querySelector('.stage'), pct = el.querySelector('.pct'); el.append(bar.el); let p = 0, files = 0; bar.set(0);
  // The total grows as systems ask for more files, so early ratios are held back by the number of files seen (about 30 in all).
  DefaultLoadingManager.onProgress = (url, n, total) => { files = Math.max(files, (n / total) * Math.min(1, total / 30)); };
  const show = (v) => { p = Math.max(p, Math.min(1, v)); bar.set(p); pct.textContent = `${Math.round(p * 100)}%`; };
  const timer = setInterval(() => { const ctx = window.ctx, warm = ctx ? Math.min(1, (ctx.time * 60) / (ctx.envKeep >= 5 ? 33 : 17)) : 0; if (warm > 0) stage.textContent = 'Preparing light and weather'; show(warm > 0 ? 0.6 + 0.39 * warm : 0.6 * files); }, 120);
  return {
    done() { clearInterval(timer); show(1); el.classList.add('off'); setTimeout(() => el.remove(), 700); },
    fail(m) { clearInterval(timer); el.classList.add('failed'); stage.textContent = m; pct.textContent = 'Reload the page to try again.'; },
  };
}
