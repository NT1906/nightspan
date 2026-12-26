// Loads the player's car: the merged, simplified and quantised geometry that tools/optimize-assets.mjs bakes from the CC-BY "Car Concept" GLB (see bake.js),
// in car space (metres, forward = -z, wheels on y = 0), plus its occlusion and tyre tread maps.
import * as THREE from 'three'; import { unpackCar } from './carpack.js';
let model; export const loadModel = () => (model ||= load());
async function load() {
  const T = new THREE.TextureLoader(), map = async (n) => { const t = await T.loadAsync(`/assets/opt/car/${n}.webp`); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const [{ hubs, bags }, ao, tread] = await Promise.all([unpackCar('/assets/opt/car/car.bin'), map('ao'), map('tread')]);
  const geo = Object.fromEntries(Object.entries(bags).map(([n, b]) => { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', b.pos, 3], ['normal', b.nor, 3], ['aUv', b.uv, 2], ['aCol', b.col, 3], ['aM', b.mat, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, s)); g.setIndex(new THREE.BufferAttribute(b.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return [n, g]; }));
  const bb = geo.paint.boundingBox, r3 = (v) => v.toArray().map((x) => +x.toFixed(3)), info = { tris: Object.fromEntries(Object.entries(bags).map(([n, b]) => [n, b.idx.length / 3])), size: r3(bb.getSize(new THREE.Vector3())), min: r3(bb.min), hubs };
  return { geo, hubs: Object.fromEntries(Object.entries(hubs).map(([n, p]) => [n, new THREE.Vector3(...p)])), tx: { ao, tread, plate: plateTexture() }, info };
}
function plateTexture() { // fictional registration, no country, badge or maker
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#d9d9d2'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#1a1c20'; x.lineWidth = 5; x.strokeRect(7, 7, 498, 114); x.fillStyle = '#15171b'; x.font = '700 92px "Arial Narrow", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('7BH 0268', 256, 68, 440);
  x.fillStyle = '#8a8a84'; for (const px of [30, 482]) { x.beginPath(); x.arc(px, 64, 6, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
