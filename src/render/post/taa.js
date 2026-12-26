// Temporal anti-aliasing that also upscales: the scene is drawn at the internal resolution, each frame shifted by a different fraction of a pixel, and gathered over about
// a dozen frames in a history at the size of the canvas. Points are followed with the velocity from motion.js (camera and vehicles); whatever no longer fits the new frame's
// neighbourhood is pulled back into it, so nothing trails. Ambient occlusion is applied to the new frame here, before it enters the history.
// Scene alpha above 1 marks rain and splashes (see pipeline.js): they last one frame, so they are shown at once and not averaged away.
import * as THREE from 'three'; import { pass, target, DEPTH_GLSL } from './common.js'; import { AO_GLSL } from './ao.js';
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export function createTAA(draw, uCam) {
  let hist = null, cur = 0, n = 0, tick = 0, w = 1, h = 1; const V2 = () => ({ value: new THREE.Vector2() });
  const U = { tC: { value: null }, tH: { value: null }, tV: { value: null }, tA: { value: null }, tD: { value: null }, uCam, uAOSize: { value: null }, uAO: { value: 0 }, uJit: V2(), uIn: V2(), uOut: V2(), uMix: { value: 1 }, uBox: { value: 1.1 }, uExp: { value: 1 } };
  const mat = pass(U, /* glsl */ `
    varying vec2 u; uniform sampler2D tC, tH, tV; uniform highp sampler2D tA, tD; uniform vec2 uAOSize, uJit, uIn, uOut; uniform float uAO, uMix, uBox, uExp; ${DEPTH_GLSL} ${AO_GLSL}
    vec3 T(vec3 c){ c = clamp(c * uExp, 0.0, 2000.0); return c / (1.0 + max(c.r, max(c.g, c.b))); }
    vec3 iT(vec3 c){ return c / (max(1.0 - max(c.r, max(c.g, c.b)), 1e-3) * uExp); }
    vec3 Yc(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
    vec3 iY(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
    float hz; vec3 H(vec2 p){ vec4 h = textureLod(tH, p, 0.0); hz = h.a; return Yc(T(h.rgb)); }
    void main(){
      vec2 p = (u + uJit) * uIn, i = floor(p); float k = max(uOut.x / uIn.x, 1.0), W = 0.0, near = 0.0, quick = 0.0; vec3 s = vec3(0.0), m = vec3(0.0), v = vec3(0.0); ivec2 hi = ivec2(uIn) - 1;
      for (int n = 0; n < 5; n++) { // the texel under this pixel and its four neighbours
        vec2 q = i + (n == 0 ? vec2(0.0) : n < 3 ? vec2(float(n * 2 - 3), 0.0) : vec2(0.0, float(n * 2 - 7))); vec4 t = texelFetch(tC, clamp(ivec2(q), ivec2(0), hi), 0); vec3 c = Yc(T(t.rgb)); vec2 d = (q + 0.5 - p) * k; float g = exp(-2.3 * dot(d, d)) + 1e-4;
        s += c * g; W += g; near = max(near, g); m += c; v += c * c; quick = max(quick, (t.a - 1.0) * g); }
      s /= W; m /= 5.0; v = sqrt(max(v / 5.0 - m * m, 0.0)); quick = clamp(quick / W * 14.0 - 0.15, 0.0, 1.0);
      if (uAO > 0.0) { float a = aoFor(ao(u + uJit), dot(iT(iY(s)), vec3(0.2126, 0.7152, 0.0722)) * uExp); vec3 e = iT(max(iY(s), 0.0)) * a; e = Yc(T(e)); float g = e.x / max(s.x, 1e-4); s = e; m *= g; v *= g; }
      vec4 mv = textureLod(tV, u, 0.0); for (int j = 0; j < 4; j++) { vec4 e = textureLod(tV, u + vec2(j < 2 ? -1.5 : 1.5, (j & 1) == 0 ? -1.5 : 1.5) / uIn, 0.0); if (e.z < mv.z) mv = e; } // outlines move with what is in front
      vec2 o = u - mv.xy; bool gone = any(lessThan(o, vec2(0.0))) || any(greaterThan(o, vec2(1.0)));
      if (uMix < 1.0 && !gone) {
        vec2 x = o * uOut, c1 = floor(x - 0.5) + 0.5, f = x - c1, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), wm = w1 + w2, a = (c1 - 1.0) / uOut, b = (c1 + w2 / wm) / uOut, c = (c1 + 2.0) / uOut;
        float n0 = wm.x * w0.y, n1 = w0.x * wm.y, n2 = wm.x * wm.y, n3 = w3.x * wm.y, n4 = wm.x * w3.y; vec3 h = H(vec2(b.x, a.y)) * n0 + H(vec2(a.x, b.y)) * n1 + H(vec2(c.x, b.y)) * n3 + H(vec2(b.x, c.y)) * n4; h = (h + H(b) * n2) / (n0 + n1 + n2 + n3 + n4); // Catmull-Rom without the corners
        float speed = length(mv.xy * uOut); vec3 e = v * mix(uBox, min(uBox, 1.0), clamp(speed * 0.05, 0.0, 1.0)) + 0.002 + 0.02 * s.x, r = abs(h - s) / e; float far = max(r.x, max(r.y, r.z)); if (far > 1.0) h = s + (h - s) / far; // around the filtered value, not the mean of the texels: that would print the coarse grid on smooth areas
        float t = clamp(uMix * mix(1.0, near, clamp(k - 1.0, 0.0, 1.0) * 0.8), 0.0, 1.0); t = max(t, max(quick * 0.85, step(hz, mv.z * 0.95 - 0.25) * 0.8)); // hz: something nearer stood here in the last frame, so its colours say nothing about this point
         // a frame without a sample close to this pixel says little about it
        s = mix(h, s, t);
      }
      vec3 c = iT(max(iY(s), 0.0));
      gl_FragColor = vec4(c, min(mv.z, 6e4));
    }`);
  return {
    on: false, mats: [mat], jitter: new THREE.Vector2(), U,
    resize(ow, oh, on) { this.on = !!on; if (!on) { hist?.forEach((t) => t.dispose()); hist = null; return; } if (hist && ow === w && oh === h) return; w = ow; h = oh; n = 0; hist?.forEach((t) => t.dispose()); hist = [target(w, h), target(w, h)]; U.uOut.value.set(w, h); },
    // Sub-pixel shift for this frame, in uv of the internal image.
    next(iw, ih) { const k = Math.max(1, w / iw), len = Math.min(64, Math.ceil(8 * k * k)), i = 1 + (tick++ % len); U.uIn.value.set(iw, ih); return this.jitter.set((halton(i, 2) - 0.5) / iw, (halton(i, 3) - 0.5) / ih); },
    // valid: the history belongs to the frame before this one. still: nothing moves at all (pause, photo mode): keep averaging, which ends as a supersampled picture.
    render(src, velocity, valid, still) {
      if (!valid) n = 0; n = Math.min(n + 1, still ? 64 : 10); U.uMix.value = 1 / n; U.uBox.value = still ? 2.5 : 1.3; U.uJit.value.copy(this.jitter); U.tC.value = src.texture; U.tV.value = velocity; U.tH.value = hist[cur].texture; cur ^= 1; draw(mat, hist[cur]); return hist[cur];
    },
  };
}
