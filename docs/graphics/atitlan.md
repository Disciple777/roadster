# Lake Atitlán: what was made (27 December 2026)

The second track with realistic graphics, after the [Canyon](canyon.md). The process is in [README.md](README.md).

![The lake, before and after](atitlan/post/07-lake-view.jpg)

All 14 views are in [atitlan/before](atitlan/before) and [atitlan/after](atitlan/after) (1920x1080, ultra). Pictures for posts are in
[atitlan/post](atitlan/post), and the lake at sunset in [atitlan/sunset](atitlan/sunset). The videos (`atitlan/video/`: before, after,
before-after, 20 s each) stay on this computer, not in git. "Before" is commit `19f18e4`.

## What changed

| Part | Before | Now | Made in |
| --- | --- | --- | --- |
| Lake | flat blue, with pink city lights in it | mirrors the sky, hills and volcanoes; clear at the edge and dark blue where deep; wind ripples, small waves on the shore | shader, `water` bumps |
| Meadows | pale green | `grass` with drier and barer parts | MaterialCraft |
| Fields | cream patches | milpa: strips of crops and ploughed `earth`, with rows of `maize` near the road | MaterialCraft |
| Hills and volcanoes | plain green and brown | `canopy` (forest from the air), volcanic `cliff`, bare earth, ash at the top; rain gullies down the volcanoes | MaterialCraft, terrain |
| Trees | cone-shaped spruces | about three times as many: pines (`needles`) and broad-leaved trees (`leaves`) | MaterialCraft, shape in `G.cardTree` |
| Plants | none | `tuft`, `bush` (coffee), `agave` (maguey), `bougain` (bougainvillea by the houses) | MaterialCraft |
| Boulders | simple shapes | sculpted `lava1/2/3` with moss | Blender + TextureCraft |
| Shore | grey band | `shore`: dark sand and pebbles, wet at the waterline | MaterialCraft |
| Houses | flat colours | the same houses with plaster grain, stains and bumps | shader, `concrete` |
| Road, walls | dark and wet, flat grey | dry `asphalt`, `concrete` gone mossy. The double yellow line stays: this road has oncoming traffic | MaterialCraft |
| Clouds on the volcanoes | white ovals | `cloud`, coloured by the time of day | MaterialCraft |
| Air | thick fog | a third less fog, thin blue haze, contact shadows (high, ultra) | `js/air.js`, `js/city.js` |

Driving, collisions, ramps and pickups were not touched. The gullies start 230 m or more from the road.

## How the lake works

`G.pbrLake` in `js/lake.js`. The land's height and lit colour go into one small picture (`G.landMap`, one dot per terrain point). For each
bit of water the shader follows the mirrored ray over that picture until it goes into a hill. The scene is not drawn a second time, so it
costs next to nothing (a normal mirror costs about 6 ms). What it leaves out: trees, houses and boats are not in the mirror. Medium and low mirror only the sky.

## Cost

1920x1080, GTX 970. With a race running, the lake, the village and the woods all hold 60 frames per second on ultra, high and medium.
Just after the start it dips while things load (44 to 57, before the change 39).

Whole frame, processor and graphics card one after the other (the game overlaps them, so it runs faster than this):

| View | ultra before | ultra now | medium before | medium now |
| --- | --- | --- | --- | --- |
| 01-start | 14.4 ms | 18.7 ms | 10.2 ms | 16.2 ms |
| 07-lake-view | 12.9 ms | 17.8 ms | 8.9 ms | 14.5 ms |
| 08-pueblo | 13.0 ms | 18.3 ms | 9.5 ms | 13.8 ms |
| 13-water-level | 13.9 ms | 19.9 ms | 10.1 ms | 14.5 ms |

So it is heavier than before by 4 to 6 ms, and a slower device will feel it. "Optimize for speed" is there for that. Not timed on a real phone.

Files to download the first time: about 10.5 MB on high and ultra, 3.9 MB on low and medium.
