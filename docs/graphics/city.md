# Downtown (City): what was made (28 December 2026)

The fifth track with realistic graphics, and the first one made of streets and lamplight. The process is in [README.md](README.md).

![The start, before and after](city/post/01-start.jpg)

All 13 views are in [city/before](city/before) and [city/after](city/after) (1920x1080, ultra), pictures for posts in
[city/post](city/post), day and sunset in [city/light](city/light). The videos (`city/video/`: before, after, before-after,
20 s each) stay on this computer, not in git. "Before" is commit `6ea44ce`.

## What changed

| Part | Before | Now | Made in |
| --- | --- | --- | --- |
| Lamplight | flat bright discs on the road, walls pitch black | every surface works out the light of its two nearest street lamps: road, walls, trees, traffic, your car | `cityLamp` in `js/street.js` |
| Wet road | red and blue blobs that belonged to nothing | puddles and damp asphalt that mirror the real houses, shops and neon | `G.streetBake`, `G.pbrStreet` |
| Brick houses | flat dark red | `brick` with stone sills and lintels, fire escapes, air conditioners | MaterialCraft, `G.cityFacade` |
| Stone houses | flat grey | `ashlar` blocks, stained by the rain | MaterialCraft |
| Windows | white rectangles, all alike | set back in the wall, with a lit room behind the glass: ceiling lamps, furniture, warm or cold light | shader |
| Shops | one glowing panel | names, shelves of goods, clothes, people, some with the shutter down; their light falls on the pavement | shader |
| Neon | bars and dashes | real words: BAR, JAZZ, DINER, HOTEL, COCKTAILS, TATTOO… | `G.neonAtlas` |
| Pavement | big black squares | `paving`: worn granite slabs | MaterialCraft |
| Roofs | flat grey | `roof`: bitumen felt | MaterialCraft |
| Street | lamps and trees only | hydrants, bins, benches, planters, paper boxes, all behind the barrier line | `G.streetProps` |
| Trees | dark green balls | the lake's leafy trees, lit by the lamps | borrowed |
| Sky, air | black | night clouds lit from below by the city, rain clouds by day, thin haze, contact shadows | `js/city.js`, `js/air.js` |

Driving, collisions, ramps and pickups were not touched.

## How the lamps and the mirror work

- **Lamps.** A small map of the city stores, for every 3 m, where the two nearest lamps are. Any material can read it (`G.cityLit(material)`),
  so all the lamps together cost about as much as two.
- **Mirror.** While loading, both sides of the street are photographed straight on, once, into two very long pictures. The road works out where each reflected
  ray meets the houses and reads the picture there. It is taken again when the time of day changes. Traffic and traffic lights are not in it.
  Far along the street the reflection is blurred, because a straight ray misses the curve.

## Speed

GTX 970, 1920x1080. Milliseconds for a whole game frame (16.7 = 60 fps), before and now:

| View | Ultra | Medium |
| --- | --- | --- |
| Start | 15.5 → 21.6 | 8.5 → 13.2 |
| Corner | 11.7 → 17.6 | 7.9 → 10.3 |
| Rooftops | 11.5 → 19.3 | 7.9 → 10.7 |
| Lamplight | 12.6 → 17.8 | 9.1 → 11.8 |

- These wait for the graphics card after every frame, so real play is faster. Played live on ultra: about 56 fps now, 57 before (about the most
  the screen gave that day); medium 56. In the first seconds after the start it is lower: 41 now, 44 before.
- The only freeze found is the usual one on the first frames after loading (up to about 2 s).
- Canyon, Lake Atitlán, Alpine, Fjord, the island and Highway were compared with the old version: at most 0.34% of the picture differs.

## Borrowed textures

Only 4 materials are new (3.7 MB at 2k, 1.1 MB at 1k). Asphalt, concrete and wear come from Alpine, leaves and bushes from Lake Atitlán (`BORROW` in `js/pbr.js`).

## Remake it

```
node tools/materials/city.mjs --size 2048
python tools/materials/pack.py city
```
