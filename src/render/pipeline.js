// Frame graph: mirrors -> scene (HDR, MSAA) -> AO -> [temporal upscale to the canvas size, tiers with taa] -> motion blur -> bloom -> final (tone map, grade) to the canvas. ctx.pipeline.render(dt) draws a frame.
// ctx.pipeline.setScale(k) changes the internal resolution (adaptive resolution); the canvas and the HUD keep theirs.
import * as THREE from 'three'; import { G } from './globals.js'; import { textureQuality } from './materials.js'; import { blitter, createCars } from './post/common.js'; import { createBloom } from './post/bloom.js'; import { createAO } from './post/ao.js'; import { createMotion } from './post/motion.js'; import { createTAA } from './post/taa.js'; import { createAdapt } from './post/adapt.js'; import { createFinal } from './post/final.js';
export default function create(ctx) {
  const { renderer, scene, camera } = ctx, draw = blitter(renderer), size = new THREE.Vector2(), uCam = { value: new THREE.Vector4() }, still = +new URLSearchParams(globalThis.location?.search).get('motion') || 0;
  const cars = createCars(ctx), bloom = createBloom(draw), ao = createAO(draw, uCam), motion = createMotion(ctx, draw, uCam, cars), taa = createTAA(draw, uCam), eye = createAdapt(draw), fin = createFinal(uCam), U = fin.U, none = new THREE.Vector2(); let rt, scale = 1, half = 1, ms = 0.5, dres = true, frame = 0, n = 0, key = '';
  const build = () => {
    renderer.getDrawingBufferSize(size); const w = Math.max(16, Math.round(size.x * scale * half)), h = Math.max(16, Math.round(size.y * scale * half)), q = ctx.q, aa = ms ? (ms === 0.5 ? q.msaa : ms) : 0, k = [w, h, aa, dres, q.bloom, q.ao, q.mblur, q.taa, size.x, size.y].join(); if (k === key) return; key = k; G.uRes.value.set(w, h);
    rt?.depthTexture?.dispose(); rt?.dispose(); const depth = dres && (q.ao || q.mblur), ta = !!(q.taa && dres && q.mblur), ow = ta ? size.x : w, oh = ta ? size.y : h;
    rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: aa, resolveDepthBuffer: !!depth, depthTexture: depth ? new THREE.DepthTexture(w, h, THREE.FloatType) : null });
    bloom.resize(ow, oh, q.bloom); ao.resize(w, h, q.ao); motion.resize(w, h, q.mblur, ow, oh, ta && taa.on); taa.resize(ow, oh, ta); U.uPx.value.set(1 / ow, 1 / oh); U.uAOSize.value = taa.U.uAOSize.value = ao.size; if (ta) alphas(); ctx.depthTex = aa ? rt.depthTexture : null; // last frame's resolved scene depth (window z), free to sample in the scene pass because MSAA renders to its own buffer; null on low/medium
  };
  // The temporal pass reads scene alpha as a mark: 1 everywhere, more under rain and splashes. So additive layers may not touch alpha, and those two add theirs.
  const alphas = () => scene.traverse((o) => { for (const m of [o.material].flat()) { if (!m?.transparent) continue; if (m.blending === THREE.AdditiveBlending) { m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = m.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
    else if (o.isMesh && m.blendSrc === THREE.OneFactor && o.geometry.attributes.aR && (o.renderOrder === 14 || o.renderOrder === 11)) { m.blendSrcAlpha = m.blendDstAlpha = THREE.OneFactor; } } });
  const byZ = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id; let zs = false;
  ctx.pipeline = {
    get target() { return rt; }, get scale() { return scale; }, setScale(k) { scale = k; build(); }, resize: build, warm() { alphas(); motion.warm(); },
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
    // For a preset the running game is about to change to: compiles its full-screen passes in the background, then draws what is in view a few objects per frame into a tiny target
    // with that preset's sampling, because the driver finishes a shader at its first draw into each kind of target. swap(true/false) shows and hides the preset's own materials.
    async prepare(q, swap, gone) {
      const depth = q.ao || q.mblur, t = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType, samples: q.msaa, resolveDepthBuffer: !!depth, depthTexture: depth ? new THREE.DepthTexture(32, 32, THREE.FloatType) : null }), tmp = new THREE.Scene(), plane = new THREE.PlaneGeometry(2, 2), eye = camera.clone(), L = 7, frameOf = () => new Promise((r) => requestAnimationFrame(r));
      for (const m of [...(q.ao ? ao.mats : []), ...(q.mblur ? motion.mats : []), ...(q.taa ? taa.mats : [])]) tmp.add(new THREE.Mesh(plane, m));
      const inTarget = (f) => { const au = renderer.shadowMap.autoUpdate, old = renderer.getRenderTarget(); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(t); swap(true); try { return f(); } finally { swap(false); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = au; } };
      await Promise.all(inTarget(() => [scene, tmp].map((s) => renderer.compileAsync(s, eye).catch(() => {}))));
      const list = [], lights = []; scene.traverseVisible((o) => { if (o.isLight) lights.push(o); else if (o.isMesh || o.isPoints || o.isLine) list.push(o); }); eye.layers.set(L); for (const l of lights) l.layers.enable(L);
      try { for (let i = 0; i < list.length && !gone(); i += 4) { await frameOf(); eye.position.copy(camera.position); eye.quaternion.copy(camera.quaternion); eye.updateMatrixWorld(); const part = list.slice(i, i + 4); for (const o of part) o.layers.enable(L); inTarget(() => renderer.render(scene, eye)); for (const o of part) o.layers.disable(L); } } finally { for (const l of lights) l.layers.disable(L); t.depthTexture?.dispose(); t.dispose(); plane.dispose(); }
    },
    render(dt = 1 / 60) {
      if (ctx.bench) { const k = ctx.on('res') ? 1 : 0.5, m = !ctx.on('msaa') ? 0 : ctx.on('msaa2') ? 0.5 : 4, d = ctx.on('depth'); if (k !== half || m !== ms || d !== dres) { half = k; ms = m; dres = d; build(); } } // profiling switches: --ab res (quarter of the pixels), msaa, msaa2 (4x instead of 2x), depth (no depth resolve, AO or motion blur), shadows (frozen shadow map), scene (empty view)
      if (zs !== ctx.on('matSort')) { zs = !zs; renderer.setOpaqueSort(zs ? null : byZ); }
      renderer.shadowMap.autoUpdate = ctx.on('shadows') && (ctx.cut || frame++ % (ctx.q.shadowEvery || 1) === 0); ctx.reflections?.render(); const ta = taa.on && ctx.on('taa'), P = camera.projectionMatrix.elements, e8 = P[8], e9 = P[9], jit = ta ? taa.next(rt.width, rt.height) : none;
      if (ta) { P[8] -= 2 * jit.x; P[9] -= 2 * jit.y; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
      renderer.setRenderTarget(rt); if (ctx.on('scene')) renderer.render(scene, camera); else renderer.clear();
      if (ta) { P[8] = e8; P[9] = e9; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
      const t = Math.tan((camera.fov * Math.PI) / 360); cars.update(dt, still ? 1 / 60 : 0); uCam.value.set(camera.near, camera.far, t * camera.aspect, t);
      const useAO = ao.ready && dres && ctx.on('ao'), useB = ctx.on('bloom') && ctx.q.bloom, useM = dres && (ta || ctx.on('mblur')); if (useAO) ao.render(rt.depthTexture, ta ? (n++ * 0.618034) % 1 : 0);
      const valid = useM && motion.velocity(rt.depthTexture, dt, still, jit, ta); let src = rt; if (ta) { const V = taa.U; V.tA.value = useAO ? ao.texture : null; V.tD.value = rt.depthTexture; V.uAO.value = useAO ? 0.9 : 0; V.uExp.value = ctx.exposure; src = taa.render(rt, motion.map, valid && !still, motion.still && dt < 2e-3); }
      if (useM && ctx.on('mblur')) src = motion.blur(src); if (useB) bloom.render(src); const useE = useB && ctx.on('adapt') && ctx.preset?.key; if (useE) eye.render(bloom.small, dt, ctx.exposure, ctx.preset.key, ctx.cut); U.tE.value = eye.texture; U.uAdapt.value = useE ? 1 : 0;
      U.tC.value = src.texture; U.tB.value = useB ? bloom.texture : null; U.uBloom.value = useB ? 0.07 : 0; U.uAO.value = useAO && !ta ? 0.9 : 0; U.tA.value = useAO ? ao.texture : null; U.tD.value = rt.depthTexture; U.uAA.value = !ta && ctx.on('fxaa') ? (scale < 1 ? 2 : 1) : 0; U.uSharp.value = ta && ctx.on('sharp') ? 0.16 : 0; U.uExp.value = ctx.exposure; U.uNight.value = Math.min(1, G.uLamp.value);
      draw(fin.mat, null);
    },
  };
  ctx.eye = eye; return { update() {}, setQuality(q) { textureQuality(renderer, q); build(); } };
}
