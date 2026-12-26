// Small trick counter at the bottom centre. It touches the page only when something visible changes.
import { RULES } from './skill.js';
const NAME = { drift: 'Drift', nearmiss: 'Near miss', speed: 'High speed' }, num = (n) => Math.round(n).toLocaleString('en-US');
export function createPopup(game) {
  const box = game.panel('skill'); box.innerHTML = '<i></i><b></b><em></em><u></u>'; const [label, main, mult, bar] = box.children, was = {}; let show = 0, wait = 0;
  const set = (k, v, f) => { if (was[k] !== v) { was[k] = v; f(v); } }, text = (k, el, v) => set(k, v, () => (el.textContent = v)), look = (c) => set('look', c, () => (box.className = `skill ${c}`));
  const flash = (cls, a, b, sec) => { text('l', label, a); text('b', main, b); text('m', mult, ''); look(`on ${cls}`); show = sec; };
  return {
    paid(credits, why) { flash('paid', why, `+${num(credits)} credits`, 2.2); }, lost() { flash('lost', 'Hard hit', 'Combo lost', 1.6); }, hide() { show = 0; look(''); },
    update(dt, s) {
      const sum = s.pot + s.live;
      if (sum > 0 && (show <= 0 || s.live > 0 || s.calm < 0.1)) { // a new trick takes over from the last message
        show = 0; if ((wait -= dt) > 0) return; wait = 0.05; // 20 updates a second are plenty for a counter
        text('l', label, NAME[s.kind] || ''); text('b', main, num(sum)); text('m', mult, s.combo > 1 ? `×${s.combo}` : ''); look('on'); set('t', Math.round((1 - Math.min(1, s.calm / RULES.calm)) * 60) / 60, (v) => bar.style.setProperty('--t', v));
      } else if (show > 0) { if ((show -= dt) <= 0 && !(sum > 0)) look(''); } else if (!(sum > 0)) look('');
    },
  };
}
