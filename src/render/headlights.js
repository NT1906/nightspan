// Vehicle light: (1) fills G.uHL* each frame with the most relevant low beams (hero first, then nearest, preferring those in front of the camera);
// (2) draws one ground decal per nearby vehicle that multiplies the road by contact occlusion + street-lamp shadows and adds the red pool behind tail/brake lights.
// ctx.vehicles = [{x,y,z,h,v,brake,len,hero,type}]
import * as THREE from 'three'; import { G, MAX_HL } from './globals.js'; import { FOG_GLSL, LAMP_GLSL, lampLattice, MAX_VL } from './materials.js';
import { deckSlope } from '../../shared/layout.js'; import { CAR_TYPES } from '../../shared/traffic.js';
const KINDS = [[1, 0.93, 0.84], [1, 0.8, 0.56], [0.88, 0.94, 1.06], [1, 0.76, 0.5]]; // LED, halogen, cold LED/HID, old halogen
const FRAG = /* glsl */ `varying vec3 vW, vP; varying vec4 vB, vC; uniform float uTime, uWet, uRain, uLamp, uLampI, uAmbE; uniform vec3 uBounce;
${FOG_GLSL}
${LAMP_GLSL}
float sb(vec2 p) { vec2 q = abs(p) - vB.xy + 0.3; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.3; }
void main() {
  float d = sb(vP.xz), ao = mix(0.2, 1.0, smoothstep(-0.45, 0.5, d)) * mix(0.84, 1.0, smoothstep(0.0, 1.8, d)); // under the body + wide sky occlusion
  vec2 ty = (abs(vP.xz) - vec2(vB.x - 0.13, vB.y * 0.62)) * vec2(3.4, 2.2); ao *= 1.0 - 0.6 * exp(-dot(ty, ty) * 1.6); // tyres
  float un = 0.35 * uAmbE + 0.3 * dot(uBounce, vec3(0.33)) + 0.02, tot = un, lit = un; vec2 cs = vC.zw;
  if (uLamp * uLampI > 0.01) {
    #define frDl(P, I) { vec3 q = (P) - vW; float r2 = dot(q, q), c = q.y * inversesqrt(r2); if (r2 < 1600.0) { float e = (I) * uLamp * c * c * c / (r2 + 1.0) * dot(frLampCol((P).xz), vec3(0.33)); \
      vec2 l = vec2(q.x * cs.x + q.z * cs.y, -q.x * cs.y + q.z * cs.x) / q.y; float s = min(smoothstep(-0.15, 0.2, sb(vP.xz + l * vB.z * 0.4)), smoothstep(-0.05, 0.4, sb((vP.xz + l * vB.z * 0.85) * vec2(1.15, 1.5)))); tot += e; lit += e * s; } }
    ${lampLattice('frDl', 'vW')}
  }
  float m = vC.y > 0.5 ? 1.0 : max(ao * mix(1.0, lit / tot, 1.0 - 0.35 * uWet), 0.15); // the hero's own shadow is drawn by its paint module
  vec3 add = vec3(0.0); float dz = vP.z - vB.y + 0.35;
  if (dz > 0.0 && vC.x > 0.0) for (int s = -1; s <= 1; s += 2) { vec3 q = vec3(vP.x - float(s) * vB.x * 0.72, 0.72, dz); float r2 = dot(q, q); add += vec3(1.0, 0.045, 0.02) * (dz * 0.72 / (r2 * r2 + 1.1) * exp(-q.x * q.x * 1.1)); }
  add *= vC.x * mix(0.0055, 0.0075, uWet) * pow(smoothstep(2.7, 0.2, dz), 1.5) * (0.72 + 0.28 * sin(vW.x * 7.3 + 1.9 * sin(vW.z * 1.7)) * sin(vW.z * 3.1 + 2.0 * sin(vW.x * 2.3)));
  vec2 ed = smoothstep(vec2(0.0), vec2(1.2, 1.5), vec2(vB.x + 3.0 - abs(vP.x), min(vP.z + vB.y + 3.0, vB.y + 6.0 - vP.z))); float k = ed.x * ed.y * (frFog(vec3(1.0), vW).g - frFog(vec3(0.0), vW).g);
  gl_FragColor = vec4(add * k, mix(1.0, m, k));
}`;
export default function create(ctx) {
  const N = 96, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  const A = ['iA', 'iB', 'iC'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -10, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */ `attribute vec4 iA, iB, iC; varying vec3 vW, vP; varying vec4 vB, vC; void main(){ vB = iB; float c = cos(iA.w), s = sin(iA.w); vC = vec4(iC.x, iC.y, c, s);
      vP = vec3(position.x * (iB.x + 3.0), 0.0, mix(-iB.y - 3.0, iB.y + 6.0, position.z)); vW = iA.xyz + vec3(c * vP.x - s * vP.z, 0.03 - iB.w * vP.z, s * vP.x + c * vP.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`, fragmentShader: FRAG });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'carGround'; mesh.frustumCulled = false; mesh.renderOrder = -5; ctx.scene.add(mesh); ctx.noReflect.push(mesh);
  const F = new THREE.Vector3(), items = [];
  return { update() {
    const night = G.uLamp.value > 0.2 || ctx.weather.fog > 2, f = ctx.focus, cam = ctx.camera, n = Math.min(MAX_HL, 5, ctx.q.hl); cam.getWorldDirection(F); items.length = 0;
    for (const v of ctx.vehicles) { const dx = v.x - cam.position.x, dz = v.z - cam.position.z, d = Math.hypot(dx, dz), a = Math.sin(v.h), b = -Math.cos(v.h), t = CAR_TYPES[v.type]; if (d < 420) items.push({ v, d, fx: a, fz: b, slope: Math.abs(v.z) < 900 ? deckSlope(v.z) * b : 0, w: v.w ? v.w / 2 : v.hero || !t ? 0.98 : t.wid / 2, h: v.w ? v.top : v.hero || !t ? 1.2 : t.h, ahead: dx * F.x + dz * F.z, back: dx * F.x + dz * F.z < -4, k: v.hero ? -1 : Math.min(d, Math.hypot(v.x - f.x, v.z - f.z)) }); }
    const lit = night && ctx.on('heads') ? items.filter((i) => i.k < 95 && Math.max(i.ahead, i.ahead + 60 * (i.fx * F.x + i.fz * F.z)) > -2).sort((a, b) => a.k + (a.back ? 30 : 0) - b.k - (b.back ? 30 : 0)).slice(0, n) : [];
    G.uHLN.value = lit.length; const bx = G.uHLBox.value.set(1e6, 1e6, -1e6, -1e6);
    for (let i = 0; i < MAX_HL; i++) {
      const p = G.uHLPos.value[i], q = lit[i]; if (!q) { p.w = 0; continue; } const { v, fx, fz } = q, L = v.len * 0.48, H = q.h > 2 ? 0.85 : 0.66;
      p.set(v.x + fx * L, v.y + H + q.slope * L, v.z + fz * L, v.hero ? 75 : 60); const dy = q.slope - 0.012, l = Math.hypot(1, dy); for (const s of [-1, 1]) for (const r of [0, p.w]) { const x = p.x + fx * r - fz * s * (r * 0.55 + 1.2), z = p.z + fz * r + fx * s * (r * 0.55 + 1.2); bx.x = Math.min(bx.x, x); bx.y = Math.min(bx.y, z); bx.z = Math.max(bx.z, x); bx.w = Math.max(bx.w, z); } G.uHLDir.value[i].set(fx / l, dy / l, fz / l, 0.86);
      const id = v.hero ? 2 : typeof v.id === 'number' ? v.id : 0, c = KINDS[v.hero ? 0 : (id * 7) % 4]; G.uHLCol.value[i].set(...c).multiplyScalar(v.hero ? 1300 : 640 + ((id * 37) % 5) * 70);
      const o = G.uHLOcc.value[i].set(1e4, 0, 0, 0); for (const u of items) { if (u === q) continue; const ox = u.v.x - p.x, oz = u.v.z - p.z, al = ox * fx + oz * fz - u.v.len * 0.45, la = -ox * fz + oz * fx; if (al > 0.5 && al < 55 && al < o.x && Math.abs(la) < 2 + al * 0.35) o.set(al, la, Math.abs(u.fx * fx + u.fz * fz) > 0.7 ? u.w : u.v.len / 2, u.h - H); }
    }
    let vl = 0; if (!ctx.q.roadRefl && ctx.weather.wet > 0.02 && G.uLamp.value > 0.1) { // tier low: the lamps the wet road mirrors analytically, nearest first
      items.sort((a, b) => a.d - b.d); for (const { v, fx, fz, d, ahead } of items) { if (v.hero || ahead < 1 || d > 170 || vl >= MAX_VL) continue; const tail = fx * (v.x - cam.position.x) + fz * (v.z - cam.position.z) > 0, L = v.len * (tail ? -0.48 : 0.48); G.uVL.value[vl++].set(v.x + fx * L, v.y + 0.7, v.z + fz * L, G.uLamp.value * (tail ? (v.brake ? -60 : -22) : 160)); } }
    G.uVLN.value = vl;
    let c = 0; if (ctx.on('carShadow')) for (const { v, w, h, slope, d } of items) { if (c >= N || d > 260) continue; A[0].setXYZW(c, v.x, v.y, v.z, v.h); A[1].setXYZW(c, w, v.len / 2, h, slope); A[2].setXYZW(c, night || v.brake ? (v.brake ? 16 : 6) * Math.max(0.2, G.uLamp.value) : 0, v.hero && !v.w ? 1 : 0, 0, 0); c++; }
    g.instanceCount = c; mesh.visible = c > 0; for (const a of A) a.needsUpdate = true;
  } };
}
