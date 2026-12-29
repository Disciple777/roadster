// The skyway's materials, built as node graphs in ArtCraft's MaterialCraft: cast concrete with its formwork joints, painted bridge steel, granite quay.
//   node tools/materials/skyway.mjs [--only formwork,girder] [--size 2048]
// Same workings and folders as canyon.mjs (which holds the shared parts). Then: python tools/materials/pack.py skyway
// The steel is nearly white: the game paints it. The rest is borrowed: BORROW in js/pbr.js
import { finish, perlin, run } from './canyon.mjs';

const MATERIALS = {
  // cast concrete, 4 x 4 m: panels of 2 x 1 m with the holes of their ties, air bubbles, rain running down
  async formwork(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.56 }), grit = await g.fbm(p, 4, { sx: 26, seed: 6, gain: 0.7 });
    const id = await g.gray((f) => f.hash(f.floor(f.mul(f.x, 2)), f.floor(f.mul(f.y, 4)), 2.7), 11);
    const joint = await g.gray((f) => { const e = (v) => f.min(v, f.sub(1, v)); return f.smooth(0.0016, 0.0042, f.min(f.div(e(f.fract(f.mul(f.x, 2))), 2), f.div(e(f.fract(f.mul(f.y, 4))), 4))); }, 11);
    const dist = (f) => { const u = f.sub(f.abs(f.sub(f.fract(f.mul(f.x, 2)), 0.5)), 0.3), v = f.sub(f.abs(f.sub(f.fract(f.mul(f.y, 4)), 0.5)), 0.26); return f.sqrt(f.add(f.pow(f.abs(f.div(u, 2)), 2), f.pow(f.abs(f.div(v, 4)), 2))); };
    const hole = await g.gray((f) => f.smooth(0.0036, 0.0062, dist(f)), 11), ring = await g.gray((f) => f.smooth(0.006, 0.014, dist(f)), 11);
    const pits = await g.levels(await g.fbm(p, 3, { sx: 40, seed: 21, gain: 0.5 }), 0.68, 0.78); // air bubbles
    let h = await g.blend(await g.flat(176, 176, 176), n, 'copy', 0.16); h = await g.blend(h, id, 'copy', 0.05); h = await g.blend(h, grit, 'copy', 0.05);
    h = await g.blend(h, await g.flat(96, 96, 96), 'copy', 0.6, pits); h = await g.blend(await g.flat(70, 70, 70), h, 'copy', 1, joint); h = await g.blend(await g.flat(24, 24, 24), h, 'copy', 1, hole);
    let c = await g.colors(await g.blend(await g.blend(id, n, 'copy', 0.62), grit, 'copy', 0.2), [[0.18, 140, 136, 129], [0.42, 160, 156, 149], [0.62, 174, 170, 163], [0.88, 196, 193, 186]]);
    c = await g.blend(c, await g.flat(78, 75, 70), 'copy', 0.62, await g.levels(await g.fbm(p2, 5, { sx: 9, sy: 1, seed: 9 }), 0.52, 0.78)); // rain
    c = await g.blend(c, await g.flat(206, 202, 194), 'copy', 0.35, await g.levels(await g.fbm(p2, 5, { sx: 5, sy: 1, seed: 31 }), 0.6, 0.8)); // lime
    c = await g.blend(c, await g.flat(104, 100, 94), 'copy', 0.5, pits); c = await g.blend(await g.flat(112, 107, 100), c, 'copy', 1, ring); c = await g.blend(await g.flat(84, 80, 75), c, 'copy', 1, joint); c = await g.blend(await g.flat(44, 42, 40), c, 'copy', 1, hole);
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.72, 0.92), bump: 5, cavity: 1.2, blur: 9 });
  },
  // painted steel, 4 m: a bolted joint across, stiffeners, paint gone chalky and rust coming through
  async girder(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 6, { seed: 1 }), fine = await g.fbm(p, 5, { sx: 9, seed: 5, gain: 0.66 }), streak = await g.fbm(p2, 6, { sx: 7, sy: 1, seed: 9, gain: 0.62 });
    const stiff = await g.gray((f) => f.sub(1, f.smooth(0.012, 0.02, f.abs(f.sub(f.fract(f.mul(f.x, 2)), 0.5)))), 11);
    const plate = await g.gray((f) => f.sub(1, f.smooth(0.055, 0.0575, f.abs(f.sub(f.x, 0.02)))), 11);
    const bolt = await g.gray((f) => { const u = f.sub(f.fract(f.mul(f.x, 40)), 0.5), v = f.sub(f.fract(f.mul(f.y, 32)), 0.5), d = f.sqrt(f.add(f.pow(f.div(f.abs(u), 40), 2), f.pow(f.div(f.abs(v), 32), 2))); return f.mul(f.sub(1, f.smooth(0.0052, 0.0078, d)), f.sub(1, f.smooth(0.049, 0.05, f.abs(f.sub(f.x, 0.025))))); }, 11);
    const flange = await g.gray((f) => { const e = f.min(f.y, f.sub(1, f.y)); return f.sub(1, f.smooth(0.016, 0.02, e)); }, 11);
    let h = await g.blend(await g.flat(96, 96, 96), n, 'copy', 0.06); h = await g.blend(h, await g.flat(150, 150, 150), 'copy', 1, stiff); h = await g.blend(h, await g.flat(140, 140, 140), 'copy', 1, plate); h = await g.blend(h, await g.flat(170, 170, 170), 'copy', 1, flange); h = await g.blend(h, await g.flat(225, 225, 225), 'copy', 1, bolt);
    let c = await g.colors(await g.blend(n, fine, 'copy', 0.3), [[0.2, 192, 194, 194], [0.5, 210, 211, 210], [0.8, 226, 226, 223]]);
    c = await g.blend(c, await g.flat(126, 118, 106), 'copy', 0.42, await g.levels(streak, 0.48, 0.8));
    const rust = await g.levels(await g.blend(fine, streak, 'copy', 0.45), 0.53, 0.6), edges = await g.blend(await g.blend(plate, stiff, 'max'), flange, 'max');
    c = await g.blend(c, await g.flat(118, 66, 36), 'copy', 0.85, await g.blend(rust, await g.levels(edges, 0, 1, 0.45, 1), 'multiply')); c = await g.blend(c, await g.flat(66, 38, 26), 'copy', 0.8, await g.levels(await g.blend(fine, streak, 'copy', 0.45), 0.6, 0.66));
    h = await g.blend(h, await g.flat(60, 60, 60), 'copy', 0.25, rust);
    await finish(g, { height: h, color: c, rough: await g.blend(await g.levels(n, 0.2, 0.8, 0.36, 0.56), await g.flat(225, 225, 225), 'copy', 1, rust), bump: 6, cavity: 1.3, blur: 8 });
  },
  // the harbour wall, 4 m: five courses of rough granite blocks, open joints, iron stains
  async quay(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.6 }), grit = await g.fbm(p, 5, { sx: 18, seed: 6, gain: 0.72 }), gradient = await g.fbm(p, 5, { sx: 7, seed: 4, gain: 0.6 });
    const w = (i, k) => g.node('warp', { intensity: k }, { input: i, gradient });
    const cell = (f) => { const v = f.mul(f.y, 5), row = f.floor(v), u = f.add(f.mul(f.x, 3), f.mul(f.fract(f.mul(row, 0.5)), 1), f.mul(0.24, f.hash(row, 4.1, 2))); return { row, u, v }; };
    const id = await w(await g.gray((f) => { const { row, u } = cell(f); return f.hash(f.wrap(f.floor(u), 3), row, 5.2); }, 11), 0.025);
    const block = await w(await g.gray((f) => { const { u, v } = cell(f), e = (x) => f.min(f.fract(x), f.sub(1, f.fract(x))); return f.smooth(0.003, 0.012, f.min(f.div(e(u), 3), f.div(e(v), 5))); }, 11), 0.025);
    let h = await g.blend(await g.levels(id, 0, 1, 0.5, 0.85), n, 'copy', 0.42); h = await g.blend(h, grit, 'copy', 0.16); h = await g.blend(await g.flat(16, 16, 16), h, 'copy', 1, block);
    let c = await g.colors(await g.blend(await g.blend(id, n, 'copy', 0.5), grit, 'copy', 0.36), [[0.15, 92, 88, 84], [0.4, 128, 122, 116], [0.6, 152, 146, 139], [0.85, 184, 179, 171]]);
    c = await g.blend(c, await g.flat(122, 82, 52), 'copy', 0.45, await g.levels(await g.fbm(p2, 5, { sx: 6, sy: 1, seed: 9 }), 0.58, 0.8)); c = await g.blend(await g.flat(44, 42, 39), c, 'copy', 1, block);
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.74, 0.95), bump: 9, cavity: 1.5, blur: 11 });
  },
};
run('skyway', MATERIALS);
