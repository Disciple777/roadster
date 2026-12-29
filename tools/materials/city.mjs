// The city's materials, built as node graphs in ArtCraft's MaterialCraft: brickwork, cut stone, granite paving, flat roofs.
//   node tools/materials/city.mjs [--only brick,ashlar] [--size 2048]
// Same workings and folders as canyon.mjs (which holds the shared parts). Then: python tools/materials/pack.py city
// Brick and stone are pale and nearly grey: the game paints each building its own colour. The rest is borrowed: BORROW in js/pbr.js
import { finish, perlin, run } from './canyon.mjs';

// courses of blocks, every other row shifted. nx, ny: blocks over the tile. pick gets (f, distance to the joint 0..1, random per block)
const courses = (g, nx, ny, joint, pick, shift = 0.5) => g.gray((f) => {
  const v = f.mul(f.y, ny), row = f.floor(v), ty = f.fract(v), u = f.add(f.mul(f.x, nx), f.mul(shift, f.sub(row, f.mul(2, f.floor(f.mul(row, 0.5)))))), tx = f.fract(u), id = f.hash(f.wrap(f.floor(u), nx), row, 4);
  const ex = f.div(f.min(tx, f.sub(1, tx)), nx), ey = f.div(f.min(ty, f.sub(1, ty)), ny); return pick(f, f.smooth(joint * 0.45, joint, f.min(ex, ey)), id);
}, 11);

const MATERIALS = {
  // 10 by 28 bricks: 2.4 m of wall
  async brick(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 6, { seed: 1, gain: 0.6 }), gradient = await g.fbm(p, 3, { sx: 5, seed: 4, gain: 0.4 }), w = (i) => g.node('warp', { intensity: 0.012 }, { input: i, gradient });
    const face = await w(await courses(g, 10, 28, 0.0055, (f, e) => e)), id = await w(await courses(g, 10, 28, 0.004, (f, e, i) => i)), pits = await g.fbm(p, 4, { sx: 18, seed: 6, gain: 0.7 });
    let h = await g.blend(await g.levels(face, 0, 1, 0.18, 0.8), await g.levels(id, 0, 1, 0.3, 0.9), 'copy', 0.18, face); h = await g.blend(h, pits, 'copy', 0.2);
    let c = await g.colors(await g.blend(id, n, 'copy', 0.35), [[0.12, 124, 112, 108], [0.35, 168, 156, 150], [0.6, 192, 180, 172], [0.88, 222, 208, 198]]);
    c = await g.blend(c, await g.flat(98, 90, 90), 'copy', 0.6, await g.levels(id, 0.9, 0.96)); // overburnt ones
    c = await g.blend(await g.colors(pits, [[0.3, 150, 148, 142], [0.7, 186, 183, 176]]), c, 'copy', 1, face);
    c = await g.blend(c, await g.flat(104, 100, 98), 'copy', 0.4, await g.levels(await g.fbm(p2, 5, { sx: 2, sy: 1, seed: 9 }), 0.52, 0.76)); // soot
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.78, 0.96), bump: 4, cavity: 1.2, blur: 6 });
  },
  // 3 by 6 blocks of sawn limestone: 3.6 m of wall
  async ashlar(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.55 }), grain = await g.fbm(p, 4, { sx: 24, seed: 6, gain: 0.7 });
    const face = await courses(g, 3, 6, 0.0032, (f, e) => e), id = await courses(g, 3, 6, 0.0032, (f, e, i) => i);
    let h = await g.blend(await g.levels(face, 0, 1, 0.1, 0.8), n, 'copy', 0.12); h = await g.blend(h, grain, 'copy', 0.08);
    let c = await g.colors(await g.blend(await g.blend(id, n, 'copy', 0.6), grain, 'copy', 0.2), [[0.2, 170, 166, 158], [0.45, 194, 190, 181], [0.65, 208, 204, 195], [0.88, 224, 220, 211]]);
    c = await g.blend(c, await g.flat(112, 110, 106), 'copy', 0.5, await g.levels(await g.fbm(p2, 5, { sx: 6, sy: 1, seed: 9 }), 0.54, 0.76)); // rain streaks
    c = await g.blend(await g.flat(122, 119, 114), c, 'copy', 1, await g.levels(face, 0, 1, 0.15, 1));
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.7, 0.9), bump: 4, cavity: 1.2, blur: 8 });
  },
  // granite slabs, 4 by 6 over 3.6 m: some darker, some sunk, gum and stains
  async paving(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 6, { seed: 1 }), speck = await g.cells(90, 90, 3, 0.95), fine = await g.tile(speck.id, 2, 2, 0.3, 0.1);
    const face = await courses(g, 4, 6, 0.003, (f, e) => e), id = await courses(g, 4, 6, 0.003, (f, e, i) => i), grain = await g.blend(speck.id, fine, 'copy', 0.5);
    let h = await g.blend(await g.levels(face, 0, 1, 0.05, 0.75), id, 'copy', 0.14, face); h = await g.blend(h, grain, 'copy', 0.09);
    let c = await g.colors(await g.blend(await g.blend(id, n, 'copy', 0.45), grain, 'copy', 0.35), [[0.18, 92, 92, 94], [0.42, 122, 121, 121], [0.62, 144, 142, 140], [0.88, 172, 169, 165]]);
    const gum = await g.gray((f) => { const c = f.cells(13, 13, 8, 0.95); return f.mul(f.sub(1, f.smooth(0.09, 0.13, c.f1)), f.smooth(0.62, 0.64, c.id)); }, 11);
    c = await g.blend(c, await g.flat(66, 65, 66), 'copy', 0.7, gum); c = await g.blend(c, await g.flat(78, 76, 74), 'copy', 0.5, await g.levels(await g.fbm(p2, 5, { sx: 2, seed: 9 }), 0.54, 0.74));
    c = await g.blend(await g.flat(52, 51, 50), c, 'copy', 1, face);
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.62, 0.86), bump: 3, cavity: 1.1, blur: 7 });
  },
  // flat roofs: strips of bitumen felt with seams, grit, ponding marks
  async roof(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 6, { seed: 1 }), grit = await g.fbm(p, 4, { sx: 28, seed: 6, gain: 0.75 });
    const seam = await courses(g, 1, 5, 0.006, (f, e) => e, 0.37), id = await courses(g, 1, 5, 0.006, (f, e, i) => i, 0.37), pond = await g.fbm(p2, 5, { sx: 1, seed: 9 });
    let h = await g.blend(await g.levels(seam, 0, 1, 0.8, 0.45), n, 'copy', 0.22); h = await g.blend(h, grit, 'copy', 0.16);
    let c = await g.colors(await g.blend(await g.blend(id, n, 'copy', 0.6), grit, 'copy', 0.4), [[0.2, 62, 63, 66], [0.5, 88, 88, 90], [0.8, 116, 115, 114]]);
    c = await g.blend(c, await g.flat(138, 134, 126), 'copy', 0.45, await g.levels(pond, 0.55, 0.6)); c = await g.blend(await g.flat(44, 45, 47), c, 'copy', 1, await g.levels(seam, 0, 1, 0.3, 1));
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.8, 0.96), bump: 3, cavity: 1.1, blur: 7 });
  },
};
run('city', MATERIALS);
