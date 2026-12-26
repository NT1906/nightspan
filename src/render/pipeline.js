// Frame graph: mirrors -> scene (HDR, MSAA) -> AO -> motion blur -> bloom -> final (tone map, grade) to the canvas. ctx.pipeline.render(dt) draws a frame.
// ctx.pipeline.setScale(k) changes the internal resolution (adaptive resolution); the canvas and the HUD keep theirs.
import * as THREE from 'three'; import { G } from './globals.js'; import { blitter, createCars } from './post/common.js'; import { createBloom } from './post/bloom.js'; import { createAO } from './post/ao.js'; import { createMotion } from './post/motion.js'; import { createFinal } from './post/final.js';
export default function create(ctx) {
  const { renderer, scene, camera } = ctx, draw = blitter(renderer), size = new THREE.Vector2(), uCam = { value: new THREE.Vector4() }, still = +new URLSearchParams(globalThis.location?.search).get('motion') || 0;
  const cars = createCars(ctx), bloom = createBloom(draw), ao = createAO(draw, uCam), motion = createMotion(ctx, draw, uCam, cars), fin = createFinal(uCam), U = fin.U; let rt, scale = 1, half = 1, ms = 0.5, dres = true, frame = 0, key = '';
  const build = () => {
    renderer.getDrawingBufferSize(size); const w = Math.max(16, Math.round(size.x * scale * half)), h = Math.max(16, Math.round(size.y * scale * half)), q = ctx.q, aa = ms ? (ms === 0.5 ? q.msaa : ms) : 0, k = [w, h, aa, dres, q.bloom, q.ao, q.mblur].join(); if (k === key) return; key = k; G.uRes.value.set(w, h);
    rt?.depthTexture?.dispose(); rt?.dispose(); const depth = dres && (q.ao || q.mblur);
    rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: aa, resolveDepthBuffer: !!depth, depthTexture: depth ? new THREE.DepthTexture(w, h, THREE.FloatType) : null });
    bloom.resize(w, h, q.bloom); ao.resize(w, h, q.ao); motion.resize(w, h, q.mblur); U.uPx.value.set(1 / w, 1 / h); U.uAOSize.value = ao.size; ctx.depthTex = aa ? rt.depthTexture : null; // last frame's resolved scene depth (window z), free to sample in the scene pass because MSAA renders to its own buffer; null on low/medium
  };
  const byZ = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id; let zs = false;
  ctx.pipeline = {
    get target() { return rt; }, get scale() { return scale; }, setScale(k) { scale = k; build(); }, resize: build, warm() { motion.warm(); },
    // Behind the loading screen: draw every object once in the view and in both mirrors, whatever its distance, count or visibility. The driver builds a shader's final form at its
    // first draw into each kind of target; without this the first van nearby or the first wet street by day stopped the game for 0.2-0.5 s. Call it once with the sun and once without.
    warmDraws() {
      for (const p of renderer.info.programs) p.getUniforms(); // waits for the ones still linking
      const undo = [], set = (o, k, v) => { if (o[k] === v) return; const own = Object.hasOwn(o, k), was = o[k]; o[k] = v; undo.push(() => { if (own) o[k] = was; else delete o[k]; }); }, lit = new Set(); scene.traverse((o) => { if (o.isLight) for (let p = o; p; p = p.parent) lit.add(p); });
      scene.traverse((o) => { if (!lit.has(o)) set(o, 'visible', true); if (!(o.isMesh || o.isPoints || o.isLine)) return; const g = o.geometry; set(o, 'frustumCulled', false); if (g.isInstancedBufferGeometry && !g.instanceCount) set(g, 'instanceCount', 1); if (g.drawRange.count === 0) set(g.drawRange, 'count', 3);
        if (o.isInstancedMesh) { const f = o.onBeforeRender, h = o.onBeforeShadow; set(o, 'count', o.count || 1); set(o, 'onBeforeRender', (...a) => { f.apply(o, a); o.count ||= 1; }); set(o, 'onBeforeShadow', (...a) => { h.apply(o, a); o.count ||= 1; }); } });
      const eye = camera.clone(), R = ctx.reflections, draw1 = (target, cam) => { renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam); };
      try { renderer.shadowMap.autoUpdate = true; draw1(rt, camera); renderer.shadowMap.autoUpdate = false; for (const o of ctx.noReflect) set(o, 'visible', false); for (const m of R ? [R.road, R.water] : []) { eye.layers.mask = m.cam.layers.mask; draw1(m.scene, eye); } } finally { while (undo.length) undo.pop()(); renderer.setRenderTarget(null); }
    },
    render(dt = 1 / 60) {
      if (ctx.bench) { const k = ctx.on('res') ? 1 : 0.5, m = !ctx.on('msaa') ? 0 : ctx.on('msaa2') ? 0.5 : 4, d = ctx.on('depth'); if (k !== half || m !== ms || d !== dres) { half = k; ms = m; dres = d; build(); } } // profiling switches: --ab res (quarter of the pixels), msaa, msaa2 (4x instead of 2x), depth (no depth resolve, AO or motion blur), shadows (frozen shadow map), scene (empty view)
      if (zs !== ctx.on('matSort')) { zs = !zs; renderer.setOpaqueSort(zs ? null : byZ); }
      renderer.shadowMap.autoUpdate = ctx.on('shadows') && (ctx.cut || frame++ % (ctx.q.shadowEvery || 1) === 0); ctx.reflections?.render(); renderer.setRenderTarget(rt); if (ctx.on('scene')) renderer.render(scene, camera); else renderer.clear();
      const t = Math.tan((camera.fov * Math.PI) / 360); cars.update(); uCam.value.set(camera.near, camera.far, t * camera.aspect, t);
      const useAO = ao.ready && dres && ctx.on('ao'), useB = ctx.on('bloom') && ctx.q.bloom; if (useAO) ao.render(rt.depthTexture);
      const src = ctx.on('mblur') && dres ? motion.render(rt, dt, still) : rt; if (useB) bloom.render(src);
      U.tC.value = src.texture; U.tB.value = bloom.texture; U.uBloom.value = useB ? 0.07 : 0; U.uAO.value = useAO ? 0.9 : 0; U.tA.value = useAO ? ao.texture : null; U.tD.value = rt.depthTexture; U.uAA.value = ctx.on('fxaa') ? (scale < 1 ? 2 : 1) : 0; U.uExp.value = ctx.exposure; U.uNight.value = Math.min(1, G.uLamp.value);
      draw(fin.mat, null);
    },
  };
  return { update() {}, setQuality: build };
}
