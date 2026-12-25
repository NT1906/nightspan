// Startup bakes shared by the road and pavement shaders:
//  uAsp  2-layer array (0 = fresh track asphalt, 1 = older open-graded asphalt): rg normal.xz, b aggregate height, a albedo ratio. High-pass filtered so nothing large repeats.
//  uNoi  tileable RGBA fbm noise     uDmg  lane-aligned damage atlas 13.6 x 27.2 m: r cracks, g tar sealant, b oil drips     uGly  painted glyphs (arrows, bicycle)
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'; import { rng } from '../../../shared/layout.js';

function noiseTex(N = 256) {
  const d = new Uint8Array(N * N * 4), r = rng(41), sm = (t) => t * t * (3 - 2 * t);
  for (let c = 0; c < 4; c++) {
    const acc = new Float32Array(N * N); let amp = 1;
    for (let p = c === 3 ? 32 : 8; p <= 128; p *= 2, amp *= 0.55) {
      const L = new Float32Array(p * p).map(() => r()), s = p / N;
      for (let y = 0; y < N; y++) { const fy = y * s, iy = fy | 0, ty = sm(fy - iy), a = iy * p, b = ((iy + 1) % p) * p; for (let x = 0; x < N; x++) { const fx = x * s, ix = fx | 0, tx = sm(fx - ix), jx = (ix + 1) % p; acc[y * N + x] += amp * ((L[a + ix] * (1 - tx) + L[a + jx] * tx) * (1 - ty) + (L[b + ix] * (1 - tx) + L[b + jx] * tx) * ty); } }
    }
    let m = 0, v = 0; for (const a of acc) m += a; m /= acc.length; for (const a of acc) v += (a - m) ** 2; v = Math.sqrt(v / acc.length); // normalise: mean .5, sigma .19
    for (let i = 0; i < acc.length; i++) d[i * 4 + c] = Math.max(0, Math.min(255, (0.5 + (acc[i] - m) / v * 0.19) * 255));
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round'; return [c, g]; };
const canvasTex = (c, wrap) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = wrap; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };

function damageTex() {
  const W = 1024, H = 2048, M = W / 13.6, [c, g] = canvas(W, H), r = rng(977), rr = (a, b) => a + (b - a) * r(); g.globalCompositeOperation = 'lighter';
  const wrap = (f) => { for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) { g.save(); g.translate(dx, dy); f(); g.restore(); } };
  const walk = (x, y, a, len, wob, step = 7) => { const p = [[x, y]]; let h = a; for (let d = 0; d < len; d += step) { h += (r() - 0.5) * wob; h += (a - h) * 0.12; x += Math.cos(h) * step; y += Math.sin(h) * step; p.push([x, y]); } return p; };
  const stroke = (p, col, w0, vary) => { let e = 0; const ws = p.map(() => w0 * (1 + vary * 1.6 * (e = e * 0.75 + (r() - 0.5) * 0.9))); wrap(() => { g.strokeStyle = col; for (let i = 1; i < p.length; i++) { g.lineWidth = ws[i]; g.beginPath(); g.moveTo(...p[i - 1]); g.lineTo(...p[i]); g.stroke(); } }); };
  const crack = (x, y, a, len, w = 1.35) => { const p = walk(x, y, a, len, 1.1, 6); stroke(p, '#f00', w, 0.45); for (let i = 6; i < p.length; i += 1) if (r() < 0.05) stroke(walk(...p[i], a + (r() < 0.5 ? -1 : 1) * rr(0.5, 1.2), rr(15, 90), 1.2, 5), '#d00', w * 0.65, 0.4); return p; };
  const lane = (i, o) => (i * 3.4 + 1.7 + o) * M;
  for (let i = 0; i < 4; i++) { for (let k = 0; k < 3; k++) crack(lane(i, (r() < 0.5 ? -1 : 1) * 0.78 + rr(-0.15, 0.15)), rr(0, H), Math.PI / 2, rr(180, 700)); crack(lane(i, 1.7) + rr(-3, 3), rr(0, H), Math.PI / 2, rr(500, 1300), 1.7); }
  for (let k = 0; k < 7; k++) crack(rr(0, W), rr(0, H), rr(-0.12, 0.12), rr(250, 950));
  for (let k = 0; k < 4; k++) { const cx = lane((r() * 4) | 0, (r() < 0.5 ? -1 : 1) * 0.78), cy = rr(0, H), rx = rr(28, 48), ry = rr(80, 190), s = 13, P = (i, j) => { const q = rng((i * 7349) ^ (j * 9151) ^ k); return [cx + (i + (j % 2) * 0.5 + (q() - 0.5) * 0.7) * s, cy + (j + (q() - 0.5) * 0.7) * s]; }; // alligator cracking in the wheel path
    for (let i = -5; i <= 5; i++) for (let j = -16; j <= 16; j++) { const a = P(i, j); if (((a[0] - cx) / rx) ** 2 + ((a[1] - cy) / ry) ** 2 > 0.7 + 0.5 * r()) continue; for (const b of [P(i + 1, j), P(i + (j % 2 ? 1 : 0), j + 1), P(i, j + 1)]) if (r() < 0.8) stroke([a, b], '#d00', 1.3, 0.3); } }
  const tar = (p) => { stroke(p, 'rgb(0,255,0)', 4.2, 0.35); for (const q of p) if (r() < 0.06) wrap(() => { g.fillStyle = 'rgb(0,255,0)'; g.beginPath(); g.ellipse(q[0], q[1], rr(3, 6), rr(3, 8), 0, 0, 7); g.fill(); }); };
  for (let i = 0; i < 4; i++) tar(walk(lane(i, 1.7) + rr(-14, 14), rr(0, H), Math.PI / 2, rr(420, 1100), 0.5, 11));
  for (let k = 0; k < 6; k++) tar(walk(rr(0, W), rr(0, H), rr(-0.3, 0.3) + (r() < 0.25 ? 1.2 : 0), rr(180, 700), 0.65, 10));
  for (let i = 0; i < 4; i++) for (let k = 0; k < 90; k++) { const x = lane(i, (r() + r() + r() - 1.5) * 0.5), y = rr(0, H), s = r() < 0.12 ? rr(8, 20) : rr(1.2, 6), a = rr(0.25, 0.8); wrap(() => { const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(0,0,255,${a})`); q.addColorStop(0.6, `rgba(0,0,255,${a * 0.6})`); q.addColorStop(1, 'rgba(0,0,255,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, 2 * s, 2 * s); }); }
  return canvasTex(c, THREE.RepeatWrapping);
}

function glyphTex() { // four 1.2 x 3.6 m cells: left+ahead, ahead, ahead+right, bicycle
  const [c, g] = canvas(1024, 512), head = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s * 1.9); g.lineTo(s, 0); g.lineTo(-s, 0); g.fill(); g.restore(); };
  g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = 'butt';
  for (const [i, side] of [[0, -1], [1, 0], [2, 1]]) { const x = 128 + i * 256; g.fillRect(x - 15, 150, 30, 330); head(x, 152, 0, 48); if (side) { g.lineWidth = 34; g.beginPath(); g.moveTo(x, 440); g.quadraticCurveTo(x, 340, x + side * 50, 318); g.stroke(); g.beginPath(); g.moveTo(x + side * 112, 296); g.lineTo(x + side * 44, 232); g.lineTo(x + side * 44, 388); g.fill(); } }
  g.save(); g.translate(896, 0); g.lineWidth = 13; for (const y of [370, 175]) { g.beginPath(); g.ellipse(0, y, 40, 62, 0, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(0, 370); g.lineTo(-34, 285); g.lineTo(30, 260); g.lineTo(0, 370); g.moveTo(-34, 285); g.lineTo(0, 175); g.lineTo(30, 260); g.moveTo(-46, 180); g.lineTo(-46, 120); g.stroke(); g.restore();
  return canvasTex(c, THREE.ClampToEdgeWrapping);
}

async function asphaltTex(renderer) {
  const S = 2048, L = new THREE.TextureLoader(), rt = new THREE.WebGLArrayRenderTarget(S, S, 2, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: null }, tN: { value: null }, uL: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `varying vec2 u; uniform sampler2D tD, tN; uniform float uL; const vec3 W = vec3(.3,.6,.1);
    void main(){ vec2 q = u; float big = dot(textureLod(tD, u, 9.).rgb, W);
      if (uL > .5) { for (int i = 0; i < 3; i++) { float k = dot(textureLod(tD, q, 4.).rgb, W) / big, k2 = dot(textureLod(tD, q, 5.5).rgb, W) / big; if (min(k, k2) < .82) q += vec2(.217, .131); } } // copy sound asphalt over the big photographed cracks
      float me = dot(textureLod(tD, q, uL > .5 ? 7. : 8.).rgb, W), l = dot(textureLod(tD, q, 0.).rgb, W) / me, l1 = dot(textureLod(tD, q, 1.).rgb, W) / me; vec2 n = (textureLod(tN, q, 0.).xy * 2. - 1.) * (uL > .5 ? .8 : 1.9);
      gl_FragColor = vec4(clamp(n * .5 + .5, 0., 1.), clamp(.5 + .42 * (l1 - 1.), 0., 1.), clamp(l * .35, 0., 1.)); }` });
  const quad = new FullScreenQuad(m), prev = renderer.getRenderTarget();
  for (const [i, id] of [[0, 'asphalt_track'], [1, 'asphalt_02']]) {
    const [d, n] = await Promise.all(['diff', 'nor'].map((k) => L.loadAsync(`/assets/tex/${id}_${k}.jpg`))); d.colorSpace = THREE.SRGBColorSpace; for (const t of [d, n]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; }
    m.uniforms.tD.value = d; m.uniforms.tN.value = n; m.uniforms.uL.value = i; renderer.setRenderTarget(rt, i); quad.render(renderer); renderer.setRenderTarget(prev); d.dispose(); n.dispose();
  }
  m.dispose(); return rt.texture;
}

export async function bakeRoad(ctx) {
  return { uAsp: { value: await asphaltTex(ctx.renderer) }, uNoi: { value: noiseTex() }, uDmg: { value: damageTex() }, uGly: { value: glyphTex() } };
}
