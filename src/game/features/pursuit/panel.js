// Heads-up strip (heat, time, busted / evaded bar) and the end screen. Built when the mode starts, removed when it stops.
const CSS = `
.pursuit{left:50%;top:22px;transform:translateX(-50%);width:264px;font-size:12px;letter-spacing:.02em;font-variant-numeric:tabular-nums}
.pursuit .row{display:flex;justify-content:space-between;align-items:center;height:16px}
.pursuit .heat{display:flex;gap:4px;align-items:center}.pursuit .heat span{margin-right:5px;opacity:.75}.pursuit .heat i{width:15px;height:4px;border-radius:1px;background:#ffffff2e;transition:background .4s}.pursuit .heat i.on{background:#f2f4f6}
.pursuit .bar{height:3px;margin:7px 0 6px;border-radius:2px;background:#ffffff26;overflow:hidden}.pursuit .bar b{display:block;height:100%;width:100%;transform-origin:0 50%;transform:scaleX(0);background:#8fb4e8}.pursuit .bar b.bad{background:#e0533f}
.pursuit .state{text-align:center;opacity:.85}
.pursuit-end{inset:0;display:grid;place-items:center;background:#05070a8c;pointer-events:auto;opacity:0;transition:opacity .5s}.pursuit-end.in{opacity:1}
.pursuit-end section{width:300px;padding:26px 28px 24px;border-radius:12px;background:#0a0f15e6;text-shadow:none}
.pursuit-end h2{margin:0 0 4px;font-size:30px;font-weight:600;letter-spacing:-.01em}.pursuit-end p{margin:0 0 18px;font-size:14px;opacity:.7}
.pursuit-end dl{display:grid;grid-template-columns:1fr auto;gap:8px 0;margin:0 0 22px;font-size:15px;font-variant-numeric:tabular-nums}.pursuit-end dt{opacity:.7}.pursuit-end dd{margin:0;text-align:right}
.pursuit-end nav{display:flex;gap:8px}.pursuit-end button{flex:1;padding:10px 0;border:0;border-radius:7px;background:#ffffff1c;color:inherit;font:inherit;font-size:14px;cursor:pointer}.pursuit-end button:hover{background:#ffffff2e}.pursuit-end button:focus-visible{outline:2px solid #f2f4f6;outline-offset:2px}.pursuit-end button.main{background:#eef2f6;color:#0a0f15}`;
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export function createPanel(game) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const el = game.panel('pursuit'); el.innerHTML = '<div class="row"><div class="heat"><span>Heat</span><i></i><i></i><i></i><i></i><i></i></div><time></time></div><div class="bar"><b></b></div><div class="state"></div>';
  const $ = (q) => el.querySelector(q), pips = [...el.querySelectorAll('i')], time = $('time'), bar = $('b'), state = $('.state'), was = {}, put = (k, v, f) => { if (was[k] !== v) { was[k] = v; f(v); } }; let end = null, onKey = null;
  return {
    update(sim) {
      put('level', sim.level, (v) => pips.forEach((p, i) => p.classList.toggle('on', i < v))); put('time', clock(sim.t), (v) => { time.textContent = v; });
      const bad = sim.busted > 0.01 && sim.phase === 'chase', v = bad ? sim.busted : sim.evaded; put('bad', bad, (b) => bar.classList.toggle('bad', b)); put('v', Math.round(v * 200) / 200, (x) => { bar.style.transform = `scaleX(${x})`; });
      put('state', bad ? 'Boxed in: get moving' : sim.phase === 'search' ? 'Out of sight: stay hidden' : 'In pursuit', (s) => { state.textContent = s; });
    },
    end({ result, t, top, credits }, again, exit) {
      el.hidden = true; el.style.display = 'none'; end = game.panel('pursuit-end'); end.innerHTML = `<section role="dialog" aria-label="Pursuit result"><h2>${result === 'evaded' ? 'Evaded' : 'Busted'}</h2><p>${result === 'evaded' ? 'They have lost you.' : 'You were stopped.'}</p><dl><dt>Time survived</dt><dd>${clock(t)}</dd><dt>Top heat</dt><dd>${top}</dd><dt>Credits</dt><dd>${credits.toLocaleString('en')}</dd></dl><nav><button class="main">Try again</button><button>Exit</button></nav></section>`;
      const [a, b] = end.querySelectorAll('button'), born = performance.now(); a.onclick = again; b.onclick = exit; requestAnimationFrame(() => { end?.classList.add('in'); a.focus({ preventScroll: true }); });
      onKey = (e) => { // the driver may still be holding keys: ignore repeats and the first moment
        const c = e.code; if (!['Enter', 'NumpadEnter', 'KeyR', 'Escape', 'Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(c)) return; e.preventDefault(); e.stopPropagation(); if (e.repeat || performance.now() - born < 700) return;
        if (c.startsWith('Arrow')) (document.activeElement === a ? b : a).focus(); else if (c === 'KeyR') again(); else if (c === 'Escape' || c === 'Backspace') exit(); else (document.activeElement === b ? exit : again)();
      }; addEventListener('keydown', onKey, true);
    },
    remove() { if (onKey) removeEventListener('keydown', onKey, true); el.remove(); end?.remove(); end = null; style.remove(); },
  };
}
