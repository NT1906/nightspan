// Terrain outside the street grids: flat city ground, quay walls along the shore, hills behind. Shares shoreline samples with world/water.js so nothing overlaps.
import * as THREE from 'three'; import { patch } from '../../render/materials.js'; import { XS, shoreN, shoreS, terrainY, LAND_Y } from './shores.js';
export function buildLand() {
  const pos = [], idx = [], side = [];
  // one patch of terrain: columns xs, rows given by z(x, t)
  const sheet = (xs, rows, zf) => { const b = pos.length / 3; for (const x of xs) for (let j = 0; j <= rows; j++) { const z = zf(x, j / rows); pos.push(x, terrainY(x, z), z); side.push(0); } for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < rows; j++) { const a = b + i * (rows + 1) + j, c = a + rows + 1, up = zf(xs[i], 1) < zf(xs[i], 0); up ? idx.push(a, c, a + 1, a + 1, c, c + 1) : idx.push(a, a + 1, c, c, a + 1, c + 1); } };
  const Nz = -7000, Sz = 6800, west = (e) => XS.filter((x) => x <= -e), east = (e) => XS.filter((x) => x >= e), mid = (e) => XS.filter((x) => Math.abs(x) <= e);
  const nB = (x) => Math.min(-2000, shoreN(x) - 80), sB = (x) => Math.max(1420, shoreS(x) + 80), mix = (a, b, t) => a + (b - a) * t;
  for (const xs of [west(900), east(900)]) { sheet(xs, 9, (x, t) => mix(shoreN(x), nB(x), t ** 1.4)); sheet(xs, 26, (x, t) => mix(nB(x), Math.min(Nz, nB(x) - 400), t)); } sheet(mid(900), 26, (x, t) => mix(-2000, Nz, t));
  for (const xs of [west(420), east(420)]) { sheet(xs, 7, (x, t) => mix(shoreS(x), sB(x), t ** 1.4)); sheet(xs, 28, (x, t) => mix(sB(x), Math.max(Sz, sB(x) + 400), t)); } sheet(mid(420), 28, (x, t) => mix(1420, Sz, t));
  // quay walls (own vertices, facing the bay)
  const wall = (f, s) => { const xs = XS.filter((x) => x < 5790), b = pos.length / 3; for (const x of xs) { const z = f(x); pos.push(x, LAND_Y + 0.12, z, x, -2, z); side.push(1, 1); } for (let i = 0; i < xs.length - 1; i++) { const a = b + i * 2, q = a + 2; s > 0 ? idx.push(a, a + 1, q, q, a + 1, q + 1) : idx.push(a, q, a + 1, q, q + 1, a + 1); } };
  wall(shoreN, 1); wall(shoreS, -1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  const m = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), { lamps: false, heads: false, key: 'land', vertDefs: 'attribute float aW; varying float vW;', vert: 'vW = aW;',
    defs: /* glsl */ `varying float vW; float lH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float lN(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(lH(i), lH(i + vec2(1, 0)), f.x), mix(lH(i + vec2(0, 1)), lH(i + vec2(1, 1)), f.x), f.y); }`,
    color: /* glsl */ `{ float hill = smoothstep(5.0, 40.0, vFrW.y), n = lN(vFrW.xz / 210.0) * 0.6 + lN(vFrW.xz / 47.0) * 0.4, fine = mix(lN(vFrW.xz / 11.0), 0.5, smoothstep(6.0, 14.0, fwidth(vFrW.x) + fwidth(vFrW.z)));
      vec3 scrub = mix(vec3(0.030, 0.040, 0.018), vec3(0.105, 0.092, 0.050), smoothstep(0.35, 0.75, n)) * (0.55 + 0.9 * fine), urban = mix(vec3(0.045, 0.047, 0.05), vec3(0.09, 0.088, 0.08), n);
      diffuseColor.rgb = mix(urban, scrub, hill); if (vW > 0.5) { float bx = abs(fract(vFrW.x / 6.0) - 0.5), pn = smoothstep(0.49, 0.475, bx) * 0.25 + 0.75; diffuseColor.rgb = mix(vec3(0.028, 0.032, 0.024), vec3(0.16, 0.155, 0.145) * pn, smoothstep(0.7, 1.7, vFrW.y + 0.5 * n)) * (0.7 + 0.6 * lN(vFrW.xy * vec2(0.9, 0.25) + vFrW.z)); } }`,
    emissive: /* glsl */ `{ float hill = smoothstep(5.0, 30.0, vFrW.y); if (vW > 0.5) { float d = abs(fract(vFrW.x / 24.0) - 0.5) * 24.0, dy = 4.3 - vFrW.y; totalEmissiveRadiance += uLamp * vec3(1.0, 0.68, 0.36) * diffuseColor.rgb * 2.6 / (1.0 + d * d * 0.035 + dy * dy * 0.3); }
      else totalEmissiveRadiance += uLamp * (1.0 - hill) * vec3(1.0, 0.6, 0.3) * 0.035 * smoothstep(0.35, 0.8, lN(vFrW.xz / 90.0)); }` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'land'; mesh.receiveShadow = false; return mesh;
}
