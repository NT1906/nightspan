// Computes all sounds off the main thread (about a second of work) and hands the sample arrays over without copying.
import { SOUNDS, make } from './synth.js';
onmessage = () => { for (const name of Object.keys(SOUNDS)) { try { const s = make(name); postMessage({ name, ...s }, s.ch.map((c) => c.buffer)); } catch (e) { postMessage({ name, error: String(e) }); } } postMessage({ done: true }); };
