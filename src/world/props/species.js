// Tree species (pure data: shapes for trees.js, trunk radius for shared/obstacles.js).
// species: trunk height, crown half-width / height, leaf tile (0 plane, 1 beech, 2 locust), clump count
export const SPECIES = [
  { n: 'plane', trunk: 3.6, H: 10.2, R: 2.9, tile: 0, clumps: 58, card: 0.92, rad: 0.17, up: 0.55, dens: 1 }, { n: 'plane2', trunk: 3.3, H: 9, R: 2.7, tile: 1, clumps: 52, card: 0.88, rad: 0.15, up: 0.7, dens: 0.9 },
  { n: 'locust', trunk: 3.5, H: 9.4, R: 3.1, tile: 2, clumps: 48, card: 0.95, rad: 0.13, up: 0.35, dens: 0.75 }, { n: 'pear', trunk: 2.8, H: 8.6, R: 2.0, tile: 1, clumps: 50, card: 0.72, rad: 0.12, up: 1.1, dens: 1.1 },
  { n: 'park', trunk: 3.0, H: 13.5, R: 4.6, tile: 1, clumps: 84, card: 1.15, rad: 0.27, up: 0.5, dens: 1 }, { n: 'young', trunk: 2.3, H: 5.6, R: 1.35, tile: 2, clumps: 22, card: 0.62, rad: 0.055, up: 0.9, dens: 0.8 }];
