// Minimap: heading up, land lighter than water, zooms out with speed. Marks outside the disc sit on its edge.
import { GRIDS, CIRCUIT } from '../../../shared/layout.js';
const S = 360, CY = 212, R = 172;
export function createMap(cv) {
  const g = cv.getContext('2d'), streets = new Path2D(), bridge = new Path2D(), arrow = new Path2D('M0 -15L10 12L0 6L-10 12Z'); let zoom = 0.6, sx = 0, sz = 0, sn = 0, cs = 1;
  for (const G of GRIDS) { for (const x of G.xs) { streets.moveTo(x, G.zs[0]); streets.lineTo(x, G.zs.at(-1)); } for (const z of G.zs) { streets.moveTo(G.xs[0], z); streets.lineTo(G.xs.at(-1), z); } } bridge.moveTo(0, -930); bridge.lineTo(0, 930);
  const dot = (o, color, r, edge) => {
    let x = ((o.x - sx) * cs + (o.z - sz) * sn) * zoom + S / 2, y = (-(o.x - sx) * sn + (o.z - sz) * cs) * zoom + CY; const dx = x - S / 2, dy = y - S / 2, d = Math.hypot(dx, dy), lim = R - r;
    if (d > lim) { if (!edge) return; x = S / 2 + (dx / d) * lim; y = S / 2 + (dy / d) * lim; } g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  };
  return (car, traffic, others, actors, marks, gate) => {
    zoom += (0.62 - 0.24 * Math.min(1, Math.abs(car.speed) / 65) - zoom) * 0.06; sx = car.x; sz = car.z; sn = Math.sin(car.h); cs = Math.cos(car.h);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.translate(S / 2, CY); g.rotate(-car.h); g.scale(zoom, zoom); g.translate(-car.x, -car.z);
    g.fillStyle = '#26303b'; for (const { land: l } of GRIDS) g.fillRect(l.x0, l.z0, l.x1 - l.x0, l.z1 - l.z0); g.strokeStyle = '#6f7f8f'; g.lineWidth = 13; g.stroke(streets); g.strokeStyle = '#a3b1be'; g.lineWidth = 20; g.stroke(bridge);
    g.setTransform(1, 0, 0, 1, 0, 0); for (const t of traffic) dot(t, '#ffffff70', 3.5); for (const m of marks) dot(m, m.color || '#ffb454', Math.max(5, Math.min(14, m.r || 8)), true); if (gate) dot(gate, '#ffb454', 10, true); for (const a of actors) dot(a.s, a.s.mapColor || '#6fb8ff', 7, true); for (const o of others) dot(o, '#6fb8ff', 7, true);
    g.translate(S / 2, CY); g.fillStyle = '#fff'; g.strokeStyle = '#05070a'; g.lineWidth = 3; g.stroke(arrow); g.fill(arrow);
  };
}
export const gateOf = (r) => (r && !r.time ? CIRCUIT[r.gate] : null);
