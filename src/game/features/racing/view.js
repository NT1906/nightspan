// What racing adds to the picture: gate markers, the pool of rival cars and the ghost.
import * as THREE from 'three'; import { groundY, deckSlope } from '../../../../shared/layout.js';
// A gate is two slim light posts at the building line and a faint curtain with a line on the road between them. One draw per gate, additive, no lights.
const VERT = /* glsl */ `attribute float kind; uniform float uHalf, uKerb; varying vec2 vP; varying float vK, vD; void main(){ vK = kind; vec3 p = vec3(0.0);
  if (kind < 0.5) { float s = position.z; p = vec3(s * uHalf, position.y * 7.0, 0.0); vP = vec2(position.x, position.y); }
  else if (kind < 1.5) { p = vec3(position.x * uHalf, position.y * 2.6, 0.0); vP = vec2(position.x * uHalf, position.y); }
  else { p = vec3(position.x * uKerb, 0.035, position.y * 0.6); vP = vec2(position.x * uKerb, position.y); }
  vec4 v = modelViewMatrix * vec4(p, 1.0); vD = length(v.xyz); if (kind < 0.5) v.x += position.x * max(0.09, vD * 0.0026); /* never thinner than a pixel or two */ gl_Position = projectionMatrix * v; }`;
const FRAG = /* glsl */ `uniform vec3 uCol; uniform float uA, uCheck, uFog; varying vec2 vP; varying float vK, vD; void main(){ float a;
  if (vK < 0.5) a = 1.5 * (1.0 - 0.55 * vP.y) * (1.0 - smoothstep(0.55, 1.0, abs(vP.x)));
  else if (vK < 1.5) a = 0.17 * (1.0 - vP.y) * (1.0 - vP.y) * smoothstep(3.0, 14.0, vD);
  else { float ck = step(0.5, fract(floor(vP.x / 0.6) * 0.5 + (vP.y > 0.0 ? 0.5 : 0.0) + 0.25)); a = mix(0.55 * (1.0 - smoothstep(0.1, 0.32, abs(vP.y))), 0.8 * ck, uCheck); }
  gl_FragColor = vec4(uCol * a * uA * exp(-vD * uFog), 1.0); }`;
function gateGeometry() {
  const p = [], k = [], idx = [], quad = (a, kind) => { const b = p.length / 3; for (const v of a) { p.push(...v); k.push(kind); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  for (const s of [-1, 1]) quad([[-1, 0, s], [1, 0, s], [1, 1, s], [-1, 1, s]], 0); quad([[-1, 0, 0], [1, 0, 0], [1, 1, 0], [-1, 1, 0]], 1); quad([[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]], 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 22); return g;
}
export function createGates(game) {
  const geo = gateGeometry(), make = () => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 1 }, uHalf: { value: 14 }, uKerb: { value: 9 }, uCheck: { value: 0 }, uFog: { value: 0 } } })); m.visible = false; m.renderOrder = 6; game.scene.add(m); game.ctx.noReflect.push(m); return m; };
  const cur = make(), nxt = make(); let a = null, b = null;
  const put = (m, g, line) => { m.visible = !!g; if (!g) return; m.position.set(g.x, groundY(g.x, g.z), g.z); m.rotation.y = -g.h; const u = m.material.uniforms; u.uHalf.value = g.half - 1.2; u.uKerb.value = g.half - 5; u.uCheck.value = line ? 1 : 0; };
  return {
    // g: gate to drive through, h: the one after it; startLine: gate 0, which gets a chequered line
    show(g, h, startLine) { if (g !== a) { a = g; put(cur, g, g === startLine); } if (h !== b) { b = h; put(nxt, h, h === startLine); } },
    update() { // bright enough for daylight, calm at night
      if (!a) return; const day = 1 - game.ctx.G.uLamp.value, k = 1.5 + 5 * day, fog = Math.min(0.006, 0.0009 * game.ctx.weather.fog); for (const [m, w] of [[cur, 1], [nxt, 0.3]]) { const u = m.material.uniforms; u.uA.value = k * w; u.uFog.value = fog; u.uCol.value.setRGB(1, 0.46, 0.11); }
    }, hide() { this.show(null, null); } };
}
// Rival cars are kept (hidden) for the next race: building one takes a few milliseconds.
export function createGarage(game) {
  const pool = [];
  return {
    take(color) { let e = pool.find((q) => !q.busy && q.color === color); if (!e) { e = { color, h: null, busy: true }; pool.push(e); game.makeHero(color).then((h) => { e.h = h; h.root.visible = e.busy; game.scene.add(h.root); }).catch((err) => console.error('[racing] car', err)); } e.busy = true; if (e.h) e.h.root.visible = true; return e; },
    free(e) { e.busy = false; if (e.h) e.h.root.visible = false; } };
}
// The ghost borrows the car's shape and wears a single see-through material: a pale rim, almost nothing in the middle.
const GV = /* glsl */ `varying vec3 vN, vV; void main(){ vec4 p = vec4(position, 1.0); vec3 n = normal;
#ifdef USE_INSTANCING
p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
#endif
vec4 v = modelViewMatrix * p; vV = -v.xyz; vN = normalMatrix * n; gl_Position = projectionMatrix * v; }`, GF = /* glsl */ `uniform float uA, uK; varying vec3 vN, vV; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(0.50, 0.68, 0.86) * uK * (0.35 + 1.6 * f * f), uA * (0.16 + 0.62 * f * f)); }`;
export function createGhostCar(game) {
  let h = null, wanted = false, loading = false; const mk = () => new THREE.ShaderMaterial({ vertexShader: GV, fragmentShader: GF, transparent: true, uniforms }), uniforms = { uA: { value: 0 }, uK: { value: 0.4 } }, s = { x: 0, y: 0, z: 0, h: 0, v: 0, wheel: 0, steer: 0, brake: false };
  async function load() {
    loading = true; const g = await game.makeHero(0x272729), m = mk(), far = mk(); let near = null;
    g.root.traverse((o) => { if (!o.isMesh) return; if (o.geometry.type === 'PlaneGeometry') { o.material.visible = false; return; } // no contact shadow
      if (o.castShadow) { near = g.root.children[0]; o.castShadow = false; o.material = far; o.onBeforeRender = () => { far.colorWrite = far.depthWrite = !near.visible; }; } else o.material = m; o.receiveShadow = false; });
    g.root.visible = false; game.scene.add(g.root); game.ctx.noReflect.push(g.root); h = g;
  }
  return { state: s, get ready() { return !!h; }, show(on) { wanted = on; if (on && !loading) load().catch((e) => console.error('[racing] ghost', e)); if (!on && h) h.root.visible = false; },
    still() { if (h) h.root.visible = false; },
    // Drawn from the pose in state; fades out when the player is on top of it.
    draw(dt, fade) { if (!h || !wanted) return; const d = Math.hypot(s.x - game.car.x, s.z - game.car.z), c = game.camera.position, e = Math.hypot(s.x - c.x, s.z - c.z), a = fade * Math.min(1, Math.max(0, (d - 2.5) / 5)) * Math.min(1, Math.max(0, (e - 5) / 7)); h.root.visible = a > 0.02; if (!h.root.visible) return; s.y = groundY(s.x, s.z); s.pitch = Math.abs(s.z) < 900 ? Math.atan(deckSlope(s.z) * -Math.cos(s.h)) : 0; s.wheel += (s.v / 0.36) * dt; uniforms.uA.value = a; uniforms.uK.value = 0.35 + 0.9 * (1 - game.ctx.G.uLamp.value); h.sync(s, dt); } };
}
