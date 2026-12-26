// Ring-buffer pool of instanced quads whose motion is a formula of birth time: a particle is written once when it is born, the vertex shader does the rest. Idle pools are invisible and cost nothing.
import * as THREE from 'three';
export function createPool(ctx, material, n, order) { // per particle: aP = x y z birth, aV = vx vy vz life, aS and aK = meaning depends on the shader
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * 16), 16), arr = buf.array, g = new THREE.InstancedBufferGeometry(); buf.setUsage(THREE.DynamicDrawUsage); arr.fill(-1e3);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); ['aP', 'aV', 'aS', 'aK'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 1; // one empty instance: the first real frames compile the pipeline behind the loading screen
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.matrixAutoUpdate = false; ctx.scene.add(mesh); ctx.noReflect.push(mesh); let head = 0, used = 0, until = -1;
  return { mesh, n, get used() { return used; },
    add(now, x, y, z, vx, vy, vz, life, a, b, c, d, e, f, h, i) { const o = head * 16; arr[o] = x; arr[o + 1] = y; arr[o + 2] = z; arr[o + 3] = now; arr[o + 4] = vx; arr[o + 5] = vy; arr[o + 6] = vz; arr[o + 7] = life; arr[o + 8] = a; arr[o + 9] = b; arr[o + 10] = c; arr[o + 11] = d; arr[o + 12] = e; arr[o + 13] = f; arr[o + 14] = h; arr[o + 15] = i; buf.addUpdateRange(o, 16); buf.needsUpdate = true; head = (head + 1) % n; used = Math.min(n, used + 1); until = Math.max(until, now + life); },
    update(now) { if (now > until) head = used = 0; g.instanceCount = used; mesh.visible = used > 0; }, clear() { head = used = 0; until = -1; } };
}
