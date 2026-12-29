// The expressway's materials, built as node graphs in ArtCraft's MaterialCraft: precast sound walls, ivy, corrugated sheet metal.
//   node tools/materials/highway.mjs [--only panel,ivy] [--size 2048]
// Same workings and folders as canyon.mjs (which holds the shared parts). Then: python tools/materials/pack.py highway
// Sheet metal is nearly white: the game paints each hall its own colour. The rest is borrowed: BORROW in js/pbr.js
import { finish, perlin, run } from './canyon.mjs';
import { Fn } from './craft.mjs';

const MATERIALS = {
  // cast sound wall, 5 x 5 m: upright ribs with their edges knocked off, two smooth bands, a joint every metre up and at the sides
  async panel(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 7, { seed: 1, gain: 0.58 }), grit = await g.fbm(p, 4, { sx: 26, seed: 6, gain: 0.7 }), gradient = await g.fbm(p, 5, { sx: 9, seed: 4, gain: 0.65 });
    const w = (i, k) => g.node('warp', { intensity: k }, { input: i, gradient });
    const rib = await w(await g.gray((f) => { const t = f.abs(f.sub(f.fract(f.mul(f.x, 20)), 0.5)); return f.sub(1, f.smooth(0.2, 0.36, t)); }, 11), 0.03);
    const id = await g.gray((f) => f.hash(f.floor(f.mul(f.x, 20)), 3.3, 2), 11);
    const band = await g.gray((f) => { const t = f.fract(f.mul(f.y, 2)); return f.mul(f.smooth(0.05, 0.056, t), f.sub(1, f.smooth(0.944, 0.95, t))); }, 11); // 0 on the smooth bands
    const joint = await g.gray((f) => { const e = (v) => f.min(v, f.sub(1, v)); return f.min(f.smooth(0.0012, 0.004, e(f.fract(f.mul(f.y, 2)))), f.smooth(0.002, 0.005, e(f.x))); }, 11);
    const chips = await g.levels(await g.fbm(p, 5, { sx: 5, seed: 12, gain: 0.65 }), 0.5, 0.68); // where the ribs broke off
    let h = await g.blend(await g.levels(rib, 0, 1, 0.12, 0.7), await g.blend(await g.flat(120, 120, 120), n, 'copy', 0.5), 'copy', 0.5, await g.blend(chips, rib, 'multiply')); h = await g.blend(await g.flat(196, 196, 196), h, 'copy', 1, band);
    h = await g.blend(h, n, 'copy', 0.1); h = await g.blend(h, grit, 'copy', 0.08); h = await g.blend(await g.flat(20, 20, 20), h, 'copy', 1, joint);
    let c = await g.colors(await g.blend(await g.blend(id, n, 'copy', 0.65), grit, 'copy', 0.3), [[0.18, 138, 129, 116], [0.42, 164, 154, 140], [0.62, 182, 173, 158], [0.88, 208, 200, 186]]);
    c = await g.blend(c, await g.flat(192, 187, 176), 'copy', 0.5, await g.levels(band, 0, 1, 1, 0));
    c = await g.blend(c, await g.flat(84, 80, 73), 'copy', 0.6, await g.levels(await g.fbm(p2, 5, { sx: 7, sy: 1, seed: 9 }), 0.54, 0.76)); // rain
    c = await g.blend(await g.flat(106, 98, 87), c, 'copy', 1, await g.levels(rib, 0, 0.5, 0.45, 1)); c = await g.blend(await g.flat(60, 57, 52), c, 'copy', 1, joint);
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.8, 0.96), bump: 6, cavity: 1.3, blur: 9 });
  },
  // ivy on a wall, 1.6 m: three layers of pointed leaves hanging down, each with its midrib
  async ivy(g) {
    const p = await perlin(g), n = await g.fbm(p, 5, { sx: 2, seed: 1 }), gradient = await g.fbm(p, 3, { sx: 6, seed: 4 });
    // one small tile of leaves (red: how high, green: which leaf), repeated at other sizes for the layers. Of the leaves that cover a spot the one with the highest number lies on top
    const f = new Fn(), k = 7, px = f.mul(f.x, k), py = f.mul(f.y, k), ix = f.floor(px), iy = f.floor(py), fx = f.sub(px, ix), fy = f.sub(py, iy); let top = f.v(0), who = f.v(0), high = f.v(0);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = f.wrap(f.add(ix, i), k), b = f.wrap(f.add(iy, j), k), h = f.hash(a, b, 2), h2 = f.hash(b, a, 7.3), t = f.mul(f.sub(h2, 0.5), 2.2), co = f.cos(t), si = f.sin(t);
      const dx = f.sub(fx, f.add(i + 0.5, f.mul(f.sub(h, 0.5), 0.8))), dy = f.sub(fy, f.add(j + 0.5, f.mul(f.sub(h2, 0.5), 0.8))), cy = f.add(f.mul(dx, si), f.mul(dy, co)), ax = f.abs(f.sub(f.mul(dx, co), f.mul(dy, si)));
      const edge = f.sub(0.56, f.max(f.add(f.mul(ax, 1.15), f.mul(cy, 0.62)), f.sub(f.mul(ax, 0.45), f.mul(cy, 1.35)))), on = f.smooth(0, 0.03, edge), rank = f.mul(on, f.add(0.1, h)); // three-cornered, the point hanging down
      const mine = f.op('lr', [high, rank]), lift = f.mul(on, f.add(f.mul(0.5, f.add(0.15, h)), f.min(0.5, f.mul(edge, 1.2)), f.mul(-0.12, f.sub(1, f.smooth(0, 0.05, ax)))));
      top = f.op('ifelse', [mine, lift, top]); who = f.op('ifelse', [mine, f.add(0.05, f.mul(0.95, h2)), who]); high = f.max(high, rank);
    }
    const all = await g.node('pixel_processor', { function: { t: 'function', v: f.out(f.op('vector4', [f.op('vector3', [f.op('vector2', [top, who]), f.v(0)]), f.v(1)])) }, color_mode: true }, {}, 10);
    const pick = (red, green) => g.node('grayscale_conversion', { red, green, blue: 0, alpha: 0 }, { input: all }), lift = await pick(1, 0), leaf = await pick(0, 1);
    const layer = async (n, ox, oy) => { const w = async (i) => g.node('warp', { intensity: 0.012 }, { input: await g.tile(i, n, n, ox, oy), gradient }); return [await w(lift), await w(leaf)]; };
    const [ha, ia] = await layer(2, 0, 0), [hb, ib] = await layer(2, 0.31, 0.17), [hc, ic] = await layer(3, 0.13, 0.44), over = (x, lo) => g.levels(x, lo, lo + 0.03);
    let h = await g.blend(await g.levels(hc, 0, 1, 0, 0.4), await g.levels(hb, 0, 1, 0.12, 0.7), 'copy', 1, await over(hb, 0.03)), c = await g.blend(ic, ib, 'copy', 1, await over(hb, 0.03));
    h = await g.blend(h, await g.levels(ha, 0, 1, 0.35, 1), 'copy', 1, await over(ha, 0.2)); c = await g.blend(c, ia, 'copy', 1, await over(ha, 0.2));
    c = await g.colors(await g.blend(await g.blend(c, n, 'copy', 0.35), h, 'copy', 0.4), [[0.08, 10, 18, 9], [0.3, 28, 48, 22], [0.5, 46, 74, 32], [0.68, 72, 100, 44], [0.9, 118, 136, 70]]);
    await finish(g, { height: h, color: c, rough: await g.levels(n, 0.2, 0.8, 0.5, 0.72), bump: 6, cavity: 1.4, blur: 12 });
  },
  // trapezoid sheet metal, 4 m: twelve waves, two sheets high with rows of screws, dust and rust below them
  async siding(g) {
    const p = await perlin(g), p2 = await perlin(g, 6, 3), n = await g.fbm(p, 6, { seed: 1 }), run1 = await g.fbm(p2, 5, { sx: 14, sy: 1, seed: 9 });
    const wave = await g.gray((f) => f.smooth(0.12, 0.22, f.abs(f.sub(f.fract(f.mul(f.x, 12)), 0.5))), 11), lap = await g.gray((f) => f.smooth(0.0015, 0.005, f.fract(f.mul(f.y, 2))), 11);
    const screw = await g.gray((f) => { const u = f.sub(f.fract(f.mul(f.x, 12)), 0.5), v = f.sub(f.fract(f.add(f.mul(f.y, 4), 0.42)), 0.5); return f.sub(1, f.smooth(0.0045, 0.0065, f.sqrt(f.add(f.pow(f.div(f.abs(u), 12), 2), f.pow(f.div(f.abs(v), 4), 2))))); }, 11);
    const under = await g.gray((f) => { const u = f.abs(f.sub(f.fract(f.mul(f.x, 12)), 0.5)), v = f.fract(f.add(f.mul(f.y, 4), 0.92)); return f.mul(f.sub(1, f.smooth(0.02, 0.1, u)), f.pow(f.sub(1, v), 3)); }, 11);
    let h = await g.blend(await g.levels(wave, 0, 1, 0.25, 0.75), n, 'copy', 0.05); h = await g.blend(await g.flat(60, 60, 60), h, 'copy', 1, lap); h = await g.blend(h, await g.flat(200, 200, 200), 'copy', 1, screw);
    let c = await g.colors(n, [[0.2, 196, 197, 198], [0.5, 214, 215, 215], [0.8, 230, 230, 229]]);
    c = await g.blend(c, await g.flat(132, 122, 108), 'copy', 0.55, await g.levels(run1, 0.52, 0.76)); c = await g.blend(c, await g.flat(136, 84, 50), 'copy', 0.6, await g.blend(under, await g.levels(n, 0.42, 0.62), 'multiply'));
    c = await g.blend(await g.flat(88, 86, 84), c, 'copy', 1, await g.levels(lap, 0, 1, 0.3, 1)); c = await g.blend(c, await g.flat(120, 116, 110), 'copy', 0.9, screw);
    await finish(g, { height: h, color: c, rough: await g.levels(run1, 0.2, 0.8, 0.38, 0.68), bump: 5, cavity: 1.2, blur: 10 });
  },
};
run('highway', MATERIALS);
