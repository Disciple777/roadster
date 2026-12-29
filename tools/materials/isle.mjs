// Volcano Island's materials, built as node graphs in ArtCraft's MaterialCraft: basalt columns, clinker, coral sand, lava crust, thatch, jungle plants.
//   node tools/materials/isle.mjs [--only cliff,sand] [--size 2048]
// Same workings and folders as canyon.mjs (which holds the shared parts). Then: python tools/materials/pack.py isle
// The rest (meadow, forest from the air, water, shore, asphalt, wood, boulders...) is borrowed from other tracks: BORROW in js/pbr.js
import { finish, ground, perlin, run } from './canyon.mjs';
import { rnd, sprig, stroke } from './draw.mjs';

const MATERIALS = {
  // basalt that cooled into upright columns: each one stands a little further in or out and breaks off at its own heights
  async cliff(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.56 }), n2 = await g.fbm(p2, 6, { seed: 5 });
    const N = 13, col = (pick) => g.gray((f) => { const v = f.add(f.mul(f.x, N), f.mul(0.22, f.noise(4, 2, 3))), i = f.floor(v), t = f.sub(v, i), id = f.hash(f.wrap(i, N), 1.3, 4), e = f.min(t, f.sub(1, t)); return pick(f, t, e, id, f.wrap(i, N)); }, 11);
    const face = await col((f, t, e, id) => f.mul(f.smooth(0, 0.09, e), f.add(0.4, f.mul(0.42, id), f.mul(0.18, f.sub(1, f.abs(f.sub(f.mul(t, 2), 1))))))); // two facets to a column
    const brk = await col((f, t, e, id, i) => { const y = f.add(f.mul(f.y, 3), f.mul(7, id), f.mul(0.05, f.noise(9, 3, 8))), k = f.floor(y), s = f.fract(y), h = f.hash(f.wrap(k, 3), i, 6); return f.mul(f.smooth(0, 0.035, f.min(s, f.sub(1, s))), f.add(0.55, f.mul(0.45, h))); });
    const id = await col((f, t, e, i) => i), warp = async (input, k, s) => g.node('warp', { intensity: k }, { input, gradient: await g.fbm(p2, 3, { seed: s }) });
    let h = await g.blend(await warp(face, 0.16, 2), await warp(brk, 0.2, 2), 'multiply', 0.34); h = await g.blend(h, n, 'copy', 0.36); h = await g.levels(await g.blend(h, await g.fbm(p, 3, { sx: 20, seed: 3 }), 'copy', 0.08), 0.05, 0.75);
    let c = await g.colors(await g.blend(await g.blend(n, id, 'copy', 0.35), h, 'copy', 0.35), [[0.15, 24, 24, 27], [0.36, 44, 43, 45], [0.52, 62, 60, 60], [0.7, 86, 82, 79], [0.9, 120, 113, 106]]);
    c = await g.blend(c, await g.flat(112, 62, 40), 'copy', 0.5, await g.levels(await g.fbm(p2, 5, { sx: 3, sy: 1, seed: 6 }), 0.54, 0.74)); // rust
    c = await g.blend(c, await g.flat(150, 152, 128), 'copy', 0.2, await g.levels(await g.fbm(p, 6, { sx: 1, seed: 13, gain: 0.62 }), 0.58, 0.68)); // lichen
    await finish(g, { height: h, color: c, rough: await g.levels(n2, 0.2, 0.8, 0.66, 0.95), bump: 5, cavity: 1.5, blur: 12 });
  },
  // a'a: broken, spiny clinker, black with red cinders in it
  async aa(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.64 }), gradient = await g.fbm(p, 5, { sx: 3, seed: 4, gain: 0.6 });
    const lump = async (k, s) => { const c = await g.cells(k, k, s, 0.95), w = (i) => g.node('warp', { intensity: 0.34 }, { input: i, gradient }); return [await w(await g.blend(await g.levels(c.edge, 0, 0.55), await g.levels(c.id, 0, 1, 0.35, 1), 'multiply')), await w(c.id)]; };
    const [ha, ia] = await lump(7, 2), [hb, ib] = await lump(19, 6), [hc] = await lump(43, 3);
    let h = await g.blend(await g.blend(ha, hb, 'copy', 0.45), hc, 'copy', 0.28); h = await g.blend(h, n, 'copy', 0.34);
    let c = await g.colors(await g.blend(await g.blend(ib, n, 'copy', 0.55), h, 'copy', 0.45), [[0.15, 20, 19, 20], [0.36, 38, 36, 36], [0.55, 58, 54, 52], [0.75, 84, 77, 72], [0.92, 116, 104, 95]]);
    c = await g.blend(c, await g.flat(122, 52, 34), 'copy', 0.6, await g.levels(await g.blend(ia, await g.fbm(p2, 5, { sx: 2, seed: 9 }), 'copy', 0.6), 0.55, 0.7));
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.8, 1), bump: 7, cavity: 1.7, blur: 10 });
  },
  sand: (g) => ground(g, { ripples: 0.42, stones: 0.04, small: 0.1, colors: [[0.2, 190, 166, 132], [0.45, 214, 194, 160], [0.6, 226, 208, 176], [0.85, 242, 230, 206]], stone: [[0.3, 214, 200, 180], [0.5, 238, 226, 210], [0.7, 250, 244, 234]], dark: [[0.3, 92, 84, 80], [0.7, 170, 132, 112]] }),
  // not a picture but three masks for the moving lava (named like the wear map). R the hot cracks, G how cold each plate is, B its ropy folds
  async magma(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), gradient = await g.fbm(p2, 5, { sx: 1, seed: 4, gain: 0.55 }), w = (i, k = 0.7) => g.node('warp', { intensity: k }, { input: i, gradient });
    const a = await g.cells(5, 5, 6, 0.98), b = await g.cells(14, 14, 2, 0.95);
    const cracks = await g.blend(await w(await g.levels(a.edge, 0, 0.3, 1, 0, 0.35)), await g.blend(await w(await g.levels(b.edge, 0, 0.22, 1, 0, 0.35)), await g.levels(await g.fbm(p2, 4, { sx: 2, seed: 8 }), 0.45, 0.62), 'multiply'), 'max', 0.8);
    const ropes = await w(await g.ridge(await g.fbm(p, 3, { sx: 2, sy: 7, seed: 3, gain: 0.45 })), 1.2);
    await g.output(cracks, 'height'); await g.output(await g.levels(await g.blend(await w(a.id), await g.fbm(p2, 6, { sx: 1, seed: 2 }), 'copy', 0.55), 0.2, 0.8), 'roughness'); await g.output(await g.levels(ropes, 0.1, 0.95), 'ambientOcclusion');
  },
  // palm leaf thatch: ragged courses of dry fronds, one over the other
  async thatch(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 6, { seed: 1 }), straw = await g.fbm(p, 4, { sx: 22, sy: 1, seed: 5, gain: 0.7 });
    const row = await g.gray((f) => { const v = f.add(f.mul(f.y, 6), f.mul(0.16, f.noise(9, 2, 3)), f.mul(0.1, f.noise(40, 3, 7))), t = f.fract(v); return f.add(0.15, f.mul(0.85, f.mul(t, f.smooth(0, 0.07, f.sub(1, t))))); }, 11);
    const h = await g.blend(row, straw, 'copy', 0.42);
    let c = await g.colors(await g.blend(await g.blend(straw, n, 'copy', 0.35), row, 'copy', 0.35), [[0.15, 58, 44, 28], [0.38, 112, 90, 58], [0.56, 156, 130, 88], [0.75, 190, 166, 118], [0.92, 216, 198, 154]]);
    c = await g.blend(c, await g.flat(92, 88, 78), 'copy', 0.5, await g.levels(await g.fbm(p2, 5, { sx: 2, seed: 9 }), 0.5, 0.7)); // weathered grey
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.88, 1), bump: 5, cavity: 1.6, blur: 9 });
  },
  // see-through cards. One palm frond, its stalk up the middle from the bottom; stretched to 1:3.5 in the game
  frond: (g) => sprig(g, 150, 30, (f, i, put) => {
    const side = i % 2 ? 1 : -1, k = i >> 1, t = (k + 0.5 * rnd(i, 1)) / 75, y = 0.96 - 0.83 * t, len = 0.475 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * t) * 0.93 + 0.1), 0.55) * (0.88 + 0.12 * rnd(i, 2)), up = 0.16 + 0.55 * t + 0.1 * rnd(i, 3);
    if (i >= 148) { if (i === 148) stroke(f, f.x, f.y, 0.5, 0.995, -Math.PI / 2, 0.9, 0.013, (m) => put(m, 0.92)); return; }
    stroke(f, f.x, f.y, 0.5, y, side > 0 ? -up : Math.PI + up, len, 0.0075 + 0.003 * rnd(i, 4), (m, u) => put(m, f.add(0.2 + 0.4 * rnd(i, 5), f.mul(0.24, u))), true);
  }, [[0, 26, 40, 14], [0.35, 58, 88, 30], [0.62, 98, 128, 48], [0.85, 156, 164, 82], [1, 188, 172, 108]]),
  // a fern: arching fronds from one root
  fern: (g) => sprig(g, 216, 24, (f, i, put) => {
    const F = 12, fr = i % F, k = Math.floor(i / F), a = (fr / (F - 1) - 0.5) * 2.5 + 0.12 * (rnd(fr, 1) - 0.5), L = 0.8 - 0.22 * Math.abs(a) * 0.6 - 0.12 * rnd(fr, 2), at = (t) => [0.5 + Math.sin(a) * L * t * 0.62 + Math.sign(a) * 0.05 * t * t, 0.985 - Math.cos(a * 0.8) * L * t * 1.12 + 0.3 * Math.abs(a) * t * t];
    const t = 0.16 + 0.84 * ((k >> 1) + 0.5) / 9, [x, y] = at(t), [x2, y2] = at(Math.min(1, t + 0.05)), dir = Math.atan2(y2 - y, x2 - x), s = k & 1 ? 1 : -1;
    if (k % 4 === 0) { const [p0, p1] = [at((k / 4) * 0.2), at((k / 4 + 1) * 0.2 + 0.01)]; stroke(f, f.x, f.y, p0[0], p0[1], Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 0.005, (m) => put(m, 0.34)); }
    stroke(f, f.x, f.y, x, y, dir + s * 1.05, 0.135 * Math.sin(Math.PI * Math.min(0.97, 0.2 + 0.74 * t)) + 0.024, 0.014, (m, u) => put(m, f.add(0.25 + 0.35 * rnd(i, 5) + 0.12 * t, f.mul(0.15, u))), true);
  }, [[0, 18, 34, 12], [0.4, 52, 88, 28], [0.7, 96, 136, 48], [1, 158, 184, 92]]),
  // banana and heliconia: broad split leaves with a pale rib
  banana: (g) => sprig(g, 13, 7, (f, i, put) => {
    const a = i < 10 ? (i / 9 - 0.5) * 2.1 : (i - 11) * 0.35, L = 0.66 + 0.24 * rnd(i, 1) - 0.12 * Math.abs(a), w = 0.062 + 0.022 * rnd(i, 2);
    stroke(f, f.x, f.y, 0.5 + 0.07 * a, 0.985, -Math.PI / 2 + a * 0.72, L, w, (m, u, v) => {
      const rib = f.sub(1, f.smooth(0.002, 0.006, v)), veins = f.mul(0.13, f.sin(f.add(f.mul(u, 150), f.mul(v, -260)))), slit = f.smooth(0.0, 0.25, f.add(f.sin(f.add(f.mul(u, 34 + 9 * rnd(i, 6)), f.mul(v, -60), i * 2)), 1.12, f.mul(-0.6, f.smooth(w * 0.35, w, v))));
      put(f.mul(m, f.max(slit, rib)), f.max(f.mul(0.95, rib), f.add(0.22 + 0.36 * rnd(i, 3), veins, f.mul(0.2, u))));
    }, true);
  }, [[0, 24, 42, 12], [0.35, 58, 98, 28], [0.65, 108, 146, 48], [0.88, 172, 188, 92], [1, 204, 204, 128]]),
};
run('isle', MATERIALS, ['frond', 'fern', 'banana']);
