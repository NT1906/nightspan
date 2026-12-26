// Menu screens as a stack of plain lists. A screen is a function returning { title, sub?, body?, rows, focus? } so values are read fresh each time.
// row: { label, note?, act?() } or a setting { label, note?, values: [[value, label]], get(), set(v), ticks? }. One highlight is shared by mouse, keys and gamepad.
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', KeyP: 'close' };
export function createView(host, { device, onRootBack }) {
  const el = make('div', 'menu'), col = make('div', 'm-col'), head = make('header'), h = make('h1'), sub = make('p', 'm-sub'), body = make('div', 'm-body'), list = make('div', 'm-list'), note = make('p', 'm-note'), foot = make('footer', 'm-keys');
  el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); head.append(h, sub); col.append(head, body, list, note); el.append(col, foot); host.append(el);
  let stack = [], rows = [], cur = 0, footFor = '';
  const val = (r) => Math.max(0, r.values.findIndex((v) => v[0] === r.get())), paint = (r) => { const i = val(r); r.out.textContent = r.values[i][1]; r.el.setAttribute('aria-label', `${r.label}: ${r.values[i][1]}`); r.prev.classList.toggle('end', i === 0); r.next.classList.toggle('end', i === r.values.length - 1); r.dots?.forEach((d, j) => d.classList.toggle('lit', j < i)); };
  const shape = (rs) => rs.map((r) => `${r.label}:${r.values?.map((v) => v[1])}`).join('|');
  function step(r, d, wrap) {
    const n = r.values.length, i = val(r), j = wrap ? (i + d + n) % n : Math.max(0, Math.min(n - 1, i + d)); if (j === i) return; r.set(r.values[j][0]);
    if (shape(stack.at(-1).make().rows) !== shape(rows)) draw(); else { for (const x of rows) if (x.values) paint(x); note.textContent = noteOf(rows[cur]); } // one choice may change what the others offer
  }
  const noteOf = (r) => (typeof r?.note === 'function' ? r.note() : r?.note || ''); // a function when the note depends on the value
  function focus(i) { if (!rows.length) return; rows[cur]?.el.classList.remove('sel'); cur = (i + rows.length) % rows.length; const r = rows[cur]; stack.at(-1).cur = cur; r.el.classList.add('sel'); r.el.focus({ preventScroll: true }); r.el.scrollIntoView({ block: 'nearest' }); note.textContent = noteOf(r); }
  function draw() {
    const s = stack.at(-1), d = s.make(); el.setAttribute('aria-label', d.title); h.textContent = d.title; col.classList.toggle('home', !!d.home); col.classList.toggle('tall', !!d.body); sub.textContent = d.sub || ''; sub.hidden = !d.sub; body.replaceChildren(...(d.body ? [d.body] : [])); body.hidden = !d.body; list.replaceChildren(); footFor = '';
    rows = d.rows.map((row, i) => {
      const b = make('button', row.values ? 'm-row set' : 'm-row'), r = { ...row, el: b }; b.type = 'button'; b.tabIndex = -1; b.append(make('span', 'm-label', r.label));
      if (r.values) { const v = make('span', 'm-val'); r.prev = make('i', 'prev'); r.next = make('i', 'next'); r.out = make('b'); if (r.ticks) { const t = make('span', 'm-ticks'); r.dots = r.values.slice(1).map(() => t.appendChild(make('s'))); v.append(r.prev, t, r.out, r.next); } else v.append(r.prev, r.out, r.next); b.append(v); paint(r); }
      b.addEventListener('mousemove', () => { if (cur !== i) focus(i); }); b.addEventListener('click', (e) => { focus(i); if (!r.values) r.act(); else if (e.target === r.prev) step(r, -1); else step(r, 1, e.target !== r.next); }); list.append(b); return r;
    });
    if (d.gap !== undefined) list.children[d.gap]?.classList.add('gap'); cur = 0; focus(Math.min(rows.length - 1, s.cur ?? d.focus ?? 0));
  }
  // Runs before the game's own listener and keeps every key away from it while a menu is open.
  addEventListener('keydown', (e) => {
    if (!stack.length || e.metaKey || e.ctrlKey) return; e.stopImmediatePropagation(); const k = e.code === 'Tab' ? (e.shiftKey ? 'up' : 'down') : KEYS[e.code]; if (!k) return; e.preventDefault(); if (e.repeat && !/up|down|left|right/.test(k)) return;
    const r = rows[cur]; if (k === 'up') focus(cur - 1); else if (k === 'down') focus(cur + 1); else if (k === 'back') view.back(); else if (k === 'close') onRootBack(); else if (r?.values) step(r, k === 'left' ? -1 : 1, k === 'ok'); else if (k === 'ok') r?.act();
  }, true);
  const view = {
    el, get open() { return stack.length > 0; },
    get label() { return rows[cur]?.label; },
    show(make, label) { const at = label ? make().rows.findIndex((r) => r.label === label) : -1; stack = [{ make, cur: at < 0 ? undefined : at }]; el.hidden = false; draw(); }, push(make) { stack.push({ make }); draw(); },
    back() { if (stack.length > 1) { stack.pop(); draw(); } else onRootBack(); },
    hide() { stack = []; rows = []; el.hidden = true; document.activeElement?.blur?.(); },
    // Key names follow whichever device was used last.
    tick() { const d = device(), sets = rows.some((r) => r.values), k = `${d}${stack.length}${sets}`; if (k === footFor) return; footFor = k; const hints = d === 'pad' ? [['D-pad', sets ? 'move and change' : 'move'], ['A', 'select'], ['B', 'back']] : [['\u2191 \u2193', 'move'], ...(sets ? [['\u2190 \u2192', 'change']] : []), ['Enter', 'select'], ['Esc', 'back']]; if (stack.length === 1 && col.classList.contains('home')) hints.pop(); foot.replaceChildren(...hints.flatMap(([a, b]) => [make('kbd', '', a), make('span', '', b)])); },
  };
  return view;
}
