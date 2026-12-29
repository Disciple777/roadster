# Volcano Island: what was made (29 December 2026)

The sixth track with realistic graphics, and the first with moving lava. The process is in [README.md](README.md).

![The volcano, before and after](isle/post/08-volcano.jpg)

All 16 views are in [isle/before](isle/before) and [isle/after](isle/after) (1920x1080, ultra), pictures for posts in
[isle/post](isle/post), day and night in [isle/light](isle/light). The videos (`isle/video/`: before, after, before-after,
20 s each) stay on this computer, not in git. "Before" is commit `641a0f6`.

## What changed

| Part | Before | Now | Made in |
| --- | --- | --- | --- |
| Volcano | smooth tan cone | gullies, black ash and cinder, sulphur at the rim, six gaps where lava spills out and runs down | `js/wild.js`, `G.pbrIsland` |
| Lava | a sliding orange picture | dark plates drifting on glowing cracks, in the streams, the crater, the chasms and the tunnel's pit | `magma` (MaterialCraft), `G.pbrLava` |
| Light of the lava | none | the rock beside it glows, and nothing grows there | `G.lavaMap` |
| Fountains, sparks | a plain column | a torn column and glowing drops | `G.pbrFountain`, `G.lavaSparks` |
| Smoke | a few soft blobs | a rolling ash column, red from below | sprites with the lake's cloud |
| Cliffs, sea arch, stacks | blurry brown stripes | `cliff`: basalt columns; `aa`: rough clinker | MaterialCraft |
| Lava tube | concrete walls with a light strip | lumpy rock with heat left in its cracks | `G.pbrTube` |
| Jungle | green balls | leafy trees, ferns, banana plants, bushes, undergrowth, right up to the chasms | `fern`, `banana`, `G.cardTree` |
| Palms | flat fronds | drooping folded fronds, dead ones, ringed trunks, coconuts | `frond`, `G.palmTree` |
| Beach | flat cream | `sand`: coral sand, wet at the edge | MaterialCraft |
| Sea | flat metallic sheet | the mirror lake's water, turquoise and with less mirror; fishing boats | `G.pbrLake` |
| Huts | box and cone | stilts, porch, ladder, plank walls, thatch, windows lit | `thatch`, `island()` |
| Shipwreck, rope bridge | plain brown | planks, gun ports, rail, bowsprit | `G.pbrFace` |

Driving, collisions, jumps and pickups were not touched. What each hut, palm or tree stands on has moved a little.

## How the lava works

- **Flow.** `magma` is three masks, not a picture: hot cracks, how cold each plate is, ropy folds. Two copies slide along and take turns
  fading in, so it flows for ever without stretching. The shader turns heat into colour.
- **Streams.** While loading, each stream looks for the steepest way down from its gap in the rim and stops before the road. All of them are
  drawn into one small map (inside or not, how much glow, how hot). The land reads that map, so the streams and their light add no objects.

## Speed

GTX 970, 1920x1080. Milliseconds for a whole game frame (16.7 = 60 fps), before and now:

| View | Ultra | Medium |
| --- | --- | --- |
| Start | 12.3 → 18.2 | 8.8 → 11.1 |
| Lava tube mouth | 12.8 → 18.8 | 9.1 → 13.5 |
| Volcano | 12.3 → 20.6 | 9.3 → 17.1 |
| Lava channels | 12.3 → 20.8 | 8.9 → 12.7 |

- Heavier than before by 6 to 9 ms on ultra and 2 to 8 ms on medium. These wait for the graphics card after every frame, so real play is faster, but a slower device will feel it. "Optimize for speed" is there for that. Not tried on a real phone.
- Played live on ultra: 55 to 60 fps now, 59 to 60 before. In the first seconds after the start it is lower: 43 to 51 now, 55 to 57 before.
- The other seven tracks were compared with the old version: at most 0.56% of the picture differed. After the last edits, Canyon, Lake Atitlán, Alpine and Fjord were checked again: the same, apart from a pickup that appears in a random lane.

## Borrowed textures

Eight new materials (3.3 MB at 2k, 1.1 MB at 1k). Grass, forest from the air, water, cloud, small plants, leaves and boulders come from Lake
Atitlán, asphalt, concrete and wear from Alpine, boards from the Fjord (`BORROW` in `js/pbr.js`).

## Remake it

```
node tools/materials/isle.mjs --size 2048
python tools/materials/pack.py isle
```
