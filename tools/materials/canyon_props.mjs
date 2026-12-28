// Textures the Canyon's rocks and cactus in ArtCraft's TextureCraft.
//   node tools/materials/canyon_props.mjs [--track atitlan] [--only boulder1,saguaro] [--size 1024] [--preview <folder>]
// Needs the meshes from canyon_props.py and the cliff and sand materials from canyon.mjs. For each prop: the sculpted
// version's maps go onto the light one, then lays the rock from MaterialCraft over it, then dirt in the cavities, worn edges and dust on top.
// Exports PNGs and the project (.tcraft) to Documents/ArtCraft/Agents/TextureCraft/canyon/.
import fs from 'node:fs'; import path from 'node:path';
import { open, AGENT } from './craft.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const TR = arg('track', 'canyon'), ALPS = TR === 'alps', LAVA = TR === 'atitlan' || ALPS; // which track's rock (alps: the lake's shapes in grey; copy lava*_low.glb, _normal.png and _ao.png over)
const only = arg('only', LAVA ? 'lava1,lava2,lava3' : 'boulder1,boulder2,hoodoo1,hoodoo2,saguaro').split(','), size = +arg('size', 1024), preview = arg('preview');
const ROOT = AGENT('TextureCraft');
for (const m of ['cliff', ALPS ? 'scree' : LAVA ? 'earth' : 'sand']) { // each app only sees its own folder
  const from = path.join(AGENT('MaterialCraft'), TR, m), to = path.join(ROOT, TR, 'mat', m); fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from)) if (/baseColor|normal|roughness/i.test(f)) fs.copyFileSync(path.join(from, f), path.join(to, f));
}
const make = async (name) => {
  const t = Date.now(), c = await open('texturecraft'), run = c.tcRun;
  try {
    await c.tc('mesh_import', { path: `${TR}/${name}_low.glb`, resolution: size });
    for (const [file, map] of [['normal', 'normal'], ['ao', 'ambientOcclusion']]) { // the sculpted detail, baked by canyon_props.py
      await c.tc('resource_import', { path: `${TR}/${name}_${file}.png` }); await run('textureSet.meshMap.set', { map, image: `${name}_${file}.png` });
    }
    await run('bake.settings', { curvatureMethod: 'normalMap' });
    await c.tc('bake', { resolution: size, maps: ['curvature', 'worldNormal', 'position'] });
    const fill = async (o, smart, extra = {}) => { const { layer } = await run('layer.add.fill', o); if (smart) await run('mask.smart.apply', { name: smart, layer }); if (Object.keys(extra).length) await run('layer.blending.set', { layer, channels: extra }); return layer; };
    if (name === 'saguaro') {
      const base = await fill({ name: 'skin', color: '#5d7044', roughness: 0.62 }); await run('layer.fill.set', { layer: base, channel: 'baseColor', procedural: 'Perlin noise', scale: 5, colors: ['#4a5d38', '#62774a', '#7f8d5e'] });
      await fill({ name: 'spines on the ribs', color: '#c9bd8d', roughness: 0.9 }, 'edges_sharp', { baseColor: { mode: 'Normal', opacity: 0.6 } });
      await fill({ name: 'grooves', color: '#26331d', roughness: 0.8 }, 'dirt_cavities', { baseColor: { mode: 'Normal', opacity: 0.7 } });
      await fill({ name: 'old bark at the foot', color: '#75604a', roughness: 0.95 }, 'ground_dirt', { baseColor: { mode: 'Normal', opacity: 0.85 } });
    } else {
      const k = name[0] === 'h' ? 3 : 1.4;
      const rock = await fill({ name: 'cliff sandstone', roughness: 0.9 });
      for (const ch of ['baseColor', 'normal', 'roughness']) { await c.tc('resource_import', { path: `${TR}/mat/cliff/cliff_${ch}.png` }); await run('layer.fill.set', { layer: rock, channel: ch, image: `cliff_${ch}.png` }); }
      await run('layer.fill.projection', { layer: rock, projection: 'triplanar', scale: k });
      await fill({ name: 'dirt in the cavities', color: ALPS ? '#26282c' : LAVA ? '#33291f' : '#5a2f1e', roughness: 0.95 }, 'dirt_cavities', { baseColor: { mode: 'Normal', opacity: 0.6 } });
      await fill({ name: 'worn edges', color: ALPS ? '#b9babd' : LAVA ? '#b5a893' : '#e3b48a', roughness: 0.85 }, 'edges_soft', { baseColor: { mode: 'Normal', opacity: 0.45 } });
      await fill({ name: ALPS ? 'lichen' : LAVA ? 'moss' : 'dust', color: ALPS ? '#8f9183' : LAVA ? '#5d6b34' : '#d3a578', roughness: 1 }, 'dust_top', { baseColor: { mode: 'Normal', opacity: 0.6 } });
    }
    const out = await c.tc('textures_export', { dir: `${TR}/out/${name}`, preset: 'Document channels + Normal + AO (No Alpha)', size, format: 'png' });
    await c.tc('project_save', { path: `${TR}/${name}.tcraft` });
    if (preview) { const r = await c.raw('viewport_render', { view: '3d', width: 640, height: 640, yaw: 30, pitch: 12 }); for (const p of r.content) if (p.type === 'image') fs.writeFileSync(path.join(preview, `prop_${name}.png`), Buffer.from(p.data, 'base64')); }
    console.log(`${name}: ${((Date.now() - t) / 1000).toFixed(1)} s, ${JSON.stringify(out.files || out).slice(0, 400)}`);
  } catch (e) { process.exitCode = 1; console.log(`${name} FAILED: ${e.message}`); }
  c.close();
};
for (const n of only) await make(n); // one at a time: the bakes use the graphics card
process.exit();
