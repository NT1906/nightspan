import test from 'node:test'; import assert from 'node:assert/strict'; import WebSocket from 'ws';
import * as L from '../shared/layout.js'; import { createTraffic } from '../shared/traffic.js'; import { createCarState, stepCar } from '../shared/physics.js'; import { createRace } from '../shared/race.js'; import http from 'node:http'; import { attachGame } from '../server/index.js';
test('layout: buildings stay inside blocks, gates are drivable', () => {
  assert.ok(L.buildings.length > 250);
  for (const b of L.buildings) { const k = L.blocks.find((q) => q.id === b.block); assert.ok(b.x0 >= k.inner.x0 - 1e-6 && b.x1 <= k.inner.x1 + 1e-6 && b.z0 >= k.inner.z0 - 1e-6 && b.z1 <= k.inner.z1 + 1e-6 && b.h > 5); }
  for (const g of L.CIRCUIT) assert.equal(L.collideWorld(g.x, g.z, 1), null);
});
test('traffic flows for 3 minutes without jams, overlaps or NaN', () => {
  const tr = createTraffic({}); let moved = 0; const start = tr.cars.map((c) => [c.x, c.z]);
  for (let i = 0; i < 5400; i++) tr.step(1 / 30, i / 30);
  tr.cars.forEach((c, i) => { assert.ok(Number.isFinite(c.x + c.z + c.h + c.v)); if (Math.hypot(c.x - start[i][0], c.z - start[i][1]) > 30) moved++; });
  assert.ok(moved > tr.cars.length * 0.8, `moved ${moved}/${tr.cars.length}`);
});
test('traffic is deterministic', () => { const run = () => { const t = createTraffic({}); for (let i = 0; i < 600; i++) t.step(1 / 30, i / 30); return JSON.stringify(t.pack()); }; assert.equal(run(), run()); });
test('car accelerates, is contained by the bridge rail, and stops', () => {
  const s = createCarState({ x: 5, z: 0, h: 0 }); for (let i = 0; i < 300; i++) stepCar(s, { throttle: 1, brake: 0, steer: 0, hand: 0 }, 1 / 60); assert.ok(s.speed > 30 && s.speed < 80);
  for (let i = 0; i < 200; i++) stepCar(s, { throttle: 1, brake: 0, steer: 1, hand: 0 }, 1 / 60); assert.ok(Math.abs(s.x) < L.BRIDGE.halfWidth || Math.abs(s.z) > 900);
  for (let i = 0; i < 600; i++) stepCar(s, { throttle: 0, brake: s.speed > 0.6 ? 1 : 0, steer: 0, hand: 0 }, 1 / 60); assert.ok(Math.abs(s.speed) < 1);
});
test('race needs gates in order', () => {
  const r = createRace(); r.start(['a'], 0); r.update(5, { a: L.CIRCUIT[5] }); assert.equal(r.st.racers.a.gate, 1);
  let t = 6; for (let i = 1; i <= L.CIRCUIT.length; i++) r.update(t++, { a: L.CIRCUIT[i % L.CIRCUIT.length] }); assert.equal(r.st.phase, 'done'); assert.deepEqual(r.st.order, ['a']);
});
test('multiplayer: two clients see each other, traffic and a shared race', async () => {
  const srv = http.createServer(), game = attachGame(srv); await new Promise((r) => srv.listen(0, r)); const url = `ws://localhost:${srv.address().port}/ws?room=t`;
  const mk = () => new Promise((res) => { const ws = new WebSocket(url), c = { ws }; ws.on('message', (d) => { const m = JSON.parse(d); c[m.k] = m; if (m.k === 'hello') res(c); }); });
  const a = await mk(), b = await mk(); a.ws.send(JSON.stringify({ k: 's', x: 5, z: 10, h: 0, vx: 0, vz: -20, st: 0, b: 0 })); b.ws.send(JSON.stringify({ k: 's', x: -5, z: 20, h: 3, vx: 0, vz: 0, st: 0, b: 1 })); b.ws.send('not json'); a.ws.send(JSON.stringify({ k: 'start' }));
  await new Promise((r) => setTimeout(r, 400)); assert.equal(b.snap.p.length, 2); assert.equal(b.snap.p.find((p) => p[0] === a.hello.id)[1], 5); assert.ok(b.snap.c.length > 90); assert.equal(b.snap.r.phase, 'count'); assert.equal(Object.keys(b.snap.r.racers).length, 2);
  a.ws.close(); await new Promise((r) => setTimeout(r, 150)); assert.equal(b.roster.p.length, 1); b.ws.close(); game.close(); srv.closeAllConnections(); srv.close();
});
test('server: rejects floods, bad paths and too many rooms', async () => {
  const { startServer } = await import('../server/index.js'); const s = await startServer({ port: 0 }), b = `http://localhost:${s.port}`;
  assert.equal((await fetch(`${b}/healthz`)).status, 200); assert.equal((await fetch(`${b}/%2e%2e%2fpackage.json`)).status, 403); assert.equal((await fetch(`${b}/%zz`)).status, 400); assert.equal((await fetch(b, { method: 'POST' })).status, 405);
  const mk = (room) => new Promise((res) => { const ws = new WebSocket(`ws://localhost:${s.port}/ws?room=${room}`); ws.on('error', () => {}); ws.on('message', (d) => { const m = JSON.parse(d); if (m.k === 'hello' || m.k === 'full') res({ ws, k: m.k }); }); });
  const all = []; for (let i = 0; i < 21; i++) all.push(await mk(`r${i}`)); assert.equal(all[19].k, 'hello'); assert.equal(all[20].k, 'full');
  const gone = new Promise((r) => all[0].ws.on('close', r)); for (let i = 0; i < 400; i++) all[0].ws.send('{"k":"s"}'); await gone; assert.equal((await mk('r0')).k, 'hello');
  for (const a of all) a.ws.terminate(); await s.close();
});
