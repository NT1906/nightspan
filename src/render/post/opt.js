// Textures with an optimised copy in public/assets/opt/tex: [WebP quality, kind]. After adding a name, run: node tools/optimize-assets.mjs tex
// grey: only the brightness is used (the road bakes its albedo into one channel). split: x and y of a normal map as two grey pictures, one above the other: WebP halves the
// resolution of colour, which would flatten this fine-grained one by a fifth. The other normal maps come from JPEGs that had already lost it.
export const TEX = {
  asphalt_track_diff: [72, 'grey'], asphalt_track_nor: [82], asphalt_02_diff: [70, 'grey'], asphalt_02_nor: [54, 'split'],
  brick_wall_006_diff: [76], brick_wall_006_nor: [84], brick_wall_10_diff: [80], brick_wall_10_nor: [84], brushed_concrete_diff: [78], leafy_grass_diff: [72], bark_platanus_diff: [75],
};
export const SKIES = ['qwantani_dusk_2_puresky', 'qwantani_night_puresky', 'kloofendal_48d_partly_cloudy_puresky', 'belfast_sunset_puresky', 'kloofendal_overcast_puresky'];
