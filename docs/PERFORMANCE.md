# Performance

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
