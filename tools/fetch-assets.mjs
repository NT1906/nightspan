// Downloads the openly licensed assets (Poly Haven = CC0, CarConcept = CC-BY 4.0; see CREDITS.md) into assets-src/.
// The game does not use them directly: run tools/optimize-assets.mjs afterwards.
//   node tools/fetch-assets.mjs                      fetch everything missing
//   node tools/fetch-assets.mjs tex <polyhaven_id> [1k|2k]   add one texture set (diff, nor_gl, arm)
//   node tools/fetch-assets.mjs sky <polyhaven_id> [1k|2k|4k]
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '../assets-src');
const TEX = { asphalt_02: '2k', asphalt_track: '2k', concrete_pavement: '1k', concrete_floor_02: '1k', brushed_concrete: '1k', brick_wall_006: '1k', brick_wall_10: '1k', metal_plate: '1k', rock_path: '1k', leafy_grass: '1k', bark_platanus: '1k' };
const SKY = { qwantani_dusk_2_puresky: '2k', qwantani_night_puresky: '1k', kloofendal_48d_partly_cloudy_puresky: '2k', belfast_sunset_puresky: '2k', kloofendal_overcast_puresky: '1k' };
const UA = { headers: { 'User-Agent': 'asset-fetch/1.0' } };
async function get(url, out) {
  try { await access(out); return; } catch {}
  const r = await fetch(url, UA);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, Buffer.from(await r.arrayBuffer()));
  console.log('saved', path.relative(ROOT, out));
}
async function urls(id) { const r = await fetch(`https://api.polyhaven.com/files/${id}`, UA); if (!r.ok) throw new Error(`${r.status} for ${id}`); return r.json(); }
async function tex(id, res) {
  const f = await urls(id);
  for (const [key, names] of Object.entries({ diff: ['Diffuse', 'diff_png'], nor: ['nor_gl'], arm: ['arm'] })) {
    const m = names.map((n) => f[n]).find(Boolean);
    if (!m) { console.warn('missing', key, 'for', id); continue; }
    await get(m[res].jpg.url, path.join(ROOT, 'tex', `${id}_${key}.jpg`));
  }
}
async function sky(id, res) { const f = await urls(id); await get(f.hdri[res].hdr.url, path.join(ROOT, 'sky', `${id}.hdr`)); }
const [kind, id, res] = process.argv.slice(2);
if (kind === 'tex') await tex(id, res || '1k');
else if (kind === 'sky') await sky(id, res || '2k');
else {
  await get('https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb', path.join(ROOT, 'car/CarConcept.glb'));
  for (const [i, r] of Object.entries(TEX)) await tex(i, r).catch((e) => console.error(i, e.message));
  for (const [i, r] of Object.entries(SKY)) await sky(i, r).catch((e) => console.error(i, e.message));
}
