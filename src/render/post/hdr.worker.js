// Unpacks a sky off the main thread (a 2k sky would otherwise freeze the game when the time of day changes).
import { loadSky } from './pack.js';
onmessage = async ({ data: { id, url } }) => { try { const s = await loadSky(url); postMessage({ id, ...s }, [s.data.buffer, s.means.buffer]); } catch (e) { postMessage({ id, error: String(e.message || e) }); } };
