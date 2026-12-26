// Painted steel / board-marked concrete / timber / cable wrap in ONE shader (picked by vertex attribute aM) so the whole structure stays at a few draw calls.
import * as THREE from 'three'; import { patch } from '../../render/materials.js'; import { WALL_GLSL, wallSet } from '../buildings/wallset.js'; import { BRIDGE as B } from '../../../shared/layout.js';
// Tileable multi-channel value noise with mipmaps: cheaper than arithmetic noise and it antialiases itself with distance.
export function noiseTexture(S = 256) {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, d = new Uint8Array(S * S * 4), lat = (n) => Float32Array.from({ length: n * n }, rnd), sm = (t) => t * t * (3 - 2 * t);
  const lay = [[4, 5], [16, 3], [32, 3], [8, 6]].map(([f, o]) => Array.from({ length: o }, (_, i) => [f << i, lat(f << i)]).filter(([n]) => n <= S));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 4; c++) { let v = 0, a = 1, w = 0; for (const [n, L] of lay[c]) { const X = (x / S) * n, Y = (y / S) * n, i = X | 0, j = Y | 0, u = sm(X - i), t = sm(Y - j), g = (p, q) => L[(q % n) * n + (p % n)]; v += a * ((g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - t) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * t); w += a; a *= 0.55; } d[(y * S + x) * 4 + c] = Math.max(0, Math.min(255, ((v / w - 0.5) * 1.5 + 0.5) * 255)); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
const DECK = /* glsl */ `float bDeck(float z){ return 4.0 + ${(B.rise / 2).toFixed(2)} * (1.0 + cos(3.14159265 * clamp(z, -900.0, 900.0) / 900.0)); }`;
export function structureMaterial(renderer, uN, uWash, bay, lite = false) { // lite: far members, no bolts / bump / headlights / secondary noise
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
  return patch(m, {
    key: (bay ? 'bridgeBay' : 'bridgeStat') + lite, heads: bay && !lite, canyon: false, lamps: bay || !lite, uniforms: { ...(lite ? {} : { tW: { value: wallSet(renderer) } }), uN: { value: uN }, uWash },
    vertDefs: `attribute vec4 aE; attribute float aM; varying vec4 vE; varying float vM; ${DECK}`,
    // Close to the shore the deck is only 4 m above the water: squash the truss so it stays clear of it.
    vert: `vE = aE; vM = aM; ${bay ? 'if (position.y < -0.7) { float bk = clamp((bDeck(frW.z) - 2.1) / 8.0, 0.2, 1.0); transformed.y = -0.7 + (position.y + 0.7) * bk; frW = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vFrW = frW.xyz; }' : ''}`,
    defs: /* glsl */ `varying vec4 vE; varying float vM; uniform sampler2D uN; uniform float uWash; ${DECK} ${lite ? '' : WALL_GLSL} float bRust, bH, bGr; vec3 bPh = vec3(0.0); vec4 bA, bB, bS; vec3 bNw;
      float bLine(float d, float w){ float f = fwidth(d) + 1e-5; return clamp((w - abs(d)) / f + 0.5, 0.0, 1.0) * clamp(w * 2.0 / f, 0.0, 1.0); }`,
    color: /* glsl */ `{
      bNw = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz); vec3 an = abs(bNw); vec2 q = an.y > max(an.x, an.z) ? vFrW.xz : an.x > an.z ? vFrW.zy : vFrW.xy; float wall = 1.0 - smoothstep(0.6, 0.9, an.y);
      bA = texture2D(uN, q * 0.021); bB = ${lite ? 'bA.gbar' : 'texture2D(uN, q * 0.23 + 0.37)'}; bS = texture2D(uN, vec2(q.x * 0.085 + bA.r * 0.04, q.y * 0.009)); bH = 0.0; bRust = 0.0;
      float eU = vE.z - abs(vE.x), eV = vE.w - abs(vE.y), px = fwidth(vE.x) + fwidth(vE.y); float str = mix(bB.r, bS.g, wall);
      if (vM < 0.5 || vM > 5.5) { // painted steel
        float big = smoothstep(0.35, 1.2, vE.w); vec3 c = diffuseColor.rgb;
        c *= mix(0.92, 1.07, bA.r); c = mix(c, c * vec3(1.1, 1.09, 1.03) + 0.012, smoothstep(0.5, 0.64, bA.a) * 0.4 * step(0.2, vE.w) * step(vE.z, 900.0));                // repainted patches, chalking
        c *= 1.0 - 0.22 * smoothstep(0.46, 0.8, str) * smoothstep(0.3, 0.7, bA.b) * wall * smoothstep(0.1, 0.6, vE.w);                                                                        // run-off streaks
        float joint = (exp(-max(eU, 0.0) * 2.2) * 0.3 + exp(-max(eV, 0.0) * 14.0) * 0.1) * step(0.12, vE.w); bRust = (vM > 5.5 ? 0.45 : ${lite ? '0.22' : '1.0'}) * smoothstep(0.7, 0.86, bB.g * 0.55 + bA.b * 0.4 + joint + (str - 0.5) * 0.25);
        c = mix(c, mix(vec3(0.115, 0.048, 0.022), vec3(0.2, 0.085, 0.032), bB.b), bRust * 0.85);
        ${lite ? '' : `{ vec4 D = wallTex(4.0, q, dFdx(q), dFdy(q), 3.0); float ru = smoothstep(0.3, 0.75, D.w) * smoothstep(0.42, 0.6, bA.b + 0.12 * joint); c *= max(1.0 + (D.x - 1.0) * 1.3, 0.2); c = mix(c, vec3(0.19, 0.078, 0.03) * D.x, ru * 0.85); bRust = max(bRust, ru * 0.8); bPh = an.y > max(an.x, an.z) ? vec3(D.y, 0.0, D.z) : an.x > an.z ? vec3(0.0, D.z, D.y) : vec3(D.y, D.z, 0.0); }`} // photographed paint: scratches, chips, rust runs
        // plate seams + bolt rows on big faces, a single row on slender members; both vanish before they can alias
        float pv = mod(vE.x + 3.0, 6.0) - 3.0, seam = bLine(pv, 0.018) * big, lap = smoothstep(0.34, 0.3, abs(pv)) * big; c *= 1.0 - 0.45 * seam; bH += lap * 0.012 - seam * 0.01;
        ${lite ? '' : `float fb = clamp(1.6 - px * 26.0, 0.0, 1.0); if (fb > 0.0 && vE.z < 900.0) {
          vec2 g1 = vec2(mod(vE.x, 0.24) - 0.12, eV - 0.11), g2 = vec2(abs(pv) - 0.17, mod(vE.y, 0.24) - 0.12); float r = min(length(g1), mix(1.0, length(g2), step(0.6, vE.w)));
          float bolt = smoothstep(0.036, 0.026, r) * fb * step(0.13, vE.w); bH += bolt * 0.016; c *= 1.0 - 0.3 * fb * smoothstep(0.055, 0.036, r) * (1.0 - bolt) * step(0.13, vE.w); }`}
        diffuseColor.rgb = c;
      } else if (vM < 1.5) { // concrete: lift joints, panel joints, tie holes, weeping, tidal band
        vec3 c = diffuseColor.rgb * mix(0.74, 1.16, bA.r) * mix(0.9, 1.08, bB.b); float up = smoothstep(0.7, 0.9, bNw.y);
        ${lite ? '' : `{ vec4 D = wallTex(8.0, q, dFdx(q), dFdy(q), 5.0); c *= max(1.0 + (D.x - 1.0) * 0.8, 0.25) * mix(vec3(1.0), wallHue(D.w), 0.5); bPh = 1.1 * (an.y > max(an.x, an.z) ? vec3(D.y, 0.0, D.z) : an.x > an.z ? vec3(0.0, D.z, D.y) : vec3(D.y, D.z, 0.0)); }`} // the grain of the form boards
        { float lift = floor((vFrW.y + 1.2) / 2.4), pan = floor((q.x + 2.4) / 4.8); c *= mix(1.0, 0.9 + 0.2 * fract(sin(lift * 12.7 + pan * 4.1) * 437.5), wall); c = mix(c, vec3(0.4, 0.39, 0.36), 0.3 * wall * smoothstep(0.6, 0.8, bS.a) * smoothstep(0.35, 0.7, bA.g)); } // every pour has its own grey; lime weeps from the joints
        float jy = bLine(mod(vFrW.y + 1.2, 2.4) - 1.2, 0.02) * wall, jx = bLine(mod(q.x + 2.4, 4.8) - 2.4, 0.016) * mix(0.8, wall, wall); c *= 1.0 - 0.38 * max(jy, jx); bH -= max(jy, jx) * 0.012;
        vec2 th = vec2(mod(q.x, 1.2) - 0.6, mod(vFrW.y, 1.2) - 0.6); float ff = clamp(1.5 - px * 14.0, 0.0, 1.0); c *= 1.0 - 0.5 * wall * ff * smoothstep(0.045, 0.03, length(th));
        c *= 1.0 - 0.24 * smoothstep(0.42, 0.85, bS.g) * wall; bRust = smoothstep(0.62, 0.82, bS.b * 0.8 + bA.b * 0.3) * wall * 0.5; c = mix(c, vec3(0.16, 0.085, 0.045), bRust * 0.6);
        float tide = vFrW.y + (bB.r - 0.5) * 1.1; c = mix(c, vec3(0.018, 0.024, 0.016), smoothstep(2.1, 0.9, tide) * 0.92); c = mix(c, vec3(0.32, 0.32, 0.29), smoothstep(0.35, 0.0, abs(tide - 2.35)) * 0.25); diffuseColor.rgb = c;
      } else if (vM < 2.5) { diffuseColor.rgb *= mix(0.5, 1.25, bS.r) * mix(0.7, 1.15, bB.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.02, 0.013), smoothstep(1.9, 0.8, vFrW.y + bB.r)); }
      else if (vM < 3.5) { vec4 cn = texture2D(uN, vE.xy * vec2(0.013, 0.17)); diffuseColor.rgb *= mix(0.88, 1.06, cn.r) * (1.0 - 0.22 * smoothstep(0.5, 0.8, cn.g)); }
    }`,
    rough: /* glsl */ `{ float dk = vFrW.y - bDeck(vFrW.z); if (vM < 0.5 || vM > 5.5) roughnessFactor = mix(0.42, 0.62, bB.r) + bRust * 0.3; else if (vM < 2.5) roughnessFactor = 0.86; else roughnessFactor = 0.45;
      float wt = uWet * mix(0.55, 1.0, smoothstep(0.2, 0.9, bNw.y)) * step(-0.3, dk + step(16.0, abs(vFrW.x)) * 100.0); diffuseColor.rgb *= 1.0 - (vM > 0.5 && vM < 2.5 ? 0.38 : 0.12) * wt; roughnessFactor = mix(roughnessFactor, vM > 0.5 && vM < 2.5 ? 0.38 : 0.2, wt * mix(0.55, 1.0, bA.a)); if (vM > 5.5) metalnessFactor = 0.7; }`,
    normal: lite ? '' : /* glsl */ `{ vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); vec3 gr = sign(dt) * (dFdx(bH) * r1 + dFdy(bH) * r2); normal = normalize(abs(dt) * normal + clamp(gr, -abs(dt), abs(dt))); normal = normalize(normal + (viewMatrix * vec4(bPh, 0.0)).xyz * 0.9); }`,
    emissive: /* glsl */ `{ float lit = uWash * uLamp; vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float tz = abs(abs(vFrW.z) - 450.0);
      if (lit > 0.001 && tz < 16.0 && vFrW.y > 5.0) { // floods on the pier, at deck level and on every strut, grazing up the plates
        float vv = vE.w > 0.9 ? vE.y / vE.w : 0.0, y = vFrW.y - vv * vv * 3.0, e = 0.0; ${[[8, 0.5, 9], [21.5, 1.75, 13], [40, 0.95, 14], [91, 0.85, 14], [143, 0.95, 15]].map(([y0, i, f]) => `{ float t = y - ${y0.toFixed(1)}; e += ${i.toFixed(2)} * exp(-max(t, 0.0) / ${f.toFixed(1)}) * smoothstep(-5.0, 11.0, t); }`).join(' ')}
        vec2 o = normalize(wn.xz + 1e-4); vec3 l = normalize(vec3(o.x * 0.55, -1.0, o.y * 0.55)); float beam = vE.w > 0.9 ? 0.55 + 0.6 * exp(-pow(vE.y / vE.w, 2.0) * 2.2) : 0.8;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.58, 0.29) * e * beam * max(dot(wn, l), 0.0) * 4.0 * lit; }
      if (vM > 0.5 && vM < 1.5 && abs(vFrW.z) > 880.0) totalEmissiveRadiance += diffuseColor.rgb * uLamp * vec3(1.0, 0.72, 0.45) * 0.12 * exp(-max(vFrW.y - 4.0, 0.0) * 0.09); // street light reaching the anchorages
      if (vM > 3.5 && vM < 4.5) totalEmissiveRadiance += diffuseColor.rgb * 0.5 * uLamp; if (vM > 4.5 && vM < 5.5) totalEmissiveRadiance += vec3(1.0, 0.68, 0.36) * 9.0 * uLamp; }`,
    // Under the deck there is neither sky nor lamp light: the analytic lamps know nothing about occlusion.
    post: /* glsl */ `{ float dk = vFrW.y - bDeck(vFrW.z), un = smoothstep(-0.25, -1.4, dk) * step(abs(vFrW.z), 900.0) * smoothstep(20.0, 15.5, abs(vFrW.x)); gl_FragColor.rgb *= mix(1.0, mix(0.5, 0.13, smoothstep(14.9, 13.4, abs(vFrW.x))), un); }`,
  });
}
// Camera-facing ribbons for wires: never thinner than ~1 px, fading in opacity instead, so ropes stay smooth at any distance.
const PX = 'float pxw = 2.0 * distance(cameraPosition, transformed) / (projectionMatrix[1][1] * uRes.y);';
export function ropeMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: 0x6d706d, roughness: 0.45, metalness: 0.25, transparent: true, depthWrite: false, side: THREE.DoubleSide }), { key: 'bridgeRope', heads: false, canyon: false,
    vertDefs: 'attribute vec3 aD; attribute vec2 aS; uniform vec2 uRes; varying float vC, vS; varying vec3 vSd, vTo;',
    vert: `{ ${PX} vec3 tc = normalize(cameraPosition - transformed), sd = normalize(cross(aD, tc)); float w = max(aS.y, 0.6 * pxw); vC = aS.y / w; vS = aS.x; vSd = sd; vTo = normalize(cross(sd, aD)); if (dot(vTo, tc) < 0.0) vTo = -vTo; transformed += sd * aS.x * w; vFrW = transformed; }`,
    defs: 'varying float vC, vS; varying vec3 vSd, vTo;', normal: 'normal = normalize((viewMatrix * vec4(vSd * vS + vTo * sqrt(max(0.0, 1.0 - vS * vS)), 0.0)).xyz);', color: 'diffuseColor.a = vC;' });
}
// Fences, ladders and gratings as analytically filtered patterns on quads.
export function fenceMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: 0x4e524f, roughness: 0.5, metalness: 0.2, transparent: true, depthWrite: false, side: THREE.DoubleSide }), { key: 'bridgeFence', heads: false, canyon: false,
    vertDefs: 'attribute vec4 aE; varying vec4 vE;', vert: 'vE = aE;',
    defs: /* glsl */ `varying vec4 vE; float bI(float x, float d){ return floor(x) * d + min(fract(x), d); } float bBars(float x, float p, float d){ x /= p; float f = max(fwidth(x), 1e-4); return clamp((bI(x + 0.5 * f, d) - bI(x - 0.5 * f, d)) / f, 0.0, 1.0); }`,
    color: /* glsl */ `{ float nv = max(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.12), a;
      if (vE.w < 0.5) a = max(bBars(vE.x, 0.11, min(0.13 / nv, 1.0)), bBars(vE.y - 0.03, 1.12, 0.045));
      else if (vE.w < 1.5) a = max(bBars(vE.y, 0.3, 0.1), bBars(abs(vE.x) - 0.21, 1.0, 0.05));
      else a = max(bBars(vE.x, 1.6, 0.035), bBars(vE.y - 0.02, 0.52, 0.09)); if (a < 0.02) discard; diffuseColor.a = a; }` });
}
export function bulbMaterial() {
  return patch(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), { key: 'bridgeBulb',
    vertDefs: 'attribute vec2 aS; attribute vec4 aL; attribute vec2 aK; uniform vec2 uRes; uniform float uLamp, uTime; varying vec3 vL; varying vec2 vQ; varying float vC;',
    vert: `{ ${PX} float w = max(aK.x, 1.5 * pxw); vC = min(1.0, pow(aK.x / w, 2.0)); vQ = aS; vL = aL.rgb * mix(uLamp, 1.0, aL.a) * mix(1.0, 0.2 + 0.8 * smoothstep(-0.2, 0.7, sin(uTime * 2.1 + 1.0)), step(0.5, aK.y));
      transformed += (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * aS.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * aS.y) * w; vFrW = transformed; }`,
    defs: 'varying vec3 vL; varying vec2 vQ; varying float vC;', post: '{ float r = dot(vQ, vQ), a = exp(-r * 2.6) * (1.0 - smoothstep(0.7, 1.0, r)); gl_FragColor = vec4(vL, a * vC); }' });
}
