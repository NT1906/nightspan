# Performance

## Quality presets, 26 December 2026

Live game on an Apple M1 (8 GB), Chrome, 1440x790 window at pixel density 2, driving downtown in solo mode. "Before" is commit 8067d6c plus the damage and living-city work, measured on the same machine.

| Preset | Before, fps day / night | After, fps day / night | Estimated GPU memory after |
| --- | --- | --- | --- |
| Low | 218 / 213 | 219 / 209 | 342 MB |
| Medium | 87 / 91 | 86 / 88 | 400 MB |
| High | 74 / 80 | 71 / 81 | 412 MB |
| Ultra | 22 / 35 | 56-60 / 60-62 | 490 MB |
| Cinematic (new) | - | 23 / 34 | 664 MB |

- Ultra was slow because it drew 1.5x the pixels per side with 4x multisampling, 4096-pixel shadows and no adaptive resolution. It now draws at 55-100% of that size per side and rebuilds the full picture over several frames. On this machine it runs at 55-60%, and some frames still take about 33 ms.
- Cinematic is meant for photo mode and stronger graphics cards.
- Frame rates varied by a few fps between runs. The first reading after a page load can be far too low; discard it.
- Overcast rain in traffic (chase_overcast, high) costs about 1.3 ms more than commit 8067d6c.
- Memory is a sum over textures and buffers from `node tools/shot.mjs mem`, not a reading from the driver.

The sections below were measured before the texture work.

Apple M1 (8 GB), Chrome, 1600x900, GPU-synchronised frame times from `tools/shot.mjs perf`. 60 fps needs 16.6 ms.

## Whole frame, high quality

Old and new builds were measured alternately in one sitting, two runs each. "Before" is the first playable version, with box buildings.

| Scene | Before, median ms | After, median ms | After, slowest 5% | Draw calls before / after |
| --- | --- | --- | --- | --- |
| bridge_hero | 16.4 / 16.4 | 15.0 / 15.1 | 16.5 / 16.7 | 736 / 205 |
| street_night | 15.4 / 14.7 | 15.6 / 15.5 | 16.6 / 16.8 | 500 / 253 |
| downtown_day_high | 12.7 / 12.3 | 13.1 / 13.5 | 14.9 / 15.9 | 575 / 214 |

Low quality: 9.4 ms (bridge_hero), 9.1 ms (street_night). Medium and ultra were not timed.

Live game, one player online, about six seconds of driving: median 11.5 ms, slowest 5% 14.1 ms. The live game lowers its resolution (to 70% at most on high) when frames run long; the benchmark does not.

## Cost of each feature

Frame time saved by switching the feature off. Treat differences under about 1 ms as noise: the same feature varied by that much between runs. Costs overlap, so they do not add up to the whole frame.

| Feature | bridge_hero, ms | street_night, ms |
| --- | --- | --- |
| Buildings | 2.5 | 4.0 |
| Road surface | 2.0 | 3.3 |
| Wet-road mirror | 3.1 | 2.0 |
| Street-lamp lighting | 1.8 | 2.3 |
| Water mirror | 1.7 | 0.1 |
| Background skyline | 1.6 | 1.4 |
| Headlight beams | 1.4 | 1.5 |
| Hero car | 1.0 | 1.9 |
| Ambient occlusion, bloom, edge filter | 0.8 | 2.9 |
| Bridge steelwork | 0.8 | 0.9 |
| Weather effects | 0.6 | 1.2 |
| Street furniture, trees, people | 0.2 | 2.0 |
| Traffic | under 0.1 | 0.9 |

Measure again with `node tools/shot.mjs perf bridge_hero --ab roadRefl,sys:buildings`. Keep sessions short: the M1 slows as it heats up, which skews long comparisons.
