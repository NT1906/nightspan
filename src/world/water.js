// Bay water at y=0. Four octaves of one precomputed wave field (slopes + squared slopes, half float, mip-mapped). Whatever the mip filter removes comes back as
// slope variance, so far water turns into long vertical light streaks (several taps of the mirror along the view plane) instead of aliasing or going flat.
import * as THREE from 'three'; import { patch } from '../render/materials.js'; import { G } from '../render/globals.js'; import { rng } from '../../shared/layout.js'; import { XS, shoreN, shoreS } from './skyline/shores.js';
// Tileable random sea: RG = slope with unit rms, BA = squared slope. Waves cluster round +x (wind) with a wide spread.
function waveField(S = 256) {
  const r = rng(5), W = []; while (W.length < 84) { const k = 2 + Math.floor(26 * r() ** 1.5), a = (r() + r() + r() - 1.5) * 1.5, kx = Math.round(k * Math.cos(a)), ky = Math.round(k * Math.sin(a)), l = Math.hypot(kx, ky); if (l < 2) continue; W.push([kx, ky, r() * 6.2832, (l ** -0.35) / l]); }
  const X = new Float32Array(S * S), Z = new Float32Array(S * S); for (const [kx, ky, p, a] of W) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const c = Math.cos(((kx * i + ky * j) / S) * 6.2831853 + p) * a; X[j * S + i] += c * kx; Z[j * S + i] += c * ky; }
  let v = 0; for (let i = 0; i < S * S; i++) { X[i] += 0.22 * X[i] * Math.abs(X[i]); v += X[i] * X[i] + Z[i] * Z[i]; } const n = 1 / Math.sqrt(v / (S * S)), d = new Uint16Array(S * S * 4), H = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < S * S; i++) { const x = X[i] * n, z = Z[i] * n; d[i * 4] = H(x); d[i * 4 + 1] = H(z); d[i * 4 + 2] = H(x * x); d[i * 4 + 3] = H(z * z); }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export default function create(ctx) {
  const m = patch(new THREE.MeshStandardMaterial({ color: 0x0a1a22, roughness: 0.3 }), { lamps: false, heads: false, key: 'water', uniforms: { uWaterRefl: G.uWaterRefl, uWaterReflMat: G.uWaterReflMat, uWaterReflOn: G.uWaterReflOn, uWave: { value: waveField() }, uSunDir: G.uSunDir, uSunColor: G.uSunColor },
    vertDefs: '', defs: /* glsl */ `uniform sampler2D uWaterRefl, uWave; uniform mat4 uWaterReflMat; uniform float uWaterReflOn; uniform vec3 uSunDir, uSunColor;
      vec2 wS; vec2 wVar; // resolved slope, unresolved variance (x,z)
      void wave(vec2 p, float L, float a, float amp, float speed, float bias) { float c = cos(a), s = sin(a); vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y) / L; q.x -= uTime * speed / L; vec4 t = texture2D(uWave, q, bias); vec2 v = max(t.zw - t.xy * t.xy, 0.0) * amp * amp; wS += amp * vec2(c * t.x - s * t.y, s * t.x + c * t.y); wVar += vec2(c * c * v.x + s * s * v.y, s * s * v.x + c * c * v.y); }`,
    post: /* glsl */ `{
      vec2 p = vFrW.xz; vec3 V = cameraPosition - vFrW; float dist = length(V); V /= dist; wS = vec2(0.0); wVar = vec2(0.0);
      // wind patches: broad calm and ruffled areas drifting slowly; calmer in the lee of the shores
      float g1 = texture2D(uWave, p / 3100.0 + vec2(uTime * 0.0006, 0.31)).x, g2 = texture2D(uWave, p.yx / 1130.0 + vec2(0.17, uTime * 0.0011)).y; float wind = clamp(0.92 + 0.34 * g1 + 0.42 * g2, 0.28, 1.7);
      float fb = 0.6 + 1.6 * smoothstep(0.03, 0.3, dist * 0.0012) * smoothstep(0.06, 0.3, V.y); // seen from above, waves near the pixel size become roughness early, or they read as blocks
      wave(p, 390.0, 0.5, 0.016, 4.6, 0.0); wave(p, 91.0, 0.12, 0.028 * mix(1.0, wind, 0.5), 2.7, 0.5); wave(p + wS * 9.0, 23.0, 0.95, 0.043 * wind, 1.5, fb); wave(p + wS * 3.0, 6.1, 0.34, 0.052 * wind, 0.85, fb + 0.4);
      wVar += 0.0014 * wind * wind + uRain * 0.0016;
      vec2 h = normalize(-V.xz + 1e-5); float sig = 0.8 * sqrt(dot(wVar, h * h)), lat = sqrt(dot(wVar, h.yx * h.yx)); // spread along / across the line of sight
      vec3 acc = vec3(0.0); float wsum = 0.0, Fm = 0.0, cosV = max(V.y, 0.004); vec2 pu = vec2(-1.0); vec3 sky = vec3(0.0);
      for (int i = 0; i < 7; i++) { float t = (float(i) - 2.6) * 0.62; vec2 s = wS - h * (t * sig); vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); float nv = dot(n, V); if (nv < 0.002) continue;
        vec3 R = 2.0 * nv * n - V; R.y = abs(R.y) + 0.004; float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0), w = exp(-0.5 * t * t) * min(nv / cosV, 6.0);
        vec3 c; vec4 rp = uWaterReflMat * vec4(vFrW + R * 420.0, 1.0); vec2 uv = rp.xy / max(rp.w, 1e-3); vec2 o = max(abs(uv - 0.5) - 0.5, 0.0); float outw = uWaterReflOn > 0.5 && rp.w > 0.0 ? smoothstep(0.02, 0.30, o.x + o.y) : 1.0;
        if (outw < 1.0) c = textureLod(uWaterRefl, clamp(uv, 0.003, 0.997), clamp(0.5 + log2(1.0 + sig * 22.0), 0.0, 2.8)).rgb;
        if (outw > 0.0) { vec3 Rv = normalize((viewMatrix * vec4(R, 0.0)).xyz), e = vec3(0.0);
          #ifdef USE_ENVMAP
          e = getIBLRadiance(Rv, Rv, 0.12);
          #endif
          c = outw >= 1.0 ? e : mix(c, e, outw); }
        acc += c * F * w; Fm += F * w; wsum += w; }
      acc /= max(wsum, 1e-4); Fm /= max(wsum, 1e-4);
      vec3 amb = vec3(0.1);
      #ifdef USE_ENVMAP
      amb = getIBLIrradiance(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * RECIPROCAL_PI;
      #endif
      vec3 body = (amb + uSunColor * max(uSunDir.y, 0.0) * 0.12) * vec3(0.015, 0.034, 0.041) * (1.0 + 1.6 * clamp(wS.x * 3.0 + 0.1, 0.0, 0.5));
      vec3 col = acc + body * (1.0 - Fm);
      // sun glitter from the slope distribution
      vec3 H = normalize(V + uSunDir); vec2 sh = -H.xz / max(H.y, 0.05) - wS; vec2 sv = wVar + 0.0012; float pd = exp(-0.5 * dot(sh * sh, 1.0 / sv)) / (6.2832 * sqrt(sv.x * sv.y)); float Fs = 0.02 + 0.98 * pow(1.0 - clamp(dot(H, V), 0.0, 1.0), 5.0);
      col += uSunColor * min(Fs * pd / (4.0 * max(cosV, 0.05) * pow(max(H.y, 0.2), 4.0)), 24.0) * step(0.0, uSunDir.y);
      // foam round the bridge piers and a soft dark contact line under the quay
      vec2 pq = vec2(abs(p.x) - 18.5, abs(p.y) - 450.0), pd2 = max(abs(pq) - vec2(4.6, 5.6), 0.0); float fm = smoothstep(3.4, 0.0, length(pd2)) * smoothstep(-0.2, 1.4, g2 + texture2D(uWave, p / 9.0 + uTime * 0.02).x); col = mix(col, (amb * 0.55 + uLamp * vec3(0.05, 0.04, 0.03)), fm * 0.6);
      gl_FragColor.rgb = col; }` });
  // Strip between the two shorelines (same samples as skyline/land.js), then open ocean to the west that runs past the far plane so there is no gap under the horizon.
  const pos = [], idx = [], X = XS.filter((x) => x <= 5800); for (const x of X) pos.push(x, 0, shoreN(x) - 1.5, x, 0, shoreS(x) + 1.5); for (let i = 0; i < X.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
  const x0 = X[0], ocean = new THREE.BufferGeometry(); ocean.setAttribute('position', new THREE.Float32BufferAttribute([x0, 0, shoreN(x0), x0, 0, shoreS(x0), -70000, 0, -60000, -70000, 0, 60000], 3)); ocean.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); ocean.setIndex([0, 2, 1, 1, 2, 3]);
  const far = m.clone(); patchFar(m, far);
  for (const [q, mt] of [[g, m], [ocean, far]]) { const w = new THREE.Mesh(q, mt); w.name = 'water'; w.renderOrder = 1; w.frustumCulled = q === g; ctx.scene.add(w); ctx.noReflect.push(w); }
  return { update() {} };
}
// same shader, but depth is pinned just inside the far plane so the ocean reaches the horizon
function patchFar(src, dst) { dst.onBeforeCompile = (sh, r) => { src.onBeforeCompile(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);'); }; const k = src.customProgramCacheKey(); dst.customProgramCacheKey = () => `${k}|far`; dst.fog = false; }
