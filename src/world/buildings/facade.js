// The one material for every wall, roof and shopfront. Analytic parallax for window reveals, interior-mapped rooms, exact box-filtered patterns
// (they converge to their average instead of aliasing), tenant-clustered night lighting and glass that reflects the surrounding city.
import * as THREE from 'three'; import { patch, tex } from '../../render/materials.js'; import { CITY_GLSL } from './citymap.js'; import { G } from '../../render/globals.js';
// Quad attributes. walls: A=(W,v0,v1,floorH) B=(bay,margin,seed,kind) C=colour D=(jamb,sill,head,reveal) E=(wallMat,occupancy,spandrel,tone) F=(-,residential,glow,groundH)
// street units (kind 6 shop, 7 lobby, 8 service): A=(W,0,H,shutter) B=(doorX,doorW,seed,kind) C=(accent,lit) D=(riser,glassTop,pierHalf,recess) E=(wallMat,style,warmth,tone) F=(wall rgb,H)
// kind 9 blank wall, 10 plain (D=(rough,metal,pattern,emissive)), 11 roof
const PARS = /* glsl */ `
flat varying vec4 vA, vB, vC, vD, vE, vF; flat varying vec3 vNw; varying vec2 vU;
uniform sampler2D tBrA, tBrAN, tBrB, tBrBN, tCon;
vec3 gN, gEm, gBehind; float gRo, gMe, gSun, gSunC, gAO, gGlass;
vec3 gAlb;
${CITY_GLSL}
float bH1(float n){ n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
float bH2(vec2 p){ return cH(p); }
float bH3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float trI(float x, float P, float a, float b){ float c = floor(x / P); return c * (b - a) + clamp(x - c * P - a, 0.0, b - a); }
float train(float x, float P, float a, float b, float w){ w = max(w, 1e-3); return (trI(x + 0.5 * w, P, a, b) - trI(x - 0.5 * w, P, a, b)) / w; } // box-filtered periodic pulse
float bAA(float d, float w){ return clamp(d / max(w, 1e-3) + 0.5, 0.0, 1.0); }
vec3 warm(float k){ return k < 0.6 ? mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.72, 0.42), k / 0.6) : mix(vec3(1.0, 0.8, 0.56), vec3(0.8, 0.93, 1.0), (k - 0.6) / 0.4); }

// Wall surface: m 0 old brick, 1 smooth brick, 2 ashlar/precast, 3 cast concrete, 4 metal panel, 5 painted render
void wallMat(float m, vec2 p, vec2 gx, vec2 gy, vec2 fw, vec3 T, vec3 col, float sd, inout vec3 alb, inout vec3 N, inout float ro, inout float me){
  if (uBRef < 0.5) { alb = col * (1.0 - 0.5 * smoothstep(2.2, 0.0, p.y + 0.8)); ro = 0.8; me = 0.0; return; }
  float mac = textureGrad(tCon, p * 0.047 + sd * 0.37, gx * 0.047, gy * 0.047).g / 0.125, fine = max(fw.x, fw.y) > 0.25 ? 1.0 : textureGrad(tCon, p * 0.41 + sd, gx * 0.41, gy * 0.41).g / 0.125, str = textureGrad(tCon, vec2(p.x * 0.33 + sd, p.y * 0.019), gx * vec2(0.33, 0.019), gy * vec2(0.33, 0.019)).g / 0.125;
  vec2 b = vec2(0.0); alb = col; ro = 0.86; me = 0.0; float nf = 1.0 - smoothstep(0.02, 0.07, max(fw.x, fw.y));
  if (m < 0.5) { vec2 s = p / 2.85, a = gx / 2.85, c = gy / 2.85; vec3 t = textureGrad(tBrA, s, a, c).rgb / vec3(0.41, 0.17, 0.087); alb *= mix(vec3(1.0), mix(vec3(dot(t, vec3(0.34))), t, 0.6), 0.9); if (nf > 0.0) b = (textureGrad(tBrAN, s, a, c).xy * 2.0 - 1.0) * nf; }
  else if (m < 1.5) { vec2 s = p / 1.65, a = gx / 1.65, c = gy / 1.65; vec3 t = textureGrad(tBrB, s, a, c).rgb / vec3(0.062, 0.037, 0.03); alb *= mix(vec3(1.0), vec3(dot(t, vec3(0.34))), 0.6); if (nf > 0.0) b = (textureGrad(tBrBN, s, a, c).xy * 2.0 - 1.0) * nf; ro = 0.7; }
  else if (m < 2.5) { float bh = 0.72, bw = 1.44, rw = floor(p.y / bh), ox = mod(rw, 2.0) * 0.72; float j = 1.0 - (1.0 - train(p.y, bh, 0.0, 0.014, fw.y)) * (1.0 - train(p.x + ox, bw, 0.0, 0.014, fw.x)); alb *= mix(1.0, 0.86 + 0.28 * bH3(vec3(floor((p.x + ox) / bw), rw, sd)), 1.0 - smoothstep(0.3, 1.0, fw.x / bw)); alb *= (1.0 - 0.6 * j) * mix(0.88, 1.03, smoothstep(0.4, 1.5, fine)); ro = 0.78; }
  else if (m < 3.5) { float j = 1.0 - (1.0 - train(p.y, 1.22, 0.0, 0.02, fw.y)) * (1.0 - train(p.x, 2.44, 0.0, 0.02, fw.x)); alb *= (1.0 - 0.35 * j) * mix(0.7, 1.05, smoothstep(0.3, 1.6, fine)); }
  else if (m < 4.5) { float j = train(p.x, vB.x, -0.01, 0.01, fw.x); alb *= 1.0 - 0.6 * j; ro = 0.38 + 0.12 * fine; me = 0.65; alb *= 1.15; mac = mix(1.0, mac, 0.3); str = mix(1.0, str, 0.3); }
  else { alb *= mix(0.85, 1.06, smoothstep(0.4, 1.5, fine)); ro = 0.92; }
  alb *= mix(0.78, 1.08, smoothstep(0.55, 1.4, mac)) * mix(0.8, 1.05, smoothstep(0.5, 1.35, str));
  float gr = smoothstep(2.2, 0.0, p.y + 0.8 * mac); alb *= 1.0 - 0.6 * gr; ro = mix(ro, 0.55, uWet * (0.25 + 0.4 * smoothstep(1.1, 0.7, str))); alb *= 1.0 - 0.22 * uWet;
  N = normalize(N + (T * b.x + vec3(0.0, b.y, 0.0)) * 0.75);
}
// Interior mapping. o: entry point on the glass (x along the wall, y up from the floor, z into the room), d: ray. type 0 office 1 home 2 shop 3 lobby. Unit light; tint applied by the caller.
vec3 room(vec3 o, vec3 d, vec3 sz, float sd, float type, float lod){
  vec3 iv = 1.0 / (abs(d) + 1e-4); float tx = (d.x > 0.0 ? sz.x - o.x : o.x) * iv.x, ty = (d.y > 0.0 ? sz.y - o.y : o.y) * iv.y, tz = sz.z * iv.z, t = min(max(min(tx, ty), 0.0), tz); vec3 h = o + d * t; float fl = 1.0 - smoothstep(0.05, 0.22, lod); vec3 c; vec3 wc = mix(vec3(0.62, 0.58, 0.52), vec3(bH1(sd), bH1(sd + 3.0), bH1(sd + 7.0)), type == 1.0 ? 0.3 : 0.12); float shp = type == 2.0 ? bH1(sd + 20.0) : 9.0; bool dine = shp > 0.4 && shp < 0.7, shelf = shp <= 0.4; if (dine) wc = mix(vec3(0.16, 0.1, 0.07), vec3(0.1, 0.14, 0.13), bH1(sd + 21.0)) * 1.3;
  float down = 0.5 + 0.5 * smoothstep(0.0, sz.y, h.y); vec3 ed_ = min(h, sz - h); float co = t == ty ? min(ed_.x, sz.z - h.z) : min(ed_.y, t == tz ? ed_.x : sz.z - h.z); down *= mix(0.55, 1.0, smoothstep(0.0, 0.9, co));
  if (t == ty) { if (d.y > 0.0) { if (type == 0.0) { float pn = train(h.x, 2.4, 0.5, 1.7, lod * 2.0) * train(h.z, 1.8, 0.7, 1.0, lod * 2.0); c = vec3(0.42) + pn * 5.0; } else if (type == 1.0) { vec2 q = h.xz - vec2(sz.x * 0.5, 1.8); c = vec3(0.6) + 3.0 * smoothstep(0.32, 0.2, length(q)); } else { vec2 q = abs(fract(h.xz / vec2(1.3, 1.5)) - 0.5); if (type == 3.0) { float cs = bH1(sd + 41.0), zf = exp(-h.z * 0.09); if (cs < 0.4) { float s = train(h.x, 3.2, 1.5, 1.66, lod * 2.0) * step(1.0, h.z); c = vec3(0.13) * zf + s * 4.5 * zf; } else if (cs < 0.7) { vec2 k = abs(fract(h.xz / vec2(4.2, 4.6)) - 0.5) * vec2(4.2, 4.6); float cv = max(k.x - 1.5, k.y - 1.7); c = vec3(0.1) + vec3(1.5) * exp(-abs(cv) * 3.0) * step(cv, 0.0) * zf; } else { vec2 k = abs(fract(h.xz / vec2(2.6, 3.0)) - 0.5) * vec2(2.6, 3.0); c = vec3(0.14) * zf + 6.0 * smoothstep(0.13, 0.08, length(k)) * fl * zf + 0.12 * exp(-dot(k, k) * 3.0); } } else c = vec3(0.16) + 9.0 * smoothstep(0.12, 0.07, length(q)) * fl; } }
    else if (type == 3.0) { float jn = max(train(h.x, 1.2, 0.0, 0.015, lod), train(h.z, 1.2, 0.0, 0.015, lod * 2.0)); c = mix(vec3(0.085, 0.075, 0.065), vec3(0.17, 0.165, 0.155), step(0.6, bH1(sd + 9.0))) * (0.55 + 0.9 * exp(-pow(abs(fract(h.x / 3.2) - 0.5) * 3.2, 2.0) * 0.9)) * (1.0 - 0.3 * jn) * exp(-h.z * 0.03); } else c = mix(vec3(0.2, 0.17, 0.14), vec3(0.34), bH1(sd + 9.0)); }
  else { bool back = t == tz; float a = back ? h.x : h.z; c = wc * (back ? 0.85 : 0.6) * down;
    if (type > 1.5) c *= 0.7 + 0.75 * smoothstep(0.55, 0.05, abs(fract(a / 1.4) - 0.5) + 0.22 * max(sz.y - h.y, 0.0) * 0.5); if (shelf && h.y < 2.3) { float ry = h.y / 0.4, rw = floor(ry), iw = 0.12 + 0.2 * bH2(vec2(rw, sd)), ix = floor(a / iw), top = 0.45 + 0.45 * bH3(vec3(ix, rw, sd)); vec3 it = vec3(bH3(vec3(ix, rw, sd + 1.0)), bH3(vec3(ix, rw, sd + 2.0)), bH3(vec3(ix, rw, sd + 3.0))); vec3 pal = vec3(bH1(sd + 31.0), bH1(sd + 32.0), bH1(sd + 33.0)); it = mix(vec3(dot(it, vec3(0.33))), it, 0.3) * mix(vec3(0.75), pal * 1.3, 0.3); vec3 s = fract(ry) < 0.08 ? vec3(0.55) : fract(ry) < top ? it * 0.6 : vec3(0.06); c = mix(vec3(0.3), s, fl); }
    else if (type == 3.0) { if (back) { float pi = floor(h.x / 1.1), bay = floor(h.x / 8.0), ux = fract(h.x / 8.0) * 8.0; float wt = bH1(sd + 43.0); c = (wt < 0.3 ? vec3(0.17, 0.115, 0.08) : wt < 0.55 ? vec3(0.12, 0.13, 0.135) : wt < 0.8 ? vec3(0.3, 0.28, 0.25) : vec3(0.1, 0.13, 0.115)) * mix(1.0, 0.8 + 0.4 * bH2(vec2(pi, sd)), fl); c *= 1.0 - 0.5 * train(h.x, 1.1, 0.0, 0.03, lod); float sc = abs(fract(h.x / 2.2) - 0.5) * 2.2; c *= 0.4 + 1.5 * smoothstep(0.2 + 0.55 * (sz.y - h.y), 0.0, sc) * exp(-0.35 * (sz.y - h.y)); if (bH2(vec2(bay, sd + 5.0)) < 0.55 && abs(ux - 4.0) < 1.5 && abs(h.y - 2.6) < 0.85) { float e2 = max(abs(ux - 4.0) - 1.42, abs(h.y - 2.6) - 0.77); c = e2 > 0.0 ? vec3(0.03) : mix(vec3(0.5, 0.36, 0.2), vec3(0.16, 0.26, 0.34), smoothstep(-0.6, 0.6, sin(h.x * 1.7 + bay) + (h.y - 2.6) * 1.4)) * 0.9; } } }
    else if (type < 2.0 && back && h.y < 2.05 && abs(h.x - sz.x * (0.2 + 0.6 * bH1(sd + 4.0))) < 0.45) c *= 0.35;
    else if (type == 1.0 && back && h.y > 1.2 && h.y < 1.9 && fract(h.x * 0.6 + bH1(sd)) < 0.45) c *= 0.5 + bH1(sd + floor(h.x * 0.6)) ; }
  // free-standing furniture and people on two depth planes
  for (int k = 0; k < 2; k++) { float zf = type == 2.0 ? (k == 0 ? 2.6 : 0.7) : type == 3.0 ? (k == 0 ? 7.0 : 2.4) : (k == 0 ? 2.8 : 1.0); float tf = zf * iv.z; if (tf >= t) continue; vec3 q = o + d * tf; float s2 = sd + float(k) * 17.0, cw = type == 1.0 ? 1.3 : 1.1, ci = floor(q.x / cw), r1 = bH2(vec2(ci, s2)), r2 = bH2(vec2(ci, s2 + 5.0)), lx = fract(q.x / cw) - 0.5, hh = type == 2.0 ? (k == 0 ? 1.35 : 0.75) * step(0.3, r1) * (0.75 + 0.4 * r2) : type == 3.0 ? (k == 0 ? 1.1 : 0.0) * step(0.4, bH2(vec2(floor(q.x / 3.3), s2))) * step(0.62, bH2(vec2(floor(q.x / 9.9), s2 + 2.0))) + (k == 1 ? 0.72 * step(0.55, bH2(vec2(floor(q.x / 2.2), s2 + 3.0))) : 0.0) : 0.78 * step(0.35, r1);
    float m = step(q.y, hh) * step(abs(lx), 0.46); vec3 fc = vec3(0.1 + 0.25 * r2) * (type == 2.0 ? vec3(0.6 + r1, 0.7 + 0.4 * r2, 0.6 + 0.5 * bH1(r1 * 91.0)) : vec3(1.0, 0.85, 0.7));
    if (type == 0.0) { float sc = step(0.82, q.y) * step(q.y, 1.22) * step(abs(lx), 0.3) * step(0.35, r1); fc = mix(fc, vec3(0.02), sc); m = max(m, sc); }
    float cp = 5.0 + 4.0 * bH1(sd + 44.0); if (type == 3.0) { fc = vec3(0.11, 0.095, 0.08) * (0.6 + 0.8 * r1); if (k == 0 && m > 0.0) fc = mix(vec3(0.16, 0.12, 0.09), vec3(1.6, 1.25, 0.8), smoothstep(0.05, 0.0, abs(q.y - 1.0))); }
    if (type == 3.0 && k == 1 && bH1(sd + 45.0) < 0.6 && abs(q.x - (floor(q.x / cp) + 0.5) * cp) < 0.38) { fc = vec3(0.3, 0.28, 0.25) * (0.35 + 0.9 * smoothstep(0.0, sz.y, q.y)) * (0.35 + 0.75 * sin(clamp((q.x - (floor(q.x / cp) + 0.5) * cp) / 0.76 + 0.5, 0.0, 1.0) * 3.14)); m = 1.0; } else if (r2 > (type == 1.0 ? 0.9 : type == 3.0 ? (k == 0 ? 0.9 : 2.0) : 0.84)) { float px = (lx - (r1 - 0.5) * 0.4) * cw, ph = 1.55 + 0.25 * r1; float bd = max(step(length(vec2(px, q.y - ph + 0.11) / vec2(0.1, 0.13)), 1.0), step(abs(px), 0.2 - 0.06 * smoothstep(0.9, 0.2, q.y)) * step(q.y, ph - 0.24)); if (bd > 0.0) { fc = mix(vec3(0.03, 0.03, 0.035), vec3(0.2, 0.19, 0.18), r1 * r1); fc *= 0.45 + 0.75 * sqrt(max(0.0, 1.0 - px * px / 0.045)) * smoothstep(0.0, 1.5, q.y); if (q.y < 0.85) { fc *= 0.6; if (abs(px) < 0.02) fc *= 0.2; } if (q.y > ph - 0.22) fc = vec3(0.24, 0.15, 0.1); m = 1.0; } }
    if (m > 0.0) { c = mix(c, fc * down * 1.3, fl); t = mix(t, tf, fl); h = o + d * t; } }
  if (dine || type == 1.0) { float tf = 2.2 * iv.z; vec3 q = o + d * tf; vec2 u = vec2((fract(q.x / 1.5 + bH1(sd)) - 0.5) * 1.5, q.y - 2.15); if (dine && tf < tx && tf < ty) c += vec3(5.0, 4.0, 2.8) * smoothstep(0.15, 0.11, length(u)) * fl + vec3(0.5, 0.36, 0.2) * exp(-dot(u, u) * 5.0); }
  return c * (0.45 + 0.55 / (1.0 + 0.05 * h.z * h.z));
}
// Ray through an opening of depth rv: returns glass-plane point; gl = 1 on the glass, 0 on the reveal; sets reveal normal and sun visibility
vec2 reveal(vec2 l, vec4 r, float rv, vec3 rd, vec3 sT, vec3 T, float px, out float gl, out vec3 rN, out float sun){
  vec2 q = l + rd.xy * (rv / -rd.z); vec2 e = vec2(min(q.x - r.x, r.z - q.x), min(q.y - r.y, r.w - q.y)); gl = bAA(min(e.x, e.y), px); float k = 1.0;
  if (gl < 0.5) { float kx = rd.x < 0.0 ? (r.x - l.x) / min(rd.x, -1e-4) : (r.z - l.x) / max(rd.x, 1e-4), ky = rd.y < 0.0 ? (r.y - l.y) / min(rd.y, -1e-4) : (r.w - l.y) / max(rd.y, 1e-4); k = min(kx, ky); bool sx = kx < ky; rN = sx ? T * -sign(rd.x) : vec3(0.0, -sign(rd.y), 0.0); k = clamp(k * -rd.z / rv, 0.0, 1.0); q = l + rd.xy * min(kx, ky); }
  sun = 1.0; if (sT.z > 0.02) { vec2 s = q + sT.xy / sT.z * rv * k; sun = bAA(min(min(s.x - r.x, r.z - s.x), min(s.y - r.y, r.w - s.y)), px + 0.02); } return q;
}
void glassPane(vec3 tint, vec3 T, vec2 id, vec2 f, float amt, float resolved){ // coated glass: tilted, slightly pillowed panes
  vec2 t = (vec2(bH3(vec3(id, vB.z)), bH3(vec3(id, vB.z + 7.0))) - 0.5) * amt + (f - 0.5) * amt * 0.9; gN = normalize(vNw + (T * t.x + vec3(0.0, t.y, 0.0)) * resolved); gRo = mix(0.13, 0.045, resolved); gMe = 1.0; gAlb = tint; gGlass = 1.0; }

void upper(vec2 p, vec2 gx, vec2 gy, vec2 fw, vec3 T, vec3 rd, vec3 sT, float dist){
  float kind = vB.w, fh = vA.w, bay = vB.x, mg = vB.y, sd = vB.z, ox = vD.x, y0 = vD.y, y1 = vD.z, rv = vD.w, sp = vE.z, gf = vF.w, xw = vA.x - 2.0 * mg; vec2 q0 = vec2(p.x - mg, p.y - gf), cell = vec2(bay, fh), id = floor(q0 / cell), l = q0 - id * cell; float px = max(fw.x, fw.y);
  float ins = bAA(q0.x, fw.x) * bAA(xw - q0.x, fw.x), ow = bay - 2.0 * ox, cx = train(q0.x, bay, ox, bay - ox, fw.x) * ins, cy = train(q0.y, fh, y0, y1, fw.y), op = cx * (sp < 0.5 ? cy : 1.0);
  float nr = 1.0 - smoothstep(0.25, 0.6, max(fw.x / ow, fw.y / (y1 - y0)));
  vec3 wa = vC.rgb, wN = vNw; float wr = 0.8, wm = 0.0; if (op < 0.99) wallMat(vE.x, p, gx, gy, fw, T, vC.rgb, sd, wa, wN, wr, wm);
  if (op < 0.004) { gAlb = wa; gN = wN; gRo = wr; gMe = wm; return; }
  if (sp < 0.5 && kind > 1.5 && nr > 0.0) { float in2 = step(ox - 0.12, l.x) * step(l.x, bay - ox + 0.12); float u = (y0 - l.y); wa *= 1.0 - nr * in2 * (0.45 * smoothstep(0.75, 0.0, u - 0.1) * step(0.1, u) * (0.35 + 0.65 * bH2(id + sd))); } // rain streaks below sills
  // mechanical floors
  float mech = kind < 1.5 && vA.z > 70.0 ? step(mod(id.y + floor(sd * 0.13), 21.0), 0.5) * step(5.0, id.y) : 0.0;
  if (mech > 0.5) { float lv = train(p.y, 0.24, 0.0, 0.1, fw.y); gAlb = mix(vec3(0.05), vec3(0.16), lv); gRo = 0.5; gMe = 0.3; gN = normalize(vNw + vec3(0.0, 0.5 * (1.0 - smoothstep(0.05, 0.12, fw.y)), 0.0)); return; }
  float gl = 1.0, sun = 1.0; vec3 rN = vNw; vec2 q = l; vec4 rc = vec4(ox, sp < 0.5 ? y0 : -20.0, bay - ox, sp < 0.5 ? y1 : 20.0);
  if (nr > 0.0) { q = reveal(l, rc, rv, rd, sT, T, px, gl, rN, sun); gl = mix(1.0, gl, nr); if (sp > 0.5) { float k = floor(q.y / fh); id.y += k; q.y -= k * fh; } }
  float sFar = sT.z > 0.02 ? clamp(1.0 - rv * abs(sT.x) / (sT.z * ow), 0.0, 1.0) * (sp < 0.5 ? clamp(1.0 - rv * abs(sT.y) / (sT.z * (y1 - y0)), 0.0, 1.0) : 1.0) : 1.0; sun = mix(sFar, sun, nr);
  float vis = mix(cy, bAA(min(q.y - y0, y1 - q.y), px), nr); vec2 g = vec2((q.x - ox) / ow, (q.y - y0) / (y1 - y0));
  // sashes, mullions, transoms
  float fwd = kind < 0.5 ? 0.028 : 0.055, eb = min(min(q.x - ox, bay - ox - q.x), min(q.y - y0, y1 - q.y)), fr = 1.0 - bAA(eb - fwd, px); if (kind > 1.5) { fr = max(fr, 1.0 - bAA(abs(q.y - mix(y0, y1, vE.w < 0.5 ? 0.5 : 0.72)) - 0.03, px)); if (ow > 1.75 || vE.w > 0.7) fr = max(fr, 1.0 - bAA(abs(q.x - bay * 0.5) - 0.03, px)); } fr = mix(0.14, fr, nr);
  vec3 frc = vE.w < 0.35 ? vec3(0.03) : vE.w < 0.65 ? vec3(0.055, 0.045, 0.04) : vE.w < 0.85 ? vec3(0.36, 0.35, 0.33) : vec3(0.12, 0.13, 0.13);
  // who is in: whole floors, tenant runs, single rooms; faded to the average of whatever no longer resolves
  float res = vF.y > 0.99 ? 1.0 : vF.y > 0.01 ? step(bH1(sd * 1.7), vF.y) : 0.0, occ = vE.y, run = res > 0.5 ? 2.0 : 4.0 + floor(bH2(vec2(id.y, sd)) * 7.0), ten = floor((id.x + floor(bH2(vec2(id.y, sd + 1.0)) * 9.0)) / run), fr1 = bH2(vec2(id.y, sd + 2.0)), pT = res > 0.5 ? occ * (0.6 + 0.8 * fr1) : fr1 < occ * 0.35 ? 0.96 : fr1 < 0.52 ? 0.03 : occ * 1.25;
  float tl = step(bH3(vec3(ten, id.y, sd + 3.0)), pT), wl = tl * step(bH3(vec3(id, sd + 4.0)), 0.86), f1_ = smoothstep(0.3, 0.8, fw.x / bay), f2_ = smoothstep(0.3, 0.9, fw.x / (bay * run)), f3_ = smoothstep(0.35, 0.9, fw.y / fh);
  float lit = mix(mix(mix(wl, tl * 0.86, f1_), pT * 0.86, f2_), occ * 0.75, f3_), tk = bH3(vec3(ten, id.y, sd + 5.0)), br = mix(0.35 + 1.1 * bH3(vec3(ten, id.y, sd + 6.0)) * bH3(vec3(ten, id.y, sd + 6.5)) + 0.25 * tk, 0.85, f3_);
  vec3 lc = warm(res > 0.5 ? tk * 0.62 : 0.3 + 0.5 * bH1(sd + 3.0) + 0.2 * tk); if (res > 0.5 && tk > 0.94) lc = vec3(0.35, 0.55, 1.0) * 0.6; lc = mix(lc, warm(res > 0.5 ? 0.35 : 0.36 + 0.5 * bH1(sd + 3.0)), f3_);
  float bh = bH3(vec3(id, sd + 8.0)), bl = bh < 0.42 ? 0.0 : (bh - 0.42) / 0.58; bl *= res > 0.5 ? 1.0 : 0.75; if (kind < 0.5) bl *= 0.5; float bd = mix(bl * 0.8, bAA(g.y - 1.0 + bl, px / (y1 - y0)), nr) * vis; vec3 bc = mix(vec3(0.5, 0.47, 0.42), vec3(0.62), tk) * mix(1.0, 0.75 + 0.25 * sin(q.y * 125.0), 1.0 - smoothstep(0.008, 0.02, px));
  vec3 rm = vec3(0.6); float nR = uBRef < 0.5 ? 0.0 : nr * (1.0 - smoothstep(0.05, 0.16, px)); if (nR > 0.0 && gl > 0.0 && vis > 0.0 && lit + 1.0 - uLamp > 0.05) { float rn = res > 0.5 ? 1.0 : 4.0, ri = floor(id.x / rn); rm = mix(rm, room(vec3(q.x + (id.x - ri * rn) * bay, q.y, 0.0), vec3(rd.xy, -rd.z), vec3(rn * bay, fh - 0.45, res > 0.5 ? 4.2 : 7.5), bH3(vec3(ri, id.y, sd)) * 311.0, res > 0.5 ? 1.0 : 0.0, px), nR); }
  float nv = clamp(-rd.z, 0.0, 1.0), F = 0.05 + 0.95 * pow(1.0 - nv, 5.0); vec3 tint = kind < 0.5 ? vC.rgb : kind < 1.5 ? mix(vec3(0.09, 0.105, 0.115), vec3(0.17, 0.2, 0.22), bH1(sd + 11.0)) : vec3(0.065, 0.075, 0.08); tint *= mix(1.0, 0.8 + 0.4 * bH3(vec3(id, sd + 9.0)), nr);
  float thr = (1.0 - F) * vis * gl * (1.0 - fr) * (kind < 0.5 ? 0.62 : 0.85);
  vec3 seen = mix(rm, bc * 0.8, bd); vec3 lum = lc * br * (lit * mix(1.0, 0.6, bd));
  glassPane(tint, T, id, fract(q0 / cell), kind < 0.5 ? 0.012 : 0.009, nr);
  gEm = seen * lum * thr * (uLamp * 1.05 + 0.05); gBehind = (seen * 0.14 + bc * bd * 0.75) * thr;
  // spandrels
  if (vis < 0.999) { if (sp < 1.5 && sp > 0.5) { gAlb = mix(tint * 0.75, gAlb, vis); gRo = mix(max(gRo, 0.09), gRo, vis); } else if (sp > 1.5) { vec3 pc = kind < 2.5 ? vC.rgb * 0.45 : mix(vec3(0.05, 0.055, 0.05), vec3(0.13, 0.1, 0.07), bH1(sd + 13.0)); float rel = nr * step(0.15, g.x) * step(g.x, 0.85); pc *= 0.85 + 0.3 * rel; gAlb = mix(pc, gAlb, vis); gMe = mix(0.35, gMe, vis); gRo = mix(0.5, gRo, vis); gGlass *= vis; gN = normalize(mix(vNw, gN, vis)); } }
  gAlb = mix(gAlb, frc, fr * max(vis, step(sp, 1.5) * step(0.5, sp))); gMe = mix(gMe, 0.3, fr); gRo = mix(gRo, 0.42, fr); gGlass *= 1.0 - fr; gN = normalize(mix(gN, vNw, fr));
  if (gl < 0.999) { if (op >= 0.99) wallMat(vE.x, p, gx, gy, fw, T, vC.rgb, sd, wa, wN, wr, wm); gAlb = mix(wa * 0.8, gAlb, gl); gN = normalize(mix(rN, gN, gl)); gRo = mix(wr, gRo, gl); gMe = mix(0.0, gMe, gl); gGlass *= gl; gEm += (1.0 - gl) * wa * lc * lit * vis * uLamp * 0.22; }
  if (sp < 0.5 && nr > 0.0) gAO *= mix(1.0, 0.75, nr * op);
  gSun *= mix(1.0, sun, op); gAlb = mix(wa, gAlb, op); gN = normalize(mix(wN, gN, op)); gRo = mix(wr, gRo, op); gMe = mix(wm, gMe, op); gEm *= op; gBehind *= op; gGlass *= op;
}
void street(vec2 p, vec2 gx, vec2 gy, vec2 fw, vec3 T, vec3 rd, vec3 sT, float dist){
  float W = vA.x, H = vA.z, kind = vB.w, sd = vB.z, dx = vB.x, dw = vB.y, ri = vD.x, top = vD.y, ph = vD.z, rv = vD.w, lit = vC.a, sty = vE.y, px = max(fw.x, fw.y); vec3 wa, wN = vNw; float wr, wm; vec2 pw = p + vec2(sd, 0.0);
  wallMat(vE.x, pw, gx, gy, fw, T, vF.rgb, sd, wa, wN, wr, wm); vec3 frc = vE.w < 0.5 ? vec3(0.025) : vE.w < 0.75 ? vec3(0.07, 0.05, 0.035) : vec3(0.2, 0.2, 0.2); vec3 lc = warm(0.25 + 0.75 * vE.z * vE.z);
  if (kind > 7.5) { // service bay: entrance door, garage shutter, vents, high windows
    vec4 r = sty < 0.5 ? vec4(dx, 0.0, dx + dw, 2.5) : sty < 1.5 ? vec4(ph + 0.3, 0.0, W - ph - 0.3, 3.4) : sty < 2.5 ? vec4(W * 0.5 - 0.9, 1.5, W * 0.5 + 0.9, 2.9) : vec4(dx, 0.0, dx + dw, 2.25); float op = bAA(min(min(p.x - r.x, r.z - p.x), min(p.y - r.y, r.w - p.y)), px), gl = 1.0, sun = 1.0; vec3 rN = vNw; gAlb = wa; gN = wN; gRo = wr; gMe = wm; if (op <= 0.0) return;
    vec2 q = reveal(p, r, rv, rd, sT, T, px, gl, rN, sun), f = (q - r.xy) / (r.zw - r.xy); vec3 a = vC.rgb * 1.6 + 0.02; float ro = 0.5, me = 0.0, em = 0.0; vec3 n = vNw;
    if (sty > 0.5 && sty < 1.5) { a = mix(vec3(0.22, 0.22, 0.21), a, 0.4); float s = sin(q.y * 78.0) * (1.0 - smoothstep(0.02, 0.05, px)); n = normalize(vNw + vec3(0.0, s * 0.5, 0.0)); me = 0.4; a *= 0.75 + 0.25 * textureGrad(tCon, pw * 0.3, gx * 0.3, gy * 0.3).g / 0.125; }
    else if (sty > 1.5 && sty < 2.5) { a = vec3(0.04); me = 1.0; ro = 0.06; em = lit * 0.5; float bar = 1.0 - bAA(abs(fract(q.x / 0.16) - 0.5) * 0.16 - 0.012, px); a = mix(a, vec3(0.03), bar); em *= 1.0 - bar; gGlass = 1.0 - bar; }
    else { float pan = step(abs(f.x - 0.5), 0.34) * (step(abs(f.y - 0.27), 0.17) + step(abs(f.y - 0.72), 0.2)); if (sty < 0.5 && f.y > 0.5 && pan > 0.5) { a = vec3(0.06); me = 1.0; ro = 0.07; em = 0.8 * lit; gGlass = 1.0; } else a *= 1.0 - 0.25 * pan; }
    gAlb = mix(wa, mix(wa * 0.6, a, gl), op); gN = normalize(mix(wN, mix(rN, n, gl), op)); gRo = mix(wr, ro, op * gl); gMe = mix(wm, me, op * gl); gEm = lc * em * op * gl * uLamp; gSun *= mix(1.0, sun, op); gGlass *= op * gl; gAO *= mix(1.0, 0.7, op); return; }
  float shop = step(kind, 6.5), shut = step(0.5, vA.w); vec4 r = vec4(ph, 0.0, W - ph, top); float op = bAA(min(min(p.x - r.x, r.z - p.x), r.w - p.y), px), gl = 1.0, sun = 1.0; vec3 rN = vNw; vec2 q = p; float nr = 1.0 - smoothstep(0.12, 0.4, px);
  gAlb = wa; gN = wN; gRo = wr; gMe = wm; if (op <= 0.0) return;
  if (nr > 0.0) { q = reveal(p, r, rv, rd, sT, T, px, gl, rN, sun); gl = mix(1.0, gl, nr); }
  if (shut > 0.5) { float s = sin(q.y * 70.0) * (1.0 - smoothstep(0.02, 0.05, px)); vec3 a = mix(vec3(0.3, 0.3, 0.29), vC.rgb * 2.0, 0.35) * (0.7 + 0.3 * textureGrad(tCon, pw * 0.27, gx * 0.27, gy * 0.27).g / 0.125); a *= 1.0 - 0.5 * smoothstep(0.7, 0.0, q.y); gAlb = mix(wa, mix(wa * 0.6, a, gl), op); gN = normalize(mix(wN, mix(rN, normalize(vNw + vec3(0.0, s * 0.5, 0.0)), gl), op)); gRo = mix(wr, 0.5, op); gMe = 0.3 * op; gSun *= mix(1.0, sun, op); gAO *= 0.75; return; }
  float door = shop > 0.5 ? step(dx, q.x) * step(q.x, dx + dw) * step(q.y, 2.45) : 0.0, base = mix(ri, 0.09, max(door, 1.0 - shop)); float mw = shop > 0.5 ? (r.z - r.x) / max(1.0, floor((r.z - r.x) / 1.9 + 0.5)) : (r.z - r.x) / max(1.0, floor((r.z - r.x) / 1.5 + 0.5));
  float mu = abs(fract((q.x - r.x) / mw + 0.5) - 0.5) * mw - 0.035; if (door > 0.5) mu = min(min(q.x - dx, dx + dw - q.x), dw > 1.5 ? abs(q.x - dx - dw * 0.5) : 9.0) - 0.05; else if (shop > 0.5 && q.y < 2.5) mu = min(mu, min(abs(q.x - dx), abs(q.x - dx - dw)) - 0.05);
  float tr = shop > 0.5 ? abs(q.y - 2.5) - 0.045 : abs(q.y - 2.8) - 0.04, fr = 1.0 - bAA(min(min(mu, tr), min(q.y - base, top - q.y - 0.07)), px); fr = mix(0.22, fr, nr); float risr = (1.0 - bAA(q.y - base, px)) * nr;
  vec3 rm = vec3(0.3, 0.28, 0.25); float nR = uBRef < 0.5 ? 0.0 : nr * (1.0 - smoothstep(0.06, 0.2, px)); if (nR > 0.0) rm = mix(rm, room(vec3(q.x + (shop > 0.5 ? 0.0 : sty), q.y, 0.0), vec3(rd.xy, -rd.z), vec3(shop > 0.5 ? W : ri, shop > 0.5 ? top + 0.35 : H - 0.4, shop > 0.5 ? 5.0 + 4.0 * bH1(sd + 47.0) : 7.0 + 9.0 * bH1(sd + 47.0)), sd, shop > 0.5 ? 2.0 : 3.0, px), nR);
  float nv = clamp(-rd.z, 0.0, 1.0), F = 0.06 + 0.94 * pow(1.0 - nv, 5.0), thr = (1.0 - F) * (1.0 - fr) * (1.0 - risr) * gl * 0.92;
  float post = 0.0; vec3 pc = vec3(0.0); if (shop > 0.5 && nR > 0.0) { vec2 c = vec2((q.x - r.x) / mw, (q.y - 1.15) / 0.7); float pi = floor(c.x), k = bH2(vec2(pi, sd + 21.0)); vec2 u = vec2((fract(c.x) - 0.5) * mw / 0.5, c.y - 0.5); post = step(k, 0.22) * step(abs(u.x), 0.5) * step(abs(u.y), 0.5) * nR * (1.0 - door); pc = mix(vec3(0.6, 0.58, 0.5), vec3(bH1(sd + pi), bH1(sd + pi + 2.0), bH1(sd + pi + 4.0)) * 0.6, step(abs(u.y + 0.1), 0.28)); }
  glassPane(mix(vec3(0.13, 0.145, 0.15), vec3(0.075, 0.085, 0.09), uLamp), T, vec2(floor((q.x - r.x) / mw), 0.0), vec2(0.5), 0.012, nr); float day = 0.045 * step(0.1, lit); rm = mix(min(rm, vec3(0.9)), rm, uLamp); lc = mix(vec3(1.0, 0.95, 0.88), lc, uLamp); // shops keep their lights on by day
  gEm = rm * lc * lit * thr * (1.0 - post) * (uLamp * (shop > 0.5 ? 1.45 : 1.3) + day * (1.0 - uLamp)); gBehind = (rm * 0.12 * (1.0 - post) + pc * post * 0.7) * thr; gEm += pc * post * lc * lit * 0.22 * uLamp * thr;
  gAlb = mix(gAlb, frc, fr); gMe = mix(gMe, 0.4, fr); gRo = mix(gRo, 0.4, fr); gN = normalize(mix(gN, vNw, fr)); gGlass *= 1.0 - fr;
  if (risr > 0.0) { vec3 rc = shop > 0.5 ? vC.rgb * 1.3 + 0.012 : frc; rc *= 1.0 - 0.5 * smoothstep(0.35, 0.0, q.y); gAlb = mix(gAlb, rc, risr); gMe = mix(gMe, 0.0, risr); gRo = mix(gRo, 0.45, risr); gGlass *= 1.0 - risr; }
  if (gl < 0.999) { gAlb = mix(wa * 0.7, gAlb, gl); gN = normalize(mix(rN, gN, gl)); gMe *= gl; gRo = mix(0.7, gRo, gl); gGlass *= gl; gEm += (1.0 - gl) * wa * lc * lit * uLamp * 0.7; }
  gSun *= mix(1.0, sun, op); gAlb = mix(wa, gAlb, op); gN = normalize(mix(wN, gN, op)); gRo = mix(wr, gRo, op); gMe = mix(wm, gMe, op); gEm *= op; gBehind *= op; gGlass *= op; gAO *= mix(1.0, 0.8, op);
}
void surface(vec3 N0){
  vec2 p = vU, gx = dFdx(p), gy = dFdy(p), fw = max(abs(gx), abs(gy)); vec3 V = normalize(vFrW - cameraPosition), T = vec3(vNw.z, 0.0, -vNw.x); float kind = vB.w, dist = distance(vFrW, cameraPosition); vec3 rd = vec3(dot(V, T), V.y, min(dot(V, vNw), -0.015)), sT = vec3(dot(uBSun, T), uBSun.y, dot(uBSun, vNw));
  gN = N0; gEm = gBehind = vec3(0.0); gRo = 0.8; gMe = 0.0; gGlass = 0.0; gAlb = vC.rgb; gAO = abs(vNw.y) > 0.5 ? 0.9 : canyonAO(vFrW, vNw); gSun = 1.0; gSunC = uLamp > 0.6 ? 1.0 : citySun(vFrW, N0, uBSun); if (uBRef < -0.5) return;
  if (kind < 5.5) upper(p, gx, gy, fw, T, rd, sT, dist);
  else if (kind < 8.5) street(p, gx, gy, fw, T, rd, sT, dist);
  else if (kind < 9.5) wallMat(vE.x, p, gx, gy, fw, T, vC.rgb, vB.z, gAlb, gN, gRo, gMe);
  else if (kind < 10.5) { float pt = vD.z; gRo = vD.x; gMe = vD.y; vec2 w = abs(vNw.y) > 0.5 ? vFrW.xz : p; float c = texture2D(tCon, w * 0.23).g / 0.125; gAlb *= mix(0.6, 1.05, smoothstep(0.3, 1.5, c)); if (abs(vNw.y) < 0.5) { if (pt == 1.0) { float k = train(p.y, 0.2, 0.0, 0.09, fw.y); gAlb *= mix(0.3, 1.0, k); } else if (pt == 2.0) { gAlb *= mix(0.3, 1.0, train(p.x, 0.6, 0.0, 0.32, fw.x)); gEm = vec3(1.0, 0.8, 0.55) * vD.w * uLamp * (1.0 - train(p.x, 0.6, 0.0, 0.32, fw.x)); } else if (pt == 5.0) gAlb *= mix(0.72, 1.0, train(p.x, 0.17, 0.02, 0.17, fw.x)); }
    if (pt == 4.0) gEm = vec3(1.0, 0.025, 0.01) * 9.0 * uLamp * (0.25 + 0.75 * smoothstep(-0.2, 0.5, sin(uTime * 2.2 + vB.z))); if (pt == 6.0) gEm = vC.rgb * 2.2 * uLamp; if (pt == 7.0) { gAlb *= 1.0 - 0.5 * train(p.x, 1.1, 0.0, 0.12, fw.x); gEm = gAlb * vec3(1.0, 0.72, 0.42) * vD.w * 1.5 * uLamp * exp(-(p.y - vA.y) / 2.2); } }
  else { vec2 w = vFrW.xz; float c = texture2D(tCon, w * 0.06 + vB.z).g / 0.125, d = texture2D(tCon, w * 0.5).g / 0.125; gAlb *= mix(0.45, 1.15, smoothstep(0.4, 1.5, c)) * mix(0.8, 1.1, d * 0.6); vec2 fs = fwidth(w); gAlb *= 1.0 - 0.25 * train(w.x, 4.0, 0.0, 0.06, fs.x); float pud = smoothstep(0.95, 0.7, c) * uWet; gRo = mix(0.92, 0.1, pud); gAlb *= 1.0 - 0.4 * uWet; }
  if (kind < 5.5 && vF.z != 0.0) { vec3 gc = mix(vec3(1.0, 0.68, 0.36), vec3(0.72, 0.86, 1.0), step(0.75, bH1(vB.z + 31.0))); float k = vF.z > 0.0 ? vF.z * 1.5 * exp(-(p.y - vA.y) / 5.5) : -vF.z * 0.8 * smoothstep(7.0, 0.0, vA.z - p.y) * (0.35 + 0.65 * train(p.x, 1.5, 0.0, 0.5, fw.x)); gEm += gc * k * uLamp * (vF.z > 0.0 ? gAlb * (1.0 - gGlass) * 1.6 : vec3(0.17)); }
}`;
export function wrapLighting(m, glassy) { // canyon occlusion, analytic window shadows and city reflections on top of patch()
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + '|bld' + glassy;
  m.onBeforeCompile = (sh, r) => { base(sh, r); let s = sh.fragmentShader; const hook = (a, b) => { if (!s.includes(a)) console.warn('[buildings] lighting hook missing:', a); s = s.replace(a, b); };
    hook('s = 1.0 - 0.85 * frCity(vFrW) * (1.0 - smoothstep(15.0, 90.0, vFrW.y));', 's = gSunC;'); hook('directLight.color *= frSunShadow();', 'directLight.color *= frSunShadow() * gSun;');
    hook('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 amb_ = irradiance * RECIPROCAL_PI; reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectDiffuse += diffuseColor.rgb * uBSunC * (0.022 * max(uBSun.y, 0.0) * (1.0 - uLamp)); { float hy_ = max(vFrW.y - 4.0, 0.0); reflectedLight.indirectDiffuse += (diffuseColor.rgb + 0.012) * (1.0 - metalnessFactor * 0.35) * uLamp * (vec3(1.0, 0.68, 0.42) * (0.11 * exp(-hy_ / 11.0) + 0.085 * exp(-hy_ / 60.0)) + vec3(0.42, 0.58, 1.0) * 0.035); } reflectedLight.indirectSpecular *= mix(gAO, 1.0, gGlass);
      ${glassy ? `if (gGlass > 0.05) { vec3 V_ = normalize(vFrW - cameraPosition), R_ = reflect(V_, gN); float ds_ = distance(vFrW, cameraPosition); vec3 F_ = gAlb + (1.0 - gAlb) * pow(1.0 - clamp(dot(-V_, gN), 0.0, 1.0), 5.0); vec4 c_ = ds_ < 900.0 && uBRef > 1.5 ? cityRefl(vFrW + vNw, R_, amb_) : vec4(0.0); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, c_.rgb * F_, c_.a * gGlass); }
      reflectedLight.indirectDiffuse += gBehind * amb_ * gAO;` : ''} }`); sh.fragmentShader = s; };
  return m;
}
export const flatTex = () => { const t = new THREE.TextureLoader().load('/assets/tex/brushed_concrete_diff.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; }; // grime masks: anisotropic filtering at street angles costs far more than it shows
export function facadeMaterial(tCity, uFocus, uBRef) {
  const u = { uBRef, tCity: { value: tCity }, uBFocus: uFocus, uBSun: G.uSunDir, uBSunC: G.uSunColor, tBrA: { value: tex('brick_wall_006_diff', true) }, tBrAN: { value: tex('brick_wall_006_nor') }, tBrB: { value: tex('brick_wall_10_diff', true) }, tBrBN: { value: tex('brick_wall_10_nor') }, tCon: { value: flatTex() } };
  return wrapLighting(patch(new THREE.MeshStandardMaterial({ roughness: 1 }), { canyon: false, uniforms: u, defs: `uniform vec3 uBSun, uBSunC; uniform float uBRef;\n${PARS}`,
    vertDefs: 'attribute vec4 aA, aB, aC, aD, aE, aF; attribute vec2 aU; flat varying vec4 vA, vB, vC, vD, vE, vF; flat varying vec3 vNw; varying vec2 vU;', vert: 'vA = aA; vB = aB; vC = aC; vD = aD; vE = aE; vF = aF; vU = aU; vNw = normalize(normal);',
    color: 'surface(normalize(inverseTransformDirection(vNormal, viewMatrix))); diffuseColor.rgb = gAlb;', rough: 'roughnessFactor = gRo; metalnessFactor = gMe;', normal: 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);', emissive: 'totalEmissiveRadiance += gEm;', key: 'facade' }), true);
}
