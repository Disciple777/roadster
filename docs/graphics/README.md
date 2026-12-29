# Realistic graphics: how a track gets them

Done: the Canyon ([canyon.md](canyon.md)), Lake Atitlán ([atitlan.md](atitlan.md)), Alpine ([alps.md](alps.md)), Devil's Fjord ([fjord.md](fjord.md)), Downtown ([city.md](city.md)), Volcano Island ([isle.md](isle.md)), the Expressway ([highway.md](highway.md)) and the Skyway ([skyway.md](skyway.md)): all eight tracks, each with what was made, numbers and before/after pictures. This page is the process,
to repeat for new tracks. The textures are made in ArtCraft: **MaterialCraft** for surfaces that tile (rock, sand, road,
concrete, plants) and **TextureCraft** for single objects (boulders, rock towers, cactus). Both are driven through MCP by scripts,
so everything can be remade or changed by editing a script and running it again. Nothing about driving, collisions or lap times changes.

## Steps

`<track>` is the track's theme name: city, highway, skyway, canyon, alps, isle, fjord, atitlan.

1. **Before pictures.** Add the track to `VIEWS` (and `FLY` for the video) in `tools/gfx_shots.mjs`, then
   `node tools/gfx_shots.mjs --track <track> --out <before>`. Later on, "before" can be made again from the last old commit:
   `git worktree add <folder> <commit>` and add `--root <folder>`.
2. **Materials.** Start from `tools/materials/atitlan.mjs` (it borrows the shared parts from `canyon.mjs`), change the recipes and the track name on the last line, then
   `node tools/materials/<track>.mjs --size 2048`. Use `--only cliff --size 512` while designing. Look at the picture after each change.
   `asphalt`, `concrete` and `wear` can be reused as they are, with other colours.
3. **Objects** (if the track needs any). `blender -b -P tools/materials/canyon_props.py -- <out>` sculpts each one, makes a light
   version and bakes the detail; `node tools/materials/canyon_props.mjs --track <track>` layers the rock, dirt, worn edges and dust in TextureCraft.
4. **Pack.** `python tools/materials/pack.py <track>` writes `textures/<track>/2k`, `/1k` and the light meshes.
   It prints each material's average colour: that goes in step 5.
5. **Turn it on.** Add the track to `SETS` in `js/pbr.js` (name: average colour, shown until the file arrives). That alone switches the
   track's road, walls and sky. Raise `V` there whenever the files change, or browsers keep the old ones.
   Add its loose dirt to `DIRT` and see-through plants to `CARDS` there too. What needs its own version per track: the land shader
   (`G.pbrLand` desert, `G.pbrHighland` green hills, `G.pbrAlpine` snowy mountains), water (`G.pbrRiver`, `G.pbrLake`), the skyline in `js/city.js`, and in `js/wild.js` the
   rocks and plants. Ready to reuse from `js/lake.js`: trees (`G.cardTree`, `G.pbrLeaves`), painted walls (`G.pbrWall`), the mirror lake.
   From `js/alps.js`: spruces (`G.spruceTree`, `G.pbrBough`), timber and masonry (`G.pbrBuilt`). Snow on roads, concrete and rocks: add the track to `SNOWY`.
   From `js/fjord.js`: waterfalls (`G.pbrFalls`), boards and roofs that follow each wall (`G.pbrFace`), boats. Puddles and moss: `RAINY`.
   From `js/street.js`: light from street lamps on any material (`G.cityLit`), a wet street that mirrors its houses (`G.streetBake`, `G.pbrStreet`), house fronts with rooms and shops (`G.cityFacade`), neon words.
   From `js/isle.js`: lava (`G.pbrLava`, `G.lavaMap` for streams on the land and their glow), sparks (`G.lavaSparks`), palms (`G.palmTree`).
   From `js/freeway.js`: tools for building along a lap (`G.wayKit`: `strip` makes a roadside from a list of distances and heights), barriers, sound walls, sign gantries, billboards, halls, city ground.
   From `js/skyway.js`: harbour water that mirrors a town, quays, decks on piers, cables, yachts, cranes, containers, parked cars.
   Look first at what other tracks already have: `BORROW` takes their files, which saves work, storage and download.
   Contact shadows and haze: add the track to `AIR` in `js/air.js` (height of the ground, how thick, dust colour). Look at it at sunset too.
6. **Check.** After pictures with the same command. Then `--time` before and after, one run at a time; `--quality low` and `medium`
   for phones; another track, to see that it has not changed (moving traffic alone makes City and Highway differ by up to 5%).
7. **Pictures and video for posts.** `python tools/materials/compare.py <before> <after> docs/graphics/<track> --post <view,view>`, and
   `--video 20` on `gfx_shots.mjs` for the same fly-through from the old and new versions.
8. Write `docs/graphics/<track>.md`, commit, push, deploy. The server drops long uploads, so send only what changed:
   `node tools/deploy.mjs --only=js`, `--only=index.html`, `--only=textures/<track>`. Read the last line: it must say "Live at".

## Where things are

| What | Where |
| --- | --- |
| The kit (MCP connection, noise, node graphs) | `tools/materials/craft.mjs` |
| Drawing leaves, branches and grass (`sprig`, `card`) | `tools/materials/draw.mjs` |
| Recipes | `tools/materials/<track>.mjs`, `_props.py`, `_props.mjs` |
| Editable MaterialCraft files | `tools/materials/sources/<track>/*.sbs` |
| Editable TextureCraft files (about 70 MB each, not in git) | `Documents/ArtCraft/Agents/TextureCraft/<track>/*.tcraft` |
| What the game loads | `textures/<track>/` |
| Shaders | `js/pbr.js`, `js/lake.js`, `js/alps.js`, `js/fjord.js`, `js/isle.js`, `js/street.js`, `js/freeway.js`, `js/skyway.js` |

`_c.webp` is colour. `_n.webp` is packed: red and green are the bumps, blue is the roughness. `wear.webp`: red cracks, green blotches,
blue streaks, laid over everything at a larger scale so the repeats don't show.

## By quality level

| Level | What it gets |
| --- | --- |
| potato | the old look |
| low | 1k colour textures, sculpted rock towers |
| medium (phones) | adds bumps and shine, all the sculpted rocks and cactus, plants |
| high, ultra | 2k textures, a second, larger layer that hides the repeats, contact shadows and haze |

## Lessons

**ArtCraft**
- `craft-ai-mcp.exe --stdio` works on the apps' open windows. Each app also has its own MCP server without a window
  (`materialcraft-cli.exe mcp --headless`), with the same tools. That is faster and three can run at once, so the scripts use it.
- The apps can only read and write in `Documents/ArtCraft/Agents/<App>`. TextureCraft does not let a script bake from a
  high-detail mesh on disk, so Blender bakes that part.
- MaterialCraft has no ready-made noise nodes. `Fn` in the kit writes noise and cells as maths in a Pixel processor. Those are slow: make one
  small tile, then repeat and layer it with the normal nodes.
- The app recalculates after every edit. Send the graph in batches (256 steps at most): 65 s became 7.5 s.
- One pixel program can hold 4096 steps: split many leaves or needles over several and lay them on each other (`sprig` in `draw.mjs`).
- The exports are big (about 45 MB a surface at 2048) and go to C:. When that disk is full the export fails with "os error 112".
  After packing, the PNGs can go (the `.sbs` files and the script make them again). Set `TEMP` to a folder on D: and use `--out` there when filming.
- TextureCraft's `--preview` picture can hang without a window. Leave it out; the textures are exported before it.
- Give colours in linear light (`lin()`), or they come out pale. Keep warp between 0.1 and 1.1, or rock turns into brain coral.

**In the game**
- Lay every material at two scales plus the wear map. One scale alone shows its repeats as soon as the car moves.
- Lower the contrast of the colour texture and let the bumps do the work. Strong colour contrast is what looks fake.
- New shaders compile the first time they are seen, and that froze the first frame for 7 s. `G.warmSurfaces` now waits for the files and
  compiles everything behind the loading screen. Materials that differ only in numbers must share one shader (pass `values`).
  The car's reflection sees other lights than the camera, so it needs its own versions: those are compiled there too.
- One impossible value in a bump calculation spreads through the glow effect into a big black patch. `js/pbr.js` guards against it.
- Effects that need depth should share one pass and read the depth the scene already left (`js/air.js`). Read it at exact pixel centres,
  or flat surfaces get stripes.
- Compare road markings with the old picture: the yellow line between two directions of traffic was missed at first.
- A land shader with many materials should only read the ones each spot shows (`textureGrad` inside `if`): 4.4 ms became 2.4 ms.
- A tiled rock on a wall a kilometre long shows its grid. Bending the texture coordinates with slow noise (`bend` in `js/fjord.js`) hides it for almost nothing.
- At night the light matters more than the textures. Dozens of real lamps are too slow: store the nearest two per spot in a small map and let every material read it.
- What stands still along a road can be photographed once and mirrored from the picture: that is far cheaper than drawing the street twice.
- A mirrored house shows its signs backwards. Check the direction of the lettering on both sides of the street.
- Clouds and spray must be placed in front of the slope: at the height of the ground they end up inside the mountain.
- Let the rock's own bumps decide where snow (or dust, or moss) lies. It settles on ledges by itself, with no painted mask.
- Glow that sits on a surface must fade out above it. A glow sheet that cuts through the lava draws a hard line across it.
- A strong colour in a rock texture (red cinder) takes over at sunset. Take most of it out in the shader and look at every time of day.
- Skip what is never seen: leaving out the deep sea floor removed about a fifth of the triangles. Distant trees don't need to be in the car's paint.
- Small things (rooftop boxes, posts, bushes, trunks) don't show in the car's paint: `layers.set(2)` leaves them out of the reflection.
- Repeated maths in a Pixel processor over a whole 2048 tile takes minutes: draw one small tile and layer copies of it at other sizes (`ivy`).
- A raised road only feels high when you can look out and down: keep the houses beside it low and far off, and put something below.
- The place of the sun is part of the design: at the end of the best stretch it is worth more than any texture.
- Water can mirror a simple drawing of the town (rows of blocks with lit windows) for almost nothing; the waves hide that it is not the real one.
- After moving shared code, load every track that uses it: the Expressway stopped loading over one forgotten name.
- Check what else is using the graphics card (`nvidia-smi`) before trusting a frame rate, and run old and new in turns.
- Plant in patches so what is out of sight is skipped, but not too small: 780 extra objects cost 3 ms of processor time. About 480 m for trees and 260 m
  for plants works. Time Medium as well, because it can be slower than High.
- Things with a fixed colour that ignore the light (cloud pictures) must follow the time of day. Look at night too.
- The sky and the shape of large objects matter as much as the textures: the arch only looked like rock once its outline was rough.

## What effects cost

Canyon, ultra, 1920x1080, GTX 970, added to each frame. Those marked * are quick prototypes that are not in the game.

| Effect | Cost |
| --- | --- |
| Live car reflections, all six sides at once | 15.2 ms per refresh (about 7.6 ms per frame at every second frame). Now one side per frame |
| Planar reflection at half resolution* | 6.4 ms, only where the mirror is in view |
| Mirror lake that follows rays over a height picture (`G.pbrLake`) | too small to measure |
| Contact shadows, haze and sun rays (`js/air.js`), all together | 1.2 ms |
| Ready-made ambient occlusion (GTAO, 8 samples)*, not used: it draws the scene again | 3 ms (3.8 ms on medium), the same at half resolution |
| Bloom | 1.1 ms |
| Volumetric fog, 24 steps at half resolution* | 1.1 ms |
| Shadow map | 0.5 ms |
| Speed blur | 0.3 ms |

## Slow devices

`js/perf.js` watches the frame rate while racing: below 45 for about 12 seconds, it offers to optimize. SETTINGS has the same switch
("Optimize for speed"). It goes down `LEVELS` until the game holds 50: resolution, live reflections, blur, glow and smoke at once, then
the track built with a lower GRAPHICS setting at the next load. It is remembered per track on that device only, and never changes traffic
or physics. A new expensive effect should get its own flag in `LEVELS`.
