// ctx.weather = {wet, rain, fog(mult)} -> shared uniforms, then the effects in weather/*.js.
// Features for ctx.on(): weatherfx (all of them), halos, beams, rain, splashes, spray, mist (a failing effect is logged and skipped).
import * as THREE from 'three'; import { G } from './globals.js'; import { W, noiseTexture } from './weather/common.js';
import halos from './weather/halos.js'; import rain from './weather/rain.js'; import mist from './weather/mist.js';
// Lightning (ctx.flash = {k: 0..1, az}, set by the effects feature) is added on top of values that sky.js owns. Each one remembers what it last wrote: when somebody else has changed the value since, that is the new base.
const held = (o, keys) => { const last = [], base = []; return (mul, add) => keys.forEach((k, i) => { if (o[k] !== last[i]) base[i] = o[k]; last[i] = o[k] = base[i] * mul + (add ? add[i] : 0); }); };
export default function create(ctx) {
  const rgb = ['r', 'g', 'b'], fog = held(G.uFogColor.value, rgb), bounce = held(G.uBounce.value, ['x', 'y', 'z']), amb = held(G.uAmbI, ['value']), env = held(ctx.scene, ['environmentIntensity']); let lit = false;
  const flash = (k) => { if (k <= 0 && !lit) return; lit = k > 0; fog(1, [0.07 * k, 0.088 * k, 0.13 * k]); bounce(1, [0.35 * k, 0.42 * k, 0.56 * k]); amb(1 + 2.2 * k); env(1 + 1.4 * k); };
  W.uNoise.value = noiseTexture(); const fx = []; for (const [n, f] of [['mist', mist], ['halos', halos], ['rain', rain]]) try { fx.push(f(ctx)); } catch (e) { console.error(`[weather ${n}]`, e); }
  const last = new THREE.Vector3(), d = new THREE.Vector3(), V = W.uCamV.value;
  return { update(dt) {
    const w = ctx.weather, c = ctx.camera, lamp = G.uLamp.value, S = G.uSunDir.value, h = ctx.vehicles[0]; flash(ctx.flash?.k || 0); G.uWet.value = w.wet; G.uRain.value = w.rain; c.updateMatrixWorld();
    G.uFogDensity.value = (ctx.baseFog || 0.0003) * w.fog * (1 + 0.5 * Math.max(0, w.fog - 2)) * (1 + 1.1 * w.rain ** 2 + 0.6 * w.rain ** 4); const inCity = Math.min(1, Math.max(0, (Math.abs(c.position.z) - 860) / 160)); G.uFogLow.value = 4 - 3.3 * inCity;
    G.uFogSunDir.value.copy(S); G.uFogSunCol.value.copy(G.uSunColor.value).multiplyScalar(0.11 * (1 - 0.85 * Math.min(1, Math.max(0, (S.y - 0.15) / 0.5))) / Math.max(1, w.fog * 0.8));
    if (lit && G.uSunColor.value.r < 0.01) { const { k, az } = ctx.flash; G.uFogSunDir.value.set(Math.cos(az), 0.16, Math.sin(az)).normalize(); G.uFogSunCol.value.setRGB(0.55 * k, 0.62 * k, 0.9 * k); } // the part of the sky with the storm cell in it glows most
    W.uHaze.value = Math.min(2.2, 0.45 + 0.4 * w.fog + 0.45 * w.rain); W.uPx.value = 2 * Math.tan(c.fov * Math.PI / 360) / G.uRes.value.y; W.uT.value = ctx.time % 3600; c.getWorldDirection(W.uFwd.value);
    W.uAmb.value.copy(G.uFogColor.value).multiplyScalar(1.15); W.uAmb.value.r += G.uFogGlow.value.r * 0.3; W.uAmb.value.g += G.uFogGlow.value.g * 0.3; W.uAmb.value.b += G.uFogGlow.value.b * 0.3;
    // Camera velocity slants the streaks. Close to the hero the camera rides along with it (also true for the fixed benchmark cameras).
    if (h?.hero && c.position.distanceTo(ctx.focus) < 15) d.set(h.vx || 0, 0, h.vz || 0); else if (ctx.cut || dt <= 0) d.set(0, 0, 0); else d.subVectors(c.position, last).divideScalar(dt).clampLength(0, 90);
    if (h?.hero) W.uHero.value.set(h.x, h.y, h.z, h.h); last.copy(c.position); ctx.cut ? V.copy(d) : V.lerp(d, Math.min(1, dt * 8)); for (const f of fx) f.update(lamp); if (!ctx.on('weatherfx')) for (const m of fx.flatMap((f) => f.meshes)) m.visible = false;
  } };
}
