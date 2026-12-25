// WebSocket client. Interpolates remote players + server traffic ~120 ms in the past.
export function connect(room, name) {
  const net = { ok: false, id: 0, roster: [], race: null, cars: null, snaps: [], offset: null, spawn: null }; const DELAY = 0.12, now = () => performance.now() / 1000;
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?room=${encodeURIComponent(room)}&name=${encodeURIComponent(name)}`);
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.k === 'hello') { net.ok = true; net.id = m.id; net.cars = m.cars; net.spawn = m.spawn; } else if (m.k === 'roster') net.roster = m.p; else if (m.k === 'full') net.full = true; else if (m.k === 'snap') { const o = m.t - now(); net.offset = net.offset === null ? o : net.offset + (o - net.offset) * 0.05; net.race = m.r; net.snaps.push(m); if (net.snaps.length > 30) net.snaps.shift(); } };
  ws.onclose = ws.onerror = () => { net.ok = false; net.closed = true; };
  net.time = () => now() + (net.offset || 0); net.send = (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }; let lastS = 0;
  net.sendState = (s) => { if (now() - lastS < 0.05) return; lastS = now(); const r = (v) => Math.round(v * 1000) / 1000; net.send({ k: 's', x: r(s.x), z: r(s.z), h: r(s.h), vx: r(s.vx), vz: r(s.vz), st: r(s.steer), b: s.brake }); };
  const la = (a, b, u) => a + (b - a) * u, lh = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;
  net.sample = () => { const t = net.time() - DELAY, S = net.snaps; if (S.length < 2) return null; let i = S.length - 2; while (i > 0 && S[i].t > t) i--; const a = S[i], b = S[i + 1], u = Math.max(0, Math.min(1.5, (t - a.t) / Math.max(1e-3, b.t - a.t)));
    return { cars: b.c.map((q, k) => { const p = a.c[k] || q, far = Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) > 40; return { id: k, type: net.cars[k][0], color: net.cars[k][1], x: far ? q[0] : la(p[0], q[0], u), z: far ? q[1] : la(p[1], q[1], u), h: lh(p[2], q[2], u), v: q[3], brake: !!q[4] }; }), players: b.p.filter((q) => q[0] !== net.id).map((q) => { const p = a.p.find((o) => o[0] === q[0]) || q; return { id: q[0], x: la(p[1], q[1], u), z: la(p[2], q[2], u), h: lh(p[3], q[3], u), v: Math.hypot(q[4], q[5]), vx: q[4], vz: q[5], steer: q[6] * 0.6, brake: !!q[7] }; }) }; };
  return net;
}
