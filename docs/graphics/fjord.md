# Devil's Fjord: what was made (28 December 2026)

The fourth track with realistic graphics. The process is in [README.md](README.md).

![The harbour, before and after](fjord/post/13-water-level.jpg)

All 14 views are in [fjord/before](fjord/before) and [fjord/after](fjord/after) (1920x1080, ultra), pictures for posts in
[fjord/post](fjord/post), other times of day in [fjord/light](fjord/light) (daylight is the prettiest). The videos (`fjord/video/`: before,
after, before-after, 20 s each) stay on this computer, not in git. "Before" is commit `8c85bb0`.

## What changed

| Part | Before | Now | Made in |
| --- | --- | --- | --- |
| Rock | blurry grey stripes | `cliff`: gneiss polished by the ice, upright joints, black water marks; heath and moss grow on its ledges | MaterialCraft, shader |
| Ground | lime green | `heath` (moss, bilberry, heather) and grass, with bare slabs between | MaterialCraft, shader |
| Far slopes | flat green | `forest`: spruce and birch woods from the air, old snow on the tops | MaterialCraft |
| The big waterfall | a flat striped sheet | three curtains of `falls` that speed up as they drop, torn at the edges, with spray; its rock lip now grows out of the mountain | MaterialCraft, `G.pbrFalls` |
| Small waterfalls | none | up to 13, each following the steepest way down the mountain to the sea | `threads()` in `js/wild.js` |
| Sea | flat dark blue | the lake's mirror water in fjord colours: it reflects the mountains and shows the shallows | `G.pbrLake` |
| Shore | none | pebbles, black wet rock, a band of seaweed | shader |
| Houses | red boxes with one glowing strip | painted `boards` in red, ochre or white, white trim, real windows, stone footing, `slate` or grass roofs | MaterialCraft, `rorbuer()` |
| Harbour | none | boathouses on posts with jetties, and fishing boats rocking at their moorings | `js/wild.js`, `G.fishingBoat` |
| Trees | stacked cones | spruces (Alpine's, without snow) and white-barked birches | MaterialCraft |
| Plants, boulders | a few grey blocks | grass, `heather`, shrubs, sculpted boulders with moss on top | MaterialCraft, TextureCraft |
| Road | black, with neon patches | damp asphalt with puddles that mirror the sky, never inside tunnels | shader |
| Walls, railway viaduct | flat grey | stained concrete, limestone blocks | MaterialCraft |
| Sky, air | plain grey fog | rain clouds, low cloud on the mountain walls, about half the fog, thin haze, contact shadows | `js/city.js`, `js/air.js` |

Driving, collisions, ramps and pickups were not touched.

## Speed

GTX 970, 1920x1080. Milliseconds for a whole game frame (16.7 = 60 fps), before and now:

| View | Ultra | Medium |
| --- | --- | --- |
| Start | 15.8 → 18.5 | 13.9 → 15.9 |
| Cliff road | 12.8 → 17.8 | 9.6 → 13.6 |
| Tunnel mouth | 13.2 → 18.3 | 10.3 → 12.4 |
| At the water | 14.6 → 22.8 | 11.4 → 14.5 |

- These wait for the graphics card after every frame, so real play is faster. Played live on ultra: mostly 54 to 56 fps now, 56 to 57 before; medium 55 to 57.
  Single spots dipped to 42 to 44 fps in some runs, a different spot each time, and once in the old version too, so probably not the new graphics.
  The screen was giving about 57 at most that day. No freezes on the way round; only the first few frames after loading are slow (up to 0.6 s).
- Canyon, Lake Atitlán, Alpine and the island were compared with the old version: they differ only where something moves.

## Borrowed textures

Only 8 materials are new (6.3 MB at 2k, 2.3 MB at 1k). The other 16 come from the folders of Lake Atitlán and Alpine: `BORROW` in `js/pbr.js`
says which. Nothing is stored twice, and a player who has driven those tracks already has them. Changing one of them changes Fjord too.

## Remake it

```
node tools/materials/fjord.mjs --size 2048
python tools/materials/pack.py fjord
```
