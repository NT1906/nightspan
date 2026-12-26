// FIXED benchmark cameras. Do not change existing entries: before/after comparisons depend on them.
// hero: {x,z,h,v}; cam/look are offsets from the hero [right, up, forward] in hero space, or absolute when abs:true.
const DUSK_RAIN = { env: 'dusk', wet: 1, rain: 0.5, fog: 1.3 };
const onB = { x: 6.5, z: -60, h: 0, v: 24 };
export const SHOTS = {
  bridge_hero: { ...DUSK_RAIN, hero: onB, cam: [-3.4, 1.5, -6.6], look: [1.2, 1.7, 12], fov: 42 },
  bridge_traffic: { ...DUSK_RAIN, hero: { ...onB, z: -10 }, cam: [-3.4, 1.5, -6.6], look: [1.2, 1.7, 12], fov: 42 }, // added later: cars ahead and oncoming
  bridge_front: { ...DUSK_RAIN, hero: onB, cam: [-3.2, 0.9, 7.2], look: [0.1, 0.75, 0], fov: 38 },
  bridge_aerial: { ...DUSK_RAIN, hero: onB, abs: true, cam: [-75, 120, 240], look: [70, 40, -700], fov: 45 },
  bridge_side: { ...DUSK_RAIN, hero: onB, cam: [-5.2, 1.1, 0.8], look: [4, 1.05, 0.4], fov: 50 },
  road_close: { ...DUSK_RAIN, hero: onB, cam: [-2.3, 0.55, -5.5], look: [-1.4, 0.0, 6], fov: 50 },
  paint_close: { ...DUSK_RAIN, hero: onB, cam: [-2.5, 1.25, 2.9], look: [-0.2, 0.62, 0.9], fov: 36 },
  skyline: { ...DUSK_RAIN, rain: 0, hero: onB, abs: true, cam: [-420, 14, -180], look: [160, 95, -1300], fov: 48 },
  street_night: { env: 'night', wet: 0.8, rain: 0.25, fog: 1, hero: { x: 245, z: -1172, h: 0, v: 8 }, cam: [-1.6, 1.7, -8.5], look: [0.6, 2.8, 14], fov: 55 },
  facade_close: { env: 'dusk', wet: 0.6, rain: 0, fog: 1, hero: { x: 245, z: -1172, h: 0, v: 0 }, cam: [-9.5, 1.75, -9], look: [14, 4.4, 12], fov: 58 },
  street_day: { env: 'day', wet: 0, rain: 0, fog: 1, hero: { x: 245, z: -1172, h: 0, v: 8 }, cam: [-1.6, 1.7, -8.5], look: [0.6, 2.8, 14], fov: 55 },
  downtown_day_high: { env: 'day', wet: 0, rain: 0, fog: 1, hero: { x: 5, z: -960, h: 0, v: 10 }, abs: true, cam: [-60, 60, -760], look: [150, 70, -1300], fov: 50 },
  chase_overcast: { env: 'overcast', wet: 1, rain: 1, fog: 1.6, hero: { x: 5, z: -1110, h: 0, v: 20 }, cam: [0, 2.3, -6.6], look: [0, 1.2, 5], fov: 62 },
  headland_sunset: { env: 'sunset', wet: 0, rain: 0, fog: 1, hero: { x: -5, z: 860, h: Math.PI, v: 20 }, cam: [2.4, 1.6, -7], look: [0, 1.4, 12], fov: 50 },
  // Daytime close-ups for judging materials (added 2026-12-26).
  asphalt_day: { env: 'day', wet: 0, rain: 0, fog: 1, hero: { x: 245, z: -1172, h: 0, v: 0 }, cam: [-3.2, 0.7, -3], look: [-2.6, -0.1, 5], fov: 50 },
  kerb_day: { env: 'day', wet: 0, rain: 0, fog: 1, hero: { x: 245, z: -1172, h: 0, v: 0 }, cam: [3.4, 1.5, 1.5], look: [8.5, 0.2, 10], fov: 55 },
  facade_day: { env: 'day', wet: 0, rain: 0, fog: 1, hero: { x: 245, z: -1172, h: 0, v: 0 }, cam: [-9.5, 1.75, -9], look: [14, 4.4, 12], fov: 58 },
  brick_day: { env: 'day', wet: 0, rain: 0, fog: 1, hero: { x: -115, z: -985, h: 0, v: 0 }, cam: [-2, 1.7, -4], look: [12, 6, 9], fov: 50 },
  car_day: { env: 'day', wet: 0, rain: 0, fog: 1, hero: { x: 6.5, z: -1150, h: 0, v: 0 }, cam: [-3.6, 1.35, 4.4], look: [0, 0.6, 0.4], fov: 38 },
  wheel_day: { env: 'day', wet: 0, rain: 0, fog: 1, hero: { x: 6.5, z: -1150, h: 0, v: 0 }, cam: [-2.7, 0.6, 1.9], look: [-0.8, 0.4, 1.3], fov: 32 },
  park_day: { env: 'day', wet: 0, rain: 0, fog: 1, hero: { x: 5, z: -935, h: 1.57, v: 0 }, cam: [6, 1.7, 9], look: [40, 2.5, 6], fov: 55 },
  street_storm: { env: 'overcast', wet: 1, rain: 1, fog: 2, hero: { x: 245, z: -1172, h: 0, v: 0 }, cam: [-3.2, 1.1, -5], look: [4, 0.6, 9], fov: 55 },
};
