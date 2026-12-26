// Race courses (pure): a course is a list of road crossings joined by straight legs. Everything else (gates, grid, lengths) is derived from it.
import { GRIDS, BRIDGE, avenueHalf, STREET_HALF } from '../../../../shared/layout.js';
// medals: gold, silver and bronze lap times of the time trial, from the pace of the hard, medium and easy drivers.
// start / finish: metres along the first leg / the last leg. Loops start and finish at the same line on the first leg.
const DEFS = [
  { id: 'downtown', medals: [54.5, 58, 64], title: 'Downtown sprint', blurb: 'Six corners round the towers and the park', laps: 2, start: 95, nodes: [[-240, -1630], [-240, -1130], [240, -1130], [240, -1430], [0, -1430], [0, -1630]] },
  { id: 'tour', medals: [107, 112, 121], title: 'Bridge grand tour', blurb: 'Over the bridge, round the headland and back', laps: 1, start: 75, nodes: [[0, -1030], [0, 1030], [120, 1030], [120, 930], [0, 930], [0, -1230], [240, -1230], [240, -1030]] },
  { id: 'headland', medals: [46, 49, 54.5], title: 'Headland loop', blurb: 'Short and tight, brakes matter', laps: 3, start: 95, nodes: [[240, 1230], [240, 930], [0, 930], [0, 1030], [-240, 1030], [-240, 1230]] },
  { id: 'coast', medals: [79.5, 83.5, 90.5], title: 'Coast run', blurb: 'One way from the towers to the far headland', laps: 1, open: true, start: 80, finish: 190, nodes: [[-240, -1830], [-240, -1430], [0, -1430], [0, 930], [240, 930], [240, 1230], [-240, 1230]] },
];
const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
export const heading = (a, b) => Math.atan2(b[0] - a[0], a[1] - b[1]);
export const roadHalf = (a, b) => (a[0] === b[0] ? avenueHalf(a[0]) : STREET_HALF); // kerb line
function build(d) {
  const n = d.nodes.length, legs = []; let s = 0;
  for (let i = 0; i < (d.open ? n - 1 : n); i++) { const a = d.nodes[i], b = d.nodes[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]); legs.push({ a, b, len, s, h: heading(a, b), half: roadHalf(a, b), dx: (b[0] - a[0]) / len, dz: (b[1] - a[1]) / len }); s += len; }
  const at = (l, t) => ({ x: l.a[0] + l.dx * t, z: l.a[1] + l.dz * t, h: l.h, half: l.half + 5, leg: legs.indexOf(l), s: l.s + t }); // + the pavement, so cutting a kerb still counts
  const gates = [at(legs[0], d.start)];
  legs.forEach((l, i) => {
    // one gate in the middle of every block-long leg; long legs get more, never over 500 m apart
    const from = i ? 0 : d.start, k = Math.max(1, Math.ceil((l.len - from) / 500)), end = d.open && i === legs.length - 1;
    for (let j = 0; j < k; j++) { const t = from + ((l.len - from) * (j + 0.5)) / k; if (!end || t < l.len - d.finish - 60) gates.push(at(l, t)); }
    if (end) gates.push(at(l, l.len - d.finish));
  });
  return { ...d, legs, gates, len: s };
}
export const CIRCUITS = DEFS.map(build);
export const circuitById = (id) => CIRCUITS.find((c) => c.id === id) || CIRCUITS[0];
// Two staggered columns behind the start line, in the lanes of the driving side. Slot 0 is pole position.
export function gridSlots(c, n) { const l = c.legs[0], out = []; for (let i = 0; i < n; i++) { const t = c.start - 7 - 7.5 * i, o = i % 2 ? 6.4 : 2.6; out.push({ x: l.a[0] + l.dx * t - l.dz * o, z: l.a[1] + l.dz * t + l.dx * o, h: l.h }); } return out; }
// Did the car cross the line of gate g on its way from (x0, z0) to (x1, z1), in the right direction? Returns how far along that step (0..1], or 0.
export function crossed(g, x0, z0, x1, z1) {
  const fx = Math.sin(g.h), fz = -Math.cos(g.h), a = (x0 - g.x) * fx + (z0 - g.z) * fz, b = (x1 - g.x) * fx + (z1 - g.z) * fz; if (a >= 0 || b < 0 || b - a > 40) return 0;
  const u = a / (a - b), x = x0 + (x1 - x0) * u - g.x, z = z0 + (z1 - z0) * u - g.z; return Math.abs(x * -fz + z * fx) < g.half ? u : 0;
}
export { wrap };
// Is (x, z) on a carriageway (kerb to kerb) of one of the street grids or the bridge?
export function onRoad(x, z, m = 0) {
  if (Math.abs(z) < 921) return Math.abs(x) <= BRIDGE.halfWidth - m;
  for (const g of GRIDS) { const z0 = Math.min(...g.zs) - 9, z1 = Math.max(...g.zs) + 9; if (z < z0 || z > z1 || x < g.xs[0] - 9 || x > g.xs.at(-1) + 9) continue; if (g.xs.some((v) => Math.abs(x - v) <= avenueHalf(v) - m) || g.zs.some((v) => Math.abs(z - v) <= STREET_HALF - m)) return true; }
  return false;
}
