// Loads the optimised copies of the textures and skies (tools/optimize-assets.mjs). useOptimised() redirects every /assets/tex/x.jpg that has a copy, so the rest of the code
// keeps the names of the originals. Skies are unpacked in a worker, or on the main thread when workers are unavailable.
import * as THREE from 'three'; import { loadSky } from './pack.js'; import { TEX, SKIES } from './opt.js';
const nameOf = (url) => /(\w+)\.\w+$/.exec(url)?.[1], skyUrl = (n) => new URL(`/assets/opt/sky/${n}.bin`, location.href).href; let paced = false;
export const optTex = (url) => url.replace(/\/assets\/tex\/(\w+)\.jpg$/, (all, n) => (n in TEX ? `/assets/opt/tex/${n}.webp` : all));
// Split normal maps: the upper half holds x, the lower half y. Tinting them red and green and adding them up needs no pixel access.
function join(img) {
  const w = img.width, h = img.height / 2, layer = (tint, sy) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(img, 0, sy, w, h, 0, 0, w, h); g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, w, h); return [c, g]; };
  const [c, g] = layer('#f00', 0); g.globalCompositeOperation = 'lighter'; g.drawImage(layer('#0f0', h)[0], 0, 0); return c;
}
export function useOptimised() {
  THREE.DefaultLoadingManager.setURLModifier(optTex); const load = THREE.TextureLoader.prototype.load;
  THREE.TextureLoader.prototype.load = function (url, ok, ...a) { return load.call(this, url, TEX[nameOf(url)]?.[1] === 'split' ? (t) => { t.image = join(t.image); t.needsUpdate = true; ok?.(t); } : ok, ...a); };
}
const wait = new Map(); let worker, id = 0;
function unpack(url) {
  if (worker === undefined) { const fail = () => { worker = null; for (const q of wait.values()) q.no(new Error('sky worker failed')); wait.clear(); }; try { worker = new Worker(new URL('./hdr.worker.js', import.meta.url), { type: 'module' }); worker.onerror = fail; worker.onmessage = ({ data: m }) => { const q = wait.get(m.id); wait.delete(m.id); m.error ? q?.no(new Error(m.error)) : q?.ok(m); }; } catch { worker = null; } }
  return new Promise((ok, no) => { if (!worker) return no(new Error('no worker')); wait.set(++id, { ok, no }); worker.postMessage({ id, url }); }).catch(() => loadSky(url));
}
// -> { sky: equirect texture (linear, v = 0 at the bottom), row: 1 x 128 texture of mean brightness by height, width }. The caller disposes both textures.
// Only the first sky may arrive in one piece (behind the loading screen). Later ones go up in strips, one per frame: 16 MB at once froze the game for 0.3-0.5 s.
export async function loadSkyTexture(renderer, name) {
  const m = await unpack(skyUrl(name)), gl = renderer.getContext(), st = renderer.state, sky = new THREE.DataTexture(null, m.width, m.height, THREE.RGBFormat, THREE.UnsignedInt5999Type), row = new THREE.DataTexture(new Float32Array(512), 1, 128, THREE.RGBAFormat, THREE.FloatType);
  m.means.forEach((v, i) => { row.image.data[i * 4] = v; }); row.needsUpdate = true; sky.minFilter = sky.magFilter = THREE.LinearFilter; sky.wrapS = THREE.RepeatWrapping; sky.source.dataReady = false; sky.needsUpdate = true; renderer.initTexture(sky); // allocates only
  const step = paced ? 48 : m.rows; paced = true;
  for (let y = 0; y < m.rows; y += step) {
    if (y) await new Promise((r) => setTimeout(r, 14)); const n = Math.min(step, m.rows - y); st.bindTexture(gl.TEXTURE_2D, renderer.properties.get(sky).__webglTexture);
    for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4]]) st.pixelStorei(k, v);
    st.texSubImage2D(gl.TEXTURE_2D, 0, 0, m.height - m.rows + y, m.width, n, gl.RGB, gl.UNSIGNED_INT_5_9_9_9_REV, m.data.subarray(y * m.width, (y + n) * m.width));
  }
  return { sky, row, width: m.width };
}
// The other times of day are downloaded once the game runs, one by one, into the browser's cache; each is unpacked when it is first chosen.
export async function prefetchSkies() { for (const n of SKIES) await fetch(skyUrl(n), { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => {}); }
