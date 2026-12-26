// Sky, sun, environment map and time-of-day presets. ctx.setEnv(name) switches preset.
// Each preset's HDRI is graded once on the GPU into (a) the visible sky (G.uSkyMap, drawn by a dome behind everything, with the same frFog haze as the world so the horizon always matches)
// and (b) an environment map with the sun removed (the directional light supplies it), dark ground below the horizon and a band of city light.
import * as THREE from 'three'; import { loadSkyTexture } from './post/hdr.js'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { G } from './globals.js'; import { FOG_GLSL, SKY_GLSL } from './materials.js';
const D = Math.PI / 180, dir = (az, el) => [Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D)]; // az: 0 = -z (downtown), 90 = +x, 180 = +z
// hdrSun: azimuth atan2(z,x) of the sun in the file. az: where that sun (or its afterglow) goes. shift: raise the picture by n degrees. mix: 0 = HDRI colours, 1 = painted gradient modulated by the HDRI's clouds.
// Colours are linear radiance; fog must be close to the sky just above the horizon. key: usual brightness of the picture, where exposure adaptation (post/adapt.js) is neutral.
G.uStorm ||= { value: 0 }; // 0 clear .. 1 closed cloud, follows the weather
export const PRESETS = {
  day: { key: 0.128, hdr: 'kloofendal_48d_partly_cloudy_puresky', hdrSun: 34.2, az: 172, shift: 0, sun: dir(172, 47), sunColor: 0xffedd2, sunI: 10, lamp: 0, amb: 0.98, exposure: 1.5, storm: 1, // the sun stands almost in line with the avenues: they get a sunlit side, a shaded side and long diagonal shadow edges
    mix: 0, gain: 0.78, sat: 1.12, clampSky: 14, clampEnv: 2.2, ground: [0.22, 0.215, 0.2], city: [0, 0, 0], fog: [0.27, 0.36, 0.52], glow: [0, 0, 0], dens: 0.00008, bounce: [3.75, 3.8, 3.95], bounceDir: 0.3 },
  sunset: { key: 0.047, hdr: 'belfast_sunset_puresky', hdrSun: 37.7, az: 184.5, shift: 6.5, sun: dir(184.5, 9), sunColor: 0xff8a45, sunI: 4.2, lamp: 0.35, exposure: 1, storm: 0.3,
    mix: 0, gain: 0.15, sat: 1.35, clampSky: 1.7, clampEnv: 1.3, ground: [0.03, 0.025, 0.028], city: [0.04, 0.025, 0.012], fog: [0.2, 0.12, 0.095], glow: [0.01, 0.006, 0.003], dens: 0.00022, bounce: [0.16, 0.1, 0.07] },
  dusk: { key: 0.054, hdr: 'qwantani_dusk_2_puresky', hdrSun: 38.2, az: -34, shift: -3, sun: dir(-34, 12), sunColor: 0x7d9be0, sunI: 0, lamp: 1, amb: 1.6, exposure: 1.15,
    mix: 1, clouds: 0.62, zen: [0.0035, 0.018, 0.07], mid: [0.007, 0.044, 0.142], low: [0.03, 0.09, 0.195], warm: [0.5, 0.215, 0.085], warmH: 5,
    gain: 0.3, sat: 1.1, clampSky: 4, clampEnv: 1.5, ground: [0.012, 0.012, 0.015], city: [0.3, 0.19, 0.1], fog: [0.048, 0.075, 0.125], glow: [0.05, 0.03, 0.016], dens: 0.00026, bounce: [0.36, 0.25, 0.16] },
  night: { key: 0.046, hdr: 'qwantani_night_puresky', hdrSun: 0, az: 0, shift: 0, sun: dir(140, 40), sunColor: 0x8fa8d8, sunI: 0, lamp: 1, amb: 2.2, exposure: 1.2,
    mix: 1, clouds: 0.55, zen: [0.0035, 0.0055, 0.012], mid: [0.0075, 0.0095, 0.0175], low: [0.026, 0.023, 0.026], warm: [0.075, 0.05, 0.033], warmH: 14,
    gain: 0.02, sat: 1, clampSky: 1, clampEnv: 1, ground: [0.012, 0.009, 0.006], city: [0.3, 0.19, 0.1], fog: [0.017, 0.019, 0.027], glow: [0.034, 0.021, 0.011], dens: 0.0003, bounce: [0.3, 0.21, 0.14] },
  overcast: { key: 0.088, hdr: 'kloofendal_overcast_puresky', hdrSun: 29.4, az: -25, shift: 0, sun: dir(-25, 40), sunColor: 0xdfe6ee, sunI: 0, lamp: 0.28, lampI: 0.28, exposure: 2.15,
    mix: 0, gain: 0.27, sat: 0.7, clampSky: 0.6, clampEnv: 0.8, ground: [0.05, 0.052, 0.055], city: [0.03, 0.02, 0.012], fog: [0.17, 0.185, 0.2], glow: [0.004, 0.003, 0.002], dens: 0.0006, bounce: [0.42, 0.45, 0.5] },
};
const BAKE = /* glsl */ `varying vec2 u; uniform sampler2D tS, tRow; uniform float uYaw, uShift, uMix, uClouds, uGain, uSat, uClamp, uAz, uWarmH, uEnv, uDens; uniform vec3 uZen, uMid, uLow, uWarm, uGround, uCity, uFog;
float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); } float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
void main(){
  float el = (u.y - .5) * 180., ph = (u.x - .5) * 6.2831853, e = max(el, 0.);
  vec2 su = vec2(fract(u.x - uYaw), clamp((max(el, -1.) - uShift) / 180. + .5, 0.001, .999)); vec3 s = textureLod(tS, su, 0.).rgb;
  float L = max(lum(s), 1e-4), row = max(texture2D(tRow, vec2(.5, su.y)).r, 1e-4), rel = clamp(L / row, .25, 4.);
  vec3 a = mix(vec3(L), s, uSat) * uGain;
  vec3 g = mix(uLow, uMid, 1. - exp(-e / 11.)); g = mix(g, uZen, 1. - exp(-pow(e / 48., 1.4) * 1.6));
  float daz = abs(mod(ph - uAz + 3.14159265, 6.2831853) - 3.14159265), near = exp(-daz * daz * .9);
  float wm = (.16 + .84 * near) * (exp(-e / uWarmH) * .8 + .2 * exp(-e / (uWarmH * 2.6))); g = mix(g, uWarm, clamp(wm, 0., .92));
  float cl = pow(rel, uClouds); g *= mix(1., cl, smoothstep(0., 9., e)); g += uWarm * near * .22 * max(cl - 1., 0.) * smoothstep(3., 12., e) * exp(-e / 26.);
  vec3 c = max(mix(a, g, uMix), 0.); float cl0 = max(lum(c), 1e-4), over = clamp(log2(cl0 / uClamp) * .5 + .5, 0., 1.); c = mix(c, vec3(cl0) * vec3(1.05, 1., .86), over * .55) * min(1., uClamp / cl0);
  if (uEnv > .5) {
    c = mix(uFog, c, exp(-uDens / .012 / max(sin(e * .0174533), .004)));
    vec2 q = floor(vec2(ph * 90., el * 2.2)); float toCity = smoothstep(1.25, .5, abs(mod(ph + 1.5707963 + 3.14159265, 6.2831853) - 3.14159265)), top = 3. + 5. * h1(vec2(floor(ph * 22.), 1.));
    if (el > 0. && el < top) c = mix(c, uFog * .5 + uCity * step(.55, h1(q)) * 2.2, .7 * toCity);
    c = mix(c, uGround, smoothstep(.6, -.6, el));
  }
  gl_FragColor = vec4(c, 1.);
}`;
export default function create(ctx) {
  const { scene, renderer } = ctx, pm = new THREE.PMREMGenerator(renderer), cache = new Map();
  // --- sun: light 0 = crisp map around the player; light 1 is black and only carries the wide map (read by patch()) ---
  const mk = (half, far, bias, nb) => { const l = new THREE.DirectionalLight(0xffffff, 0), c = l.shadow.camera; l.castShadow = true; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = far; l.shadow.bias = bias; l.shadow.normalBias = nb; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; l.half = half; scene.add(l, l.target); return l; };
  const sun = mk(38, 900, -0.00012, 0.035), wide = mk(250, 1500, -0.0005, 0.25); ctx.sun = sun; ctx.sunWide = wide;
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), P = new THREE.Vector3(), F = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function place(l, p, d) { // snap the map to whole texels in light space so shadow edges never crawl
    const s = G.uSunDir.value, t = (2 * l.half) / l.shadow.mapSize.x; X.crossVectors(UP, s).normalize(); Y.crossVectors(s, X); const a = Math.round(p.dot(X) / t) * t, b = Math.round(p.dot(Y) / t) * t, c = Math.round(p.dot(s));
    l.target.position.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(s, c); l.position.copy(l.target.position).addScaledVector(s, d); l.target.updateMatrixWorld(); l.updateMatrixWorld(); l.shadow.needsUpdate = true;
  }
  // --- visible sky ---
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: G,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 1000., 1.); gl_Position = vec4(p.xy, p.w * .999999, p.w); }',
    fragmentShader: `varying vec3 vD; uniform float uTime, uWet, uRain, uLamp, uStorm;\n${FOG_GLSL}\n${SKY_GLSL}\nvoid main(){ vec3 d = normalize(vD), s = frSky(d); if (uStorm > 0.) { float l = dot(s, vec3(.2126, .7152, .0722)); s = mix(s, vec3(.93, 1., 1.08) * (.10 + .22 * l / (l + .5) + .05 * d.y), uStorm); } gl_FragColor = vec4(frFog(s, cameraPosition + d * 2800.), 1.); }` }));
  dome.name = 'sky'; dome.frustumCulled = false; dome.renderOrder = 1000; dome.matrixAutoUpdate = false; scene.add(dome); ctx.skyDome = dome;
  // --- grading ---
  const U = Object.fromEntries('tS tRow uYaw uShift uMix uClouds uGain uSat uClamp uAz uWarmH uEnv uDens uZen uMid uLow uWarm uGround uCity uFog'.split(' ').map((k) => [k, { value: null }]));
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: U, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: BAKE }));
  async function bake(p) {
    const { sky: t, row, width: W } = await loadSkyTexture(renderer, p.hdr), V = (a) => new THREE.Vector3(...(a || [0, 0, 0])), az = (p.az - 90) * D;
    const vals = { tS: t, tRow: row, uYaw: (az - p.hdrSun * D) / (2 * Math.PI), uShift: p.shift, uMix: p.mix, uClouds: p.clouds || 0, uGain: p.gain, uSat: p.sat, uAz: az, uWarmH: p.warmH || 5, uDens: p.dens, uZen: V(p.zen), uMid: V(p.mid), uLow: V(p.low), uWarm: V(p.warm), uGround: V(p.ground), uCity: V(p.city), uFog: V(p.fog) }; for (const k in vals) U[k].value = vals[k];
    const old = renderer.getRenderTarget(), pass = (w, env, cl) => { const rt = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, depthBuffer: false }); rt.texture.mapping = THREE.EquirectangularReflectionMapping; rt.texture.wrapS = THREE.RepeatWrapping; U.uEnv.value = env; U.uClamp.value = cl; renderer.setRenderTarget(rt); quad.render(renderer); return rt; };
    const sky = pass(W, 0, p.clampSky), eq = pass(1024, 1, p.clampEnv); renderer.setRenderTarget(old); const env = pm.fromEquirectangular(eq.texture); eq.dispose(); t.dispose(); row.dispose();
    return { sky, env };
  }
  const prev = scene.onBeforeRender; scene.onBeforeRender = (r, s, cam, t) => { prev?.call(scene, r, s, cam, t); G.uLite.value = cam === ctx.camera ? 0 : 1; };
  let want = '';
  ctx.setEnv = async (name, standIn = false) => { // standIn: this preset's light with a sky that is already here (warm-up)
    const n = PRESETS[name] ? name : 'dusk', p = PRESETS[n]; want = n; if (!cache.has(n) && !(standIn && cache.size)) { const b = bake(p); cache.set(n, b); b.catch(() => cache.delete(n)); /* a failed download may be tried again */ } const c = await (cache.get(n) || cache.values().next().value); if (want !== n) return;
    for (const [k, v] of cache) if (k !== n && cache.size > 5) { cache.delete(k); v.then((o) => { o.sky.dispose(); o.env.dispose(); }); } // a preset stays in memory once it has been used (about 20 MB each)
    ctx.envName = name; ctx.preset = p; G.uSkyMap.value = c.sky.texture; scene.background = null; scene.environment = c.env.texture; scene.environmentIntensity = 1;
    G.uSunDir.value.set(...p.sun).normalize(); sun.color.set(p.sunColor); sun.intensity = p.sunI; wide.intensity = 0; G.uSunColor.value.set(p.sunColor).multiplyScalar(p.sunI); G.uSunOn.value = p.sunI > 0 ? 1 : 0; tick = 0;
    G.uLamp.value = p.lamp; G.uFogColor.value.setRGB(...p.fog); G.uFogGlow.value.setRGB(...p.glow); G.uBounce.value.set(...p.bounce); G.uAmbI.value = p.amb ?? 1; G.uBounceDir.value.set(-p.sun[0], 0, -p.sun[2]).normalize().multiplyScalar(p.bounceDir || 0); G.uAmbE.value = 3 * p.fog[1]; ctx.baseFog = p.dens; ctx.exposure = p.exposure;
  };
  let tick = 0, stormy = false; const SUN = new THREE.Color(), GREY = new THREE.Color(0.2, 0.22, 0.245);
  // Rain under a blue sky looks wrong: with p.storm the weather closes the clouds (grey sky, weak sun, more even light) without baking another preset.
  function storm(p) {
    const w = ctx.weather, s = p.storm ? p.storm * Math.min(1, Math.max(0, w.rain * 1.25 + Math.max(0, w.fog - 2) * 0.12)) : 0; G.uStorm.value = s; if (!s && !stormy) return; stormy = s > 0;
    const k = 1 - 0.93 * s; sun.intensity = p.sunI * k; G.uSunColor.value.copy(SUN.set(p.sunColor)).multiplyScalar(p.sunI * k); G.uFogColor.value.setRGB(...p.fog).lerp(GREY, s); G.uBounce.value.set(...p.bounce).multiplyScalar(1 - 0.72 * s); G.uAmbI.value = (p.amb ?? 1) * (1 + 0.2 * s); G.uBounceDir.value.set(-p.sun[0], 0, -p.sun[2]).normalize().multiplyScalar((p.bounceDir || 0) * (1 - s)); ctx.exposure = p.exposure * (1 + 0.3 * s);
  }
  return { update() {
    const p = ctx.preset; if (!p) return; storm(p); G.uSunSoft.value = ctx.q.softSun && ctx.on('softSun') ? 1 : 0; G.uLampI.value = ctx.on('lampLight') ? p.lampI ?? 1 : 0; const on = p.sunI > 0 && ctx.on('sunShadow'); G.uSunOn.value = p.sunI > 0 ? (on ? 2 : 1) : 0; if (!on) return;
    for (const l of [sun, wide]) { const m = l.shadow.map; if (m && m.texture.format !== THREE.RedFormat) { m.dispose(); m.texture.format = THREE.RedFormat; } } // three adds a colour image nobody reads: one channel instead of four, a third less memory and bandwidth
    ctx.camera.getWorldDirection(F); F.y = 0; F.normalize(); const near = P.copy(ctx.focus).distanceTo(ctx.camera.position) < 60; place(sun, near ? P.addScaledVector(F, 20) : P, 450);
    if (tick++ % 3 === 0 || ctx.cut) place(wide, P.set(ctx.camera.position.x, Math.min(ctx.camera.position.y, 40), ctx.camera.position.z).addScaledVector(F, near ? 130 : 200), 800);
  }, setQuality(q) { for (const l of [sun, wide]) { const n = (l === wide && q.shadowWide) || q.shadow; l.shadow.mapSize.set(n, n); l.shadow.map?.dispose(); l.shadow.map = null; l.shadow.needsUpdate = true; } tick = 0; } };
}
