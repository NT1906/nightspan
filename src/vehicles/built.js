// A drivable car made from the procedural kit in traffic/ (one draw call, one material): the city car and the armoured van. Same interface as makeHero().
import * as THREE from 'three'; import { deckSlope } from '../../shared/layout.js'; import { carGeometry } from './traffic/cars.js'; import { vehicleMaterial } from './traffic/material.js'; import { instancedVehicle } from './traffic/index.js'; import { withDentsBuilt, dentUniforms } from './dents.js';
const DIM = { city: { len: 3.1, wid: 1.62, h: 1.56 }, vault: { len: 6, wid: 2.22, h: 2.6 } }, geos = new Map(), FAR = 40;
const shape = (model) => { if (!geos.has(model)) geos.set(model, [carGeometry(model, DIM[model], true), carGeometry(model, DIM[model], false)]); return geos.get(model); };
// Metallic share and lacquer per finish; the kit's paint has no satin lacquer, so satin is a fine metallic.
const METAL = { metallic: 0.72, gloss: 0, satin: 0.45 };
export async function makeBuilt(hex, spec) {
  const [near, far] = shape(spec.model), T = DIM[spec.model], C = near.cabin, B = spec.body, dents = dentUniforms(), item = { near: near.geo, far: far.geo, material: withDentsBuilt(vehicleMaterial(C), dents), farMaterial: withDentsBuilt(vehicleMaterial(C, true), dents) };
  const wind = (C.belt + C.roof) / 2; dents.uPane.value.set(C.zf + 0.05, wind, C.zr + (spec.model === 'vault' ? 2.2 : 0), wind); dents.uSizeD.value.set(T.len / 2, wind, T.h / 1.12, 0); dents.uMirror.value.set(T.wid / 2 - 0.02, C.belt - 0.12, spec.model === 'vault' ? -2.05 : -1.05, spec.model === 'vault' ? -1.3 : -0.4);
  const root = new THREE.Group(), body = new THREE.Group(), hi = instancedVehicle(item, { hi: true, max: 1 }), lo = instancedVehicle(item, { hi: false, max: 1 }), a = [0, 0, 0.35, 0.21], col = new THREE.Color(hex), c = [col.r, col.g, col.b, METAL.metallic]; let close = true;
  root.add(body); body.add(hi.mesh, lo.mesh); hi.mesh.renderOrder = -4; lo.mesh.castShadow = true; hi.mesh.count = lo.mesh.count = 1; lo.mesh.userData.mirror = 'road'; const ctx = () => window.ctx;
  if (ctx()) { const l = ctx().noReflect; for (let i = l.length - 1; i >= 0; i--) if (l[i].userData.gone?.()) l.splice(i, 1); hi.mesh.userData.gone = () => root.userData.used && !root.parent; l.push(hi.mesh); }
  lo.mesh.onBeforeRender = (r, s, cam) => { lo.mesh.count = close && cam === ctx()?.camera ? 0 : 1; }; lo.mesh.onBeforeShadow = () => { lo.mesh.count = 1; };
  const push = () => { for (const v of [hi, lo]) { v.put(0, body.matrixWorld, a, c); v.flush(1); } };
  root.updateMatrixWorld = function (force) { const k = ctx()?.camera; close = !k || k.position.distanceTo(root.position) * (k.fov / 60) < FAR; hi.mesh.visible = close; body.visible = !ctx() || ctx().on('hero'); THREE.Object3D.prototype.updateMatrixWorld.call(this, force); for (const m of [hi.mesh, lo.mesh]) m.matrixWorld.identity(); push(); }; // the kit's shader wants the whole placement in the instance matrix
  let dive = 0.35; push();
  return { root, info: { tris: near.tris }, dents, spec, size: { L: B.L, W: B.W, tough: B.tough }, setPaint(h, finish) { col.set(h); c[0] = Math.min(0.86, col.r); c[1] = Math.min(0.86, col.g); c[2] = Math.min(0.86, col.b); c[3] = METAL[finish] ?? 0.72; push(); },
    sync(s) {
      const slope = Math.abs(s.z) < 900 ? Math.atan(-deckSlope(s.z) * Math.cos(s.h)) : 0; root.userData.used ||= !!root.parent; root.position.set(s.x, s.y, s.z); root.rotation.set(slope, -s.h, 0, 'YXZ');
      body.rotation.set((s.pitch ?? slope) - slope, 0, s.roll || 0); body.position.y = -Math.abs(Math.sin(s.roll || 0)) * 0.12; dents.uSizeD.value.w = s.h; dive = 0.35; a[0] = ((s.wheel || 0) * 0.36 / (spec.model === 'vault' ? 0.42 : 0.29)) % 6.28318; a[1] = (s.steer || 0) * 0.75; a[2] = (s.brake ? 1 : 0) + dive;
    } };
}
