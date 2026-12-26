// Keyboard + gamepad. Pad buttons are sent as ordinary key events, so menus and every feature only ever handle keys.
const DRIVE = { 3: 'KeyC', 2: 'KeyH', 4: 'KeyB', 8: 'Backspace', 9: 'Escape' }, MENU = { 0: 'Enter', 1: 'Escape', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
export function createInput() {
  const k = new Set(), once = new Set(), sent = new Map(); // sent: pad button -> { code, next } while it is down
  addEventListener('keydown', (e) => { if (e.isTrusted) api.device = 'keys'; if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey) return; /* Cmd+R must not start a race */ if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.repeat) once.add(e.code); k.add(e.code); });
  addEventListener('keyup', (e) => k.delete(e.code)); addEventListener('blur', () => k.clear());
  const any = (...c) => (c.some((x) => k.has(x)) ? 1 : 0), dz = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88), first = () => { for (const p of navigator.getGamepads?.() || []) if (p?.connected) return p; return null; };
  const fire = (type, code, repeat = false) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(type, { code, key: code, repeat, bubbles: true, cancelable: true }));
  function poll() {
    const p = first(); if (!p) { if (sent.size) { for (const s of sent.values()) if (s.code) fire('keyup', s.code); sent.clear(); } return; }
    const now = performance.now(), map = api.ui ? MENU : DRIVE, ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    for (let i = 0; i < 16; i++) {
      const down = p.buttons[i]?.pressed || (api.ui && ((i === 12 && ay < -0.6) || (i === 13 && ay > 0.6) || (i === 14 && ax < -0.6) || (i === 15 && ax > 0.6))), s = sent.get(i);
      if (down && !s) { const code = map[i] || ''; api.device = 'pad'; sent.set(i, { code, next: now + 380, ui: api.ui }); if (code) fire('keydown', code); }
      else if (down && s.code.startsWith('Arrow') && now > s.next) { s.next = now + 110; fire('keydown', s.code, true); }
      else if (!down && s) { if (s.code) fire('keyup', s.code); sent.delete(i); }
    }
  }
  const api = {
    ui: false, device: 'keys', // ui: a menu or panel has the input (set by the menu feature)
    pressed: (c) => once.delete(c), held: (c) => k.has(c), endFrame() { once.clear(); poll(); },
    // A button that chose something in a menu must be let go before it drives the car.
    read() { const p = first(), b = (i) => (sent.get(i)?.ui ? 0 : p?.buttons[i]?.value || 0); return { throttle: Math.max(any('KeyW', 'ArrowUp'), b(7)), brake: Math.max(any('KeyS', 'ArrowDown'), b(6)), steer: Math.max(-1, Math.min(1, any('KeyD', 'ArrowRight') - any('KeyA', 'ArrowLeft') + dz(p?.axes[0] || 0))), hand: Math.max(any('Space'), b(0)), boost: Math.max(any('ShiftLeft', 'ShiftRight'), b(1)) }; },
  };
  return api;
}
