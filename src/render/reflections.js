// Planar reflections. Road: plane tangent to the road under the camera focus. Water: y=0. Results in G.uRoadRefl / G.uWaterRefl (project world pos with the matching matrix).
//
// - Each mirror is rendered into a small HDR target, then turned into a hand-made mip chain with a separable Gaussian that is wider vertically than
//   horizontally: rough wet surfaces stretch lights into vertical streaks, so textureLod(uRoadRefl, uv, lod) gives streaks, never blocky box-filter mips.
// - The road mirror covers only what lies below the plane's vanishing line (the rest would be empty), and boosts lamps, which are drawn far below their true power.
// - The water mirror refreshes every 3rd frame (every frame after ctx.cut); its matrix is stored with it, so stale images still reproject correctly.
// - What is drawn: ctx.noReflect is always hidden. Any object may set userData.mirror = 'none' | 'road' | 'water' (only that mirror draws it).
//   'far' = water mirror, and road mirror only while on the bridge. Untagged street clutter is sorted by name (AUTO).
//   Small distant meshes are dropped automatically. Meshes on layer 1 are seen only by the road mirror, layer 2 only by the water mirror (cheap proxies).
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'; import { G } from './globals.js'; import { deckY, deckSlope, GROUND_Y } from '../../shared/layout.js';
const HF = THREE.HalfFloatType, VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const GAIN = 'uniform float uB; vec3 gain(vec3 c){ float l = max(c.r, max(c.g, c.b)); return c * (1.0 + uB * smoothstep(1.2, 5.0, l) * (1.0 - smoothstep(10.0, 40.0, l))); }';
const COPY = 'varying vec2 u; uniform sampler2D tS;' + GAIN + 'void main(){ vec3 c = gain(textureLod(tS, u, 0.0).rgb); gl_FragColor = vec4(min(max(c, vec3(0.0)), vec3(60.0)), 1.0); }';
const BLUR = /* glsl */ `varying vec2 u; uniform sampler2D tS; uniform vec2 uD; ${GAIN}
void main(){ vec3 c = gain(textureLod(tS, u, 0.0).rgb) * 0.2; float w = 0.2; for (int i = 1; i < 5; i++) { float f = float(i), k = 0.2 * exp(-f * f * 0.16); c += k * (gain(textureLod(tS, u + uD * f, 0.0).rgb) + gain(textureLod(tS, u - uD * f, 0.0).rgb)); w += 2.0 * k; } gl_FragColor = vec4(c / w, 1.0); }`;

export default function create(ctx) {
  const { renderer, scene, camera } = ctx, V3 = THREE.Vector3, N = new V3(), P = new V3(), pos = new V3(), fwd = new V3(), up = new V3(), look = new V3(), wp = new V3(), plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4(), R = new THREE.Matrix4(), frustum = new THREE.Frustum(), PV = new THREE.Matrix4();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const mkMat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VS, fragmentShader, uniforms }), uB = { value: 0 }, copy = mkMat(COPY, { tS: { value: null }, uB }), blur = mkMat(BLUR, { tS: { value: null }, uD: { value: new THREE.Vector2() }, uB }), quad = new FullScreenQuad(copy);
  // One mirror: scene target (with depth) + blurred mip pyramid exposed to consumers.
  function makeMirror(name, tag, layer, levels, vStep) {
    const cam = new THREE.PerspectiveCamera(); cam.layers.enable(layer); cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;
    return { name, tag, cam, levels, vStep, scene: null, out: null, tmp: [], w: 0, h: 0,
      size(w, h) { if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.scene?.dispose(); this.out?.dispose(); this.tmp.flat().forEach((t) => t.dispose());
        this.scene = new THREE.WebGLRenderTarget(w, h, { type: HF, generateMipmaps: false });
        this.out = new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter });
        const dims = []; for (let i = 0; i < levels; i++) dims.push({ width: Math.max(1, w >> i), height: Math.max(1, h >> i) }); this.dims = dims; this.out.texture.mipmaps = dims.map(() => ({}));
        this.tmp = dims.slice(1).map((d) => [0, 1].map(() => new THREE.WebGLRenderTarget(d.width, d.height, { type: HF, depthBuffer: false }))); this.fresh = false; },
      pyramid() {
        const o = this.out, u = blur.uniforms, pass = (rt, d, lvl, mat, src) => { rt.viewport.set(0, 0, d.width, d.height); rt.scissor.copy(rt.viewport); renderer.setRenderTarget(rt, 0, lvl); mat.uniforms.tS.value = src.texture; quad.material = mat; quad.render(renderer); };
        const B = tag === 'road' ? 8 : 0; uB.value = B; pass(o, this.dims[0], 0, copy, this.scene);
        for (let i = 1; i < levels; i++) { const d = this.dims[i], [h, v] = this.tmp[i - 1]; // each level blurs the previous one; separate targets because sampling `o` while writing it is a feedback loop
          uB.value = i === 1 ? B : 0; u.uD.value.set(0.62 / d.width, 0); pass(h, d, 0, blur, i === 1 ? this.scene : this.tmp[i - 2][1]); uB.value = 0; u.uD.value.set(0, vStep / d.height); pass(v, d, 0, blur, h); pass(o, d, i, copy, v); }
      } };
  }
  const road = makeMirror('roadRefl', 'road', 1, 6, 1.7), water = makeMirror('waterRefl', 'water', 2, 4, 1.0);

  // Draw-list trimming: remember scene meshes, refreshed now and then; hide tiny ones per pass.
  const AUTO = [[/^prop:people/, 'none'], [/^prop:(tree|lampCity|mast)/, 'road']]; let items = [], age = 1e9; const sph = new THREE.Sphere();
  function survey() { items = []; scene.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isLine)) return; const tag = o.userData.mirror || AUTO.find(([re]) => re.test(o.name))?.[1]; let r = Infinity; if (o.isMesh && !o.isInstancedMesh && o.geometry && o.frustumCulled) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); r = sph.radius; } if (tag || r < 12) items.push({ o, tag, r }); }); age = 0; }
  const hidden = []; const hide = (o) => { if (o.visible) { o.visible = false; hidden.push(o); } };
  function trim(tag, eye, minAngle) { for (const o of ctx.noReflect) hide(o); for (const it of items) { if (it.tag && it.tag !== tag && !(it.tag === 'far' && (tag === 'water' || Math.abs(ctx.focus.z) < 960))) { hide(it.o); continue; } if (it.r < 12) { const m = it.o.matrixWorld.elements; if (it.r < minAngle * Math.hypot(m[12] - eye.x, m[13] - eye.y, m[14] - eye.z)) hide(it.o); } } }
  function draw(fn) { const sm = renderer.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate; sm.autoUpdate = false; sm.needsUpdate = false; const hl = G.uHLN?.value; if (hl) G.uHLN.value = 0; try { fn(); } finally { if (hl) G.uHLN.value = hl; sm.autoUpdate = au; sm.needsUpdate = nu; for (const o of hidden) o.visible = true; hidden.length = 0; } }

  function render(m, mat, minAngle, over) {
    const cam = m.cam, d = -N.dot(P), e0 = camera.projectionMatrix.elements;
    R.set(1 - 2 * N.x * N.x, -2 * N.x * N.y, -2 * N.x * N.z, -2 * d * N.x, -2 * N.x * N.y, 1 - 2 * N.y * N.y, -2 * N.y * N.z, -2 * d * N.y, -2 * N.x * N.z, -2 * N.y * N.z, 1 - 2 * N.z * N.z, -2 * d * N.z, 0, 0, 0, 1);
    pos.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(R); fwd.set(0, 0, -1).transformDirection(camera.matrixWorld).transformDirection(R); up.set(0, 1, 0).transformDirection(camera.matrixWorld).transformDirection(R);
    cam.position.copy(pos); cam.up.copy(up); cam.lookAt(look.copy(pos).add(fwd)); cam.near = camera.near; cam.far = camera.far; cam.updateMatrix(); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    cam.projectionMatrix.copy(camera.projectionMatrix); const e = cam.projectionMatrix.elements; e[0] = e0[0] * over; e[8] = 0; e[5] = e0[5] * over; e[9] = 0;
    if (m.tag === 'road') { look.copy(fwd).addScaledVector(N, -fwd.dot(N)); const y = (look.dot(up) / Math.max(0.05, look.dot(fwd))) * e[5], s = 2 / (THREE.MathUtils.clamp(y + 0.12, -0.4, 1) + 1); e[5] *= s; e[9] = 1 - s; } // crop above the vanishing line
    mat.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    plane.setFromNormalAndCoplanarPoint(N, P).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    qv.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(qv)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    draw(() => { trim(m.tag, camera.position, minAngle); renderer.setRenderTarget(m.scene); renderer.clear(); renderer.render(scene, cam); });
    m.pyramid(); renderer.setRenderTarget(null); m.fresh = true;
  }
  const bay = new THREE.Box3(new V3(-8000, -1, -1000), new V3(8000, 1, 1000)); let tick = 0;
  const waterSeen = () => { const p = camera.position; if (Math.abs(p.z) > 1000 && p.y < 40) return false; frustum.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); return p.y > 0.2 && frustum.intersectsBox(bay); };

  ctx.reflections = { road, water, render() {
    const f = ctx.focus, wet = ctx.weather.wet, q = ctx.q; tick++; camera.updateMatrixWorld(); if (++age > 90 || ctx.cut) survey();
    const roadOn = q.roadRefl && ctx.on('roadRefl') && wet > 0.02, waterOn = q.waterRefl && ctx.on('waterRefl') && waterSeen(); let r = 0;
    if (roadOn) { const b = Math.abs(f.z) < 900; P.set(0, b ? deckY(f.z) : GROUND_Y, f.z); N.set(0, 1, b ? -deckSlope(f.z) : 0).normalize(); if (camera.position.y > P.y) { render(road, G.uRoadReflMat.value, 0.009, 1); r = 1; } }
    G.uRoadReflOn.value = r;
    if (waterOn) { if (ctx.cut || !water.fresh || !G.uWaterReflOn.value || tick % 3 === 0) { P.set(0, 0, 0); N.set(0, 1, 0); render(water, G.uWaterReflMat.value, 0.012, 0.9); } G.uWaterReflOn.value = 1; } else G.uWaterReflOn.value = 0;
  } };

  const size = new THREE.Vector2(), resize = () => { renderer.getDrawingBufferSize(size); for (const [m, k, c] of [[road, ctx.q.roadRefl * 0.84, 0.62], [water, ctx.q.waterRefl, 1]]) m.size(Math.max(8, (size.x * k) | 0), Math.max(8, (size.y * k * c) | 0)); G.uRoadRefl.value = road.out.texture; G.uWaterRefl.value = water.out.texture; age = 1e9; };
  resize(); ctx.reflections.resize = resize;
  return { update() {}, setQuality: resize, resize };
}
