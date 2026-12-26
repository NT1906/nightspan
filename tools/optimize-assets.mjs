// Makes the files the game downloads (public/assets/opt) from the originals (assets-src/{tex,sky,car}, see fetch-assets.mjs).
//   node tools/optimize-assets.mjs [tex] [sky] [car] [--src dir]     everything by default; prints the size and the error of each file
// Textures: WebP through Python with Pillow (set PYTHON if it is not python3). Skies and the car: the formats in src/render/post/pack.js and src/vehicles/hero/carpack.js.
import { mkdirSync, readFileSync, writeFileSync, statSync, renameSync, rmSync, existsSync } from 'node:fs'; import path from 'node:path'; import { gzipSync } from 'node:zlib'; import { spawnSync } from 'node:child_process';
import * as THREE from 'three'; import { TEX, SKIES } from '../src/render/post/opt.js'; import { GS, CS, LO, HI, guess, zig, loadSky, unRGB9E5 } from '../src/render/post/pack.js'; import { packCar, unpackCar } from '../src/vehicles/hero/carpack.js';
const ROOT = path.resolve(import.meta.dirname, '..'), at = process.argv.indexOf('--src'), SRC = at > 0 ? path.resolve(process.argv[at + 1]) : [path.join(ROOT, 'assets-src'), path.join(ROOT, 'public/assets')].find((d) => existsSync(path.join(d, 'tex'))), OUT = path.join(ROOT, 'public/assets/opt');
const want = process.argv.slice(2).filter((a) => ['tex', 'sky', 'car'].includes(a)), doing = (k) => !want.length || want.includes(k), kb = (f) => Math.round(statSync(f).size / 1024), tmpUrl = (buf) => URL.createObjectURL(new Blob([buf]));
for (const d of ['tex', 'sky', 'car']) mkdirSync(path.join(OUT, d), { recursive: true });

// jobs: [source file, target, quality, kind]. grey and split: see src/render/post/opt.js. nor: a plain normal map; prints the angle between the old and new normals.
const PY = `
import sys, os, json, numpy as np
from PIL import Image
for src, out, q, kind in json.load(sys.stdin):
    im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(float); h = len(a)
    if kind == 'grey': # the brightness the road shader computes, in linear light
        l = np.where(a <= 10.31, a / 3294.6, ((a / 255 + .055) / 1.055) ** 2.4) @ [.3, .6, .1]; a = 255 * np.where(l <= .0031308, l * 12.92, 1.055 * l ** (1 / 2.4) - .055); im = Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8))
    if kind == 'split': im = Image.fromarray(np.concatenate([a[..., 0], a[..., 1]]).astype(np.uint8))
    im.save(out + '.tmp', 'WEBP', quality=q, method=6); os.replace(out + '.tmp', out); b = np.asarray(Image.open(out).convert('RGB')).astype(float)
    if kind == 'grey': b = b[..., 0]
    if kind == 'split': b = np.dstack([b[:h, :, 0], b[h:, :, 0]])
    if kind in ('nor', 'split'):
        def n(v): v = v[..., :2] / 127.5 - 1; return np.dstack([v, np.sqrt(np.clip(1 - (v ** 2).sum(-1), .02, 1))])
        d = np.degrees(np.arccos(np.clip((n(a) * n(b)).sum(-1), -1, 1))); note = 'mean error %.1f deg, relief kept %.0f%%' % (d.mean(), 100 * b[..., :2].std() / a[..., :2].std())
    else: note = 'PSNR %.1f dB' % (10 * np.log10(255 ** 2 / ((a - b) ** 2).mean()))
    print(out + '|' + note, flush=True)
`;
function images(jobs) {
  const r = spawnSync(process.env.PYTHON || 'python3', ['-c', PY], { input: JSON.stringify(jobs), encoding: 'utf8' }); if (r.status !== 0) throw new Error(`Python with Pillow and NumPy is needed (set PYTHON): ${r.stderr || r.error}`);
  for (const l of r.stdout.trim().split('\n')) { const [f, note] = l.split('|'), j = jobs.find((x) => x[1] === f); console.log(`${path.relative(OUT, f)}  ${kb(j[0])} -> ${kb(f)} KB  ${note}`); }
}
function pack(file, head, bytes) { const j = Buffer.from(JSON.stringify(head)), n = Buffer.alloc(4); n.writeUInt32LE(j.length); const z = gzipSync(Buffer.concat([n, j, ...bytes]), { level: 9, memLevel: 9 }); writeFileSync(`${file}.tmp`, z); renameSync(`${file}.tmp`, file); return z; /* renamed, so a running game never reads half a file */ }

if (doing('tex')) images(Object.entries(TEX).map(([n, [q, kind]]) => [path.join(SRC, 'tex', `${n}.jpg`), path.join(OUT, 'tex', `${n}.webp`), q, kind || (n.endsWith('_nor') ? 'nor' : '')]));

if (doing('sky')) for (const name of SKIES) {
  const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js'), src = path.join(SRC, 'sky', `${name}.hdr`), b = readFileSync(src), L = new HDRLoader(); L.type = THREE.FloatType; const { width: w, height: h, data: D } = L.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const rows = 2 * Math.ceil((h * (90 + 12)) / 360), lg = (v) => Math.log2(Math.max(v, 1e-4)), cap = 2 ** (HI - 1.5), bytes = []; // 12 degrees below the horizon is more than any preset's shift shows. The sun is capped: the presets clip far below that.
  for (let i = 0; i < D.length; i += 4) { const m = Math.max(D[i], D[i + 1], D[i + 2]); if (m > cap) for (let k = 0; k < 3; k++) D[i + k] *= cap / m; }
  const put = (a, W, H) => { const lo = new Uint8Array(W * H), hi = new Uint8Array(W * H); for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { const z = zig(a[i] - guess(a, i, W, x, y)); lo[i] = z; hi[i] = z >> 8; } bytes.push(lo, hi); };
  const g = new Int16Array(w * rows); for (let i = 0; i < g.length; i++) g[i] = Math.max(Math.round((lg(D[i * 4 + 1]) - LO) * GS), 0); put(g, w, rows);
  const cw = w / 2, ch = rows / 2; for (const k of [0, 2]) { const a = new Int16Array(cw * ch); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { let s = 0, t = 0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const o = ((y * 2 + dy) * w + x * 2 + dx) * 4; s += Math.max(D[o + k], 1e-4); t += Math.max(D[o + 1], 1e-4); } a[y * cw + x] = Math.round(Math.log2(s / t) * CS); } put(a, cw, ch); }
  const f = path.join(OUT, 'sky', `${name}.bin`), z = pack(f, { w, h, rows }, bytes), q = await loadSky(tmpUrl(z)); let e = 0, n = 0, bias = 0; 
  for (let i = 0; i < w * rows; i += 7) { const c = unRGB9E5(q.data[(rows - 1 - Math.floor(i / w)) * w + (i % w)]); for (let k = 0; k < 3; k++) { const d = lg(c[k]) - lg(D[i * 4 + k]); e += d * d; bias += d; n++; } } console.log(`sky/${name}.bin  ${kb(src)} -> ${kb(f)} KB  error ${(100 * (2 ** Math.sqrt(e / n) - 1)).toFixed(2)}% rms, bias ${(100 * (2 ** (bias / n) - 1)).toFixed(3)}%`);
}

if (doing('car')) {
  globalThis.self = globalThis; globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} }); // GLTFLoader wants a browser; only the geometry matters here
  const [{ GLTFLoader }, { bakeCar }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('../src/vehicles/hero/bake.js')]), src = path.join(SRC, 'car/CarConcept.glb'), b = readFileSync(src), gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''), J = gltf.parser.json, bin = 28 + b.readUInt32LE(12);
  const image = (t) => { const v = J.bufferViews[J.images[J.textures[t.index].source].bufferView], o = bin + (v.byteOffset || 0); return b.subarray(o, o + v.byteLength); }, mat = (n) => J.materials.find((m) => m.name === n), tmp = path.join(OUT, 'car/.tmp'); // the two maps the game uses
  const baked = await bakeCar(gltf), bytes = [], f = path.join(OUT, 'car/car.bin'), z = pack(f, packCar(baked, bytes), bytes), un = await unpackCar(tmpUrl(z)); let worst = 0, ang = 0, tris = 0;
  for (const [n, g] of Object.entries(baked.bags)) { const u = un.bags[n]; tris += g.i.length / 3; g.i.forEach((v, i) => { if (v !== u.idx[i]) throw new Error(`index ${n} ${i}`); }); g.p.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - u.pos[i])); }); g.u.forEach((v, i) => { if (Math.abs(v - u.uv[i]) > 1e-3) throw new Error('uv'); }); [[g.c, u.col], [g.m, u.mat]].forEach(([a, c]) => a.forEach((v, i) => { if (Math.abs(v - c[i]) > 1e-6) throw new Error('look'); })); for (let i = 0; i < g.n.length; i += 3) { const l = Math.hypot(g.n[i], g.n[i + 1], g.n[i + 2]); if (l > 0.5) ang = Math.max(ang, Math.acos(Math.min(1, (g.n[i] * u.nor[i] + g.n[i + 1] * u.nor[i + 1] + g.n[i + 2] * u.nor[i + 2]) / l))); } }
  console.log(`car/car.bin  ${kb(src)} -> ${kb(f)} KB  ${tris} triangles, worst position error ${(worst * 1000).toFixed(3)} mm, worst normal error ${((ang * 180) / Math.PI).toFixed(3)} deg`);
  const jobs = [['ao', mat('Mechanical').occlusionTexture, 85, ''], ['tread', mat('Tiretread').normalTexture, 90, 'nor']].map(([n, t, q, k]) => { writeFileSync(`${tmp}-${n}`, image(t)); return [`${tmp}-${n}`, path.join(OUT, 'car', `${n}.webp`), q, k]; }); images(jobs); jobs.forEach((j) => rmSync(j[0]));
}
