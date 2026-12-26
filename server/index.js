// Serves the game and hosts multiplayer rooms (server-authoritative traffic + race results).
//   node server/index.js --dev   vite middleware;   node server/index.js   serves dist/
import http from 'node:http'; import path from 'node:path'; import { stat } from 'node:fs/promises'; import { createReadStream } from 'node:fs'; import { createGzip } from 'node:zlib'; import { pipeline } from 'node:stream'; import { WebSocketServer } from 'ws';
import { createTraffic } from '../shared/traffic.js'; import { createRace } from '../shared/race.js'; import { spawnPoint } from '../shared/layout.js';
const ROOT = path.resolve(import.meta.dirname, '..'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const MAX_ROOMS = 20, MAX_MSG_PER_S = 60; // a client sends about 20 states a second
const num = (v, lim) => (Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);
export function attachGame(server, { ownsUpgrades = false } = {}) { // ownsUpgrades: vite also listens for upgrades in dev
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: { threshold: 512, serverNoContextTakeover: true, zlibDeflateOptions: { level: 1 } } }), rooms = new Map(); let nextId = 1;
  server.on('upgrade', (req, sock, head) => { if (new URL(req.url, 'http://x').pathname === '/ws') wss.handleUpgrade(req, sock, head, (ws) => wss.emit('connection', ws, req)); else if (!ownsUpgrades) sock.destroy(); });
  // drop connections that stop answering, so sleeping laptops do not hold a slot
  const beat = setInterval(() => { for (const ws of wss.clients) { if (ws.dead) { ws.terminate(); continue; } ws.dead = true; ws.ping(); } }, 15000);
  const now = () => performance.now() / 1000;
  const cast = (room, msg) => { const s = JSON.stringify(msg); for (const p of room.players.values()) if (p.ws.readyState === 1) p.ws.send(s); };
  const makeRoom = (name) => {
    const room = { name, players: new Map(), traffic: createTraffic({}), race: createRace(), tick: 0 }; rooms.set(name, room);
    let last = now();
    room.timer = setInterval(() => {
      const t = now(), dt = Math.min(0.1, t - last); last = t; const ps = [...room.players.values()].filter((p) => p.s);
      room.traffic.step(dt, t, ps.map((p) => p.s)); const st = room.race.update(t, Object.fromEntries(ps.map((p) => [p.id, p.s])));
      if (++room.tick % 2 === 0) cast(room, { k: 'snap', t, p: ps.map((p) => [p.id, p.s.x, p.s.z, p.s.h, p.s.vx, p.s.vz, p.s.st, p.s.b]), c: room.traffic.pack(), r: { phase: st.phase, t0: st.t0, racers: st.racers, order: st.order } });
    }, 1000 / 30);
    return room;
  };
  wss.on('connection', (ws, req) => {
    const u = new URL(req.url, 'http://x'), name = (u.searchParams.get('room') || 'public').slice(0, 24), full = () => { ws.send(JSON.stringify({ k: 'full' })); ws.close(); };
    if (!rooms.has(name) && rooms.size >= MAX_ROOMS) return full(); const room = rooms.get(name) || makeRoom(name);
    if (room.players.size >= 8) return full();
    const used = new Set([...room.players.values()].map((p) => p.slot)); let slot = 0; while (used.has(slot)) slot++;
    const me = { id: nextId++, ws, slot, s: null, name: (u.searchParams.get('name') || `Driver ${slot + 1}`).slice(0, 16), color: slot }; room.players.set(me.id, me);
    const roster = () => cast(room, { k: 'roster', p: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color })) });
    ws.send(JSON.stringify({ k: 'hello', id: me.id, t: now(), spawn: spawnPoint(slot), cars: room.traffic.meta() })); roster();
    ws.on('error', () => {});
    ws.on('pong', () => { ws.dead = false; }); let count = 0, since = now();
    ws.on('message', (raw) => {
      if (now() - since > 1) { since = now(); count = 0; } if (++count > MAX_MSG_PER_S) { if (count > MAX_MSG_PER_S * 5) ws.terminate(); return; }
      let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
      if (m.k === 's') me.s = { x: num(m.x, 5000), z: num(m.z, 5000), h: num(m.h, 1e4), vx: num(m.vx, 120), vz: num(m.vz, 120), st: num(m.st, 1), b: m.b ? 1 : 0 };
      else if (m.k === 'start') room.race.start([...room.players.keys()], now());
    });
    ws.on('close', () => { room.players.delete(me.id); room.race.leave(me.id); if (!room.players.size) { clearInterval(room.timer); rooms.delete(name); } else roster(); });
  });
  return { rooms, close: () => { clearInterval(beat); for (const r of rooms.values()) clearInterval(r.timer); for (const ws of wss.clients) ws.terminate(); wss.close(); } };
}
export async function startServer({ port = 8080, dev = false, root = ROOT } = {}) {
  let vite; const server = http.createServer(async (req, res) => {
    if (vite) return vite.middlewares(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405).end();
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return void res.writeHead(400).end(); }
    if (p === '/healthz') return void res.writeHead(200).end('ok');
    const base = path.join(root, 'dist'), f = path.join(base, p === '/' ? 'index.html' : p); if (!f.startsWith(base + path.sep)) return void res.writeHead(403).end();
    const st = await stat(f).catch(() => null); if (!st?.isFile()) return void res.writeHead(404).end('Not found');
    const ext = path.extname(f), tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`, gz = /\.(js|css|html|glb)$/.test(f) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const h = { 'content-type': MIME[ext] || 'application/octet-stream', etag: tag, vary: 'accept-encoding', 'x-content-type-options': 'nosniff', 'cache-control': p.startsWith('/assets/') ? 'public, max-age=604800' : 'no-cache' };
    if (req.headers['if-none-match'] === tag) return void res.writeHead(304, h).end();
    if (gz) h['content-encoding'] = 'gzip'; else h['content-length'] = st.size; res.writeHead(200, h); if (req.method === 'HEAD') return void res.end();
    pipeline(...[createReadStream(f), gz && createGzip({ level: 5 }), res].filter(Boolean), () => {});
  });
  if (dev) vite = await (await import('vite')).createServer({ root, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'spa', logLevel: 'warn' });
  const game = attachGame(server, { ownsUpgrades: dev }); await new Promise((r, j) => { server.once('error', j); server.listen(port, r); });
  return { server, port: server.address().port, close: async () => { game.close(); server.closeAllConnections(); server.close(); await vite?.close(); } };
}
if (process.argv[1] === import.meta.filename) { const { port } = await startServer({ port: +(process.env.PORT || 8080), dev: process.argv.includes('--dev') }); console.log(`Nightspan: http://localhost:${port}`); }
