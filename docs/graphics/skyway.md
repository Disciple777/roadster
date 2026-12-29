# Skyway: what was made (29 December 2026)

The eighth and last track with realistic graphics. It ran on raised decks, but houses stood so close on both sides that nobody noticed.
Now it is a harbour city at sunset: the long viaduct crosses the bay as a cable-stayed bridge, straight towards the sun.
The process is in [README.md](README.md).

![The viaduct, before and after](skyway/post/10-viaduct.jpg)

All 18 views are in [skyway/before](skyway/before) and [skyway/after](skyway/after) (1920x1080, ultra), pictures for posts in
[skyway/post](skyway/post), day and night in [skyway/light](skyway/light). The videos (`skyway/video/`: before, after, before-after,
20 s each) stay on this computer, not in git. "Before" is commit `79b941e`.

## What changed

| Part | Before | Now | Made in |
| --- | --- | --- | --- |
| Road | black with blue and red blobs | the Expressway's asphalt with four lanes, and a steel joint over every pier | `G.pbrFreeway` |
| Decks | flat grey strips | cast concrete with formwork joints (`formwork`), steel girders (`girder`), a rail, glass wind screens on the open bends | MaterialCraft, `js/skyway.js` |
| Piers | round posts | shaped piers with a wide head; in the bay they stand on footings with weed at the waterline | `G.buildSkyway` |
| Long viaduct | between houses | cable-stayed bridge: two pylons 58 m over the deck, 80 cables, floodlit at night | `G.buildSkyway` |
| Harbour | none | a bay with granite quays (`quay`), a marina, a container port with a ship and three cranes, a mole with a light | MaterialCraft, `G.buildSkyway` |
| Water | none | waves, the sun's glitter, and the town and the bridge mirrored with their lights | `harbour` in `js/skyway.js` |
| Under the decks | black | parked cars, streets, pavements with trees; a park with a pond inside the loop | `G.buildSkyway` |
| Houses | at the wall, very red | Downtown's brick, stone and glass with shops and neon; lower and further off beside the decks, for the view | `js/city.js` |
| Lamplight | white discs | every surface works out the light of its nearest lamps, also up on the decks | `js/street.js` |
| Sun | behind the houses | at sunset and dawn it stands over the sea, ahead on the bridge | `G.skySun` |

Driving, collisions, ramps, footbridges and pickups were not touched: the ground was compared with the old version at some 10,000 points.
Everything new stands outside the walls of the road, under it, or far above it.

## How it works

- `BAY`, `PARK` and `PORT` at the top of `js/skyway.js` say where the water, the park and the port are. `G.skyFree` keeps the houses out of them.
- The mirrored town is not a second picture of the scene. Each spot of water works out where its ray would hit the row of houses or the deck
  and draws a simple version there. A real mirror would cost about 6 ms; this is too small to measure.
- The lamp map now also stores the height of the road under each lamp (only on this track).
- `G.wayKit` in `js/freeway.js` holds the tools that both tracks use: strips along the lap, bundled copies, boxes of sheet metal.

## Speed

GTX 970, 1920x1080. Milliseconds for a whole game frame (16.7 = 60 fps), before and now:

| View | Ultra | Medium |
| --- | --- | --- |
| Start | 16.0 → 22.0 | 12.1 → 14.7 |
| Top of the loop | 14.1 → 20.4 | 12.5 → 15.5 |
| Viaduct | 13.5 → 18.6 | 10.0 → 14.6 |
| Viaduct from above | 13.5 → 19.4 | 10.0 → 15.0 |

- These wait for the graphics card after every frame, so real play is faster. Played live on ultra, old and new both held 60 fps, except in the
  first seconds after the start (44 before, 42 now). Not tried on a real phone.
- The first version was up to 5 ms slower. What helped: 76 pieces of pavement bundled into a few, bigger bundles of small things, and boats, cranes
  and containers left out of the reflection on the car's paint.
- The other seven tracks were compared with the old version: only drifting clouds and the pickup in its random lane differ. Potato keeps the old look.

## Borrowed textures

Three new materials (3.9 MB at 2k, 1.0 MB at 1k). Grass, plants and waves come from Lake Atitlán, asphalt, concrete and wear from Alpine, brick, stone,
roofs and paving from Downtown, sheet metal from the Expressway (`BORROW` in `js/pbr.js`).

## Remake it

```
node tools/materials/skyway.mjs --size 2048      (about 4 minutes)
python tools/materials/pack.py skyway
```
