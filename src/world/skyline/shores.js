// Pure functions describing the coast and terrain outside the drivable street grids. No three.js.
import { GROUND_Y } from '../../../shared/layout.js';
export const LAND_Y = GROUND_Y - 0.1;
const N = [[-7600, -4700], [-5000, -3300], [-3500, -2000], [-2500, -1250], [-1700, -960], [-900, -900], [900, -900], [1500, -930], [2100, -760], [2700, -800], [3400, -1050], [4300, -700], [5200, -260], [5800, 0], [7600, 0]];
const S = [[-7600, 6400], [-4200, 4300], [-3200, 2600], [-2400, 1480], [-1500, 1040], [-420, 900], [420, 900], [1200, 1010], [2200, 880], [3200, 980], [4300, 620], [5200, 250], [5800, 0], [7600, 0]];
const at = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [a, p] = T[i - 1], [b, q] = T[i], t = (x - a) / (b - a), s = t * t * (3 - 2 * t); return p + (q - p) * s; } return T.at(-1)[1]; };
const wob = (x, e) => (Math.abs(x) > e && x < 5700 ? Math.min(1, (Math.abs(x) - e) / 200) * (14 * Math.sin(x * 0.013) + 9 * Math.sin(x * 0.041 + 1.3)) : 0);
export const shoreN = (x) => at(N, x) + wob(x, 900) * 0.7;
export const shoreS = (x) => at(S, x) + wob(x, 420);
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
export const ridge = (x, z) => { let a = 0, k = 0.55, f = 1 / 1700; for (let i = 0; i < 4; i++) { a += k * (1 - Math.abs(2 * vn(x * f + 7.3 * i, z * f + 3.1 * i) - 1)); k *= 0.46; f *= 2.1; } return a; };
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function terrainY(x, z) { // solid ground height outside the grids
  if (z < 0) { const m = Math.max(ss(-3700, -5400, z) * 0.95, ss(4300, 6000, x) * ss(-60, -700, z), ss(-3300, -4600, x)) * ss(0, 260, shoreN(x) - z); return LAND_Y + m * (30 + 430 * ridge(x, z)); }
  const m = Math.max(ss(1500, 2900, z), ss(-560, -1500, x) * 0.8, ss(2300, 3600, x) * 0.7, ss(4300, 6000, x)) * ss(0, 240, z - shoreS(x)); return LAND_Y + m * (24 + 360 * ridge(x + 900, z));
}
export const XS = (() => { const a = [0]; for (const v of [140, 280, 420, 560, 730, 900]) a.push(v, -v); for (let v = 960; v < 2400; v += 60) a.push(v, -v); for (let v = 2400; v <= 7600; v += 130) a.push(v, -v); return a.sort((p, q) => p - q); })();
