// Street furniture, lamps, signals, trees, people. props/place.js decides WHERE things go (shared/obstacles.js reads the same list); models live in props/*.js.
import * as THREE from 'three'; import { patch } from '../render/materials.js'; import { placements } from './props/place.js'; export { lampPositions } from './props/place.js';
import { Field } from './props/field.js'; import { makeAtlas } from './props/atlas.js'; import { propMaterial, updateSignals, fadeRange } from './props/material.js'; import { registerPoles } from './props/poles.js'; import { registerTrees } from './props/trees.js'; import { registerFurniture } from './props/furniture.js'; import { createPeople } from './props/people.js'; import { createLawns, poolMaterial, poolGeo, createSteam } from './props/ground.js';
export default function create(ctx) {
  const atlas = makeAtlas(ctx.renderer), mat = propMaterial(atlas), soft = propMaterial(atlas, { fade: true }), F = new Field(ctx); F.k = fadeRange.value = ctx.q.props;
  registerPoles(F, mat, mat, soft); registerTrees(F, ctx); const [gg, gm] = registerFurniture(F, mat, soft); F.type('glass', [{ geo: gg, mat: patch(gm, { lamps: false, heads: false, key: 'propglass' }), max: 120, receive: false }], { feature: 'furniture' });
  F.type('pool', [{ geo: poolGeo(), mat: poolMaterial(), max: 150, receive: false }], { feature: 'furniture' });
  const { items, paths, steam, lawns } = placements(); for (const p of items) p.at = F.add(p.n, p.x, p.y, p.z, p.ry, p.o); F.finish(); const lawn = createLawns(ctx, lawns); const people = createPeople(ctx, atlas, paths), st = createSteam(ctx, steam); ctx.propField = F; let offKey = '';
  return { update() { lawn.visible = ctx.on('lawns') && ctx.on('props'); updateSignals(ctx.trafficTime ?? ctx.time); const k = [...ctx.off].join(); F.update(k !== offKey); offKey = k; people.update(); st.update(); }, setQuality(q) { F.k = fadeRange.value = q.props; F.last.set(1e9, 0, 0); } };
}
