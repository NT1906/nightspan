// Quality tiers. Systems read ctx.q; anything costly must scale here. pr = pixel-ratio cap, bloom = mip levels (0 off), ao = resolution (0 off, 0.5, 1), mblur = motion blur, shadowEvery = frames per shadow map update, dyn = lowest adaptive resolution scale.
export const TIERS = {
  low: { pr: 0.65, msaa: 0, shadow: 1024, shadowEvery: 2, roadRefl: 0, waterRefl: 0, bloom: 5, ao: 0, mblur: 0, dyn: 0.6, rain: 1500, props: 0.4, hl: 4 },
  medium: { pr: 1, msaa: 2, shadow: 2048, shadowEvery: 2, roadRefl: 0.3, waterRefl: 0, bloom: 5, ao: 0, mblur: 0, dyn: 0.7, rain: 4000, props: 0.7, hl: 8 },
  high: { pr: 1, msaa: 2, shadow: 2048, roadRefl: 0.4, waterRefl: 0.25, bloom: 6, ao: 0.5, mblur: 1, dyn: 0.7, rain: 8000, props: 1, hl: 12 },
  ultra: { pr: 1.5, msaa: 4, shadow: 4096, roadRefl: 0.75, waterRefl: 0.5, bloom: 7, ao: 1, mblur: 1, dyn: 1, rain: 12000, props: 1, hl: 12 },
};
