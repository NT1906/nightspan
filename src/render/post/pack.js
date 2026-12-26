// Compact formats for the optimised assets, written by tools/optimize-assets.mjs and read by the game. Plain arrays only, no three.js: the sky worker imports this file.
// A pack is a gzip stream of [u32 header length][JSON header][byte planes]. Planes hold prediction errors, which gzip squeezes far better than the values.
export async function openPack(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`);
  const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = new DataView(b.buffer).getUint32(0, true); let at = 4 + n;
  return { head: JSON.parse(new TextDecoder().decode(b.subarray(4, at))), next: (len) => b.subarray(at, (at += len)) };
}
export const zig = (v) => (v << 1) ^ (v >> 31), zag = (v) => (v >>> 1) ^ -(v & 1);
// n values split into low bytes, then high bytes
export const planes = (P, n) => { const lo = P.next(n), hi = P.next(n); return (i) => zag(lo[i] | (hi[i] << 8)); };

// ---- skies ----
// Everything is a logarithm: green in steps of 1/GS stops at full size, red and blue relative to green in steps of 1/CS stops at half size. Red = green x ratio is then an addition,
// and one table turns the sum into a half float. Rows below the horizon that no preset can show are left out and filled with the last one.
export const GS = 96, CS = 64, FINE = 768, LO = -14, HI = 8; // FINE: table steps per stop, a multiple of 4 GS and 4 CS so that interpolated ratios stay whole numbers
export const guess = (a, i, w, x, y) => (!y ? (x ? a[i - 1] : 0) : !x ? a[i - w] : x === w - 1 ? (a[i - 1] + a[i - w]) >> 1 : (3 * a[i - 1] + 3 * a[i - w] - a[i - w - 1] * 3 + a[i - w + 1]) >> 2);
export function unpack2d(P, w, h) { const d = planes(P, w * h), a = new Int16Array(w * h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) a[i] = guess(a, i, w, x, y) + d(i); return a; }
// -> RGB9E5 pixels of the stored rows, bottom row first as WebGL wants them, and the mean brightness of 128 bands of the whole picture (bottom first).
export async function loadSky(url) {
  const P = await openPack(url), { w, h, rows } = P.head, cw = w >> 1, ch = rows >> 1, g = unpack2d(P, w, rows), r = unpack2d(P, cw, ch), b = unpack2d(P, cw, ch), data = new Uint32Array(w * rows), means = new Float32Array(128);
  const top = (HI - LO) * FINE, kg = FINE / GS, kc = FINE / CS / 4, M = new Uint16Array(top + FINE + 1), V = new Float32Array(top + 1); for (let k = 0; k < M.length; k++) M[k] = Math.min(511, Math.round(512 * 2 ** (-k / FINE))); for (let i = 0; i <= top; i++) V[i] = 2 ** (LO + i / FINE);
  const lim = (v) => (v < 0 ? 0 : v > top ? top : v), sum = new Float64Array(rows);
  for (let y = 0, i = 0; y < rows; y++) { // ratios: bilinear between the centres of the 2x2 blocks (weights 3:1)
    const c0 = Math.min(ch - 1, y >> 1), c1 = Math.max(0, Math.min(ch - 1, y & 1 ? c0 + 1 : c0 - 1)), A = c0 * cw, B = c1 * cw; let o = (rows - 1 - y) * w;
    for (let x = 0; x < w; x++, i++, o++) { const x0 = x >> 1, x1 = (x & 1 ? x0 + 1 : x0 - 1 + cw) % cw, l = lim(g[i] * kg), R = lim(l + (((9 * r[A + x0] + 3 * r[A + x1] + 3 * r[B + x0] + r[B + x1]) * kc) >> 2)), L = lim(l + (((9 * b[A + x0] + 3 * b[A + x1] + 3 * b[B + x0] + b[B + x1]) * kc) >> 2));
      const e = Math.floor(Math.max(l, R, L) / FINE) + 1, f = e * FINE; data[o] = (M[f - R] | (M[f - l] << 9) | (M[f - L] << 18) | ((e + LO + 15) << 27)) >>> 0; if (!(x & 7)) sum[y] += Math.min(30, 0.2126 * V[R] + 0.7152 * V[l] + 0.0722 * V[L]); } }
  for (let i = 0; i < 128; i++) means[i] = sum[Math.min(rows - 1, Math.floor((1 - (i + 0.5) / 128) * h))] / Math.ceil(w / 8); return { width: w, height: h, rows, data, means };
}
export const unRGB9E5 = (v) => { const k = 2 ** ((v >>> 27) - 24); return [(v & 511) * k, ((v >>> 9) & 511) * k, ((v >>> 18) & 511) * k]; };
