// One message at a time. A message that is already waiting is not queued twice; a long queue moves faster.
export function createToasts(el) {
  const q = []; let cur = null, left = 0, gap = 0;
  return {
    add({ text, big = false, ms }) { text = String(text ?? ''); if (!text) return; const o = { text, big, ms: ms || (big ? 2600 : 2200) }; if (cur && cur.text === text) { left = o.ms; return; } if (q.some((x) => x.text === text)) return; if (big) { const i = q.findIndex((x) => !x.big); q.splice(i < 0 ? q.length : i, 0, o); } else q.push(o); if (q.length > 5) q.splice(q.findIndex((x) => !x.big), 1); },
    // The old line fades for 0.2 s before the next one is written.
    update(ms) { if (cur) { left -= q.length ? ms * 1.6 : ms; if (left <= 0) { cur = null; gap = 220; el.classList.remove('on'); } return; } if (gap > 0) { gap -= ms; return; } if (!q.length) return; cur = q.shift(); left = cur.ms; el.textContent = cur.text; el.classList.toggle('big', cur.big); el.classList.add('on'); },
  };
}
