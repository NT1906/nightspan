// Turns the CC-BY "Car Concept" GLB (213k tris, ~95 meshes) into a handful of merged, simplified geometries in car space
// (metres, forward = -z, wheels on y = 0). Trademarked parts (plate, emblem, floor mats, tyre lettering) are dropped here.
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { MeshoptSimplifier as MS } from 'three/addons/libs/meshopt_simplifier.module.js';
// The source is 2.22 m wide and 4.34 m long, which reads as squashed; these factors give 1.95 x 4.55 m over the bodywork.
const SX = 0.878, SY = 1, SZ = 1.048, WR = 0.36, DROP = 0.03, SHIFT = 0.15; // SHIFT centres the bodywork on the physics origin
// kind (aM.z): 0 plain, 1 headlight, 2 taillight, 3 indicator, 4 cabin, 5 instrument, 7 plate, 8 body paint (proxy only), 10 sidewall, 11 tread, 12 rim, 13 rim face, 14 disc, 15 caliper
const LOOK = { // source material -> [r, g, b, rough, metal, kind, simplify ratio]
  Mechanical: [0.03, 0.03, 0.032, 0.6, 0.3, 0, 0.6], Black: [0.008, 0.008, 0.009, 0.5, 0, 0, 0.4], 'Interior 1': [0.012, 0.012, 0.013, 0.6, 0, 4, 0.5], 'Interior 2': [0.012, 0.012, 0.013, 0.6, 0, 4, 0.5], 'Interior 3': [0.05, 0.026, 0.014, 0.55, 0, 4, 0.5],
  'Panel Sides': [0.006, 0.006, 0.007, 0.55, 0, 0, 0.6], Hardware: [0.25, 0.25, 0.26, 0.4, 1, 4, 0.3], Dashboard: [0.004, 0.004, 0.004, 0.4, 0, 5, 1], Mirror: [0.9, 0.9, 0.92, 0.03, 1, 0, 0.5],
  Signallight: [0.02, 0.008, 0.002, 0.25, 0, 3, 1], Brakelight: [0.02, 0.001, 0.001, 0.2, 0, 2, 1], Headlight: [0.02, 0.02, 0.022, 0.15, 0, 1, 1],
  Tireside: [0.085, 0.085, 0.086, 0.7, 0, 10, 1], Tiretread: [0.06, 0.06, 0.061, 0.8, 0, 11, 1], Rim1: [0.26, 0.265, 0.275, 0.3, 1, 12, 0.5], Rim2: [0.62, 0.63, 0.65, 0.25, 1, 13, 0.5], Disc: [0.42, 0.41, 0.4, 0.34, 1, 14, 1], Brake: [0.22, 0.008, 0.006, 0.35, 0, 15, 0.18],
};
const DROPPED = /^(Engine|Axles|InteriorFloormats|InteriorPedal|InteriorSteeringEmblem|License)/;
class Bag { // growable merged geometry
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = []; this.i = []; }
  add(pos, nor, uv, idx, look, ao = 0) {
    const map = new Map(), base = this.p.length / 3; let next = 0;
    for (const v of idx) { let k = map.get(v); if (k === undefined) { k = next++; map.set(v, k); this.p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); this.n.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); this.u.push(uv ? uv[v * 2] : 0, uv ? uv[v * 2 + 1] : 0); this.c.push(look[0], look[1], look[2]); this.m.push(look[3], look[4], look[5], ao); } this.i.push(base + k); }
  }
  geometry() { const g = new THREE.BufferGeometry(), a = (d, n) => new THREE.BufferAttribute(new Float32Array(d), n); g.setAttribute('position', a(this.p, 3)); g.setAttribute('normal', a(this.n, 3)); g.setAttribute('aUv', a(this.u, 2)); g.setAttribute('aCol', a(this.c, 3)); g.setAttribute('aM', a(this.m, 4)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
  get tris() { return this.i.length / 3; }
}
const reduce = (idx, pos, nor, ratio, err) => { if (ratio >= 1) return idx; const t = Math.max(12, Math.floor((idx.length * ratio) / 3) * 3); return MS.simplifyWithAttributes(idx, pos, 3, nor, 3, [0.4, 0.4, 0.4], null, Math.min(t, idx.length), err, [])[0]; };
// Position-welded, strongly simplified copy: used for shadows, mirror passes and distant cars.
function coarse(parts, bag, look, ratio, err) {
  const map = new Map(), P = [], N = [], I = [];
  for (const { pos, nor, idx } of parts) for (const v of idx) { const k = `${Math.round(pos[v * 3] * 500)},${Math.round(pos[v * 3 + 1] * 500)},${Math.round(pos[v * 3 + 2] * 500)}`; let j = map.get(k); if (j === undefined) { j = P.length / 3; map.set(k, j); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(0, 0, 0); } N[j * 3] += nor[v * 3]; N[j * 3 + 1] += nor[v * 3 + 1]; N[j * 3 + 2] += nor[v * 3 + 2]; I.push(j); }
  const T = []; for (let i = 0; i < I.length; i += 3) if (I[i] !== I[i + 1] && I[i + 1] !== I[i + 2] && I[i] !== I[i + 2]) T.push(I[i], I[i + 1], I[i + 2]);
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  const pos = new Float32Array(P), idx = new Uint32Array(T), out = MS.simplify(idx, pos, 3, Math.max(12, Math.floor((idx.length * ratio) / 3) * 3), err, [])[0]; bag.add(pos, new Float32Array(N), null, out, look);
}
const bagRange = (b, kind) => { const o = []; for (let i = 0; i < b.p.length / 3; i++) if (b.m[i * 4 + 2] === kind) o.push([b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2]]); return o.length ? o : null; };
function surfZ(b, x, y) { // rearmost surface hit by a ray along z through (x, y)
  const { p, i: I } = b; let best = -9; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, c = I[t + 1] * 3, d = I[t + 2] * 3, x0 = p[a] - x, y0 = p[a + 1] - y, x1 = p[c] - x, y1 = p[c + 1] - y, x2 = p[d] - x, y2 = p[d + 1] - y, u = x1 * y2 - x2 * y1, v = x2 * y0 - x0 * y2, w = x0 * y1 - x1 * y0; if ((u < 0 || v < 0 || w < 0) && (u > 0 || v > 0 || w > 0)) continue; const s = u + v + w; if (Math.abs(s) < 1e-12) continue; best = Math.max(best, (p[a + 2] * u + p[c + 2] * v + p[d + 2] * w) / s); }
  return best;
}
let baked; export const loadModel = () => (baked ||= bake());
async function bake() {
  const [g] = await Promise.all([new GLTFLoader().loadAsync('/assets/car/CarConcept.glb'), MS.ready]); const car = g.scene; car.rotation.y = Math.PI; car.updateMatrixWorld(true);
  const wheelOf = (o) => { for (let p = o; p; p = p.parent) if (/^Wheel(Front|Rear)[LR]$/.test(p.name)) return p; return null; }, hubs = {}; car.traverse((o) => { if (/^Wheel(Front|Rear)[LR]$/.test(o.name)) hubs[o.name] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); });
  const ys = Object.values(hubs), srcR = 0.38, k = WR / srcR, floor = ys[0].y - srcR, S = new THREE.Matrix4().makeScale(SX, SY, SZ).setPosition(0, -floor * SY - DROP, SHIFT), bags = { paint: new Bag(), uber: new Bag(), glass: new Bag(), wheel: new Bag(), caliper: new Bag(), proxy: new Bag(), paintM: new Bag(), uberM: new Bag(), glassM: new Bag(), wheelM: new Bag() }, far = {}, tx = {};
  const collect = (key, d) => (far[key] ||= []).push(d);
  car.traverse((o) => {
    if (!o.isMesh || DROPPED.test(o.name) || DROPPED.test(o.parent?.name || '')) return; const mn = o.material.name, name = mn.replace(/ (Carmine|Pearl|Graphite)$/, ''), w = wheelOf(o), ge = o.geometry, mat = o.material;
    if (mat.aoMap) tx.ao = mat.aoMap; if (name === 'Tiretread') tx.tread = mat.normalMap;
    if (w && w.name !== 'WheelFrontL') return; // one wheel is modelled; the other three are instances
    const M = new THREE.Matrix4(); if (w) M.copy(o.matrixWorld).premultiply(new THREE.Matrix4().makeTranslation(-hubs[w.name].x, -hubs[w.name].y, -hubs[w.name].z)).premultiply(new THREE.Matrix4().makeScale(0.92, k, k)); else M.copy(o.matrixWorld).premultiply(S);
    const nm = new THREE.Matrix3().getNormalMatrix(M), n = ge.attributes.position.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), v = new THREE.Vector3(); let uv = null; const A = ge.attributes, uvA = name === 'Tiretread' ? A.uv : A.uv1;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(A.position, i).applyMatrix4(M).toArray(pos, i * 3); v.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize().toArray(nor, i * 3); }
    if (uvA) { uv = new Float32Array(n * 2); const t = name === 'Tiretread' ? mat.normalMap : null; for (let i = 0; i < n; i++) { uv[i * 2] = uvA.getX(i) * (t ? t.repeat.x : 1) + (t ? t.offset.x : 0); uv[i * 2 + 1] = uvA.getY(i) * (t ? t.repeat.y : 1) + (t ? t.offset.y : 0); } }
    const src = Uint32Array.from(ge.index.array), d = { pos, nor, idx: src };
    if (name === 'Glass') { bags.glass.add(pos, nor, null, reduce(src, pos, nor, 0.7, 0.0004), [0, 0, 0, 0.03, 0, /Windshield/.test(o.name) ? 0 : 1]); bags.glassM.add(pos, nor, null, reduce(src, pos, nor, 0.25, 0.002), [0, 0, 0, 0.03, 0, /Windshield/.test(o.name) ? 0 : 1]); collect('glass', d); return; }
    if (name.startsWith('Paint')) { const two = name === 'Paint 2'; bags.paint.add(pos, nor, null, reduce(src, pos, nor, 0.85, 0.0003), [0, 0, 0, 0, 0, two ? 1 : 0]); bags.paintM.add(pos, nor, null, reduce(src, pos, nor, 0.5, 0.0005), [0, 0, 0, 0, 0, two ? 1 : 0]); collect(two ? 'trim' : 'paint', d); return; }
    let L = LOOK[name] || LOOK.Black; if (!LOOK[name] && /^Interior/.test(o.name)) L = Object.assign([...L], { 5: 4 }); const ao = uv && A.uv1 && L[5] < 10 && mat.aoMap ? 1 : 0;
    if (w) { bags[name === 'Brake' ? 'caliper' : 'wheel'].add(pos, nor, uv, reduce(src, pos, nor, L[6], 0.01), L); if (name !== 'Brake') bags.wheelM.add(pos, nor, uv, reduce(src, pos, nor, L[6] === 1 ? 1 : L[6] * 0.4, 0.02), L); collect(name === 'Tireside' || name === 'Tiretread' ? 'tyre' : name === 'Disc' ? 'disc' : 'rim', d); return; }
    bags.uber.add(pos, nor, uv, reduce(src, pos, nor, /Wipers$/.test(o.name) ? 0.08 : L[6], 0.003), L, ao); bags.uberM.add(pos, nor, uv, reduce(src, pos, nor, /Wipers$/.test(o.name) ? 0.03 : L[5] >= 1 && L[5] <= 3 ? 1 : L[6] * 0.3, 0.004), L, ao); if (L[5] >= 1 && L[5] <= 3) collect(`light${L[5]}`, d); else if (/^Body/.test(o.name)) collect('trim', d);
  });
  const both = (...a) => { bags.uber.add(...a); bags.uberM.add(...a); };
  { // neutral rear plate with a thin black surround (kind 7 samples the plate texture through aUv)
    const quad = (w, h, y, z, tilt, look) => { const p = [], n = [], u = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push((a * w) / 2, y + (b * h) / 2 * Math.cos(tilt), z - (b * h) / 2 * Math.sin(tilt)); n.push(0, Math.sin(tilt), Math.cos(tilt)); u.push(a * 0.5 + 0.5, b * 0.5 + 0.5); } both(p, n, u, [0, 1, 2, 0, 2, 3], look); };
    const pl = g.scene.getObjectByName('License_Plate') || g.scene.getObjectByName('License Plate'), c = pl ? new THREE.Box3().setFromObject(pl).applyMatrix4(S) : new THREE.Box3(new THREE.Vector3(-0.16, 0.24, 2), new THREE.Vector3(0.16, 0.34, 2.03)), y = (c.min.y + c.max.y) / 2; tx.plateBox = [c.min.toArray(), c.max.toArray()];
    quad(0.4, 0.115, y, c.max.z + 0.004, 0.06, [0.01, 0.01, 0.01, 0.5, 0, 0]); quad(0.37, 0.088, y, c.max.z + 0.009, 0.06, [0.6, 0.6, 0.58, 0.35, 0, 7]);
  }
  // Rear details the source lacks: a hairline light bar joining the tail lamps, exhaust tips and diffuser fins, all snapped to the bodywork.
  const tail = bagRange(bags.uber, 2), dbg = {}; if (tail) {
    const inner = (s) => { let e = 9, n = 0, y = 0, z = 0; for (const [x, , ] of tail) if (x * s > 0) e = Math.min(e, x * s); for (const [x, py, pz] of tail) if (x * s > 0 && x * s < e + 0.02) { n++; y += py; z = Math.max(z, pz); } return [e, y / n, z]; }, [e, y0] = inner(1), P = [], N = [], U = [], I = [], n = 28; dbg.inner = inner(1); dbg.hits = [];
    for (let i = 0; i <= n; i++) { const x = -e + (2 * e * i) / n; let z = -9; for (const b of [bags.uber, bags.paint]) z = Math.max(z, surfZ(b, x, y0)); if (i % 7 === 0) dbg.hits.push(+z.toFixed(3)); for (const o of [-0.0045, 0.0045]) { P.push(x, y0 + o, z + 0.004); N.push(0, 0.2, 0.98); U.push(0, 0); } if (i < n) { const k = i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    both(P, N, U, I, [0.02, 0.001, 0.001, 0.3, 0, 6]);
    const solid = (g, look) => both(g.attributes.position.array, g.attributes.normal.array, null, g.index.array, look);
    for (const s of [-1, 1]) { const x = s * 0.46, y = 0.215, z = Math.max(surfZ(bags.paint, x, y), surfZ(bags.uber, x, y), 1.8), rim = new THREE.LatheGeometry([[0.036, -0.10], [0.038, 0.018], [0.041, 0.024], [0.045, 0.022], [0.046, 0.012], [0.046, -0.06]].map(([a, b]) => new THREE.Vector2(a, b)), 28).rotateX(Math.PI / 2).scale(1.35, 1, 1).translate(x, y, z); dbg.ex = z; solid(rim, [0.32, 0.32, 0.34, 0.2, 1, 0]); solid(new THREE.CircleGeometry(0.037, 20).scale(1.35, 1, 1).translate(x, y, z - 0.03), [0.002, 0.002, 0.002, 0.9, 0, 0]); }
    for (const x of [-0.27, -0.09, 0.09, 0.27]) { const z = Math.max(surfZ(bags.paint, x, 0.17), 1.8); solid(new THREE.BoxGeometry(0.012, 0.085, 0.24).translate(x, 0.125, z - 0.11), [0.02, 0.02, 0.022, 0.35, 0.1, 0]); }
  }
  const hubPos = Object.fromEntries(Object.entries(hubs).map(([n, p]) => [n, new THREE.Vector3(p.x * SX, WR, p.z * SZ + SHIFT)]));
  const X = bags.proxy; coarse(far.paint, X, [1, 1, 1, 0.24, 0.85, 8], 0.07, 0.02); coarse(far.trim, X, [0.02, 0.02, 0.022, 0.35, 0.2, 0], 0.05, 0.03); coarse(far.glass, X, [0.004, 0.004, 0.005, 0.05, 0, 0], 0.12, 0.02);
  for (const i of [1, 2, 3]) coarse(far[`light${i}`], X, LOOK[['Headlight', 'Brakelight', 'Signallight'][i - 1]], 0.4, 0.05);
  for (const [n, p] of Object.entries(hubPos)) { const s = n.endsWith('R') ? -1 : 1, mv = (l) => l.map((d) => { const q = Float32Array.from(d.pos), m = Float32Array.from(d.nor); for (let i = 0; i < q.length; i += 3) { q[i] = q[i] * s + p.x; q[i + 1] += p.y; q[i + 2] = q[i + 2] * s + p.z; m[i] *= s; m[i + 2] *= s; } return { pos: q, nor: m, idx: d.idx }; }); coarse(mv(far.tyre), X, LOOK.Tireside, 0.35, 0.04); coarse(mv(far.rim), X, [0.05, 0.05, 0.055, 0.35, 1, 0], 0.03, 0.08); }
  const geo = Object.fromEntries(Object.entries(bags).map(([n, b]) => [n, b.geometry()])); const bb = geo.paint.boundingBox;
  const info = { dbg, plate: tx.plateBox, tris: Object.fromEntries(Object.entries(bags).map(([n, b]) => [n, b.tris])), size: bb.getSize(new THREE.Vector3()).toArray().map((x) => +x.toFixed(3)), min: bb.min.toArray().map((x) => +x.toFixed(3)), hubs: Object.fromEntries(Object.entries(hubPos).map(([n, p]) => [n, p.toArray().map((x) => +x.toFixed(3))])) };
  for (const t of [tx.ao, tx.tread]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  tx.plate = plateTexture(); return { geo, hubs: hubPos, tx, info };
}
function plateTexture() { // fictional registration, no country, badge or maker
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#d9d9d2'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#1a1c20'; x.lineWidth = 5; x.strokeRect(7, 7, 498, 114); x.fillStyle = '#15171b'; x.font = '700 92px "Arial Narrow", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('7BH 0268', 256, 68, 440);
  x.fillStyle = '#8a8a84'; for (const px of [30, 482]) { x.beginPath(); x.arc(px, 64, 6, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
