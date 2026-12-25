// Carriageways, pavements, bridge deck surface. Road surface lives at groundY(); pavements at +CURB.
// A/B feature names: road (whole shader), roadRipple, roadDamage, roadMarks, pavement, studs
import * as THREE from 'three'; import { G } from '../render/globals.js'; import { patch } from '../render/materials.js'; import { bakeRoad } from './road/bake.js'; import { carriagewayGeometry, carriagewayMaterial } from './road/carriageway.js'; import { pavementGeometries, pavementMaterial } from './road/pavement.js'; import { createStuds } from './road/studs.js';
export default async function create(ctx) {
  const fx = new THREE.Vector4(1, 1, 1, 0.5), shared = { ...(await bakeRoad(ctx)), rdFx: { value: fx }, rdMir: { value: null }, rdMirOn: { value: 0 } }, group = new THREE.Group(); group.name = 'road'; // rdFx: ripple strength, damage, markings, ripple density
  const roadM = carriagewayMaterial(shared), paveM = pavementMaterial(shared), plain = patch(new THREE.MeshStandardMaterial({ color: 0x3a3b3d, roughness: 0.8 }), { key: 'roadplain' });
  const road = new THREE.Mesh(carriagewayGeometry(), roadM); road.receiveShadow = true; road.renderOrder = 3; road.frustumCulled = false; group.add(road); ctx.noReflect.push(road); // drawn last of the opaque set: early-z rejects what cars, kerbs and buildings cover
  const paves = pavementGeometries().map((g) => { const m = new THREE.Mesh(g, paveM); m.receiveShadow = true; m.renderOrder = 2; group.add(m); return m; });
  // Only the main view may read the mirror: inside the mirror passes it is the bound target or belongs to another camera.
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true; const pick = (r, s, cam) => { const main = cam === ctx.camera; shared.rdMir.value = main && G.uRoadRefl.value ? G.uRoadRefl.value : none; shared.rdMirOn.value = main ? G.uRoadReflOn.value : 0; }; for (const m of [road, ...paves]) m.onBeforeRender = pick;
  const studs = createStuds(); group.add(studs); ctx.noReflect.push(studs); ctx.scene.add(group);
  return { update() {
    const r = ctx.weather.rain; fx.x = ctx.on('roadRipple') ? Math.min(1, r * 1.6) : 0; fx.w = 0.5 + 0.5 * r; fx.y = ctx.on('roadDamage') ? 1 : 0; fx.z = ctx.on('roadMarks') ? 1 : 0;
    road.material = ctx.on('road') ? roadM : plain; const pm = ctx.on('pavement') ? paveM : plain; for (const p of paves) p.material = pm; studs.visible = ctx.on('studs');
  } };
}
