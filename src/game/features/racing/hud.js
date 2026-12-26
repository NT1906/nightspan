// Race HUD: status top centre, countdown and results. Text nodes are only written when their text changes.
import { fmt } from './rules.js';
const CSS = `
.rc{left:50%;top:22px;transform:translateX(-50%);text-align:center;font-variant-numeric:tabular-nums;transition:opacity .3s}.rc[hidden],.rc-count[hidden],.rc-end[hidden]{display:none!important}
.rc-row{display:flex;gap:26px;justify-content:center;align-items:baseline;padding:9px 22px 10px;background:#070a0e8c;border-radius:10px}.rc-row>div{white-space:nowrap;min-width:52px}.rc-row b{display:block;font-size:24px;font-weight:600;letter-spacing:-.3px;line-height:1.15}.rc-row b small{font-size:14px;font-weight:500;opacity:.6}.rc-row span{font-size:11px;opacity:.6;letter-spacing:.2px}.rc-row .t{min-width:92px}
.rc-sub{margin:6px auto 0;width:max-content;padding:4px 14px;background:#070a0e8c;border-radius:8px;font-size:14px;display:flex;gap:18px;justify-content:center;align-items:center;min-height:22px}.rc-sub svg{width:20px;height:20px;vertical-align:-5px;margin-right:6px;filter:drop-shadow(0 1px 2px #000a)}.rc-sub i{font-style:normal;opacity:.8}
.rc-hint{margin:8px auto 0;width:max-content;padding:4px 16px;border-radius:8px;font-size:22px;font-weight:600;color:#ffb46b;min-height:28px}.rc-hint.on{background:#070a0e99}.rc-hint small{display:block;font-size:13px;font-weight:400;color:#eef2f6;opacity:.8;margin-top:2px}.rc .up{color:#8fd6a8}.rc .dn{color:#ff9a8a}
.rc-count{left:50%;top:27%;transform:translate(-50%,-50%);font-size:132px;font-weight:600;letter-spacing:-5px;font-variant-numeric:tabular-nums}.rc-count.in{animation:rc-in .9s cubic-bezier(.2,.7,.2,1) both}@keyframes rc-in{0%{opacity:0;scale:1.25}18%{opacity:1;scale:1}70%{opacity:1}100%{opacity:.15}}
.rc-end{left:28px;top:11%;width:370px;padding:22px 26px 18px;background:#080b10d9;border-radius:14px;font-variant-numeric:tabular-nums;text-shadow:none}.rc-end h2{margin:0;font-size:30px;font-weight:600;letter-spacing:-.5px}.rc-end p{margin:3px 0 14px;font-size:14px;opacity:.7}
.rc-end table{width:100%;border-collapse:collapse;font-size:15px}.rc-end td{padding:7px 0;border-top:1px solid #ffffff17}.rc-end td:first-child{width:28px;opacity:.6}.rc-end td:last-child{text-align:right}.rc-end tr.me td{font-weight:600;color:#fff;opacity:1}.rc-end tr:not(.me){opacity:.78}.rc-end em{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:10px;border:1px solid #ffffff55}
.rc-end footer{display:flex;justify-content:space-between;margin-top:14px;font-size:13px;opacity:.75}.rc-end kbd{font:inherit;font-weight:600;margin-right:5px}@media(max-width:700px){.rc-row{gap:14px;padding:7px 12px}.rc-row b{font-size:18px}.rc-end{left:6vw;width:88vw;box-sizing:border-box}}`;
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th']; export const ordinal = (n) => ORD[n] || `${n}th`;
export function createRaceHud(game) {
  let made = null; const last = new Map();
  const set = (el, v) => { if (last.get(el) !== v) { last.set(el, v); el.textContent = v; } }, cls = (el, v) => { if (el.className !== v) el.className = v; }, hide = (el, v) => { if (el.hidden !== v) el.hidden = v; };
  function make() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); const top = game.panel('rc'), count = game.panel('rc-count'), end = game.panel('rc-end');
    top.innerHTML = '<div class="rc-row"><div><b data-a></b><span data-al></span></div><div><b data-b></b><span data-bl></span></div><div><b data-c></b><span>Gate</span></div><div class="t"><b data-t></b><span data-tl></span></div></div><div class="rc-sub"><i><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path data-p/></svg><span data-d></span></i><span data-g></span></div><div class="rc-hint"><span data-h></span><small data-hs></small></div>';
    const $ = (s) => top.querySelector(`[data-${s}]`); return { top, count, end, a: $('a'), al: $('al'), b: $('b'), bl: $('bl'), c: $('c'), t: $('t'), tl: $('tl'), p: $('p'), d: $('d'), g: $('g'), h: $('h'), hs: $('hs') };
  }
  const ARROW = { '-1': 'M15 17V9a3 3 0 0 0-3-3H4M8 2 4 6l4 4', 0: 'M10 17V4M5 9l5-5 5 5', 1: 'M5 17V9a3 3 0 0 1 3-3h8M12 2l4 4-4 4' }, HINT = { wrong: ['Wrong way', 'Turn round'], missed: ['Gate missed', 'Backspace takes you back to the last gate'], away: ['Off the course', 'Backspace takes you back to the last gate'] }; let turn = null;
  return {
    open() { made ||= make(); hide(made.top, false); hide(made.count, true); hide(made.end, true); this.hint(''); this.gap(''); },
    close() { if (made) for (const k of ['top', 'count', 'end']) hide(made[k], true); },
    status(a, al, b, bl, c, t, tl) { const m = made; set(m.a, a); set(m.al, al); set(m.b, b); set(m.bl, bl); set(m.c, c); set(m.t, t); set(m.tl, tl); },
    corner(dir, metres) { if (dir !== turn) { turn = dir; made.p.setAttribute('d', ARROW[dir]); } set(made.d, dir ? `${Math.max(0, Math.round(metres / 10) * 10)} m` : 'Finish straight'); },
    gap(text, kind = '') { set(made.g, text); cls(made.g, kind); },
    hint(k) { const h = HINT[k] || ['', '']; cls(made.h.parentNode, k ? 'rc-hint on' : 'rc-hint'); set(made.h, h[0]); set(made.hs, h[1]); },
    count(n) { const c = made.count; if (n === null) { hide(c, true); return; } hide(c, false); c.textContent = n; c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); },
    // rows: [{ place, name, color, time, gap, me }]
    results(title, sub, rows, foot) {
      const e = made.end; e.replaceChildren(); const add = (p, t, x, c) => { const d = document.createElement(t); if (x !== undefined) d.textContent = x; if (c) d.className = c; p.append(d); return d; };
      add(e, 'h2', title); add(e, 'p', sub); const tb = add(e, 'table'); for (const r of rows) { const tr = add(tb, 'tr', undefined, r.me ? 'me' : ''); add(tr, 'td', r.place); const n = add(tr, 'td'); if (r.color !== undefined) { const m = add(n, 'em'); m.style.background = `#${r.color.toString(16).padStart(6, '0')}`; } n.append(r.name); add(tr, 'td', r.time); }
      const f = add(e, 'footer'); for (const [k, v] of foot) { const s = add(f, 'span'); if (k) add(s, 'kbd', k); s.append(v); } hide(e, false); hide(made.top, true);
    }, fmt };
}
