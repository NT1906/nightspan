// Quality tiers. Systems read ctx.q; anything costly must scale here. pr = pixel-ratio cap, bloom = mip levels (0 off), ao = resolution (0 off, 0.5, 1), mblur = motion blur, shadowWide = the coarse map for the distance if it differs, softSun = shadow edges widen with distance, shadowEvery = frames per shadow map update, dyn = lowest adaptive resolution scale, start = scale to begin with, taa = temporal anti-aliasing and upscaling to the canvas size (post/taa.js), aniso = texture filtering at grazing angles, texMax = largest photographed texture.
// ultra draws fewer pixels than its canvas has and gathers the rest over time; cinematic is for photo mode and strong graphics cards and may fall well below 60 fps elsewhere.
export const TIERS = {
  low: { pr: 0.65, msaa: 0, shadow: 1024, shadowEvery: 2, roadRefl: 0, waterRefl: 0, bloom: 5, ao: 0, mblur: 0, dyn: 0.6, rain: 1500, props: 0.4, hl: 4, aniso: 2, texMax: 512 },
  medium: { pr: 1, msaa: 2, shadow: 2048, shadowEvery: 2, roadRefl: 0.3, waterRefl: 0, bloom: 5, ao: 0, mblur: 0, dyn: 0.7, rain: 4000, props: 0.7, hl: 8, aniso: 4, texMax: 1024 },
  high: { pr: 1, msaa: 2, shadow: 2048, softSun: 1, roadRefl: 0.4, waterRefl: 0.25, bloom: 6, ao: 0.5, mblur: 1, dyn: 0.7, rain: 8000, props: 1, hl: 12, aniso: 8 },
  ultra: { pr: 1.5, msaa: 2, taa: 1, shadow: 3072, shadowWide: 2048, softSun: 1, roadRefl: 0.4, waterRefl: 0.35, bloom: 7, ao: 0.5, mblur: 1, dyn: 0.55, start: 0.65, rain: 12000, props: 1, hl: 12, aniso: 16 },
  cinematic: { pr: 2, msaa: 4, taa: 1, shadow: 4096, shadowWide: 2048, softSun: 1, roadRefl: 0.75, waterRefl: 0.5, bloom: 7, ao: 1, mblur: 1, dyn: 0.6, start: 0.8, rain: 12000, props: 1, hl: 12, aniso: 16 },
};
