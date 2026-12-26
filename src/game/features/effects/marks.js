// Tyre marks: one instanced mesh of road-hugging strips in a ring buffer. Each instance is one piece of a track with its own start and end cross-section, so neighbours share an edge.
// Lit by the same patch() as the road: lamps, headlights, sun shadow and haze agree with the asphalt around it.
import * as THREE from 'three'; import { patch } from '../../../render/materials.js'; import { W } from '../../../render/weather/common.js'; import { groundY } from '../../../../shared/layout.js';
const N = 1536, S = 16, LIFE = 38; // pieces, floats per piece, seconds until gone
const VERT = /* glsl */ `
vec2 mSide = mix(aN.xy, aN.zw, position.z) * position.x; vec3 transformed = mix(aA.xyz, aB.xyz, position.z) + vec3(mSide.x, 0.0, mSide.y);
vMk = vec4(position.x, mix(aA.w, aB.w, position.z), mix(aT.y, aT.z, position.z), 0.0);
float mKeep = (1.0 - smoothstep(${(LIFE * 0.45).toFixed(1)}, ${LIFE.toFixed(1)}, uMkNow - aT.x)) * (1.0 - smoothstep(${(N * 0.8).toFixed(1)}, ${N.toFixed(1)}, uMkHead - aT.w)); vMk.y *= mKeep; if (mKeep < 0.004) transformed = vec3(0.0, -500.0, 0.0);`;
const COLOR = /* glsl */ `{
  float w = max(fwidth(vMk.x), 1e-4), e = 1.0 - smoothstep(0.86 - min(w, 0.6), 1.0 + w * 0.2, abs(vMk.x)), g = abs(fract(vMk.x * 1.5 + 0.25) - 0.5), rib = mix(1.0, smoothstep(0.03, 0.11, g), clamp(1.4 - w * 5.0, 0.0, 1.0) * 0.55);
  float a = texture2D(uMkN, vec2(vMk.x * 0.35, vMk.z * 0.11)).r, b = texture2D(uMkN, vFrW.xz * 1.7).r; // long scuffs, then the stone tops that take more rubber
  float k = vMk.y * e * rib * (0.5 + 0.85 * smoothstep(0.2, 0.8, a)) * (0.72 + 0.5 * b) * (1.0 - 0.72 * uWet); diffuseColor.a = min(k, 0.9); if (k < 0.006) discard; }`;
export function createMarks(ctx) {
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(N * S), S), arr = buf.array, g = new THREE.InstancedBufferGeometry(); buf.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0, 1, 1, 0, 1], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); ['aA', 'aB', 'aN', 'aT'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 1; // one empty instance: the first real frames compile the pipeline behind the loading screen
  const now = { value: 0 }, head = { value: 0 }, m = patch(new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.56, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 }),
    { key: 'tyremark', uniforms: { uMkNow: now, uMkHead: head, uMkN: W.uNoise }, vertDefs: 'attribute vec4 aA, aB, aN, aT; uniform float uMkNow, uMkHead; varying vec4 vMk;', defs: 'uniform sampler2D uMkN; varying vec4 vMk;', color: COLOR, post: 'gl_FragColor.rgb *= 0.5;' }); // rubber fills the asphalt: a faint sheen, never brighter than the road
  const f = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { f(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace('#include <begin_vertex>', VERT); };
  const mesh = new THREE.Mesh(g, m); mesh.name = 'tyreMarks'; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = -6; /* under the vehicle ground shadows */ mesh.matrixAutoUpdate = false; ctx.scene.add(mesh); ctx.noReflect.push(mesh);
  let count = 0, last = -1e9; const lift = 0.006;
  const write = (t, x, y, z, nx, nz, k, now) => { const o = (t.i % N) * S; arr[o] = t.x; arr[o + 1] = t.y; arr[o + 2] = t.z; arr[o + 3] = t.k; arr[o + 4] = x; arr[o + 5] = y; arr[o + 6] = z; arr[o + 7] = k; arr[o + 8] = t.nx; arr[o + 9] = t.nz; arr[o + 10] = nx; arr[o + 11] = nz; arr[o + 12] = now; arr[o + 13] = t.s; arr[o + 14] = t.s + Math.hypot(x - t.x, z - t.z); arr[o + 15] = t.i; buf.addUpdateRange(o, S); buf.needsUpdate = true; };
  return {
    mesh, track: () => ({ on: false, fresh: true, i: 0, x: 0, y: 0, z: 0, nx: 0, nz: 0, k: 0, s: 0 }), get count() { return count; },
    // Extend one wheel's track to (x, z). k = strength, half = half width in metres.
    lay(t, x, z, k, half, now) {
      if (k < 0.05 && !t.on) return; const y = groundY(x, z) + lift, dx = x - t.x, dz = z - t.z, L = Math.hypot(dx, dz);
      if (!t.on || L > 5 || Math.abs(y - t.y) > 0.08 + L * 0.06) { t.on = k >= 0.05; t.fresh = true; t.x = x; t.y = y; t.z = z; t.k = t.s = 0; return; } // first contact, a jump (reset) or a kerb: start a new strip
      if (L < 0.04) { if (k < 0.05) t.on = false; return; } const nx = (-dz / L) * half, nz = (dx / L) * half; if (t.fresh) { t.nx = nx; t.nz = nz; t.i = count++; t.fresh = false; }
      const end = k < 0.05; write(t, x, y, z, nx, nz, end ? 0 : k, now); last = now; if (end) { t.on = false; return; }
      const turn = Math.abs(nx * t.nz - nz * t.nx) / (half * half); if (L > 0.9 || (L > 0.25 && turn > 0.05)) { t.x = x; t.y = y; t.z = z; t.nx = nx; t.nz = nz; t.k = k; t.s += L; t.i = count++; write(t, x, y, z, nx, nz, k, now); }
    },
    update(t) { now.value = t; head.value = count; if (count && t - last > LIFE) count = 0; g.instanceCount = Math.min(count, N); mesh.visible = count > 0; },
    clear() { count = 0; last = -1e9; },
  };
}
