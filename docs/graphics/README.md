# Realistic graphics: how a track gets them

The Canyon was the first ([canyon.md](canyon.md): what was made, numbers, before/after pictures). This page is the process,
to repeat for the next tracks. The textures are made in ArtCraft: **MaterialCraft** for surfaces that tile (rock, sand, road,
concrete, plants) and **TextureCraft** for single objects (boulders, rock towers, cactus). Both are driven through MCP by scripts,
so everything can be remade or changed by editing a script and running it again. Nothing about driving, collisions or lap times changes.

## Steps

`<track>` is the track's theme name: city, highway, skyway, canyon, alps, isle, fjord, atitlan.

1. **Before pictures.** Add the track to `VIEWS` (and `FLY` for the video) in `tools/gfx_shots.mjs`, then
   `node tools/gfx_shots.mjs --track <track> --out <before>`. Later on, "before" can be made again from the last old commit:
   `git worktree add <folder> <commit>` and add `--root <folder>`.
2. **Materials.** Copy `tools/materials/canyon.mjs` to `<track>.mjs`, change the recipes and the `canyon/` output paths, then
   `node tools/materials/<track>.mjs --size 2048`. Use `--only cliff --size 512` while designing. Look at the picture after each change.
   `asphalt`, `concrete` and `wear` can be reused as they are, with other colours.
3. **Objects** (if the track needs any). `blender -b -P tools/materials/canyon_props.py -- <out>` sculpts each one, makes a light
   version and bakes the detail; `node tools/materials/canyon_props.mjs` layers the rock, dirt, worn edges and dust in TextureCraft.
4. **Pack.** `python tools/materials/pack.py <track>` writes `textures/<track>/2k`, `/1k` and the light meshes.
   It prints each material's average colour: that goes in step 5.
5. **Turn it on.** Add the track to `SETS` in `js/pbr.js` (name: average colour, shown until the file arrives). That alone switches the
   track's road, walls and sky. Raise `V` there whenever the files change, or browsers keep the old ones.
   What is written for the desert and needs its own version: `G.pbrLand` (which material goes where), `G.pbrRiver`, the mesa skyline
   in `js/city.js`, and in `js/wild.js` the rocks, plants and arch.
6. **Check.** After pictures with the same command. Then `--time` before and after, one run at a time; `--quality low` and `medium`
   for phones; another track, to see that it has not changed (moving traffic alone makes City and Highway differ by up to 5%).
7. **Pictures and video for posts.** `python tools/materials/compare.py <before> <after> docs/graphics/<track> --post <view,view>`, and
   `--video 20` on `gfx_shots.mjs` for the same fly-through from the old and new versions.
8. Write `docs/graphics/<track>.md`, commit, push, deploy.

## Where things are

| What | Where |
| --- | --- |
| The kit (MCP connection, noise, node graphs) | `tools/materials/craft.mjs` |
| Recipes | `tools/materials/<track>.mjs`, `_props.py`, `_props.mjs` |
| Editable MaterialCraft files | `tools/materials/sources/<track>/*.sbs` |
| Editable TextureCraft files (about 70 MB each, not in git) | `Documents/ArtCraft/Agents/TextureCraft/<track>/*.tcraft` |
| What the game loads | `textures/<track>/` |
| Shaders | `js/pbr.js` |

`_c.webp` is colour. `_n.webp` is packed: red and green are the bumps, blue is the roughness. `wear.webp`: red cracks, green blotches,
blue streaks, laid over everything at a larger scale so the repeats don't show.

## By quality level

| Level | What it gets |
| --- | --- |
| potato | the old look |
| low | 1k colour textures, sculpted rock towers |
| medium (phones) | adds bumps and shine, all the sculpted rocks and cactus, plants |
| high, ultra | 2k textures and a second, larger layer that hides the repeats |

## Lessons

**ArtCraft**
- `craft-ai-mcp.exe --stdio` works on the apps' open windows. Each app also has its own MCP server without a window
  (`materialcraft-cli.exe mcp --headless`), with the same tools. That is faster and three can run at once, so the scripts use it.
- The apps can only read and write in `Documents/ArtCraft/Agents/<App>`. TextureCraft does not let a script bake from a
  high-detail mesh on disk, so Blender bakes that part.
- MaterialCraft has no ready-made noise nodes. `Fn` in the kit writes noise and cells as maths in a Pixel processor. Those are slow: make one
  small tile, then repeat and layer it with the normal nodes.
- The app recalculates after every edit. Send the graph in batches (256 steps at most): 65 s became 7.5 s.
- Give colours in linear light (`lin()`), or they come out pale. Keep warp between 0.1 and 1.1, or rock turns into brain coral.

**In the game**
- Lay every material at two scales plus the wear map. One scale alone shows its repeats as soon as the car moves.
- Lower the contrast of the colour texture and let the bumps do the work. Strong colour contrast is what looks fake.
- New shaders compile the first time they are seen, and that froze the first frame for 7 s. `G.warmSurfaces` now waits for the files and
  compiles everything behind the loading screen. Materials that differ only in numbers must share one shader (pass `values`).
- One impossible value in a bump calculation spreads through the glow effect into a big black patch. `js/pbr.js` guards against it.
- The sky and the shape of large objects matter as much as the textures: the arch only looked like rock once its outline was rough.
