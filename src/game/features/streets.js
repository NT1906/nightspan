// Livelier streets: drivers who honk and swerve out of your way, more buses, pigeons that scatter, gulls round the bridge towers, leaves and litter that swirl up behind you. (Pedestrians jump clear in world/props/people.js.)
// Birds and litter are local decoration and run online too; swerving and extra buses need traffic of our own, so only solo; nobody swerves during events (race, pursuit ...).
import { CAR_TYPES } from '../../../shared/traffic.js'; import { createBirds } from './streets/birds.js'; import { createLitter } from './streets/litter.js'; import { threat } from './streets/react.js';
export default function create(game) {
  const birds = createBirds(game), litter = createLitter(game), last = new Map(); let quiet = 0, wait = 0;
  const honk = (c, long, k = 1) => { if (quiet > 0) return; const id = c.id ?? 0; if ((last.get(id) ?? -9) > game.clock - 3.5) return; last.set(id, game.clock); quiet = 0.22; game.emit('honk', { x: c.x, z: c.z, type: c.type, long, gain: k, id }); };
  game.on('hit', () => { wait = 0; }); game.on('reset', () => last.clear());
  let ours = null; const buses = () => { if (!game.online && !game.mode && game.sim !== ours) { game.setTraffic({ buses: 0.075 }); ours = game.sim; } }; game.on('start', buses); game.on('mode', ({ id }) => { if (!id) buses(); }); // a race brings its own traffic and hands back the default
  return { order: 5, update(dt, f) {
    birds.update(f.sdt, dt); litter.update(f.sdt); if (f.sdt <= 0) return; quiet -= f.sdt; const p = game.car, v = Math.hypot(p.vx, p.vz), list = f.online ? f.cars : game.sim.cars; let behind = false;
    for (const c of list) { const dx = c.x - p.x, dz = c.z - p.z; if (dx * dx + dz * dz > 3600) continue; const T = CAR_TYPES[c.type]; if (c.stun > 0 && !c.told) { c.told = true; honk(c, true, 1); } else if (!(c.stun > 0)) c.told = false;
      const t = threat(p, c, T, game.spec.body); if (t) { if (t.secs < 1.5) honk(c, t.secs < 0.8, 0.9); if (!f.online && !game.mode && t.secs < 1.9 && !(c.stun > 0) && c.type < 5) game.sim.dodge(c, t.side * (1.1 + 0.6 * (1 - t.secs / 1.9)), 1.3); }
      if (v < 1.5 && c.v < 1) { const fx = Math.sin(c.h), fz = -Math.cos(c.h), a = -(dx * fx + dz * fz), b = Math.abs(dx * fz - dz * fx); if (a > 0 && a < T.len / 2 + 7 && b < 1.6) { behind = true; if (wait > 4) honk(c, true, 0.7); } } }
    wait = behind ? wait + f.sdt : 0; if (wait > 9) wait = 2;
  } };
}
