# Alpine: what was made (28 December 2026)

The third track with realistic graphics, after the [Canyon](canyon.md) and [Lake Atitlán](atitlan.md). The process is in [README.md](README.md).

![The valley road, before and after](alps/post/02-valley-road.jpg)

All 14 views are in [alps/before](alps/before) and [alps/after](alps/after) (1920x1080, ultra). Pictures for posts are in
[alps/post](alps/post), and the pass at other times of day in [alps/light](alps/light). The videos (`alps/video/`: before, after,
before-after, 20 s each) stay on this computer, not in git. "Before" is commit `18bbbcf`.

## What changed

| Part | Before | Now | Made in |
| --- | --- | --- | --- |
| Snow | flat white | `snow`: wind ridges and hollows at two sizes, ice crystals that glint as you move (high, ultra) | MaterialCraft, shader |
| Mountains | white with a blurry grey | `cliff`: grey rock with ledges, and snow lying on each ledge; `scree` (loose stones) at the foot | MaterialCraft, shader |
| Far slopes | bare | `forest`: snowy spruce woods seen from the air | MaterialCraft |
| Horizon | rounded hills | sharp, pale summits | `js/city.js` |
| Spruces | stacked cones | drooping boughs with snow on top and dark undersides (`bough`), in three shapes, about three times as many | MaterialCraft, shape in `G.spruceTree` |
| Road | dark and wet, neon puddles | dry `asphalt` with a dusting of snow between the wheel tracks and `slush` along the edges | MaterialCraft |
| Sidewalks, barriers, gallery | flat grey | stained `concrete` with snow on top. None inside the tunnels | MaterialCraft, shader |
| Railway viaduct | flat grey | `stone`: courses of limestone blocks | MaterialCraft |
| Chalets | a brown box with one glowing strip | plaster below, `wood` above, shutters, balcony, chimney, a wide roof under thick snow | MaterialCraft, shape in `js/wild.js` |
| Creek | flat blue | green meltwater between plates of ice | shader |
| Boulders | simple shapes | the lake's sculpted `lava1/2/3` in grey rock, with snow on top | TextureCraft |
| Plants | none | dry grass (`tuft`) and bare shrubs (`twigs`) that stick out of the snow | MaterialCraft |
| Air | plain fog | a little less fog, thin blue haze, contact shadows (high, ultra) | `js/air.js`, `js/city.js` |

Driving, collisions, ramps and pickups were not touched.

## How the snow works

`G.pbrAlpine` in `js/alps.js`. Each spot asks how well snow would hold there: how flat the land is, plus how much the rock's own bumps
face the sky at two sizes. That is why it settles on ledges and leaves the steep faces bare, without any painted mask. The same idea puts
snow on concrete, stone, boulders and roofs (`S.snowy` in `js/pbr.js`). The road knows it is in a tunnel from the darkening that was already
in its vertex colours, so no snow falls there. Another snowy track only needs its name in `SNOWY`.

## Speed

GTX 970, 1920x1080. Milliseconds for a whole game frame (16.7 = 60 fps), before and now:

| View | Ultra | Medium |
| --- | --- | --- |
| Start | 13.6 → 21.1 | 12.8 → 14.7 |
| Mountainside | 11.6 → 16.3 | 11.4 → 12.1 |
| Tunnel mouth | 11.7 → 15.2 | 11.4 → 11.1 |
| Forest edge | 13.9 → 19.5 | 10.2 → 12.8 |

- These wait for the graphics card after every frame, so real play is faster. Played live on ultra: 50 to 60 fps before and 54 to 60 now at the
  start and the forest. With other programs already using 60 to 80% of the card: about 56 before, about 42 now. Medium held 58 to 60.
- The land was the most expensive part (6.1 ms). It now works out where the snow lies first and reads only the textures that show: 2.7 ms.
- Driving into the mountains used to freeze for about 3 s in total. The car's reflection sees the scene without its headlights, and that needs
  its own version of every shader, which was only compiled when first seen. `G.warmSurfaces` now makes both behind the loading screen, on every
  realistic track.
- Downloads: 10 MB of textures on high and ultra, 3.6 MB below.
- Canyon, Lake Atitlán and Fjord were compared with the old version: at most 0.03% of the pixels differ.

## Remake it

```
node tools/materials/alps.mjs --size 2048
node tools/materials/canyon_props.mjs --track alps
python tools/materials/pack.py alps
```
At 2048 the materials take about 10 minutes. Don't measure speed at the same time.
