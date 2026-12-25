// The drivable sports car ("Car Concept", by Eric Chadwick, (c) 2024 Darmstadt Graphics Group GmbH, CC BY 4.0, see CREDITS.md; modified: logos and lettering removed). makeHero(color) -> Promise<{root, sync(state)}>; used for local and remote players.
// Draws: paint, uber (trim+cabin+lamps), glass, wheels, calipers, contact shadow + one coarse proxy that stands in for the car in shadow maps, mirror passes and beyond LOD_FAR.
import * as THREE from 'three'; import { deckSlope } from '../../shared/layout.js'; import { makePaint } from './paint.js'; import { loadModel } from './hero/model.js'; import { makeUber, makeWheel, makeGlass, makeBlob } from './hero/materials.js';
const LOD_NEAR = 2.2, LOD_FAR = 34, HUBS = ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'], ctx = () => window.ctx;
const FX = { value: new THREE.Vector3(1, 1, 1) };
// A/B features: hero (whole car), heroEnv (local reflections), heroDrops (rain beads), heroFlakes, heroBlob (contact shadow).
export async function makeHero(hex) {
  const model = await loadModel(), { geo, hubs } = model, uniforms = { uCarP: { value: new THREE.Vector4() }, uFx: FX, uLights: { value: new THREE.Vector2(2, 8) } }, color = new THREE.Color(hex);
  const root = new THREE.Group(), body = new THREE.Group(), near = new THREE.Group(), nearBody = new THREE.Group(), mesh = (g, m, parent, order = 0) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = order; parent.add(o); return o; };
  root.add(near, body); near.add(nearBody);
  const uber = makeUber(model, uniforms, color), wheelMat = makeWheel(model, uniforms); const parts = [[mesh(geo.paint, makePaint(hex, { uniforms }), nearBody, -4), 'paint'], [mesh(geo.uber, uber, nearBody, -2), 'uber'], [mesh(geo.glass, makeGlass(uniforms), nearBody, 3), 'glass']]; // drawn before the road, body first: the car hides a lot of both
  const wheels = new THREE.InstancedMesh(geo.wheel, wheelMat, 4), calipers = new THREE.InstancedMesh(geo.caliper, wheelMat, 4); for (const i of [wheels, calipers]) { i.frustumCulled = false; i.receiveShadow = true; i.renderOrder = -3; near.add(i); }
  parts.push([wheels, 'wheel']); const blobMat = makeBlob(), F = hubs.WheelFrontL, R = hubs.WheelRearL; blobMat.defines = { WX: Math.abs(F.x).toFixed(3), WF: F.z.toFixed(3), WR: R.z.toFixed(3) }; const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 6.2).rotateX(-Math.PI / 2).translate(0, 0.012, 0), blobMat); blob.renderOrder = 1; root.add(blob);
  const proxyMat = makeUber(model, uniforms, color); proxyMat.side = THREE.FrontSide; proxyMat.shadowSide = THREE.DoubleSide; const proxy = mesh(geo.proxy, proxyMat, body); proxy.castShadow = true; let far = false;
  proxy.onBeforeRender = (r, s, cam) => { proxyMat.colorWrite = proxyMat.depthWrite = far || cam !== ctx()?.camera; }; // invisible (but shadow casting) in the main view while the detailed car is shown
  if (ctx()) { const l = ctx().noReflect; for (let i = l.length - 1; i >= 0; i--) if (l[i].userData.gone?.()) l.splice(i, 1); near.userData.gone = blob.userData.gone = () => near.userData.used && !root.parent; l.push(near, blob); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), one = new THREE.Vector3(1, 1, 1);
  root.updateMatrixWorld = function (force) { const c = ctx()?.camera; const d = c ? c.position.distanceTo(root.position) * (c.fov / 60) : 0; far = d > LOD_FAR; for (const [o, k] of parts) o.geometry = geo[d < LOD_NEAR ? k : `${k}M`]; const on = c && ctx().on, all = !on || on('hero'); near.visible = !far && all; body.visible = all; blob.visible = all && (!on || on('heroBlob')); blobMat.uniforms.uWide.value = ctx()?.q.ao ? 0 : 1; if (on) FX.value.set(+on('heroEnv'), +on('heroDrops'), +on('heroFlakes')); THREE.Object3D.prototype.updateMatrixWorld.call(this, force); }; // LOD is picked per render, after the camera has moved
  return { root, info: model.info, sync(s) {
    const slope = Math.abs(s.z) < 900 ? Math.atan(-deckSlope(s.z) * Math.cos(s.h)) : 0; near.userData.used = !!root.parent;
    root.position.set(s.x, s.y, s.z); root.rotation.set(slope, -s.h, 0, 'YXZ'); for (const g of [body, nearBody]) g.rotation.set((s.pitch ?? slope) - slope, 0, s.roll || 0); uniforms.uCarP.value.set(s.x, s.y, s.z, s.h);
    HUBS.forEach((n, i) => { const right = n.endsWith('R'), st = n.includes('Front') ? -(s.steer || 0) : 0; E.set(right ? s.wheel || 0 : -(s.wheel || 0), st + (right ? Math.PI : 0), 0); wheels.setMatrixAt(i, M.compose(hubs[n], Q.setFromEuler(E), one)); E.set(0, st + (right ? Math.PI : 0), 0); calipers.setMatrixAt(i, M.compose(hubs[n], Q.setFromEuler(E), one)); }); wheels.instanceMatrix.needsUpdate = calipers.instanceMatrix.needsUpdate = true;
    uniforms.uLights.value.set(s.brake ? 11 : 2.6, 9);
  } };
}
