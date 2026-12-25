// Low retro-reflective road studs on the bridge: white between lane dashes, amber along the painted median. 18 mm high, so they never read as an obstacle.
import * as THREE from 'three'; import { patch } from '../../render/materials.js'; import { deckY, deckSlope } from '../../../shared/layout.js'; import { RETRO } from './glsl.js';
export function createStuds() {
  const a = 0.055, t = 0.03, h = 0.018, p = [], q = (A, B, C, D) => p.push(...A, ...C, ...B, ...B, ...C, ...D), T = [[-t, h, -t], [t, h, -t], [-t, h, t], [t, h, t]], L = [[-a, 0, -a], [a, 0, -a], [-a, 0, a], [a, 0, a]];
  q(T[0], T[1], T[2], T[3]); q(L[1], L[0], T[1], T[0]); q(L[2], L[3], T[2], T[3]); q(L[0], L[2], T[0], T[2]); q(L[3], L[1], T[3], T[1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  const list = []; for (let z = -888; z < 890; z += 12) for (const s of [-1, 1]) { for (const x of [4.8, 8.2]) list.push([s * x, z + 7.6, 0]); for (const d of [0, 6]) list.push([s * 1.17, z + d, 1]); }
  const m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ roughness: 0.35 }), { defs: `float sq(float x) { return x * x; }\n${RETRO}`, emissive: 'totalEmissiveRadiance += rdRetro(vFrW) * diffuseColor.rgb * (abs(normalize(cross(dFdx(vFrW), dFdy(vFrW))).z) > .3 ? 26.0 : 1.0);' }), list.length), M = new THREE.Object3D(), C = new THREE.Color();
  list.forEach(([x, z, y], i) => { M.position.set(x, deckY(z) - 0.001, z); M.rotation.x = -Math.atan(deckSlope(z)); M.updateMatrix(); m.setMatrixAt(i, M.matrix); m.setColorAt(i, y ? C.setRGB(0.7, 0.36, 0.03) : C.setRGB(0.7, 0.7, 0.68)); }); m.computeBoundingSphere(); m.name = 'road-studs'; return m;
}
