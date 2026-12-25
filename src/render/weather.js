// ctx.weather = {wet, rain, fog(mult)} -> shared uniforms, then the effects in weather/*.js.
// Features for ctx.on(): weatherfx (all of them), halos, beams, rain, splashes, spray, mist (a failing effect is logged and skipped).
import * as THREE from 'three'; import { G } from './globals.js'; import { W, noiseTexture } from './weather/common.js';
import halos from './weather/halos.js'; import rain from './weather/rain.js'; import mist from './weather/mist.js';
export default function create(ctx) {
  W.uNoise.value = noiseTexture(); const fx = []; for (const [n, f] of [['mist', mist], ['halos', halos], ['rain', rain]]) try { fx.push(f(ctx)); } catch (e) { console.error(`[weather ${n}]`, e); }
  const last = new THREE.Vector3(), d = new THREE.Vector3(), V = W.uCamV.value;
  return { update(dt) {
    const w = ctx.weather, c = ctx.camera, lamp = G.uLamp.value, S = G.uSunDir.value, h = ctx.vehicles[0]; G.uWet.value = w.wet; G.uRain.value = w.rain; c.updateMatrixWorld();
    G.uFogDensity.value = (ctx.baseFog || 0.0003) * w.fog * (1 + 0.5 * Math.max(0, w.fog - 2)) * (1 + 1.1 * w.rain ** 2 + 0.6 * w.rain ** 4); const inCity = Math.min(1, Math.max(0, (Math.abs(c.position.z) - 860) / 160)); G.uFogLow.value = 4 - 3.3 * inCity;
    G.uFogSunDir.value.copy(S); G.uFogSunCol.value.copy(G.uSunColor.value).multiplyScalar(0.11 * (1 - 0.85 * Math.min(1, Math.max(0, (S.y - 0.15) / 0.5))) / Math.max(1, w.fog * 0.8));
    W.uHaze.value = Math.min(2.2, 0.45 + 0.4 * w.fog + 0.45 * w.rain); W.uPx.value = 2 * Math.tan(c.fov * Math.PI / 360) / G.uRes.value.y; W.uT.value = ctx.time % 3600; c.getWorldDirection(W.uFwd.value);
    W.uAmb.value.copy(G.uFogColor.value).multiplyScalar(1.15); W.uAmb.value.r += G.uFogGlow.value.r * 0.3; W.uAmb.value.g += G.uFogGlow.value.g * 0.3; W.uAmb.value.b += G.uFogGlow.value.b * 0.3;
    // Camera velocity slants the streaks. Close to the hero the camera rides along with it (also true for the fixed benchmark cameras).
    if (h?.hero && c.position.distanceTo(ctx.focus) < 15) d.set(h.vx || 0, 0, h.vz || 0); else if (ctx.cut || dt <= 0) d.set(0, 0, 0); else d.subVectors(c.position, last).divideScalar(dt).clampLength(0, 90);
    if (h?.hero) W.uHero.value.set(h.x, h.y, h.z, h.h); last.copy(c.position); ctx.cut ? V.copy(d) : V.lerp(d, Math.min(1, dt * 8)); for (const f of fx) f.update(lamp); if (!ctx.on('weatherfx')) for (const m of fx.flatMap((f) => f.meshes)) m.visible = false;
  } };
}
