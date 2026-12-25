// Objective image checks for rendered shots. No dependencies: PNG is decoded with node:zlib.
//   node tools/qa.mjs <dir> [--ref <dir>] [--json]     --ref adds a comparison (e.g. docs/shots/before). Exit code 1 when anything is flagged FAIL.
import { inflateSync } from 'node:zlib'; import { readFileSync, readdirSync, existsSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

export function decodePNG(buf) { // 8-bit, non-interlaced, grey / RGB / palette / grey+alpha / RGBA -> {w, h, rgb}
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG'); let o = 8, w, h, type, pal; const idat = [];
  while (o < buf.length) { const n = buf.readUInt32BE(o), k = buf.toString('latin1', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + n); o += 12 + n; if (k === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8 || d[12]) throw new Error('only 8-bit non-interlaced PNG'); } else if (k === 'PLTE') pal = d; else if (k === 'IDAT') idat.push(d); else if (k === 'IEND') break; }
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], raw = inflateSync(Buffer.concat(idat)), st = w * ch, out = new Uint8Array(st * h); if (raw.length < (st + 1) * h) throw new Error('truncated PNG');
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)], s = y * (st + 1) + 1, d = y * st; for (let i = 0; i < st; i++) { const a = i >= ch ? out[d + i - ch] : 0, b = y ? out[d + i - st] : 0, c = i >= ch && y ? out[d + i - st - ch] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1; else if (f === 4) { const e = a + b - c, A = Math.abs(e - a), B = Math.abs(e - b), C = Math.abs(e - c); p = A <= B && A <= C ? a : B <= C ? b : c; } out[d + i] = raw[s + i] + p; } }
  const rgb = new Uint8Array(w * h * 3); for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = type === 3 ? pal[out[i] * 3 + c] : ch >= 3 ? out[i * ch + c] : out[i * ch]; return { w, h, rgb };
}
export function measure({ w, h, rgb }) {
  const hist = new Uint32Array(256), n = w * h, L = new Uint8Array(n); let white = 0, black = 0, sat = 0, chan = 0; const mean = [0, 0, 0];
  for (let i = 0; i < n; i++) { const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2], l = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b), hi = Math.max(r, g, b), lo = Math.min(r, g, b); L[i] = l; hist[l]++; if (lo >= 246) white++; if (hi <= 5) black++; if (hi >= 254 && lo < 200) chan++; if (hi) sat += (hi - lo) / hi; mean[0] += r; mean[1] += g; mean[2] += b; }
  const pct = (q) => { let a = 0; for (let i = 0; i < 256; i++) { a += hist[i]; if (a >= q * n) return i; } return 255; };
  // Dead blocks: 16 px tiles that are perfectly black, or perfectly flat but clearly darker than all four neighbours (typical of NaN spread by bloom / mip chains).
  const B = 16, bx = (w / B) | 0, by = (h / B) | 0, avg = new Float32Array(bx * by), flat = new Uint8Array(bx * by), hf = []; let dead = 0, isolated = 0, flatN = 0;
  for (let y = 0; y < by; y++) for (let x = 0; x < bx; x++) { let s = 0, mn = 255, mx = 0; for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const v = L[(y * B + j) * w + x * B + i]; s += v; if (v < mn) mn = v; if (v > mx) mx = v; } avg[y * bx + x] = s / 256; flat[y * bx + x] = mx - mn <= 1 ? 1 : 0; if (mx - mn <= 1) flatN++; if (mx === 0) dead++; }
  for (let y = 1; y < by - 1; y++) for (let x = 1; x < bx - 1; x++) { const k = y * bx + x; if (flat[k] && avg[k] < 4 && Math.min(avg[k - 1], avg[k + 1], avg[k - bx], avg[k + bx]) > 20) isolated++; }
  // Sparkle: isolated pixels far brighter than all 4 neighbours = specular / window / thin-geometry aliasing (also catches rain, so it is only a warning).
  let spark = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x, m = Math.max(L[k - 1], L[k + 1], L[k - w], L[k + w]); if (L[k] > m + 48) spark++; }
  return { p1: pct(0.01), p5: pct(0.05), p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), white: (100 * white) / n, black: (100 * black) / n, chan: (100 * chan) / n, sat: sat / n, dead, isolated, flat: (100 * flatN) / (bx * by), spark: (1e4 * spark) / n, rgb: mean.map((v) => Math.round(v / n)) };
}
// [min,max] per metric. white/black in %, spark per 10 000 px. Night may be dark but not empty; day may be bright but not washed out.
const BASE = { white: [0, 1.5], dead: [0, 0], isolated: [0, 0], spark: [0, 25], chan: [0, 2] };
const TYPES = {
  dusk: { ...BASE, p5: [2, 45], p50: [18, 95], p95: [70, 215], black: [0, 6], sat: [0.18, 0.65] },
  night: { ...BASE, p5: [0, 30], p50: [8, 75], p95: [60, 220], black: [0, 20], sat: [0.15, 0.7] },
  day: { ...BASE, p5: [8, 75], p50: [60, 165], p95: [150, 245], black: [0, 2], sat: [0.08, 0.5] },
  overcast: { ...BASE, p5: [8, 80], p50: [55, 160], p95: [130, 235], black: [0, 2], sat: [0.03, 0.35] },
  sunset: { ...BASE, white: [0, 4], p5: [4, 65], p50: [35, 150], p95: [120, 250], black: [0, 4], sat: [0.12, 0.6] },
};
export const typeOf = (n) => (/night/.test(n) ? 'night' : /day/.test(n) ? 'day' : /overcast/.test(n) ? 'overcast' : /sunset/.test(n) ? 'sunset' : 'dusk');
export function check(name, m) {
  const out = []; for (const [k, [a, b]] of Object.entries(TYPES[typeOf(name)])) if (m[k] < a || m[k] > b) { const span = b - a || 1, off = m[k] < a ? a - m[k] : m[k] - b, hard = k === 'isolated' || k === 'dead' || (k !== 'spark' && k !== 'chan' && off > span * 0.25); out.push({ level: hard ? 'FAIL' : 'warn', k, v: +m[k].toFixed(2), a, b }); }
  if (m.p95 - m.p5 < 60) out.push({ level: 'FAIL', k: 'contrast(p95-p5)', v: m.p95 - m.p5, a: 60, b: 255 }); return out;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), dir = a.find((x, i) => !x.startsWith('--') && a[i - 1] !== '--ref'), ref = a.includes('--ref') ? a[a.indexOf('--ref') + 1] : null; if (!dir) { console.error('usage: node tools/qa.mjs <dir> [--ref dir] [--json]'); process.exit(2); }
  const f1 = (v) => String(+v.toFixed(v < 10 ? 2 : 0)), res = {}; let bad = 0; const cols = ['p1', 'p5', 'p50', 'p95', 'p99', 'white', 'black', 'chan', 'sat', 'spark', 'flat', 'dead', 'isolated'];
  if (!a.includes('--json')) console.log(['shot'.padEnd(20), 'type'.padEnd(9), ...cols.map((c) => c.padStart(9)), '  mean rgb'].join(''));
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.png')).sort()) {
    const n = f.slice(0, -4); try { const m = measure(decodePNG(readFileSync(path.join(dir, f)))), c = check(n, m); res[n] = { ...m, issues: c }; if (a.includes('--json')) continue;
      console.log([n.padEnd(20), typeOf(n).padEnd(9), ...cols.map((k) => f1(m[k]).padStart(9)), `  ${m.rgb}`].join('')); for (const i of c) { if (i.level === 'FAIL') bad++; console.log(`    ${i.level} ${i.k}=${i.v} (expected ${i.a}..${i.b})`); }
      if (ref && existsSync(path.join(ref, f))) { const r = measure(decodePNG(readFileSync(path.join(ref, f)))); console.log(`    was: ${cols.slice(0, 10).map((k) => `${k} ${f1(r[k])}`).join('  ')}`); }
    } catch (e) { bad++; console.log(`${n}: FAIL ${e.message}`); }
  }
  if (a.includes('--json')) console.log(JSON.stringify(res, null, 1)); else console.log(bad ? `\n${bad} FAIL(s)` : '\nno hard failures'); process.exit(bad ? 1 : 0);
}
