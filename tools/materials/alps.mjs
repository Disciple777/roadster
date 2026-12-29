// Alpine's materials, built as node graphs in ArtCraft's MaterialCraft: snow, grey rock, masonry, timber, snow-laden spruce.
//   node tools/materials/alps.mjs [--only cliff,snow] [--size 2048]
// Same workings and folders as canyon.mjs (which holds the shared parts). Then: python tools/materials/pack.py alps
import { finish, perlin, ground, plant, run, MATERIALS as CANYON } from './canyon.mjs';
import { rnd, stroke, sprig } from './draw.mjs';
import { pathToFileURL } from 'node:url';

export const MATERIALS = {
  // grey alpine rock: tilted beds broken by upright joints, sharp ledges (the game lays snow on them), rust and lichen
  async cliff(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.55 }), n2 = await g.fbm(p2, 6, { seed: 5 });
    const slabs = await g.gray((f) => {
      const c = f.cells(5, 4, 3, 0.95), y = f.add(f.y, f.mul(0.045, f.noise(2, 2, 9)), f.mul(0.05, c.id));
      const bed = (k, s) => { const v = f.mul(y, k), i = f.floor(v), t = f.sub(v, i), h = f.hash(f.wrap(i, k), 3.7, s); return f.mul(f.add(0.3, f.mul(0.7, h)), f.add(0.45, f.mul(0.55, f.mul(f.smooth(0, 0.1, t), f.sub(1, f.mul(0.8, t)))))); };
      return f.add(f.mul(0.5, bed(6, 1)), f.mul(0.3, bed(17, 2)), f.mul(0.24, c.id));
    });
    const joints = await g.gray((f) => { const a = f.cells(7, 2, 5, 0.95), b = f.cells(16, 5, 8, 0.95), keep = f.smooth(-0.1, 0.3, f.noise(4, 4, 6)); return f.max(keep, f.min(f.smooth(0, 0.1, f.sub(a.f2, a.f1)), f.add(0.6, f.mul(0.4, f.smooth(0, 0.12, f.sub(b.f2, b.f1)))))); });
    let h = await g.node('warp', { intensity: 0.42 }, { input: slabs, gradient: await g.fbm(p2, 3, { seed: 2 }) });
    const j = await g.node('warp', { intensity: 0.9 }, { input: joints, gradient: await g.fbm(p2, 3, { seed: 4 }) });
    h = await g.blend(h, n, 'copy', 0.32); h = await g.blend(h, j, 'multiply', 0.34); h = await g.blend(h, await g.ridge(await g.fbm(p, 5, { sx: 2, seed: 7 })), 'multiply', 0.2);
    h = await g.levels(await g.blend(h, await g.fbm(p, 3, { sx: 20, seed: 3 }), 'copy', 0.12), 0.08, 0.7);
    let c = await g.colors(await g.blend(n, h, 'copy', 0.4), [[0.15, 62, 63, 67], [0.36, 100, 101, 105], [0.52, 132, 132, 134], [0.7, 164, 162, 160], [0.88, 196, 193, 188]]);
    c = await g.blend(c, await g.flat(136, 112, 88), 'copy', 0.4, await g.levels(n2, 0.54, 0.7));
    c = await g.blend(c, await g.flat(48, 50, 56), 'copy', 0.5, await g.levels(await g.fbm(p2, 5, { sx: 5, sy: 1, seed: 6 }), 0.52, 0.74)); // meltwater stains
    c = await g.blend(c, await g.flat(150, 152, 118), 'copy', 0.3, await g.levels(await g.fbm(p, 5, { sx: 5, seed: 13 }), 0.6, 0.68));
    await finish(g, { height: h, color: c, rough: await g.levels(n2, 0.2, 0.8, 0.72, 0.98), bump: 5.5, cavity: 1.5, blur: 14 });
  },
  // settled snow: wind ridges with a steep side, soft hollows, fine grain. Almost no colour contrast: the bumps do the work
  async snow(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), soft = await g.fbm(p2, 3, { seed: 2 }), n = await g.fbm(p, 6, { seed: 1 });
    const rip = await g.gray((f) => { const t = f.fract(f.add(f.mul(f.y, 9), f.mul(1.5, f.noise(3, 2, 2)), f.mul(0.5, f.noise(7, 4, 3)))); return f.mul(f.smooth(0, 0.75, t), f.sub(1, f.smooth(0.78, 1, t))); }, 10);
    const where = await g.levels(await g.fbm(p2, 4, { seed: 8 }), 0.42, 0.62); // only in places
    let h = await g.blend(await g.levels(soft, 0.2, 0.8, 0.2, 0.7), n, 'copy', 0.3);
    h = await g.blend(h, await g.node('warp', { intensity: 0.7 }, { input: rip, gradient: soft }), 'copy', 0.34, where);
    h = await g.blend(h, await g.fbm(p, 3, { sx: 26, seed: 3 }), 'copy', 0.07);
    const c = await g.colors(await g.blend(h, n, 'copy', 0.4), [[0.2, 214, 222, 234], [0.5, 232, 237, 243], [0.8, 247, 248, 250]]);
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.62, 0.86), bump: 2.6, cavity: 0.5, blur: 10 });
  },
  // what the plough leaves at the edge of the road: lumps of grey snow with grit in them
  slush: (g) => ground(g, { ripples: 0, stones: 0.5, small: 0.8, colors: [[0.2, 190, 194, 200], [0.45, 212, 216, 221], [0.6, 226, 229, 232], [0.85, 238, 240, 242]], stone: [[0.3, 208, 212, 217], [0.5, 226, 229, 232], [0.7, 240, 241, 243]], dark: [[0.3, 176, 177, 180], [0.7, 210, 211, 213]] }),
  // loose stones under the cliffs
  scree: (g) => ground(g, { ripples: 0, stones: 0.9, small: 0.95, colors: [[0.2, 78, 78, 80], [0.45, 104, 103, 103], [0.6, 122, 120, 118], [0.85, 146, 143, 138]], stone: [[0.3, 112, 112, 114], [0.5, 146, 145, 144], [0.7, 186, 184, 180]], dark: [[0.3, 68, 69, 73], [0.7, 112, 111, 112]] }),
  // spruce forest from the air: pointed crowns, white on top, dark between them
  async forest(g, snow = true) {
    const p = await perlin(g), n = await g.fbm(p, 6, { sx: 2, seed: 1, gain: 0.6 }), gradient = await g.fbm(p, 4, { sx: 4, seed: 4 });
    const crown = async (k, s) => { const c = await g.cells(k, k, s, 0.95), w = (i) => g.node('warp', { intensity: 0.1 }, { input: i, gradient }); return [await w(await g.blend(await g.levels(c.f1, 0.0, 0.62, 1, 0), await g.levels(c.id, 0, 1, 0.5, 1), 'multiply')), await w(c.id)]; };
    const [ha, ia] = await crown(19, 2), [hb, ib] = await crown(34, 7), over = await g.levels(await g.blend(ha, hb, 'addSub', 0.5), 0.47, 0.53);
    let h = await g.blend(await g.levels(hb, 0, 1, 0, 0.8), ha, 'max'); const id = await g.blend(ib, ia, 'copy', 1, over), fine = await g.fbm(p, 4, { sx: 11, seed: 6, gain: 0.6 });
    h = await g.blend(h, fine, 'copy', 0.24);
    let c = await g.colors(await g.blend(await g.blend(id, n, 'copy', 0.4), h, 'copy', 0.5), [[0.12, 12, 20, 18], [0.35, 28, 44, 34], [0.55, 50, 68, 50], [0.8, 84, 100, 74]]);
    if (snow) c = await g.blend(c, await g.flat(226, 232, 240), 'copy', 0.85, await g.levels(await g.blend(h, fine, 'copy', 0.45), 0.5, 0.68)); // snow on the crowns
    await finish(g, { height: h, color: c, rough: await g.flat(240, 240, 240), bump: 6, cavity: 1.6, blur: 14 });
  },
  asphalt: CANYON.asphalt,
  // cast concrete stained by salt and meltwater
  async concrete(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.6 });
    const holes = await g.gray((f) => { const c = f.cells(34, 34, 4, 0.95); return f.smooth(0.02, 0.1, f.sub(c.f1, f.mul(0.15, f.smooth(0.86, 1, c.id)))); });
    const seams = await g.gray((f) => { const e = (v, k) => { const t = f.fract(f.mul(v, k)); return f.smooth(0.004, 0.02, f.min(t, f.sub(1, t))); }; return f.min(e(f.y, 2), f.add(0.6, f.mul(0.4, e(f.x, 1)))); });
    let h = await g.blend(await g.levels(n, 0.1, 0.9, 0.35, 0.65), holes, 'multiply', 0.35); h = await g.blend(h, seams, 'multiply', 0.45); h = await g.blend(h, await g.fbm(p, 3, { sx: 18, seed: 3 }), 'copy', 0.08);
    let c = await g.colors(await g.fbm(p2, 7, { seed: 8, gain: 0.62 }), [[0.25, 120, 121, 123], [0.5, 150, 150, 150], [0.75, 180, 179, 176]]);
    c = await g.blend(c, await g.flat(70, 72, 76), 'copy', 0.5, await g.levels(await g.fbm(p2, 5, { sx: 7, sy: 1, seed: 6 }), 0.5, 0.78));
    c = await g.blend(c, await g.flat(206, 208, 210), 'copy', 0.4, await g.levels(await g.fbm(p, 6, { sx: 5, sy: 1, seed: 12 }), 0.56, 0.74)); // salt runs
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.78, 0.96), bump: 3, cavity: 1.4, blur: 6 });
  },
  // the viaduct: courses of rough-hewn limestone blocks
  async stone(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.58 });
    const block = (pick) => g.gray((f) => { // 8 courses of 5 blocks, each joint a little off
      const row = f.floor(f.mul(f.y, 8)), ty = f.fract(f.mul(f.y, 8)), v = f.add(f.mul(f.x, 5), f.mul(f.hash(row, 2.3, 1), 0.9)), col = f.wrap(f.floor(v), 5), tx = f.fract(v), id = f.hash(col, row, 4);
      const e = f.min(f.mul(f.min(tx, f.sub(1, tx)), 1.6), f.min(ty, f.sub(1, ty))); return pick(f, e, id);
    }, 11);
    const w = async (i, k) => g.node('warp', { intensity: k }, { input: i, gradient: await g.fbm(p2, 4, { sx: 2, seed: 4 }) });
    const face = await w(await block((f, e, id) => f.mul(f.smooth(0.01, 0.14, e), f.add(0.6, f.mul(0.4, id)))), 0.16), id = await w(await block((f, e, i) => i), 0.16), gap = await w(await block((f, e) => f.smooth(0.012, 0.045, e)), 0.16);
    let h = await g.blend(face, n, 'copy', 0.36); h = await g.blend(h, gap, 'multiply', 0.4); h = await g.blend(h, await g.fbm(p, 3, { sx: 16, seed: 3 }), 'copy', 0.1);
    let c = await g.colors(await g.blend(id, n, 'copy', 0.55), [[0.2, 104, 100, 94], [0.45, 142, 136, 126], [0.65, 170, 162, 149], [0.85, 196, 188, 174]]);
    c = await g.blend(await g.flat(96, 93, 88), c, 'copy', 1, gap);
    c = await g.blend(c, await g.flat(58, 58, 58), 'copy', 0.45, await g.levels(await g.fbm(p2, 5, { sx: 6, sy: 1, seed: 6 }), 0.52, 0.78));
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.8, 1), bump: 5, cavity: 1.5, blur: 10 });
  },
  // chalet walls: squared timbers gone dark in the sun, with the grain and drying cracks along them
  async wood(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 6, { seed: 1 });
    const beam = (pick) => g.gray((f) => { const v = f.mul(f.y, 8), t = f.fract(v); return pick(f, f.min(t, f.sub(1, t)), f.hash(f.floor(v), 1.7, 3)); }, 10);
    const face = await beam((f, e) => f.smooth(0, 0.2, e)), id = await beam((f, e, i) => i), grain = await g.node('warp', { intensity: 0.25 }, { input: await g.fbm(p, 5, { sx: 1, sy: 14, seed: 5, gain: 0.6 }), gradient: await g.fbm(p2, 3, { seed: 3 }) });
    const cracks = await g.levels(await g.fbm(p, 4, { sx: 2, sy: 22, seed: 9 }), 0.3, 0.42);
    let h = await g.blend(face, grain, 'copy', 0.3); h = await g.blend(h, cracks, 'multiply', 0.3);
    let c = await g.colors(await g.blend(await g.blend(id, grain, 'copy', 0.55), n, 'copy', 0.25), [[0.2, 58, 36, 24], [0.42, 94, 60, 38], [0.6, 128, 84, 54], [0.85, 166, 118, 80]]);
    c = await g.blend(c, await g.flat(24, 16, 12), 'copy', 0.75, await g.levels(face, 0.02, 0.4, 1, 0));
    await finish(g, { height: h, color: c, rough: await g.levels(grain, 0.2, 0.8, 0.72, 0.95), bump: 3.2, cavity: 1.4, blur: 8 });
  },
  wear: CANYON.wear,
  // see-through cards: dry grass and bare frosted shrubs poking out of the snow
  tuft: (g) => plant(g, { blades: 46, spread: 1.0, foot: 0.24, thick: 0.011, tall: 0.92, leaves: false, colors: [[0, 84, 66, 44], [0.45, 158, 132, 88], [0.8, 204, 184, 142], [1, 236, 232, 226]] }),
  twigs: (g) => plant(g, { blades: 60, spread: 1.15, foot: 0.12, thick: 0.0105, tall: 0.95, leaves: false, colors: [[0, 44, 32, 28], [0.4, 86, 66, 56], [0.7, 136, 122, 116], [1, 226, 230, 236]] }),
  // a spruce branch from above: a stem with side twigs, needles along them, clumps of snow lying on it
  bough: (g, snow = true) => {
    const twigs = [[0.5, 0.97, -Math.PI / 2, 0.92]]; for (let k = 0; k < 9; k++) for (const s of [-1, 1]) { const t = 0.08 + k * 0.095; twigs.push([0.5, 0.97 - 0.92 * t, -Math.PI / 2 + s * (0.92 - 0.02 * k), 0.47 * Math.pow(1 - t, 0.6) * (0.86 + 0.2 * rnd(k, s + 3))]); }
    const list = []; // [x, y, angle, length, width, tone]
    twigs.forEach(([x, y, a, l], n) => { list.push([x, y, a, l, 0.006, 0.05]); const c = Math.round(l * (n ? 21 : 20)); for (let i = 0; i < c; i++) for (const s of [-1, 1]) { const t = (i + 0.4 + 0.4 * rnd(i, n)) / c; list.push([x + Math.cos(a) * l * t, y + Math.sin(a) * l * t, a + s * (0.62 + 0.3 * rnd(i, n + 9)), 0.075 + 0.035 * rnd(i, n + 5), 0.0105, 0.1 + 0.5 * rnd(i, n + 7)]); } });
    return sprig(g, list.length, 36, (f, i, put) => { const [x, y, a, l, w, tone] = list[i]; stroke(f, f.x, f.y, x, y, a, l, w, (m, u) => put(m, f.add(tone, f.mul(0.3, u)))); }, [[0, 24, 32, 24], [0.4, 44, 66, 46], [0.9, 96, 120, 84]], snow && (async (c, a) => {
      const p = await perlin(g), n = await g.fbm(p, 5, { sx: 2, seed: 3, gain: 0.6 }), wide = await g.node('blur', { intensity: 9 }, { input: a }); // snow lies in clumps where the needles are thickest
      const lie = await g.levels(await g.blend(await g.levels(wide, 0.25, 0.85), await g.levels(n, 0.3, 0.7), 'multiply'), 0.13, 0.26);
      return [await g.blend(c, await g.colors(n, [[0.3, 206, 216, 230], [0.6, 244, 247, 251]]), 'copy', 1, lie), await g.blend(a, lie, 'max')];
    }));
  },
};
if (import.meta.url === pathToFileURL(process.argv[1]).href) run('alps', MATERIALS, ['tuft', 'twigs', 'bough']);
