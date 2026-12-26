// The Nightspan motif: a suspension cable with its hangers. Loading bar (whole bridge) and rev meter (mid-span up to the tower = redline).
const line = (x, a, b) => `M${x.toFixed(1)} ${a.toFixed(1)}V${b}`;
export function bridgeSvg() {
  const top = (x) => { const u = (x - 500) / 300; if (Math.abs(u) <= 1) return 94 - 88 * (0.1 + 0.9 * u * u); const s = (x < 200 ? x : 1000 - x) / 200; return 94 - 88 * (0.7 * s + 0.3 * s * s); };
  let hang = '', cable = ''; for (let x = 0; x <= 1000; x += 10) { cable += `${x ? 'L' : 'M'}${x} ${top(x).toFixed(1)}`; if (x % 200 && x % 1000) hang += line(x, top(x), 94); }
  hang += line(400, top(400), 94) + line(600, top(600), 94);
  return `<svg viewBox="0 0 1000 100" preserveAspectRatio="none"><path class="hang" d="${hang}"/><path d="${cable}M0 94H1000"/><path class="tower" d="M200 3V100M800 3V100"/></svg>`;
}
export function revSvg(n = 32) { let d = '', red = ''; for (let i = 0; i < n; i++) { const u = i / (n - 1), l = line(2 + i * 7, 29 - 26 * (0.16 + 0.84 * u * u), 29); if (i < n - 4) d += l; else red += l; } return `<svg viewBox="0 0 ${n * 7} 30"><path d="${d}"/><path class="red" d="${red}"/></svg>`; }
// Two stacked copies, the bright one uncovered from the left. Both parts move by transform only, so it stays smooth while the main thread is busy loading.
export function meter(cls, svg) {
  const el = document.createElement('div'); el.className = `meter ${cls}`; el.innerHTML = `<div class="dim">${svg}</div><div class="cover"><div class="lit">${svg}</div></div>`; const c = el.children[1], l = c.firstChild; let was = -1;
  return { el, set(p) { if (p === was) return; was = p; c.style.transform = `translateX(${(p - 1) * 100}%)`; l.style.transform = `translateX(${(1 - p) * 100}%)`; } };
}
