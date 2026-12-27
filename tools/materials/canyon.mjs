// The Canyon's materials, built as node graphs in ArtCraft's MaterialCraft.
//   node tools/materials/canyon.mjs [--only cliff,sand] [--size 2048]
// Exports PNGs and an editable package (.sbs) to Documents/ArtCraft/Agents/MaterialCraft/canyon/<name>/.
// Then tools/materials/pack.py makes the game's files out of them.
import { open, Fn, Graph } from './craft.mjs';
import { pathToFileURL } from 'node:url';

// the ending every material shares: a normal map from the height, and dark cavities (where the height is below its surroundings)
export async function finish(g, { height, color, rough, bump = 3, cavity = 1, blur = 12 }) {
  const wide = await g.node('blur', { intensity: blur }, { input: height });
  const ao = await g.levels(await g.blend(wide, height, 'addSub', 0.5), 0.5 - 0.22 / cavity, 0.52, 0.25, 1);
  await g.output(await g.blend(color, ao, 'multiply', 0.55), 'baseColor');
  await g.output(await g.node('normal', { intensity: bump, opengl: true }, { input: height }), 'normal');
  await g.output(rough, 'roughness'); await g.output(ao, 'ambientOcclusion'); await g.output(height, 'height');
}
export const perlin = (g, n = 8, s = 0) => g.gray((f) => f.add(0.5, f.mul(0.45, f.noise(n, n, s))), 9);

export const MATERIALS = {
  // layered sandstone: beds of uneven thickness, split into blocks by upright joints, pitted and stained
  async cliff(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.55 }), n2 = await g.fbm(p2, 6, { seed: 5, gain: 0.5 });
    const beds = await g.gray((f) => { // each block of rock sits a little further in or out, and so does each bed in it
      const block = f.cells(4, 3, 2, 0.95), y = f.add(f.y, f.mul(0.02, f.noise(3, 2, 9)), f.mul(0.035, block.id));
      const bed = (n, s) => { const v = f.mul(y, n), i = f.floor(v), t = f.sub(v, i), h = f.hash(f.wrap(i, n), 3.7, s), edge = f.min(f.smooth(0, 0.22, t), f.smooth(0, 0.1, f.sub(1, t))); return f.mul(edge, f.add(0.45, f.mul(0.55, h))); };
      return f.add(f.mul(0.42, bed(7, 1)), f.mul(0.26, bed(19, 2)), f.mul(0.3, block.id));
    });
    const joints = await g.gray((f) => { const c = f.cells(4, 3, 2, 0.95), d = f.cells(9, 5, 8, 0.95); return f.min(f.smooth(0, 0.07, f.sub(c.f2, c.f1)), f.add(0.45, f.mul(0.55, f.smooth(0, 0.05, f.sub(d.f2, d.f1))))); });
    let h = await g.node('warp', { intensity: 0.8 }, { input: beds, gradient: await g.fbm(p2, 3, { seed: 2 }) });
    const j = await g.node('warp', { intensity: 1.1 }, { input: joints, gradient: await g.fbm(p2, 3, { seed: 4 }) });
    h = await g.blend(h, n, 'copy', 0.42); h = await g.blend(h, j, 'multiply', 0.42);
    const pits = await g.levels(await g.fbm(p, 4, { sx: 5, sy: 9, seed: 7 }), 0.28, 0.46); h = await g.blend(h, pits, 'multiply', 0.22);
    const grain = await g.fbm(p, 3, { sx: 20, seed: 3 }); h = await g.levels(await g.blend(h, grain, 'copy', 0.12), 0.08, 0.72);
    const layers = await g.fbm(p, 5, { sx: 1, sy: 9, seed: 11 }); // thin colour bands that follow the beds
    let c = await g.colors(await g.blend(await g.blend(n, layers, 'copy', 0.55), h, 'copy', 0.3), [[0.2, 104, 50, 32], [0.38, 158, 84, 54], [0.5, 186, 108, 70], [0.62, 205, 134, 92], [0.8, 226, 176, 134]]);
    const varnish = await g.levels(await g.fbm(p2, 5, { sx: 4, sy: 1, seed: 6 }), 0.5, 0.74); // dark water stains running down
    c = await g.blend(c, await g.flat(66, 36, 28), 'copy', 0.5, varnish);
    const rough = await g.levels(n2, 0.2, 0.8, 0.74, 0.98);
    await finish(g, { height: h, color: c, rough, bump: 5, cavity: 1.5, blur: 14 });
  },
  sand: (g) => ground(g, { ripples: 0.5, stones: 0.24, small: 0.35, colors: [[0.2, 168, 112, 74], [0.45, 200, 144, 98], [0.6, 214, 162, 116], [0.85, 232, 190, 146]] }),
  gravel: (g) => ground(g, { ripples: 0, stones: 0.75, small: 0.85, colors: [[0.2, 122, 74, 48], [0.45, 164, 106, 70], [0.6, 184, 126, 86], [0.85, 208, 156, 114]] }),
  // road: stones of many greys in dark bitumen, polished on top
  async asphalt(g) {
    const p = await perlin(g), n = await g.fbm(p, 6, { seed: 1 });
    const c0 = await g.cells(72, 72, 1, 0.95), body = await g.levels(c0.edge, 0.02, 0.5); // body: 0 in the gaps, 1 on the stones
    const stones = await g.blend(body, await g.levels(c0.id, 0, 1, 0.35, 1), 'multiply'), grey = await g.node('uniform', { color: [0.32, 0.32, 0.32, 1], color_mode: false });
    const ids = await g.blend(grey, c0.id, 'copy', 1, await g.levels(c0.edge, 0.03, 0.2));
    const fine = await g.tile(stones, 2, 2, 0.31, 0.17);
    let h = await g.blend(stones, fine, 'copy', 0.38); h = await g.blend(h, n, 'copy', 0.25);
    let c = await g.blend(ids, await g.tile(ids, 2, 2, 0.31, 0.17), 'copy', 0.42); c = await g.blend(c, n, 'copy', 0.4);
    c = await g.colors(c, [[0.15, 48, 48, 50], [0.45, 74, 73, 73], [0.65, 96, 94, 92], [0.9, 146, 141, 135]]);
    await finish(g, { height: h, color: c, rough: await g.levels(h, 0.1, 0.8, 0.95, 0.68), bump: 1.2, cavity: 0.6, blur: 5 });
  },
  // cast concrete: form boards, air holes, rust-coloured dust running down
  async concrete(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.6 });
    const holes = await g.gray((f) => { const c = f.cells(34, 34, 4, 0.95); return f.smooth(0.02, 0.1, f.sub(c.f1, f.mul(0.15, f.smooth(0.86, 1, c.id)))); });
    const seams = await g.gray((f) => { const e = (v, n) => { const t = f.fract(f.mul(v, n)); return f.smooth(0.004, 0.02, f.min(t, f.sub(1, t))); }; return f.min(e(f.y, 2), f.add(0.6, f.mul(0.4, e(f.x, 1)))); });
    let h = await g.blend(await g.levels(n, 0.1, 0.9, 0.35, 0.65), holes, 'multiply', 0.35); h = await g.blend(h, seams, 'multiply', 0.45);
    h = await g.blend(h, await g.fbm(p, 3, { sx: 18, seed: 3 }), 'copy', 0.08);
    let c = await g.colors(await g.fbm(p2, 7, { seed: 8, gain: 0.62 }), [[0.25, 132, 118, 104], [0.5, 166, 152, 136], [0.75, 192, 180, 164]]);
    c = await g.blend(c, await g.flat(122, 84, 60), 'copy', 0.5, await g.levels(await g.fbm(p2, 5, { sx: 7, sy: 1, seed: 6 }), 0.5, 0.78));
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.78, 0.96), bump: 3, cavity: 1.4, blur: 6 });
  },
  // not a surface: large-scale wear laid over the others so the tiles don't show. R cracks, G blotches, B streaks
  async wear(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3);
    const cracks = await g.gray((f) => { const c = f.cells(5, 5, 6, 0.98), d = f.cells(13, 13, 2, 0.95), e = (k, w) => f.sub(1, f.smooth(0, w, f.sub(k.f2, k.f1))); return f.max(e(c, 0.03), f.mul(e(d, 0.05), f.smooth(0.1, 0.35, f.noise(3, 3, 5)))); });
    const w = await g.node('warp', { intensity: 0.35 }, { input: cracks, gradient: await g.fbm(p, 3, { seed: 4 }) });
    await g.output(w, 'height'); await g.output(await g.levels(await g.fbm(p2, 7, { seed: 2, gain: 0.55 }), 0.22, 0.78), 'roughness');
    await g.output(await g.levels(await g.fbm(p, 6, { sx: 1, sy: 5, seed: 9 }), 0.25, 0.75), 'ambientOcclusion');
  },
  // plants, as see-through cards: a tuft of dry grass, a sagebrush
  tuft: (g) => plant(g, { blades: 64, spread: 0.9, foot: 0.22, thick: 0.013, tall: 0.95, leaves: false, colors: [[0, 92, 72, 40], [0.45, 168, 140, 82], [1, 226, 204, 146]] }),
  sage: (g) => plant(g, { blades: 26, spread: 0.8, foot: 0.07, thick: 0.011, tall: 0.78, leaves: true, colors: [[0, 56, 54, 40], [0.4, 104, 112, 84], [1, 172, 178, 146]] }),
};

export async function plant(g, { blades, spread, foot, thick, tall, leaves, colors }) {
  const pic = await g.node('pixel_processor', { color_mode: true, function: { t: 'function', v: (() => {
    const f = new Fn(), y = f.sub(1, f.y); let alpha = f.v(0), shade = f.v(0);
    const put = (mask, tone) => { shade = f.mix(shade, tone, mask); alpha = f.max(alpha, mask); };
    for (let i = 0; i < blades; i++) { // each blade bends outwards and thins to its tip
      const r = (k) => { const v = Math.sin((i + 1) * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }, u = ((i * 0.618) % 1) - 0.5, h = tall * (0.5 + 0.5 * r(1)) * (1 - 0.45 * Math.abs(u));
      const t = f.div(y, h), x = f.add(0.5 + u * foot, f.mul(f.mul(t, f.sqrt(f.max(t, 0))), u * spread + 0.1 * (r(2) - 0.5))), w = f.mul(thick * (0.7 + 0.6 * r(3)), f.sub(1.1, t));
      put(f.mul(f.smooth(0, 0.0035, f.sub(w, f.abs(f.sub(f.x, x)))), f.op('ifelse', [f.op('lr', [t, f.v(1)]), f.v(1), f.v(0)])), f.add(0.12 + 0.35 * r(4), f.mul(0.5, f.clamp(t))));
    }
    if (leaves) for (const [n, s] of [[12, 1], [17, 6], [24, 4]]) { // small leaves in a rounded crown
      const c = f.cells(n, n, s, 0.9), dx = f.mul(f.sub(f.x, 0.5), 2.15), dy = f.mul(f.sub(y, 0.5), 2.2), d = f.sqrt(f.add(f.mul(dx, dx), f.mul(dy, dy)));
      put(f.mul(f.smooth(0, 0.06, f.sub(f.add(0.3, f.mul(0.22, c.id)), c.f1)), f.smooth(0, 0.3, f.sub(f.add(1.02, f.mul(0.35, f.noise(5, 5, s))), f.add(d, f.mul(0.45, c.id))))), f.add(0.15, f.mul(0.45, c.id), f.mul(0.4, y)));
    }
    return f.out(f.op('vector4', [f.op('vector3', [f.op('vector2', [shade, f.mul(alpha, f.smooth(0.01, 0.03, f.y))]), f.v(0)]), f.v(1)]));
  })() } }, {}, 9);
  const pick = (red, green) => g.node('grayscale_conversion', { red, green, blue: 0, alpha: 0 }, { input: pic });
  await g.output(await g.colors(await pick(1, 0), colors), 'baseColor'); await g.output(await pick(0, 1), 'opacity');
}

// desert floor: fine sand with wind ripples, or stony ground, from the same graph
export async function ground(g, { ripples, stones, small, colors, stone: pale = [[0.3, 120, 72, 52], [0.5, 164, 108, 80], [0.7, 206, 164, 132]], dark: deep = [[0.3, 92, 66, 54], [0.7, 150, 124, 106]] }) {
  const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.5 }), soft = await g.fbm(p2, 3, { seed: 2 });
  const pebble = async (n, much, s) => { // a flattened dome in some of the cells, each its own size: [height, shade]
    const c = await g.cells(n, n, s, 0.7), size = await g.levels(c.id, 1 - much, 1.05, 0, 1), on = await g.levels(c.id, 1 - much, 1 - much + 0.02);
    const dome = await g.levels(await g.blend(await g.levels(c.f1, 0.02, 0.5, 1, 0), await g.levels(size, 0, 1, 0.62, 0.12), 'subtract'), 0, 0.6, 0, 1, 0.3);
    const shade = await g.node('gradient_map', { gradient: { t: 'gradient', v: { keys: Array.from({ length: 24 }, (_, i) => { const v = 0.3 + 0.7 * ((i * 0.618) % 1); return { pos: 1 - much + (much * i) / 23, midpoint: 0.5, color: [v, v, v, 1] }; }) } }, color_mode: false }, { input: c.id });
    const cut = await g.levels(dome, 0.03, 0.14), h = await g.blend(await g.blend(dome, on, 'multiply'), await g.levels(size, 0, 1, 0.45, 1), 'multiply');
    return [h, await g.blend(await g.blend(cut, on, 'multiply'), shade, 'multiply')];
  };
  const [ha, ia] = await pebble(11, stones, 1), [hb, ib] = await pebble(30, small, 5), gradient = await g.fbm(p, 2, { sx: 2, seed: 4 });
  const rough = (i) => g.node('warp', { intensity: 0.12 }, { input: i, gradient }), [Ha, Ia, Hb, Ib] = [await rough(ha), await rough(ia), await rough(hb), await rough(ib)];
  let base = await g.levels(n, 0, 1, 0.12, 0.5);
  if (ripples) {
    const rip = await g.gray((f) => { const t = f.fract(f.add(f.mul(f.y, 15), f.mul(0.9, f.noise(3, 3, 2)), f.mul(0.3, f.noise(8, 6, 3)))); return f.mul(f.smooth(0, 0.68, t), f.sub(1, f.smooth(0.7, 1, t))); }, 10);
    base = await g.blend(base, await g.levels(await g.node('warp', { intensity: 0.8 }, { input: rip, gradient: soft }), 0, 1, 0.1, 0.55), 'copy', ripples);
  }
  base = await g.blend(base, await g.fbm(p, 2, { sx: 40, seed: 3 }), 'copy', 0.05);
  let h = await g.blend(base, Hb, 'add', 0.3); h = await g.blend(h, Ha, 'add', 0.55);
  let c = await g.colors(await g.blend(await g.blend(n, await g.fbm(p2, 3, { sx: 28, seed: 9 }), 'copy', 0.4), base, 'copy', 0.25), colors);
  const stone = await g.colors(n, pale), dark = await g.colors(n, deep);
  c = await g.blend(c, stone, 'copy', 0.85, await g.levels(Ib, 0.05, 0.4)); c = await g.blend(c, dark, 'copy', 0.75, await g.levels(Ib, 0.55, 0.8));
  c = await g.blend(c, stone, 'copy', 0.95, await g.levels(Ia, 0.05, 0.3)); c = await g.blend(c, dark, 'copy', 0.7, await g.levels(Ia, 0.5, 0.75));
  await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.84, 1), bump: 4, cavity: 1.1, blur: 7 });
}

// makes every material of a track (or the ones named with --only), three at a time
export async function run(track, materials, cards = []) { // cards: see-through pictures, 1024 is plenty
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
  const only = arg('only', Object.keys(materials).join()).split(','), full = +arg('size', 2048); let bad = 0;
  const make = async (name) => {
    const t = Date.now(), size = cards.includes(name) ? Math.min(full, 1024) : full, c = await open('materialcraft');
    try {
      const g = await Graph.create(c, name, size); await materials[name](g); await g.flush(); const built = Date.now() - t;
      const k = await c.mcRun('graph.cook', { full: true }), e = k.nodes.filter((x) => x.error); if (e.length) throw new Error(JSON.stringify(e));
      await c.mc('outputs_export', { dir: `${track}/${name}`, format: 'png', size });
      await c.mc('package_save', { path: `${track}/${name}.sbs` });
      console.log(`${name}: ${g.n} nodes, built ${(built / 1000).toFixed(1)} s, cooked ${(k.ms / 1000).toFixed(1)} s, total ${((Date.now() - t) / 1000).toFixed(1)} s`);
    } catch (err) { bad = 1; console.log(`${name} FAILED: ${err.message}`); }
    c.close();
  };
  const todo = [...only]; await Promise.all([1, 2, 3].map(async () => { while (todo.length) await make(todo.shift()); }));
  process.exit(bad);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) run('canyon', MATERIALS);
