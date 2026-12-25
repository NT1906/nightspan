// Decodes a Radiance .hdr off the main thread (a 2k sky takes about 100 ms, which would otherwise freeze the game when the time of day changes).
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
const L = new HDRLoader();
onmessage = async ({ data: { id, url } }) => { try { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); const { width, height, data } = L.parse(await r.arrayBuffer()); postMessage({ id, width, height, data }, [data.buffer]); } catch (e) { postMessage({ id, error: String(e.message || e) }); } };
