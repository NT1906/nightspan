// The cars you can drive. Everything that depends on which one it is reads this table: handling, body size, weight, damage, camera, sound.
// tune: multipliers on top of the physics' stock car (turn multiplies the steering setting). body: L, W half length and width, reach/rad the three contact circles, mass in tonnes, tough = how well it takes a crash.
// cam: chase distance and height added to the standard view; eye: the bonnet view, metres ahead of the centre and above the road. wheel: track and axle offsets for tyre marks.
export const CARS = [
  { id: 'coupe', name: 'Coupe', blurb: 'The all-rounder. Fast, low and planted.', price: 0, model: 'hero', tune: { power: 1, top: 1, grip: 1, brake: 1, turn: 1, lean: 1 }, body: { L: 2.2, W: 0.95, reach: 1.4, rad: 0.98, mass: 1.45, tough: 1, len: 4.6 }, cam: { back: 0, up: 0 }, eye: { fwd: 0.75, up: 1.24 }, wheel: { x: 0.79, z: 1.527 }, exhaust: { x: 0.46, y: 0.222, z: 2.09 }, sound: { engine: 1, pitch: 1, whine: 0 } },
  { id: 'pip', name: 'Pip', blurb: 'Tiny and electric. Leaps off the line, turns on the spot and slips through gaps, but runs out of breath early.', price: 0, model: 'city', tune: { power: 1.32, top: 0.6, grip: 1.04, brake: 1.02, turn: 1.4, lean: 1.5 }, body: { L: 1.52, W: 0.8, reach: 0.82, rad: 0.8, mass: 0.85, tough: 0.8, len: 3.1 }, cam: { back: -0.9, up: 0.05 }, eye: { fwd: 0.98, up: 1.3 }, wheel: { x: 0.68, z: 0.95 }, exhaust: null, sound: { engine: 0, pitch: 1, whine: 1 } },
  { id: 'bulwark', name: 'Bulwark', blurb: 'Armoured van. Slow and top-heavy, shrugs off crashes and shoves traffic out of the way.', price: 0, model: 'vault', tune: { power: 0.72, top: 0.72, grip: 0.8, brake: 0.82, turn: 0.72, lean: 2.6 }, body: { L: 3, W: 1.12, reach: 1.9, rad: 1.12, mass: 4.6, tough: 2.6, len: 6 }, cam: { back: 2.3, up: 1.15 }, eye: { fwd: 2.05, up: 1.95 }, wheel: { x: 0.94, z: 1.8 }, exhaust: { x: 0.7, y: 0.36, z: 2.95 }, sound: { engine: 1.1, pitch: 0.62, whine: 0 } },
];
export const carOf = (id) => CARS.find((c) => c.id === id) || CARS[0];
export const TRAFFIC_MASS = [1.6, 1.3, 2.1, 1.6, 2.2, 12, 8]; // tonnes, by CAR_TYPES index
// How much of a collision the player's car has to swallow. Light cars take all of it (as they always did); a heavy one keeps rolling and the other car gives way.
export const share = (mass, other) => (mass < 2 ? 1 : Math.min(1, (other * 1.35) / (other + mass)));
