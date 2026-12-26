// The driving camera: near, far and bonnet views with the framing of the original game, plus look back, walls, tall vehicles and shake.
import { createSpace, lag } from './space.js';
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), HALF = { 4: [2.9, 1.25, 2.45], 5: [6, 1.45, 3.25], 6: [4.2, 1.4, 3.35] }; // van, bus, truck: half length, half width, height
export function createChase(game) {
  const { camera, ctx } = game, V = game.ctx.THREE.Vector3, space = createSpace(40), want = new V(), look = new V(), was = new V(), wasL = new V(), e = new V(), eL = new V(), pos = new V(), aim = new V(), pivot = new V();
  let ready = false, mode = -1, back = false, pull = 1, trauma = 0, t = 0, kick = 0, boost = false;
  game.on('hit', ({ lost = 0 }) => { trauma = Math.min(1, trauma + 0.12 + lost / 20); }); game.on('boost', ({ on }) => { boost = !!on; }); game.on('reset', () => { ready = false; trauma = 0; });
  // Vans, buses and trucks behind the car are as tall as the camera: stay in front of them.
  function behindTall(cars, c, p, k) { for (const o of cars) { const h = HALF[o.type]; if (!h || Math.abs(o.x - c.x) > 26 || Math.abs(o.z - c.z) > 26 || p.y > o.y + h[2] + 0.3) continue; const s = Math.sin(o.h), q = -Math.cos(o.h), ax = pivot.x - o.x, az = pivot.z - o.z, bx = p.x - o.x, bz = p.z - o.z; let t0 = 0, t1 = 1; for (let i = 0; i < 2; i++) { const a = i ? -ax * q + az * s : ax * s + az * q, b = i ? -bx * q + bz * s : bx * s + bz * q, d = b - a, w = h[i] + 0.4; if (Math.abs(d) < 1e-6) { if (Math.abs(a) > w) t0 = 2; continue; } const u = (-w - a) / d, v = (w - a) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } if (t0 < t1 && t0 > 0) k = Math.min(k, t0); } return k; }
  return {
    reset() { ready = false; },
    place(dt, f) {
      const c = game.car, m = game.cameraMode, rear = !game.inputLock && !!game.input.held('KeyB'), fx = Math.sin(c.h), fz = -Math.cos(c.h), v = Math.abs(c.speed), sp = Math.min(1, v / 70), cock = m === 2, step = f.online ? dt : f.sdt; t += step;
      const K = game.spec, dist = cock ? -K.eye.fwd : (m ? 9.5 + sp * 2 : 6.2 + sp * 1.4) + K.cam.back, up = cock ? K.eye.up : (m ? 3.4 : 2) + K.cam.up, high = cock ? 1 : m ? 1.2 : 1.15, far = cock ? 30 : 6;
      let snap = !ready || m !== mode; if (rear !== back) { back = rear; snap = true; } mode = m; pivot.set(c.x, c.y + 1.3, c.z);
      if (back) { const b = cock ? 2.1 : -dist - 0.6; pos.set(c.x - fx * b, c.y + (cock ? 1.3 : up), c.z - fz * b); aim.set(c.x - fx * 12, c.y + (cock ? 1.1 : high), c.z - fz * 12); if (cock) aim.y -= Math.sin(c.pitch) * 12; ready = false; }
      else {
        want.set(c.x - fx * dist, c.y + up, c.z - fz * dist); look.set(c.x + fx * far, c.y + high + (cock ? Math.sin(c.pitch) * 30 : 0), c.z + fz * far); if (!snap && want.distanceToSquared(was) > 150) snap = true; // taken somewhere else
        if (snap || cock) { e.set(0, 0, 0); eL.set(0, 0, 0); } else if (step > 0) for (const k of ['x', 'y', 'z']) { e[k] = lag(e[k], want[k] - was[k], 9.7, step); eL[k] = lag(eL[k], look[k] - wasL[k], 15.7, step); }
        was.copy(want); wasL.copy(look); pos.copy(want).add(e); aim.copy(look).add(eL); ready = true;
      }
      if (snap) { ctx.cut = true; pull = 1; }
      if (!cock) {
        const k = behindTall(f.cars, c, pos, space.clip(pivot, pos, 0.45)); pull = k < pull ? k : Math.min(k, pull + (1 - pull) * (1 - Math.exp(-step * 2.5)) + step * 0.05); // in at once, out gently
        if (pull < 1) { const full = pos.distanceTo(pivot); pos.lerpVectors(pivot, pos, pull); const d = full * pull; const q = clamp((5 - d) / 2.5) * clamp((full - d) / 2); pos.y += 1.7 * q; aim.lerp(pivot, 0.7 * q); } pos.y = Math.max(pos.y, space.floor(pos.x, pos.z, c.y + 1));
      }
      camera.position.copy(pos);
      const on = game.settings.shake ?? true; trauma = Math.max(0, trauma - step * 1.9); const T = on ? trauma * trauma : 0, S = on ? clamp((v - 38) / 45) ** 2 * (1 + 0.5 * kick) : 0, n1 = Math.sin(t * 31.7) * 0.6 + Math.sin(t * 53.1 + 1) * 0.4, n2 = Math.sin(t * 37.3 + 2) * 0.6 + Math.sin(t * 61.9) * 0.4, n3 = Math.sin(t * 27.1 + 4) * 0.6 + Math.sin(t * 47.7 + 3) * 0.4, a = T * 0.17 + S * (cock ? 0.004 : 0.013);
      if (a > 0) { camera.position.x += n1 * a * -fz; camera.position.z += n1 * a * fx; camera.position.y += n2 * a; } camera.lookAt(aim); if (T + S > 0) camera.rotateZ(n3 * (T * 0.022 + S * 0.0011));
      kick += ((boost ? 1 : 0) - kick) * (1 - Math.exp(-step * 5)); camera.fov = 58 + sp * 14 + kick * 5; camera.updateProjectionMatrix(); return true;
    },
  };
}
