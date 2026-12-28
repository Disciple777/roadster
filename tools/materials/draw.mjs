// Drawing helpers for the material recipes: blades, leaves and needles as strokes in pixel programs. Used by atitlan.mjs and alps.mjs.
import { Fn } from './craft.mjs';

export const rnd = (i, k) => { const v = Math.sin((i + 1) * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
// several values from one pixel program: [red, green] as two grey pictures
export const pair = (g, build, size = 9) => {
  const f = new Fn(), [a, b] = build(f); if (f.nodes.length > 4080) throw new Error(`pixel program too long: ${f.nodes.length} of 4096`);
  const pic = g.node('pixel_processor', { color_mode: true, function: { t: 'function', v: f.out(f.op('vector4', [f.op('vector3', [f.op('vector2', [f.v(a), f.v(b)]), f.v(0)]), f.v(1)])) } }, {}, size);
  return [[1, 0], [0, 1]].map(([red, green]) => g.node('grayscale_conversion', { red, green, blue: 0, alpha: 0 }, { input: pic }));
};
export const turn = (g, input, a, b, ox = 0, oy = 0) => g.node('transformation', { matrix: [a, b, -b, a], offset: [ox, oy] }, { input }); // whole numbers keep it tileable
// thin tapered strokes from (x, y) at an angle; put(mask, i, t) with t running 0..1 along the stroke
export const stroke = (f, X, Y, x, y, ang, len, w, put, lens) => {
  const c = Math.cos(ang), s = Math.sin(ang), dx = f.sub(X, x), dy = f.sub(Y, y), u = f.div(f.add(f.mul(dx, c), f.mul(dy, s)), len), v = f.abs(f.sub(f.mul(dy, c), f.mul(dx, s)));
  const wide = lens ? f.mul(w * 4, f.mul(f.max(u, 0), f.sub(1, u))) : f.mul(w, f.sub(1.05, u)); // a leaf, or a blade
  put(f.mul(f.smooth(0, 0.003, f.sub(wide, v)), f.mul(f.smooth(0, 0.02, u), f.smooth(0, 0.02, f.sub(1, u)))), u, v);
};
export const card = async (g, [shade, alpha], colors) => { await g.output(await g.colors(shade, colors), 'baseColor'); await g.output(alpha, 'opacity'); };

// many strokes, a few dozen to a pixel program (4096 steps is the app's limit), laid over each other
export async function sprig(g, count, each, draw, colors, after) { // after: (colour, alpha) => the same two, changed
  let shade, alpha;
  for (let from = 0; from < count; from += each) {
    const [s, a] = pair(g, (f) => { let a = f.v(0), s = f.v(0.42); for (let i = from; i < Math.min(count, from + each); i++) draw(f, i, (m, tone) => { a = f.max(a, m); s = f.mix(s, tone, m); }); return [s, a]; });
    shade = shade ? await g.blend(shade, s, 'copy', 1, a) : s; alpha = alpha ? await g.blend(alpha, a, 'max') : a;
  }
  if (!after) return card(g, [shade, alpha], colors);
  const [c, a] = await after(await g.colors(shade, colors), alpha); await g.output(c, 'baseColor'); await g.output(a, 'opacity');
}
