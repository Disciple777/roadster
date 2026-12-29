# Expressway: what was made (29 December 2026)

The seventh track with realistic graphics. It was Downtown's street stretched to eight lanes; now it is a freeway through the city.
The process is in [README.md](README.md).

![The long sweeper, before and after](highway/post/04-long-sweeper.jpg)

All 16 views are in [highway/before](highway/before) and [highway/after](highway/after) (1920x1080, ultra), pictures for posts in
[highway/post](highway/post), day and night in [highway/light](highway/light). The videos (`highway/video/`: before, after, before-after,
20 s each) stay on this computer, not in git. "Before" is commit `69a8052`.

## What changed

| Part | Before | Now | Made in |
| --- | --- | --- | --- |
| Road | black with blue and red blobs | dry asphalt laid lane by lane: rubber, skid marks, tar joints, rumble strip, cat's eyes that light up | `G.pbrFreeway` in `js/freeway.js` |
| Roadside | pavement and shops at the kerb | grass verge and a concrete barrier, then sound walls, planted banks and yards in turn | `G.buildFreeway` |
| Sound walls | none | `panel`: ribbed cast concrete, `ivy` climbing up and hanging over | MaterialCraft |
| Yards | none | halls of sheet metal (`siding`) with lit loading doors, stacks of containers, chain-link fence | MaterialCraft, `hallMat` |
| Overhead | nothing | eight sign gantries, two kinds of message board | `drawSign` |
| Billboards | none | eight invented advertisements | `drawAd` |
| Houses | flat, at the kerb, very red | Downtown's brick, stone and glass with rooms behind the windows, 20 m back | `G.cityFacade` |
| Ground | black | blocks with streets, lamps, parking and lawns | `G.freewayGround` |
| Lamplight | white discs on the road | every surface works out the light of its nearest lamps | `G.cityLit` |
| Sky, hills | flat orange | clouds lit from below by the low sun, hazy hills, thin haze, contact shadows | `js/city.js`, `js/air.js` |

Driving, collisions, ramps, cross streets, pickups and the breakable trees were not touched. Everything new stands behind the barrier line, or
10 m over the road like the start gantry (nothing up there can be hit). The gantries keep clear of ramps and cross streets, and none of them
touches the built-in obstacle course.

## How the roadside is laid out

`G.freewayPlan` cuts both sides of the lap into stretches of 170 to 360 m (wall, bank or yard) and leaves openings for the cross streets.
Each stretch is a profile drawn along the road (`strip`), so a new kind of roadside only needs a list of distances and heights.

## Speed

GTX 970, 1920x1080. Milliseconds for a whole game frame (16.7 = 60 fps), before and now:

| View | Ultra | Medium |
| --- | --- | --- |
| Start | 12.0 → 18.9 | 9.4 → 15.2 |
| Over the road | 11.8 → 18.5 | 8.4 → 11.7 |
| From outside | 12.0 → 18.5 | 8.9 → 12.9 |
| City from above | 12.0 → 19.8 | 8.8 → 13.7 |

- These wait for the graphics card after every frame, so real play is faster. Played live on ultra, old and new both ran at the most the screen
  gave (55.6 fps that day); in the first seconds after the start 50 now, 45 before. Not tried on a real phone.
- The first version took 25.6 ms at the start. What helped: 17,000 rooftop boxes left out of the shadows and of the reflection on the car's paint,
  and the roadside bundled into fewer objects.
- The other seven tracks were compared with the old version: at most 0.12% of the picture differs. Potato keeps the old look.

## Borrowed textures

Three new materials (3.8 MB at 2k, 1.1 MB at 1k). Grass and plants come from Lake Atitlán, asphalt, concrete and wear from Alpine, brick, stone and
roofs from Downtown (`BORROW` in `js/pbr.js`).

## Remake it

```
node tools/materials/highway.mjs --size 2048
python tools/materials/pack.py highway
```
