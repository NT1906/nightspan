// The car file: one block per merged geometry. Positions and uvs are 16-bit steps within their bounds, normals 14-bit octahedral, colour + material one byte into a table;
// all stored as differences to the previous vertex. Indices are stored as "how far below the highest vertex so far". packCar() runs in tools/optimize-assets.mjs only.
import { openPack, zig, zag, planes } from '../../render/post/pack.js';
const ON = 8191, sgn = (v) => (v < 0 ? -1 : 1), oct = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / s, b = y / s; if (z < 0) [a, b] = [(1 - Math.abs(b)) * sgn(a), (1 - Math.abs(a)) * sgn(b)]; return [Math.round(a * ON), Math.round(b * ON)]; };
export function packCar({ bags, hubs }, bytes) { // bytes: collects Uint8Arrays; returns the header
  const put = (v) => { const lo = new Uint8Array(v.length), hi = new Uint8Array(v.length); v.forEach((d, i) => { const z = zig(d); if (z > 65535) throw new Error('car pack: step too large'); lo[i] = z; hi[i] = z >> 8; }); bytes.push(lo, hi); };
  const delta = (v, s) => { for (let k = 0; k < s; k++) { const o = []; for (let i = k, p = 0; i < v.length; i += s) { o.push(((v[i] - p + 32768) & 65535) - 32768); p = v[i]; } put(o); } };
  return { hubs, bags: Object.entries(bags).map(([name, b]) => {
    const n = b.p.length / 3, range = (a, s) => { const lo = Array(s).fill(Infinity), hi = Array(s).fill(-Infinity); a.forEach((v, i) => { lo[i % s] = Math.min(lo[i % s], v); hi[i % s] = Math.max(hi[i % s], v); }); return [lo, hi.map((h, k) => (h - lo[k]) / 65535 || 1e-9)]; };
    const P = range(b.p, 3), U = range(b.u, 2), look = [], ids = new Map(), li = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const L = [...b.c.slice(i * 3, i * 3 + 3), ...b.m.slice(i * 4, i * 4 + 4)], k = L.join(); if (!ids.has(k)) { ids.set(k, look.length); look.push(L); } li[i] = ids.get(k); } if (look.length > 256) throw new Error('car pack: too many materials');
    delta(b.p.map((v, i) => Math.round((v - P[0][i % 3]) / P[1][i % 3])), 3); delta(Array.from({ length: n }, (_, i) => oct(b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2])).flat(), 2); delta(b.u.map((v, i) => Math.round((v - U[0][i % 2]) / U[1][i % 2])), 2); bytes.push(li);
    let top = 0; put(b.i.map((v) => { const d = top - v; if (v === top) top++; if (d < 0) throw new Error('car pack: vertices are not in order of first use'); return zag(d); })); return { name, n, m: b.i.length, P, U, look };
  }) };
}
export async function unpackCar(url) {
  const F = await openPack(url), bags = {}, vec = (n, s) => { const o = new Int32Array(n * s); for (let k = 0; k < s; k++) { const d = planes(F, n); for (let i = 0, p = 0; i < n; i++) { p += d(i); o[i * s + k] = p; } } return o; };
  for (const { name, n, m, P, U, look } of F.head.bags) {
    const q = vec(n, 3), o = vec(n, 2), t = vec(n, 2), li = F.next(n), d = planes(F, m), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), mat = new Float32Array(n * 4), idx = n > 65535 ? new Uint32Array(m) : new Uint16Array(m);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = P[0][k] + (q[i * 3 + k] & 65535) * P[1][k]; for (let k = 0; k < 2; k++) uv[i * 2 + k] = U[0][k] + (t[i * 2 + k] & 65535) * U[1][k];
      let a = ((o[i * 2] << 16) >> 16) / ON, b = ((o[i * 2 + 1] << 16) >> 16) / ON; const z = 1 - Math.abs(a) - Math.abs(b); if (z < 0) [a, b] = [(1 - Math.abs(b)) * sgn(a), (1 - Math.abs(a)) * sgn(b)]; const l = Math.hypot(a, b, z); nor[i * 3] = a / l; nor[i * 3 + 1] = b / l; nor[i * 3 + 2] = z / l;
      const L = look[li[i]]; for (let k = 0; k < 3; k++) col[i * 3 + k] = L[k]; for (let k = 0; k < 4; k++) mat[i * 4 + k] = L[3 + k];
    }
    for (let i = 0, top = 0; i < m; i++) { const v = top - zig(d(i)); idx[i] = v; if (v === top) top++; } bags[name] = { pos, nor, uv, col, mat, idx };
  }
  return { hubs: F.head.hubs, bags };
}
