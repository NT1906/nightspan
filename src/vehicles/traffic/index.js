// buildCarSet(): the seven traffic vehicles as shared instanced-ready geometry and materials. Also usable for parked cars:
//   const set = buildCarSet(), f = instancedVehicle(set[0], { hi: false, max: 40 }); f.set(i, matrix, colour, metal, seed)
import * as THREE from 'three'; import { CAR_TYPES } from '../../../shared/traffic.js'; import { carGeometry } from './cars.js'; import { busGeometry, truckGeometry } from './heavy.js'; import { vehicleMaterial } from './material.js';
let cached;
export function buildCarSet() { return (cached ||= CAR_TYPES.map((T) => { const f = T.name === 'bus' ? busGeometry : T.name === 'truck' ? truckGeometry : (t, hi) => carGeometry(t.name, t, hi), near = f(T, true), far = f(T, false); return { type: T, near: near.geo, far: far.geo, tris: [near.tris, far.tris], lamps: near.lamps, material: vehicleMaterial(near.cabin), farMaterial: vehicleMaterial(near.cabin, true) }; })); }
const dyn = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; };
export function instancedVehicle(item, { hi = true, max = 64 } = {}) {
  const src = hi ? item.near : item.far, g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'aT', 'aW']) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); const iA = dyn(max, 4), iC = dyn(max, 4); g.setAttribute('iA', iA); g.setAttribute('iC', iC);
  const mesh = new THREE.InstancedMesh(g, hi ? item.material : item.farMaterial, max); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true;
  return { mesh, iA, iC, max, put(i, M, a, c) { mesh.instanceMatrix.array.set(M.elements, i * 16); iA.array.set(a, i * 4); iC.array.set(c, i * 4); }, flush(n) { for (const b of [mesh.instanceMatrix, iA, iC]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * b.itemSize); b.needsUpdate = true; } }, set(i, M, colour, metal = 0, seed = 0.5) { const k = new THREE.Color(colour); this.put(i, M, [0, 0, 0.35, seed], [k.r, k.g, k.b, metal]); mesh.count = Math.max(mesh.count, i + 1); this.flush(mesh.count); } };
}
