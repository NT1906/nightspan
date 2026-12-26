// Rain on the player's car: drops burst on the upward faces when it stands, and run back over the bonnet, screen and roof as short streaks when it moves. Points are sampled once from the real bodywork.
import * as THREE from 'three'; import { quads, wxMaterial, rand } from '../../../render/weather/common.js';
const N = 300;
const V = /* glsl */ `attribute vec4 aB, aD; uniform mat4 fxBody; uniform float fxV; varying vec2 vQ; varying vec4 vC;
void main(){
  float T = 0.22 + 0.3 * aD.w, u = uT / T + aB.w, f = fract(u), j = fract(sin(floor(u) * 12.99 + aB.w * 78.2) * 43758.5); vec3 n = aD.xyz, t = normalize(vec3(0.0, 0.0, 1.0) - n * n.z + vec3(0.0, 0.0, 1e-3)); float go = smoothstep(4.0, 22.0, fxV);
  if (j > uRain) { gl_Position = WX_CULL; return; }
  vec3 l = aB.xyz + n * (0.004 + 0.012 * f * (1.0 - go)) + t * f * go * (0.03 + 0.0045 * fxV), w = mix(n, t, go); vec3 p = (fxBody * vec4(l, 1.0)).xyz, x = mat3(fxBody) * w, N = mat3(fxBody) * n, v = p - cameraPosition; float d = length(v), px = uPx * d; v /= d;
  float face = -dot(v, N); if (face < 0.04) { gl_Position = WX_CULL; return; } vec3 s = normalize(cross(v, x) + vec3(1e-4)); float W = 0.0014 + 0.0012 * j, ww = max(W, 0.6 * px), len = mix(0.010 + 0.01 * j, 0.012 + 0.0011 * fxV * (0.5 + j), go);
  vQ = position.xy; vC = vec4(wxLight(p, v) * 0.75, 0.22) * (min(1.0, W * 1.6 / ww) * smoothstep(0.0, 0.15, f) * (1.0 - f) * smoothstep(0.04, 0.3, face) * smoothstep(16.0, 9.0, d)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.x * ww + x * position.y * len, 1.0);
}`;
const F = 'varying vec2 vQ; varying vec4 vC; void main(){ gl_FragColor = vC * ((1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y)); }';
function sample(body) { // area-weighted points on upward faces of paint and glass, in the body's own space
  const tris = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3(), g = new THREE.Vector3(), r = rand(77); let sum = 0;
  for (const o of [body.children[0], body.children[2]]) { const P = o?.geometry?.attributes.position, I = o?.geometry?.index; if (!P || !I) continue; for (let i = 0; i < I.count; i += 3) { a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2)); e.subVectors(b, a).cross(g.subVectors(c, a)); const A = e.length(); if (A < 1e-7 || a.y < 0.5) continue; e.divideScalar(A); if (e.y < 0) e.negate(); if (e.y < 0.3) continue; sum += A * e.y; tris.push([sum, a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, c.x - a.x, c.y - a.y, c.z - a.z, e.x, e.y, e.z]); } }
  const B = new Float32Array(N * 4), D = new Float32Array(N * 4); if (!tris.length) return null;
  for (let i = 0; i < N; i++) { const t = r() * sum; let lo = 0, hi = tris.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (tris[m][0] < t) lo = m + 1; else hi = m; } const q = tris[lo]; let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } B.set([q[1] + q[4] * u + q[7] * v, q[2] + q[5] * u + q[8] * v, q[3] + q[6] * u + q[9] * v, r() * 60], i * 4); D.set([q[10], q[11], q[12], r()], i * 4); }
  return { aB: [B, 4], aD: [D, 4] };
}
export function createBodyRain(ctx, game) {
  let mesh = null, owner = null; const uV = { value: 0 }, uB = { value: new THREE.Matrix4() };
  const build = () => { const h = game.hero, body = h?.root?.children[0]?.children[0]; if (!body || body.children.length < 3) { if (h) { owner = h; if (mesh) mesh.userData.off = true; } return; } if (mesh) mesh.userData.off = false; const s = sample(body); owner = h; if (!s) return; if (mesh) { ctx.scene.remove(mesh); const i = ctx.noReflect.indexOf(mesh); if (i >= 0) ctx.noReflect.splice(i, 1); mesh.geometry.dispose(); } mesh = quads(ctx, mesh?.material || wxMaterial(V, F, { fxV: uV, fxBody: uB }), s, N, { order: 13 }); mesh.name = 'fxBodyRain'; mesh.userData.body = body; mesh.onBeforeRender = () => uB.value.copy(mesh.userData.body.matrixWorld); };
  return { update(on, v) { if (game.hero && game.hero !== owner) build(); if (!mesh) return; uV.value = v; mesh.visible = on && !mesh.userData.off && mesh.userData.body.parent.visible; } };
}
