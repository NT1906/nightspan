// World layout: the single source of truth for WHERE things are. Pure JS (no three.js) so the
// server, physics, traffic and renderer all agree. Units are metres; y is up; sea level is y=0.
// Heading h: 0 faces -z (towards downtown from the bridge), positive turns right. forward=(sin h, -cos h) in (x,z).
export const GROUND_Y = 4;
export const CURB = 0.15;
export const LANE_W = 3.4;

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hash2 = (a, b) => rng((a * 73856093) ^ (b * 19349663) ^ 0x5bd1e995)();

export const BRIDGE = {
  halfLen: 900, halfWidth: 13.2, walkway: 3, rise: 34, towersZ: [-450, 450], towerTop: 196,
  cableX: 14.6, hangerSpacing: 15, lampSpacing: 36, lampX: 13.6, lampH: 10, lanes: 3,
};
export const deckY = (z) => GROUND_Y + BRIDGE.rise * 0.5 * (1 + Math.cos((Math.PI * Math.max(-900, Math.min(900, z))) / 900));
export const deckSlope = (z) => (Math.abs(z) > 900 ? 0 : -BRIDGE.rise * 0.5 * (Math.PI / 900) * Math.sin((Math.PI * z) / 900));

function grid(name, x0, nx, z0, nz, dirZ, land) {
  const px = 120, pz = 100;
  const g = { name, x0, z0, nx, nz, px, pz, dirZ, land, xs: [], zs: [] };
  for (let i = 0; i < nx; i++) g.xs.push(x0 + i * px);
  for (let j = 0; j < nz; j++) g.zs.push(z0 + dirZ * j * pz);
  return g;
}
// land = rectangle of solid ground {x0,x1,z0,z1}
export const DOWNTOWN = grid('downtown', -720, 13, -930, 10, -1, { x0: -900, x1: 900, z0: -2000, z1: -900 });
export const HEADLAND = grid('headland', -240, 5, 930, 4, 1, { x0: -420, x1: 420, z0: 900, z1: 1420 });
export const GRIDS = [DOWNTOWN, HEADLAND];

// Half width of the carriageway for a north-south avenue at x / an east-west street.
export const avenueHalf = (x) => (Math.abs(x) < 1 ? BRIDGE.halfWidth : 9);
export const STREET_HALF = 9;
export const SIDEWALK = 4.5;

export const STREET_LAMP = { aveSpacing: 100 / 3, stSpacing: 30, offset: 1.0, h: 8.5 };

// Blocks: raised kerbed areas between roads. inner = building line (inside the pavement).
export const blocks = [];
for (const g of GRIDS) {
  for (let i = 0; i < g.nx - 1; i++) for (let j = 0; j < g.nz - 1; j++) {
    const xa = g.xs[i], xb = g.xs[i + 1], zs = [g.zs[j], g.zs[j + 1]].sort((a, b) => a - b);
    const b = { id: `${g.name[0]}${i}_${j}`, grid: g.name, i, j, x0: xa + avenueHalf(xa), x1: xb - avenueHalf(xb), z0: zs[0] + STREET_HALF, z1: zs[1] - STREET_HALF, seed: ((i + 7) * 7919 + (j + 3) * 104729 + (g === HEADLAND ? 5e5 : 0)) | 0 };
    b.inner = { x0: b.x0 + SIDEWALK, x1: b.x1 - SIDEWALK, z0: b.z0 + SIDEWALK, z1: b.z1 - SIDEWALK };
    b.park = g === DOWNTOWN ? (i === 3 && (j === 3 || j === 4)) || (i === 9 && j === 6) : i === 0 && j === 1;
    blocks.push(b);
  }
}

// Buildings: axis-aligned footprints used by BOTH collision and rendering. Renderers may add setbacks, podiums and
// detail but must stay inside the footprint (+0.6 m for awnings/signs above 3 m).
// kind: glass | office | masonry | deco | residential | lowrise
export const buildings = [];
const coreH = (x, z) => { const d = Math.hypot((x - 180) / 1.25, z + 1330), e = Math.hypot((x + 420) / 1.1, z + 1500); return 250 * Math.exp(-((d / 270) ** 2)) + 130 * Math.exp(-((e / 200) ** 2)); };
for (const b of blocks) {
  if (b.park) continue;
  const r = rng(b.seed), { x0, x1, z0, z1 } = b.inner, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, down = b.grid === 'downtown';
  const peak = down ? coreH(cx, cz) : 0;
  const cols = peak > 150 ? (r() < 0.45 ? 1 : 2) : peak > 60 ? 2 : 3 + (r() < 0.4 ? 1 : 0), rows = peak > 150 && cols === 1 ? 1 : 2;
  const cuts = [0]; for (let c = 1; c < cols; c++) cuts.push(c / cols + (r() - 0.5) * 0.12); cuts.push(1);
  for (let c = 0; c < cols; c++) for (let q = 0; q < rows; q++) {
    const gap = 0.0, bx0 = x0 + (x1 - x0) * cuts[c], bx1 = x0 + (x1 - x0) * cuts[c + 1] - (c < cols - 1 ? gap : 0);
    const mid = z0 + (z1 - z0) * 0.5, bz0 = q ? mid : z0, bz1 = q || rows === 1 ? z1 : mid;
    const h = down ? Math.max(16, (peak * (0.45 + 0.75 * r()) + 14 + 26 * r())) : 8 + 14 * r() * r() + 3;
    const k = r();
    const kind = !down ? (k < 0.6 ? 'lowrise' : 'residential') : h > 120 ? (k < 0.62 ? 'glass' : k < 0.85 ? 'office' : 'deco') : h > 55 ? (k < 0.3 ? 'glass' : k < 0.6 ? 'office' : k < 0.8 ? 'deco' : 'residential') : k < 0.45 ? 'masonry' : k < 0.7 ? 'residential' : k < 0.85 ? 'deco' : 'office';
    buildings.push({ id: buildings.length, block: b.id, x0: bx0, x1: bx1, z0: bz0, z1: bz1, y0: GROUND_Y + CURB, h: Math.round(h * 10) / 10, kind, seed: (b.seed * 31 + c * 977 + q * 5381) | 0 });
  }
}

const inRect = (r, x, z, m = 0) => x > r.x0 + m && x < r.x1 - m && z > r.z0 + m && z < r.z1 - m;
export const onBridge = (x, z) => Math.abs(z) <= 900 && Math.abs(x) <= BRIDGE.halfWidth + BRIDGE.walkway;
const blockIndex = new Map();
for (const g of GRIDS) blockIndex.set(g.name, blocks.filter((b) => b.grid === g.name));
export function blockAt(x, z) {
  for (const g of GRIDS) {
    const i = Math.floor((x - g.x0) / g.px), j = Math.floor((g.dirZ * (z - g.z0)) / g.pz);
    if (i < 0 || j < 0 || i >= g.nx - 1 || j >= g.nz - 1) continue;
    const b = blockIndex.get(g.name)[i * (g.nz - 1) + j];
    return inRect(b, x, z) ? b : null;
  }
  return null;
}
export function groundY(x, z) {
  if (Math.abs(z) < 900) return deckY(z);
  return GROUND_Y + (blockAt(x, z) ? CURB : 0);
}
const bldByBlock = new Map();
for (const b of buildings) (bldByBlock.get(b.block) || bldByBlock.set(b.block, []).get(b.block)).push(b);
export const buildingsNear = (x, z) => { const b = blockAt(x, z); return (b && bldByBlock.get(b.id)) || []; };

// Keep a circle (x,z,r) inside the drivable world. Returns null or {x,z,nx,nz} (corrected position + wall normal).
export function collideWorld(x, z, r) {
  let nx = 0, nz = 0, hit = false;
  if (Math.abs(z) < 900 + r) {
    const lim = BRIDGE.halfWidth - 0.25 - r;
    if (Math.abs(z) < 900) { if (x > lim) { x = lim; nx = -1; hit = true; } else if (x < -lim) { x = -lim; nx = 1; hit = true; } }
    else if (Math.abs(x) > lim) { const s = Math.sign(z); z = s * (900 + r); nz = s; hit = true; }
  }
  if (Math.abs(z) >= 900) {
    const L = z < 0 ? DOWNTOWN.land : HEADLAND.land, m = r + 1;
    if (x < L.x0 + m) { x = L.x0 + m; nx = 1; hit = true; } if (x > L.x1 - m) { x = L.x1 - m; nx = -1; hit = true; }
    if (z < 0 && z < L.z0 + m) { z = L.z0 + m; nz = 1; hit = true; } if (z > 0 && z > L.z1 - m) { z = L.z1 - m; nz = -1; hit = true; }
    for (const b of buildingsNear(x, z)) {
      const px = Math.max(b.x0, Math.min(b.x1, x)), pz = Math.max(b.z0, Math.min(b.z1, z)); let dx = x - px, dz = z - pz; const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-4) { dx /= d; dz /= d; x = px + dx * r; z = pz + dz * r; nx = dx; nz = dz; }
      else { const e = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z], k = e.indexOf(Math.min(...e)); if (k === 0) { x = b.x0 - r; nx = -1; } else if (k === 1) { x = b.x1 + r; nx = 1; } else if (k === 2) { z = b.z0 - r; nz = -1; } else { z = b.z1 + r; nz = 1; } }
      hit = true;
    }
  }
  return hit ? { x, z, nx, nz } : null;
}

// Race circuit: gates {x,z,h}. Downtown -> bridge -> round a headland block -> bridge -> downtown block -> finish.
export const CIRCUIT = [
  { x: 6, z: -980, h: Math.PI }, { x: -5, z: -450, h: Math.PI }, { x: -5, z: 450, h: Math.PI }, { x: -5, z: 980, h: Math.PI },
  { x: 60, z: 1030, h: Math.PI / 2 }, { x: 120, z: 980, h: 0 }, { x: 60, z: 930, h: -Math.PI / 2 },
  { x: 5, z: 450, h: 0 }, { x: 5, z: -450, h: 0 }, { x: 5, z: -1080, h: 0 },
  { x: 60, z: -1230, h: Math.PI / 2 }, { x: 240, z: -1130, h: Math.PI }, { x: 120, z: -1030, h: -Math.PI / 2 }, 
];
CIRCUIT[0].x = -5;
export const GATE_R = 15;
export const spawnPoint = (slot) => ({ x: slot % 2 ? -8.5 : -4.8, z: -1015 - 9 * Math.floor(slot / 2) - (slot % 2) * 4, h: Math.PI });
