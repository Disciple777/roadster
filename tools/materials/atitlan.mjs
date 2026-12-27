// Lake Atitlán's materials, built as node graphs in ArtCraft's MaterialCraft: volcanic highlands, lake shore, plants.
//   node tools/materials/atitlan.mjs [--only cliff,grass] [--size 2048]
// Same workings and folders as canyon.mjs (which holds the shared parts). Then: python tools/materials/pack.py atitlan
import { Fn } from './craft.mjs';
import { finish, perlin, ground, plant, run, MATERIALS as CANYON } from './canyon.mjs';

const rnd = (i, k) => { const v = Math.sin((i + 1) * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
// several values from one pixel program: [red, green] as two grey pictures
const pair = (g, build, size = 9) => {
  const f = new Fn(), [a, b] = build(f); if (f.nodes.length > 4080) throw new Error(`pixel program too long: ${f.nodes.length} of 4096`);
  const pic = g.node('pixel_processor', { color_mode: true, function: { t: 'function', v: f.out(f.op('vector4', [f.op('vector3', [f.op('vector2', [f.v(a), f.v(b)]), f.v(0)]), f.v(1)])) } }, {}, size);
  return [[1, 0], [0, 1]].map(([red, green]) => g.node('grayscale_conversion', { red, green, blue: 0, alpha: 0 }, { input: pic }));
};
const turn = (g, input, a, b, ox = 0, oy = 0) => g.node('transformation', { matrix: [a, b, -b, a], offset: [ox, oy] }, { input }); // whole numbers keep it tileable
// thin tapered strokes from (x, y) at an angle; put(mask, i, t) with t running 0..1 along the stroke
const stroke = (f, X, Y, x, y, ang, len, w, put, lens) => {
  const c = Math.cos(ang), s = Math.sin(ang), dx = f.sub(X, x), dy = f.sub(Y, y), u = f.div(f.add(f.mul(dx, c), f.mul(dy, s)), len), v = f.abs(f.sub(f.mul(dy, c), f.mul(dx, s)));
  const wide = lens ? f.mul(w * 4, f.mul(f.max(u, 0), f.sub(1, u))) : f.mul(w, f.sub(1.05, u)); // a leaf, or a blade
  put(f.mul(f.smooth(0, 0.003, f.sub(wide, v)), f.mul(f.smooth(0, 0.02, u), f.smooth(0, 0.02, f.sub(1, u)))), u, v);
};
const card = async (g, [shade, alpha], colors) => { await g.output(await g.colors(shade, colors), 'baseColor'); await g.output(alpha, 'opacity'); };

// many strokes, a few dozen to a pixel program (4096 steps is the app's limit), laid over each other
async function sprig(g, count, each, draw, colors) {
  let shade, alpha;
  for (let from = 0; from < count; from += each) {
    const [s, a] = pair(g, (f) => { let a = f.v(0), s = f.v(0.42); for (let i = from; i < Math.min(count, from + each); i++) draw(f, i, (m, tone) => { a = f.max(a, m); s = f.mix(s, tone, m); }); return [s, a]; });
    shade = shade ? await g.blend(shade, s, 'copy', 1, a) : s; alpha = alpha ? await g.blend(alpha, a, 'max') : a;
  }
  await card(g, [shade, alpha], colors);
}

const MATERIALS = {
  // weathered volcanic rock: broken into rough blocks, no layers, ochre earth in the cracks, grey lichen
  async cliff(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.55 }), n2 = await g.fbm(p2, 6, { seed: 5 });
    const blocks = await g.gray((f) => { const a = f.cells(5, 6, 3, 0.95), b = f.cells(12, 14, 8, 0.95), e = (c, w) => f.smooth(0, w, f.sub(c.f2, c.f1)); return f.mul(f.add(f.mul(0.5, a.id), f.mul(0.24, b.id), 0.26), f.mul(f.add(0.35, f.mul(0.65, e(a, 0.12))), f.add(0.6, f.mul(0.4, e(b, 0.1))))); });
    let h = await g.node('warp', { intensity: 1.0 }, { input: blocks, gradient: await g.fbm(p2, 4, { seed: 2 }) });
    h = await g.blend(h, n, 'copy', 0.5); h = await g.blend(h, await g.ridge(await g.fbm(p, 5, { sx: 2, seed: 7 })), 'multiply', 0.25);
    h = await g.levels(await g.blend(h, await g.fbm(p, 3, { sx: 20, seed: 3 }), 'copy', 0.14), 0.08, 0.72);
    let c = await g.colors(await g.blend(n, h, 'copy', 0.45), [[0.15, 58, 50, 44], [0.36, 98, 86, 74], [0.52, 130, 116, 100], [0.7, 158, 144, 126], [0.88, 184, 172, 154]]);
    c = await g.blend(c, await g.flat(142, 98, 58), 'copy', 0.6, await g.levels(n2, 0.5, 0.68));
    c = await g.blend(c, await g.flat(168, 170, 150), 'copy', 0.45, await g.levels(await g.fbm(p, 5, { sx: 5, seed: 13 }), 0.58, 0.68));
    c = await g.blend(c, await g.flat(72, 84, 44), 'copy', 0.5, await g.levels(await g.fbm(p2, 6, { sx: 3, seed: 17 }), 0.56, 0.7));
    await finish(g, { height: h, color: c, rough: await g.levels(n2, 0.2, 0.8, 0.76, 1), bump: 5, cavity: 1.4, blur: 14 });
  },
  // bare highland soil with small stones
  earth: (g) => ground(g, { ripples: 0, stones: 0.22, small: 0.5, colors: [[0.2, 84, 58, 40], [0.45, 118, 84, 58], [0.6, 138, 102, 72], [0.85, 166, 130, 96]], stone: [[0.3, 104, 88, 72], [0.5, 134, 118, 100], [0.7, 168, 152, 132]], dark: [[0.3, 70, 60, 52], [0.7, 116, 104, 92]] }),
  // the shore: dark volcanic sand and rounded pebbles
  shore: (g) => ground(g, { ripples: 0, stones: 0.7, small: 0.9, colors: [[0.2, 58, 54, 50], [0.45, 82, 77, 71], [0.6, 100, 94, 86], [0.85, 128, 120, 110]], stone: [[0.3, 92, 88, 84], [0.5, 126, 121, 114], [0.7, 172, 165, 154]], dark: [[0.3, 48, 46, 46], [0.7, 88, 84, 82]] }),
  // meadow seen from above: thousands of blades lying every way, dry ones among them
  async grass(g) {
    const [hi, id] = pair(g, (f) => {
      let h = f.v(0), s = f.v(0);
      for (let i = 0; i < 64; i++) {
        const X = f.sub(f.fract(f.add(f.x, 0.5 - rnd(i, 1))), 0.5), Y = f.sub(f.fract(f.add(f.y, 0.5 - rnd(i, 2))), 0.5), top = 0.35 + 0.65 * rnd(i, 5);
        stroke(f, X, Y, 0, 0, rnd(i, 3) * 6.283, 0.16 + 0.2 * rnd(i, 4), 0.012, (m, u) => { const v = f.mul(m, f.mul(top, f.add(0.45, f.mul(0.55, u)))), on = f.op('lr', [h, v]); s = f.op('ifelse', [on, f.v(0.15 + 0.85 * rnd(i, 6)), s]); h = f.max(h, v); });
      }
      return [h, s];
    });
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1 }), clump = await g.fbm(p2, 5, { sx: 2, seed: 4 });
    const lay = [[2, 1, 0, 0], [3, -2, 0.3, 0.6], [5, 1, 0.7, 0.2], [4, 5, 0.1, 0.8]].map(([a, b, x, y]) => [turn(g, hi, a, b, x, y), turn(g, id, a, b, x, y)]);
    let h = lay[3][0], c = lay[3][1]; // the last layer lies lowest
    for (const [lh, li] of [lay[2], lay[1], lay[0]]) { c = await g.blend(c, li, 'copy', 0.85, await g.levels(lh, 0.12, 0.4)); h = await g.blend(await g.levels(h, 0, 1, 0, 0.8), lh, 'max', 1); }
    h = await g.blend(h, clump, 'copy', 0.35);
    let col = await g.colors(await g.blend(await g.blend(c, n, 'copy', 0.4), h, 'copy', 0.3), [[0.12, 40, 52, 22], [0.35, 72, 88, 38], [0.55, 100, 114, 52], [0.72, 134, 138, 74], [0.92, 176, 166, 108]]);
    col = await g.blend(col, await g.flat(104, 82, 54), 'copy', 0.45, await g.levels(n, 0.58, 0.74));
    await finish(g, { height: h, color: col, rough: await g.levels(n, 0.2, 0.8, 0.86, 1), bump: 3.2, cavity: 1, blur: 8 });
  },
  // forest seen from the air: rounded crowns of every size, for slopes too far away for single trees
  async canopy(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 6, { sx: 2, seed: 1, gain: 0.6 }), gradient = await g.fbm(p, 4, { sx: 3, seed: 4 });
    const crown = async (k, s) => { const c = await g.cells(k, k, s, 0.95), w = (i) => g.node('warp', { intensity: 0.14 }, { input: i, gradient }); return [await w(await g.blend(await g.levels(c.f1, 0.05, 0.7, 1, 0, 0.6), await g.levels(c.id, 0, 1, 0.55, 1), 'multiply')), await w(c.id)]; };
    const [ha, ia] = await crown(13, 2), [hb, ib] = await crown(25, 7), over = await g.levels(await g.blend(ha, hb, 'addSub', 0.5), 0.47, 0.53);
    let h = await g.blend(await g.levels(hb, 0, 1, 0, 0.75), ha, 'max'), c = await g.blend(ib, ia, 'copy', 1, over);
    const leaf = await g.fbm(p, 4, { sx: 9, seed: 6, gain: 0.6 }); h = await g.blend(h, leaf, 'copy', 0.22);
    c = await g.colors(await g.blend(await g.blend(c, n, 'copy', 0.4), h, 'copy', 0.45), [[0.1, 14, 24, 12], [0.32, 34, 52, 24], [0.5, 56, 78, 36], [0.68, 84, 104, 50], [0.9, 122, 136, 76]]);
    await finish(g, { height: h, color: c, rough: await g.flat(240, 240, 240), bump: 7, cavity: 1.5, blur: 16 });
  },
  asphalt: CANYON.asphalt,
  // cast concrete gone grey and mossy in the wet season
  async concrete(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.6 });
    const holes = await g.gray((f) => { const c = f.cells(34, 34, 4, 0.95); return f.smooth(0.02, 0.1, f.sub(c.f1, f.mul(0.15, f.smooth(0.86, 1, c.id)))); });
    const seams = await g.gray((f) => { const e = (v, k) => { const t = f.fract(f.mul(v, k)); return f.smooth(0.004, 0.02, f.min(t, f.sub(1, t))); }; return f.min(e(f.y, 2), f.add(0.6, f.mul(0.4, e(f.x, 1)))); });
    let h = await g.blend(await g.levels(n, 0.1, 0.9, 0.35, 0.65), holes, 'multiply', 0.35); h = await g.blend(h, seams, 'multiply', 0.45); h = await g.blend(h, await g.fbm(p, 3, { sx: 18, seed: 3 }), 'copy', 0.08);
    let c = await g.colors(await g.fbm(p2, 7, { seed: 8, gain: 0.62 }), [[0.25, 112, 110, 104], [0.5, 146, 143, 135], [0.75, 176, 173, 164]]);
    c = await g.blend(c, await g.flat(62, 62, 54), 'copy', 0.5, await g.levels(await g.fbm(p2, 5, { sx: 7, sy: 1, seed: 6 }), 0.5, 0.78));
    c = await g.blend(c, await g.flat(84, 94, 58), 'copy', 0.4, await g.levels(await g.fbm(p, 6, { sx: 2, seed: 12 }), 0.56, 0.74));
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.78, 0.96), bump: 3, cavity: 1.4, blur: 6 });
  },
  wear: CANYON.wear,
  // wind waves on the lake: only its normal map is used
  async water(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), gradient = await g.fbm(p2, 3, { seed: 3 });
    const crest = async (sx, sy, seed) => g.node('warp', { intensity: 0.7 }, { input: await g.ridge(await g.fbm(p, 3, { sx, sy, seed })), gradient });
    const h = await g.blend(await g.blend(await crest(1, 2, 1), await crest(2, 5, 5), 'copy', 0.4), await crest(5, 9, 8), 'copy', 0.22);
    await finish(g, { height: h, color: await g.flat(30, 70, 80), rough: await g.levels(h, 0, 1, 0.1, 0.2), bump: 4, blur: 10 });
  },
  // see-through cards. Beside the road: green grass, coffee shrubs, maguey, maize, bougainvillea
  tuft: (g) => plant(g, { blades: 64, spread: 0.95, foot: 0.3, thick: 0.013, tall: 0.95, leaves: false, colors: [[0, 38, 48, 20], [0.45, 92, 112, 46], [0.8, 142, 152, 80], [1, 186, 180, 118]] }),
  bush: (g) => plant(g, { blades: 22, spread: 0.8, foot: 0.07, thick: 0.01, tall: 0.75, leaves: true, colors: [[0, 20, 28, 12], [0.4, 48, 72, 30], [1, 118, 146, 68]] }),
  agave: (g) => plant(g, { blades: 17, spread: 1.15, foot: 0.12, thick: 0.05, tall: 0.92, leaves: false, colors: [[0, 40, 56, 50], [0.5, 98, 124, 112], [1, 172, 188, 168]] }),
  maize: (g) => plant(g, { blades: 26, spread: 0.85, foot: 0.5, thick: 0.02, tall: 0.98, leaves: false, colors: [[0, 74, 80, 32], [0.45, 112, 132, 52], [0.85, 170, 166, 88], [1, 208, 184, 118]] }),
  bougain: (g) => plant(g, { blades: 18, spread: 0.8, foot: 0.07, thick: 0.01, tall: 0.7, leaves: true, colors: [[0, 26, 34, 16], [0.3, 58, 78, 36], [0.42, 142, 24, 84], [0.75, 206, 44, 124], [1, 240, 120, 176]] }),
  // for the trees: a leafy branch end, and a pine's needle clusters
  leaves: (g) => sprig(g, 168, 28, (f, i, put) => {
    const r = Math.sqrt((i + 0.5) / 168) * 0.42, th = i * 2.39996, ang = th + (rnd(i, 1) - 0.5) * 2.2;
    stroke(f, f.x, f.y, 0.5 + Math.cos(th) * r - Math.cos(ang) * 0.05, 0.5 + Math.sin(th) * r - Math.sin(ang) * 0.05, ang, 0.1 + 0.05 * rnd(i, 2), 0.026, (m, u, v) => put(m, f.add(0.15 + 0.6 * rnd(i, 3), f.mul(0.2, u), f.mul(0.14, f.smooth(0.004, 0.001, v)))), true);
  }, [[0, 26, 38, 16], [0.4, 62, 86, 34], [0.75, 104, 128, 54], [1, 158, 168, 90]]),
  needles: (g) => sprig(g, 312, 39, (f, k, put) => {
    const c = Math.floor(k / 24), i = k % 24, th = c * 2.39996, d = 0.29 * Math.sqrt(c / 12);
    stroke(f, f.x, f.y, 0.5 + d * Math.cos(th), 0.5 + d * Math.sin(th), (i / 24) * 6.283 + rnd(k, 1) * 0.3, 0.15 + 0.07 * rnd(k, 2), 0.0062, (m, u) => put(m, f.add(0.1 + 0.45 * rnd(k, 3), f.mul(0.4, u))));
  }, [[0, 20, 32, 18], [0.4, 46, 70, 36], [0.75, 82, 108, 56], [1, 136, 150, 86]]),
  // the clouds hanging on the volcanoes
  async cloud(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 3, gain: 0.55 });
    const dome = await g.gray((f) => { const dx = f.mul(f.sub(f.x, 0.5), 2.1), dy = f.mul(f.sub(f.y, 0.56), f.op('ifelse', [f.op('lr', [f.y, f.v(0.56)]), f.v(2.3), f.v(4.2)])); return f.sub(1, f.min(1, f.sqrt(f.add(f.mul(dx, dx), f.mul(dy, dy))))); }, 9);
    const a = await g.levels(await g.blend(await g.node('warp', { intensity: 1.1 }, { input: dome, gradient: await g.fbm(p2, 5, { sx: 1, seed: 2 }) }), n, 'multiply', 0.95), 0.06, 0.6, 0, 1, 0.42);
    const lit = await g.gray((f) => f.sub(1, f.y), 8), soft = await g.blend(a, await g.levels(dome, 0.05, 0.62), 'multiply'); // fades out to nothing at the rim
    await card(g, [await g.blend(lit, n, 'copy', 0.5), soft], [[0.2, 150, 162, 178], [0.45, 208, 214, 222], [0.65, 250, 250, 250]]);
  },
};
run('atitlan', MATERIALS, ['tuft', 'bush', 'agave', 'maize', 'bougain', 'leaves', 'needles', 'cloud']);
