// Race rules (pure). The server runs one per room and is authoritative; offline the client runs its own.
import { CIRCUIT, GATE_R, spawnPoint } from './layout.js';
export const COUNTDOWN = 4, LAPS = 1, RESULTS_TIME = 15;
export function createRace() {
  const st = { phase: 'free', t0: 0, racers: {}, order: [] };
  return {
    st,
    start(ids, now) { if (st.phase === 'count' || st.phase === 'race') return false; st.phase = 'count'; st.t0 = now + COUNTDOWN; st.racers = {}; st.order = []; ids.forEach((id, i) => { st.racers[id] = { gate: 1, lap: 0, slot: i, spawn: spawnPoint(i), time: 0 }; }); return true; },
    leave(id) { delete st.racers[id]; if (st.phase !== 'free' && !Object.keys(st.racers).length) st.phase = 'free'; },
    abort() { st.phase = 'free'; st.racers = {}; },
    update(now, positions) { // positions: {id:{x,z}}
      if (st.phase === 'count' && now >= st.t0) st.phase = 'race';
      if (st.phase === 'race') {
        for (const [id, r] of Object.entries(st.racers)) { const p = positions[id]; if (!p || r.time) continue; const g = CIRCUIT[r.gate]; if (Math.hypot(p.x - g.x, p.z - g.z) < GATE_R) { if (r.gate === 0 && ++r.lap >= LAPS) { r.time = now - st.t0; st.order.push(id); } else r.gate = (r.gate + 1) % CIRCUIT.length; } }
        if (Object.values(st.racers).every((r) => r.time)) { st.phase = 'done'; st.tEnd = now; }
      }
      if (st.phase === 'done' && now - st.tEnd > RESULTS_TIME) this.abort();
      return st;
    },
  };
}
