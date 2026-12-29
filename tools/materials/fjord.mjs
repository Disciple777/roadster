// The fjord's materials, built as node graphs in ArtCraft's MaterialCraft: ice-polished gneiss, heath, spruce, painted boards, slate, a waterfall.
//   node tools/materials/fjord.mjs [--only cliff,heath] [--size 2048]
// Same workings and folders as canyon.mjs (which holds the shared parts). Then: python tools/materials/pack.py fjord
// The rest (meadow, shore, water, mist, masonry, boulders...) is borrowed from other tracks: BORROW in js/pbr.js
import { finish, perlin, plant, run } from './canyon.mjs';
import { MATERIALS as ALPS } from './alps.mjs';
import { card } from './draw.mjs';

const MATERIALS = {
  // gneiss polished by the ice: broad smooth slabs, long upright joints, a few ledges, wavy pale and dark bands, black water marks
  async cliff(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.55 }), n2 = await g.fbm(p2, 6, { seed: 5 }), soft = await g.fbm(p2, 3, { seed: 2 });
    const slabs = await g.gray((f) => { const a = f.cells(5, 2, 3, 0.95), b = f.cells(12, 5, 7, 0.95), y = f.add(f.mul(f.y, 5), f.mul(0.9, a.id), f.mul(0.5, f.noise(3, 2, 12))), t = f.fract(y); return f.add(f.mul(0.42, a.id), f.mul(0.26, b.id), f.mul(0.32, f.mul(f.smooth(0, 0.08, t), f.sub(1, f.mul(0.8, t))))); });
    const joints = await g.gray((f) => { const a = f.cells(9, 1, 5, 0.8), b = f.cells(5, 3, 8, 0.95), keep = f.smooth(-0.2, 0.12, f.noise(3, 2, 6)), k2 = f.smooth(-0.25, 0.05, f.noise(3, 3, 11)); return f.min(f.max(keep, f.smooth(0, 0.05, f.sub(a.f2, a.f1))), f.max(k2, f.smooth(0, 0.07, f.sub(b.f2, b.f1)))); });
    const warp = async (input, k, s) => g.node('warp', { intensity: k }, { input, gradient: await g.fbm(p2, 3, { seed: s }) });
    let h = await warp(slabs, 0.35, 2); h = await g.blend(h, n, 'copy', 0.36); h = await g.blend(h, await g.ridge(await g.fbm(p, 5, { sx: 3, sy: 1, seed: 7 })), 'multiply', 0.2); h = await g.blend(h, await warp(joints, 0.3, 4), 'multiply', 0.3);
    h = await g.levels(await g.blend(h, await g.fbm(p, 3, { sx: 22, seed: 3 }), 'copy', 0.05), 0.1, 0.72);
    const bands = await warp(await g.gray((f) => { const v = f.add(f.mul(f.y, 9), f.mul(1.3, f.noise(2, 2, 3)), f.mul(0.35, f.noise(6, 5, 4))), t = f.fract(v), i = f.hash(f.wrap(f.floor(v), 9), 2.1, 5); return f.mul(i, f.mul(f.smooth(0, 0.25, t), f.sub(1, f.smooth(0.6, 1, t)))); }), 1.0, 7);
    let c = await g.colors(await g.blend(await g.blend(n, h, 'copy', 0.35), bands, 'copy', 0.22), [[0.14, 66, 67, 70], [0.34, 100, 100, 101], [0.5, 128, 126, 123], [0.68, 158, 154, 148], [0.88, 190, 184, 175]]);
    c = await g.blend(c, await g.flat(150, 122, 96), 'copy', 0.32, await g.levels(n2, 0.56, 0.72)); // iron in the rock
    c = await g.blend(c, await g.flat(38, 40, 44), 'copy', 0.62, await g.levels(await g.fbm(p2, 5, { sx: 7, sy: 1, seed: 6 }), 0.5, 0.72)); // where water runs down
    c = await g.blend(c, await g.flat(154, 160, 132), 'copy', 0.34, await g.levels(await g.fbm(p, 5, { sx: 6, seed: 13 }), 0.6, 0.68)); // lichen
    await finish(g, { height: h, color: c, rough: await g.levels(n2, 0.2, 0.8, 0.62, 0.95), bump: 5, cavity: 1.5, blur: 14 });
  },
  // what grows on the rock: cushions of moss, bilberry and heather, with dead grass between them
  async heath(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.6 }), gradient = await g.fbm(p, 4, { sx: 3, seed: 4 });
    const tuft = async (k, s) => { const c = await g.cells(k, k, s, 0.95), w = (i) => g.node('warp', { intensity: 0.2 }, { input: i, gradient }); return [await w(await g.blend(await g.levels(c.f1, 0, 0.75, 1, 0), await g.levels(c.id, 0, 1, 0.45, 1), 'multiply')), await w(c.id)]; };
    const [ha, ia] = await tuft(12, 2), [hb, ib] = await tuft(27, 6), leaf = await g.fbm(p, 4, { sx: 16, seed: 6, gain: 0.65 }), over = await g.levels(await g.blend(ha, hb, 'addSub', 0.5), 0.46, 0.54);
    let h = await g.blend(await g.levels(hb, 0, 1, 0, 0.8), ha, 'max'); const id = await g.blend(ib, ia, 'copy', 1, over); h = await g.blend(h, leaf, 'copy', 0.34);
    let c = await g.colors(await g.blend(await g.blend(id, n, 'copy', 0.45), h, 'copy', 0.4), [[0.12, 26, 32, 16], [0.34, 58, 66, 30], [0.52, 88, 92, 44], [0.7, 122, 112, 60], [0.9, 158, 142, 90]]);
    c = await g.blend(c, await g.flat(104, 62, 66), 'copy', 0.55, await g.levels(await g.blend(id, await g.fbm(p2, 4, { sx: 2, seed: 9 }), 'copy', 0.6), 0.56, 0.68)); // heather
    c = await g.blend(c, await g.flat(164, 150, 108), 'copy', 0.5, await g.levels(leaf, 0.6, 0.76));
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.86, 1), bump: 5, cavity: 1.4, blur: 9 });
  },
  forest: (g) => ALPS.forest(g, false),
  // house walls: upright boards with a batten over each joint. Nearly white, so the game can paint them red, ochre or white
  async boards(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 6, { seed: 1 }), grain = await g.fbm(p, 5, { sx: 16, sy: 1, seed: 5, gain: 0.6 });
    const b = (pick) => g.gray((f) => { const v = f.mul(f.x, 12), t = f.fract(v), e = f.min(t, f.sub(1, t)); return pick(f, e, f.hash(f.floor(v), 1.7, 3)); }, 11);
    const face = await b((f, e) => f.max(f.mul(0.45, f.smooth(0.12, 0.17, e)), f.sub(1, f.smooth(0.1, 0.13, e)))), id = await b((f, e, i) => i), gap = await b((f, e) => f.max(f.smooth(0.15, 0.2, e), f.sub(1, f.smooth(0.09, 0.11, e))));
    const h = await g.blend(await g.levels(face, 0, 1, 0.2, 0.85), grain, 'copy', 0.16);
    let c = await g.colors(await g.blend(await g.blend(id, grain, 'copy', 0.6), n, 'copy', 0.4), [[0.2, 176, 174, 170], [0.5, 208, 206, 202], [0.8, 234, 232, 228]]);
    c = await g.blend(c, await g.flat(112, 106, 100), 'copy', 0.7, await g.levels(await g.blend(grain, await g.fbm(p2, 5, { sx: 2, seed: 9 }), 'copy', 0.5), 0.6, 0.7)); // paint worn off
    c = await g.blend(await g.flat(92, 88, 86), c, 'copy', 1, await g.levels(gap, 0, 1, 0.35, 1));
    await finish(g, { height: h, color: c, rough: await g.levels(grain, 0.2, 0.8, 0.6, 0.86), bump: 3, cavity: 1.2, blur: 7 });
  },
  // roofs: overlapping slates, lichen on them
  async slate(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.58 });
    const t = (pick) => g.gray((f) => { const row = f.floor(f.mul(f.y, 10)), ty = f.fract(f.mul(f.y, 10)), v = f.add(f.mul(f.x, 7), f.mul(0.5, f.sub(row, f.mul(2, f.floor(f.mul(row, 0.5)))))), tx = f.fract(v), id = f.hash(f.wrap(f.floor(v), 7), row, 4); return pick(f, tx, ty, id); }, 11);
    const w = async (i) => g.node('warp', { intensity: 0.07 }, { input: i, gradient: await g.fbm(p2, 4, { sx: 3, seed: 4 }) });
    const face = await w(await t((f, x, y, id) => f.mul(f.smooth(0.0, 0.03, f.min(x, f.sub(1, x))), f.mul(f.add(0.62, f.mul(0.38, id)), f.add(0.3, f.mul(0.7, y)))))), id = await w(await t((f, x, y, i) => i));
    const h = await g.blend(face, n, 'copy', 0.16);
    let c = await g.colors(await g.blend(id, n, 'copy', 0.5), [[0.2, 52, 55, 60], [0.45, 76, 79, 84], [0.65, 98, 100, 104], [0.85, 128, 129, 130]]);
    c = await g.blend(c, await g.flat(150, 152, 124), 'copy', 0.45, await g.levels(await g.fbm(p, 5, { sx: 5, seed: 13 }), 0.6, 0.68));
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.5, 0.8), bump: 4, cavity: 1.3, blur: 7 });
  },
  // see-through cards: a spruce bough, heather in flower
  bough: (g) => ALPS.bough(g, false),
  heather: (g) => plant(g, { blades: 30, spread: 0.85, foot: 0.2, thick: 0.009, tall: 0.8, leaves: true, colors: [[0, 40, 38, 24], [0.42, 78, 82, 46], [0.62, 128, 78, 92], [1, 182, 122, 146]] }),
  // falling water: strands that part and join, torn open in places. Repeats both ways
  async falls(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), gradient = await g.fbm(p2, 4, { sx: 2, seed: 4 });
    const strand = async (sx, sy, seed, k) => g.node('warp', { intensity: k }, { input: await g.fbm(p, 5, { sx, sy, seed, gain: 0.62 }), gradient });
    const a = await strand(7, 1, 1, 0.1), b = await strand(20, 1, 5, 0.05), puff = await g.fbm(p, 5, { sx: 4, sy: 1, seed: 8, gain: 0.5 });
    const body = await g.blend(await g.blend(a, b, 'copy', 0.42), puff, 'copy', 0.3);
    await card(g, [await g.levels(body, 0.3, 0.68), await g.levels(body, 0.34, 0.6)], [[0, 142, 164, 178], [0.45, 204, 218, 226], [0.8, 246, 249, 251]]);
  },
};
run('fjord', MATERIALS, ['bough', 'heather', 'falls']);
