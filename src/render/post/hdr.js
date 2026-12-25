// Makes every HDRLoader.loadAsync() decode in a worker. Falls back to the normal loader when workers are unavailable.
import * as THREE from 'three'; import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
export function hdrInWorker() {
  const plain = HDRLoader.prototype.loadAsync, wait = new Map(); let w, id = 0;
  const fail = () => { w = null; for (const q of wait.values()) q.no(new Error('hdr worker failed')); wait.clear(); };
  try { w = new Worker(new URL('./hdr.worker.js', import.meta.url), { type: 'module' }); w.onerror = fail; w.onmessage = ({ data: m }) => { const q = wait.get(m.id); wait.delete(m.id); m.error ? q?.no(new Error(m.error)) : q?.ok(m); }; } catch { return; }
  HDRLoader.prototype.loadAsync = function (url, ...a) {
    if (!w) return plain.call(this, url, ...a);
    return new Promise((ok, no) => { wait.set(++id, { ok, no }); w.postMessage({ id, url: new URL(url, location.href).href }); }).then((m) => { const t = new THREE.DataTexture(m.data, m.width, m.height, THREE.RGBAFormat, THREE.HalfFloatType); t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = true; t.needsUpdate = true; return t; }).catch(() => plain.call(this, url, ...a));
  };
}
