# Canyon: what was made (26 December 2026)

The first track with realistic graphics. The process is in [README.md](README.md).

![Tunnel, before and after](canyon/post/08-tunnel-mouth.jpg)

All 14 views are in [canyon/before](canyon/before) and [canyon/after](canyon/after) (1920x1080, ultra). Pictures for posts are in
[canyon/post](canyon/post), and the same track at sunset in [canyon/sunset](canyon/sunset). The videos (`canyon/video/`: before, after, before-after, 20 s each) stay on this computer, not in git.
"Before" is commit `2548adc`.

## What changed

| Part | Before | Now | Made in |
| --- | --- | --- | --- |
| Cliffs, mesas, arch | smooth painted stripes | `cliff`: layered sandstone with joints, pits and water stains; the arch has a rough outline | MaterialCraft |
| Desert floor | flat cream | `sand` with ripples and pebbles, `gravel` on slopes | MaterialCraft |
| Road | dark, wet, with neon puddles | `asphalt`: dry, cracked, chipped paint, tyre wear, sand blown onto the edges | MaterialCraft |
| Barriers, sidewalks, tunnel walls | flat grey, tiles | `concrete` with stains, cracks and dust | MaterialCraft |
| Rock towers, boulders, cactus | simple shapes | sculpted `hoodoo1/2`, `boulder1/2`, `saguaro` | Blender + TextureCraft |
| Plants | none | `tuft` (dry grass), `sage` (sagebrush) along the road | MaterialCraft |
| River | flat turquoise | green, silty, with moving ripples | shader, `sand` bumps |
| Sky and horizon | plain gradient, round hills | thin high clouds, sun glare, flat-topped mesas | shader |
| Contact shadows (ambient occlusion) | none | under the car and wheels, along walls and curbs, in the rock's folds (high, ultra) | `js/air.js` |
| Haze | plain distance fog | dusty air, thicker near the ground, bright towards the sun, with sun rays past the rocks (high, ultra) | `js/air.js` |

Driving, collisions, ramps and pickups were not touched.

## Cost

Whole frame, 1920x1080, GTX 970, middle value over 36 frames:

| View | ultra before | ultra now | medium before | medium now |
| --- | --- | --- | --- | --- |
| 01-start | 16.0 ms | 20.0 ms | 8.2 ms | 11.4 ms |
| 03-river-canyon | 15.1 ms | 16.1 ms | 8.0 ms | 10.6 ms |
| 08-tunnel-mouth | 14.1 ms | 17.0 ms | 9.0 ms | 11.3 ms |
| 10-bridge-out | 15.0 ms | 16.6 ms | 9.0 ms | 11.1 ms |

60 frames per second needs 16.7 ms or less, so ultra on this older card now sits right around that line.
01-start varies between runs (an earlier one gave 14.3 before, 16.1 after). Not yet timed on a real phone.

**Later:** the car's live reflections now draw one side per frame instead of all six at once, on every track. Ultra on the same
views went to 17.0, 14.5, 15.8 and 14.3 ms, about where it was before the new graphics; high is 13.1 to 14.7 ms.

Contact shadows and haze came after those timings. Together they add 1.2 ms on ultra and 0.9 to 1.2 ms on high.

Files to download the first time: about 6 MB on high and ultra, 2.4 MB on low and medium.
