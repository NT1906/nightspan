export function createInput() {
  const k = new Set(), once = new Set(); addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.repeat) once.add(e.code); k.add(e.code); }); addEventListener('keyup', (e) => k.delete(e.code)); addEventListener('blur', () => k.clear());
  const any = (...c) => (c.some((x) => k.has(x)) ? 1 : 0);
  return { pressed: (c) => once.delete(c), read() { const p = navigator.getGamepads?.().find((g) => g), b = (i) => p?.buttons[i]?.value || 0, dz = (v) => (Math.abs(v) < 0.12 ? 0 : v); return { throttle: Math.max(any('KeyW', 'ArrowUp'), b(7)), brake: Math.max(any('KeyS', 'ArrowDown'), b(6)), steer: Math.max(-1, Math.min(1, any('KeyD', 'ArrowRight') - any('KeyA', 'ArrowLeft') + dz(p?.axes[0] || 0))), hand: Math.max(any('Space'), b(0)) }; } };
}
