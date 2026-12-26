// The last half minute of driving in fixed memory: player, traffic and AI cars at 30 samples per second. Pure, so node can test it.
export const HZ = 30, SECS = 28, N = HZ * SECS, MAXC = 160, MAXA = 12;
const PF = ['x', 'y', 'z', 'h', 'vx', 'vz', 'speed', 'steer', 'pitch', 'roll', 'wheel', 'rpm', 'slip', 'yaw', 'drift'], P = PF.length + 3, C = 5, AF = ['x', 'z', 'h', 'v', 'vx', 'vz', 'steer', 'wheel'], A = AF.length + 1; // + gear, brake, throttle | x z h v brake | + brake
export const turn = (a, b, u) => { let d = b - a; d -= Math.round(d / 6.283185307) * 6.283185307; return a + d * u; };
export function createTape() {
  const T = new Float64Array(N), W = new Float64Array(N), pl = new Float32Array(N * P), cs = new Float32Array(N * MAXC * C), there = new Uint8Array(N * MAXC), /* by car id: cars may be taken out of the list */ ac = new Float32Array(N * MAXA * A), av = new Uint16Array(N); // T: length driven so far, W: world clock (signals)
  const slots = Array.from({ length: MAXA }, () => ({ a: null, until: -1 })); let n = 0, head = 0, acc = 0, clock = 0; // n samples, the newest at head - 1
  const at = (i) => (head - n + i + N * 2) % N; // i: 0 oldest .. n - 1
  const tape = {
    slots, get count() { return n; }, get start() { return n ? T[at(0)] : 0; }, get end() { return n ? T[at(n - 1)] : 0; }, clear() { n = 0; acc = 0; for (const s of slots) { s.a = null; s.until = -1; } },
    // Called every frame of driving; keeps a sample 30 times a second.
    push(dt, car, throttle, cars, actors, now) {
      clock += dt; acc += dt; if (acc < 1 / HZ - 1e-6 && n) return false; acc = Math.max(0, Math.min(acc - 1 / HZ, 1 / HZ)); const k = head; head = (head + 1) % N; n = Math.min(N, n + 1); T[k] = clock; W[k] = now;
      let o = k * P; for (let i = 0; i < PF.length; i++) pl[o++] = car[PF[i]] || 0; pl[o++] = car.gear; pl[o++] = car.brake ? 1 : 0; pl[o] = throttle;
      const m = k * MAXC; there.fill(0, m, m + MAXC); for (let i = 0; i < cars.length; i++) { const c = cars[i], id = c.id; if (!(id < MAXC)) continue; there[m + id] = 1; o = (m + id) * C; cs[o++] = c.x; cs[o++] = c.z; cs[o++] = c.h; cs[o++] = c.v; cs[o] = c.brake ? 1 : 0; }
      let bits = 0; for (let i = 0; i < actors.length; i++) { const a = actors[i]; let s = -1, free = -1; for (let j = 0; j < MAXA; j++) { if (slots[j].a === a) s = j; else if (free < 0 && (!slots[j].a || slots[j].until < T[at(0)])) free = j; } if (s < 0) { if (free < 0) continue; s = free; slots[s].a = a; } slots[s].until = clock; bits |= 1 << s; o = (k * MAXA + s) * A; for (let q = 0; q < AF.length; q++) ac[o++] = a.s[AF[q]] || 0; ac[o] = a.s.brake ? 1 : 0; }
      av[k] = bits; return true;
    },
    // Forgets everything before now, e.g. when a car that cannot be shown again has left the game.
    trim() { n = Math.min(n, 1); },
    find(t) { let lo = 0, hi = n - 1; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (T[at(m)] <= t) lo = m; else hi = m; } return lo; },
    // Player state at time t into out.
    player(t, out) { const i = tape.find(t), a = at(i), b = at(Math.min(n - 1, i + 1)), g = T[b] - T[a]; let u = g > 0 ? Math.max(0, Math.min(1, (t - T[a]) / g)) : 0; const p = a * P, q = b * P; if (Math.hypot(pl[q] - pl[p], pl[q + 2] - pl[p + 2]) > 9) u = 0; /* put back on the road: a cut, not a flight */ for (let k = 0; k < PF.length; k++) out[PF[k]] = PF[k] === 'h' ? turn(pl[p + k], pl[q + k], u) : pl[p + k] + (pl[q + k] - pl[p + k]) * u; const o = p + PF.length; out.gear = pl[o]; out.brake = pl[o + 1] > 0.5; out.throttle = pl[o + 2] + (pl[q + PF.length + 2] - pl[o + 2]) * u; out.now = W[a] + (W[b] - W[a]) * u; return out; },
    cars(t, list) { const i = tape.find(t), a = at(i), b = at(Math.min(n - 1, i + 1)), g = T[b] - T[a], u0 = g > 0 ? Math.max(0, Math.min(1, (t - T[a]) / g)) : 0, m = list.length; for (let k = 0; k < m; k++) { const c = list[k], id = c.id; if (!there[a * MAXC + id] || !there[b * MAXC + id]) { c.x = c.z = 1e5; c.v = 0; continue; } const p = (a * MAXC + id) * C, q = (b * MAXC + id) * C, u = Math.abs(cs[q] - cs[p]) + Math.abs(cs[q + 1] - cs[p + 1]) > 9 ? 0 : u0; c.x = cs[p] + (cs[q] - cs[p]) * u; c.z = cs[p + 1] + (cs[q + 1] - cs[p + 1]) * u; c.h = turn(cs[p + 2], cs[q + 2], u); c.v = cs[p + 3] + (cs[q + 3] - cs[p + 3]) * u; c.brake = cs[p + 4] > 0.5; } return m; },
    // AI car in a slot at time t into s; false when it was not there.
    actor(t, j, s) { const i = tape.find(t), a = at(i), b = at(Math.min(n - 1, i + 1)); if (!(av[a] & (1 << j))) return false; const g = T[b] - T[a], p = (a * MAXA + j) * A, q = av[b] & (1 << j) ? (b * MAXA + j) * A : p; let u = g > 0 ? Math.max(0, Math.min(1, (t - T[a]) / g)) : 0; if (Math.hypot(ac[q] - ac[p], ac[q + 1] - ac[p + 1]) > 9) u = 0; for (let k = 0; k < AF.length; k++) s[AF[k]] = AF[k] === 'h' ? turn(ac[p + k], ac[q + k], u) : ac[p + k] + (ac[q + k] - ac[p + k]) * u; s.brake = ac[p + AF.length] > 0.5; return true; },
  };
  return tape;
}
