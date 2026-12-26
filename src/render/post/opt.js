// Textures with an optimised copy in public/assets/opt/tex: [WebP quality, kind]. After adding a name, run: node tools/optimize-assets.mjs tex
// grey: only the brightness is used (the road bakes its albedo into one channel). split: x and y of a normal map as two grey pictures, one above the other: WebP halves the
// resolution of colour, which would flatten this fine-grained one by a fifth. The other normal maps come from JPEGs that had already lost it.
export const TEX = {
  leaf_atlas_diff: [80], leaf_atlas_mask: [82], street_bark_diff: [78], street_bark_nor: [82], street_grass_diff: [70], street_grunge: [74], // trees, lawns and street furniture, baked by tools/make-foliage.py
  car_dirt: [74], // vehicles: red = settled dust, green = dirt run down by rain (ambientCG SurfaceImperfections014 and 017)
  asphalt_pit_lane_diff: [70, 'grey'], asphalt_pit_lane_nor: [54, 'split'], gravel_concrete_04_diff: [72, 'grey'], gravel_concrete_04_nor: [60, 'split'], granite002a_diff: [74, 'grey'], // road and pavement
  // four grey pictures above each other, made by tools/pack-walls.py, unpacked by world/buildings/wallset.js
  wall_brick_old: [72], wall_brick_smooth: [70], wall_limestone: [88], wall_concrete: [90], wall_paint: [88], wall_plaster: [78], wall_granite: [66], wall_ribbed: [76], wall_boards: [80],
  asphalt_track_diff: [72, 'grey'], asphalt_track_nor: [82], 
  brushed_concrete_diff: [78], 
};
export const SKIES = ['qwantani_dusk_2_puresky', 'qwantani_night_puresky', 'kloofendal_48d_partly_cloudy_puresky', 'belfast_sunset_puresky', 'kloofendal_overcast_puresky'];
