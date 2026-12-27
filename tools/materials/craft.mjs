// The kit for making game textures in ArtCraft's MaterialCraft and TextureCraft through ArtCraft's own MCP server.
//   open()            starts ArtCraft's MCP over stdio; .mc(tool, args) and .tc(tool, args) call the two apps' open windows
//   open('materialcraft')  the same tools from the app's own MCP server without a window: faster, and several can run at once
//   class Fn          writes MaterialCraft function graphs (the maths inside a Pixel processor node)
//   fbm, cells, ...   tileable generators made with Fn (MaterialCraft has only atomic nodes, no ready-made noise)
//   class Graph       adds and wires nodes: g.gray(fn), g.blend(...), g.output(...)
// The apps may only read and write in Documents/ArtCraft/Agents/<App>, so results are copied from there.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

const EXE = path.join(process.env.LOCALAPPDATA || '', 'Programs/ArtCraft/Launcher/craft-ai-mcp.exe');
export const AGENT = (app) => path.join(os.homedir(), 'Documents/ArtCraft/Agents', app);

const find = (...f) => f.find((x) => fs.existsSync(x));
export const CLI = {
  materialcraft: find('D:/Program Files/MaterialCraft/materialcraft-cli.exe', 'C:/Program Files/MaterialCraft/materialcraft-cli.exe'),
  texturecraft: find('C:/Program Files/TextureCraft/texturecraft-cli.exe', 'D:/Program Files/TextureCraft/texturecraft-cli.exe'),
};
export async function open(alone) {
  const root = alone && AGENT({ materialcraft: 'MaterialCraft', texturecraft: 'TextureCraft' }[alone]);
  const p = spawn(alone ? CLI[alone] : EXE, alone ? ['mcp', '--headless', '--read-root', root, '--write-root', root] : ['--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] }); let buf = '', id = 0; const wait = new Map();
  p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; } wait.get(m.id)?.(m); wait.delete(m.id); } });
  const rpc = (method, params, ms = 300000) => new Promise((res, rej) => {
    const k = ++id, t = setTimeout(() => rej(new Error('timeout: ' + method)), ms);
    wait.set(k, (m) => { clearTimeout(t); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); });
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: k, method, params }) + '\n');
  });
  await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-code', version: '1' } });
  p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  const call = async (app, tool, args = {}, timeoutSeconds = 240) => {
    const r = await rpc('tools/call', alone ? { name: tool, arguments: args } : { name: 'craft_call_tool', arguments: { app, tool, arguments: args, timeoutSeconds } });
    const text = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    if (r.isError || /^app: /.test(text)) throw new Error(`${tool} ${JSON.stringify(args).slice(0, 300)}\n  → ${text.slice(0, 1200)}`);
    try { return JSON.parse(text); } catch { return text; }
  };
  return { raw: (name, args) => rpc('tools/call', { name, arguments: args }), mc: (t, a, s) => call('materialcraft', t, a, s), tc: (t, a, s) => call('texturecraft', t, a, s),
    mcRun: (id, params = {}) => call('materialcraft', 'command_run', { id, params }), tcRun: (id, params = {}) => call('texturecraft', 'command_run', { id, params }), close: () => p.kill() };
}

// ---- function graphs --------------------------------------------------------------------------------------------
// every value is a node id; numbers are turned into constants; equal nodes are shared
export class Fn {
  constructor() { this.nodes = []; this.memo = new Map(); this.pos = this.op('get_float2', [], { t: 'text', v: '$pos' }); this.x = this.op('swizzle1', [this.pos], { t: 'int', v: 0 }); this.y = this.op('swizzle1', [this.pos], { t: 'int', v: 1 }); }
  op(op, inputs = [], value) {
    const key = op + '|' + inputs + '|' + JSON.stringify(value); if (this.memo.has(key)) return this.memo.get(key);
    const id = this.nodes.length + 1, n = { id, op, inputs, pos: [(id % 24) * 140, Math.floor(id / 24) * 90], type_code: 0 }; if (value) n.value = value;
    this.nodes.push(n); const r = { id, toString: () => '#' + id }; n.inputs = inputs.map((i) => i.id); this.memo.set(key, r); return r;
  }
  v(a) { return typeof a === 'number' ? this.op('const_float1', [], { t: 'float', v: a }) : a; }
  two(op, a, b) { return this.op(op, [this.v(a), this.v(b)]); }
  add(a, b, ...r) { const s = this.two('add', a, b); return r.length ? this.add(s, ...r) : s; }
  sub(a, b) { return this.two('sub', a, b); } mul(a, b) { return this.two('mul', a, b); } div(a, b) { return this.two('div', a, b); }
  min(a, b) { return this.two('min', a, b); } max(a, b) { return this.two('max', a, b); } mod(a, b) { return this.two('mod', a, b); } pow(a, b) { return this.two('pow', a, b); }
  floor(a) { return this.op('floor', [this.v(a)]); } abs(a) { return this.op('abs', [this.v(a)]); } sin(a) { return this.op('sin', [this.v(a)]); } cos(a) { return this.op('cos', [this.v(a)]); } sqrt(a) { return this.op('sqrt', [this.v(a)]); }
  fract(a) { a = this.v(a); return this.sub(a, this.floor(a)); }
  mix(a, b, t) { return this.add(a, this.mul(this.sub(b, a), t)); }
  clamp(a, lo = 0, hi = 1) { return this.min(this.max(a, lo), hi); }
  smooth(lo, hi, a) { const t = this.clamp(this.div(this.sub(a, lo), hi - lo)); return this.mul(this.mul(t, t), this.sub(3, this.mul(2, t))); }
  wrap(a, n) { return this.sub(a, this.mul(this.floor(this.div(a, n)), n)); } // mod that is right for negatives too
  hash(i, j, s = 0) { return this.fract(this.mul(this.sin(this.add(this.mul(i, 127.1), this.mul(j, 311.7), s * 17.137 + 0.71)), 43758.5453)); }
  // tileable gradient noise, -1..1ish: nx by ny cells over the tile
  noise(nx, ny, s = 0, x = this.x, y = this.y) {
    const px = this.mul(x, nx), py = this.mul(y, ny), ix = this.floor(px), iy = this.floor(py), fx = this.sub(px, ix), fy = this.sub(py, iy);
    const x0 = this.wrap(ix, nx), y0 = this.wrap(iy, ny), x1 = this.wrap(this.add(ix, 1), nx), y1 = this.wrap(this.add(iy, 1), ny);
    const g = (a, b, dx, dy) => { const h = this.mul(this.hash(a, b, s), 6.28318); return this.add(this.mul(this.cos(h), dx), this.mul(this.sin(h), dy)); };
    const fx1 = this.sub(fx, 1), fy1 = this.sub(fy, 1), q = (t) => this.mul(this.mul(this.mul(t, t), t), this.add(this.mul(t, this.sub(this.mul(t, 6), 15)), 10));
    const u = q(fx), w = q(fy);
    return this.mul(1.5, this.mix(this.mix(g(x0, y0, fx, fy), g(x1, y0, fx1, fy), u), this.mix(g(x0, y1, fx, fy1), g(x1, y1, fx1, fy1), u), w));
  }
  fbm(nx, ny, oct, s = 0, gain = 0.5, x, y) { let r = 0, a = 1, t = 0; for (let o = 0; o < oct; o++) { r = this.add(r, this.mul(this.noise(nx << o, ny << o, s + o * 7, x, y), a)); t += a; a *= gain; } return this.div(r, t * 0.75); }
  ridged(nx, ny, oct, s = 0, gain = 0.5, x, y) { let r = 0, a = 1, t = 0; for (let o = 0; o < oct; o++) { r = this.add(r, this.mul(this.sub(1, this.abs(this.noise(nx << o, ny << o, s + o * 7, x, y))), a)); t += a; a *= gain; } return this.div(r, t); }
  // tileable Voronoi: f1, f2 (distances in cells) and the nearest cell's random number
  cells(nx, ny, s = 0, jitter = 0.9, x = this.x, y = this.y) {
    const px = this.mul(x, nx), py = this.mul(y, ny), ix = this.floor(px), iy = this.floor(py), fx = this.sub(px, ix), fy = this.sub(py, iy);
    let f1 = this.v(9), f2 = this.v(9), id = this.v(0);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = this.wrap(this.add(ix, i), nx), b = this.wrap(this.add(iy, j), ny), h = this.hash(a, b, s), h2 = this.hash(b, a, s + 5.3);
      const dx = this.sub(this.add(i + 0.5, this.mul(this.sub(h, 0.5), jitter)), fx), dy = this.sub(this.add(j + 0.5, this.mul(this.sub(h2, 0.5), jitter)), fy);
      const d = this.sqrt(this.add(this.mul(dx, dx), this.mul(dy, dy))), near = this.op('lr', [d, f1]);
      f2 = this.min(f2, this.max(f1, d)); id = this.op('ifelse', [near, h, id]); f1 = this.min(f1, d);
    }
    return { f1, f2, id };
  }
  out(a) { return { nodes: this.nodes, output: this.v(a).id }; }
}

// ---- material graphs -------------------------------------------------------------------------------------------
export const USAGE = { baseColor: 0, normal: 1, roughness: 2, height: 4, ambientOcclusion: 5, opacity: 7 };
export const BLEND = { copy: 0, add: 1, subtract: 2, multiply: 3, addSub: 4, max: 5, min: 6, overlay: 9, screen: 10, softLight: 11 };
// colours are written the way a screen shows them (sRGB, 0-255); the app works in linear light
export const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export class Graph {
  static async create(craft, name, size = 2048) { const g = new Graph(); g.c = craft; g.name = name; g.n = 0; g.steps = []; g.draft = size <= 1024; await craft.mc('graph_new', { template: 'empty', size, name }); return g; }
  // size: log2 of a fixed size for this node; without it the node is as big as the graph.
  // Nothing is sent yet: steps wait in g.steps for flush(), because the app cooks the graph again after every single edit
  node(def, params = {}, inputs = {}, size) {
    const id = ++this.n, at = [((id - 1) % 8) * 220, Math.floor((id - 1) / 8) * 200];
    if (size && this.draft) size -= 1;
    this.steps.push({ id: 'graph.node.add', params: { def, params, at } },
      { id: 'graph.node.base', params: { id, param: 'outputsize', value: size ? [size, size] : [0, 0], inheritance: size ? 'absolute' : 'relativeToParent' } });
    for (const [port, from] of Object.entries(inputs)) if (from != null) this.steps.push({ id: 'graph.connect', params: { from, to: id, toPort: port } });
    return id;
  }
  async flush() {
    for (const all = this.steps; all.length;) { // 256 steps is the app's limit for one batch
      const steps = all.splice(0, 256), r = await this.c.mc('command_batch', { steps });
      if (r.failed) throw new Error(JSON.stringify(r.failed) + ' ← ' + JSON.stringify(steps[r.failed.index]).slice(0, 400));
    }
  }
  // a Pixel processor. These run on the CPU (about 1 s per 20 million pixel-steps), so keep them small and few:
  // make one tile here, then repeat and layer it with the native nodes (tile, fbm), which take milliseconds
  gray(build, size = 10) { const f = new Fn(); return this.node('pixel_processor', { function: { t: 'function', v: f.out(build(f)) }, color_mode: false }, {}, size); }
  // Voronoi cells once, as three pictures: f1 (distance to the middle), edge (to the border), id (random per cell)
  async cells(nx, ny, s = 0, jitter = 0.9, size = 10) {
    const f = new Fn(), c = f.cells(nx, ny, s, jitter), v = f.op('vector3', [f.op('vector2', [c.f1, f.sub(c.f2, c.f1)]), c.id]), out = f.op('vector4', [v, f.v(1)]);
    const all = await this.node('pixel_processor', { function: { t: 'function', v: f.out(out) }, color_mode: true }, {}, size), pick = (red, green, blue) => this.node('grayscale_conversion', { red, green, blue, alpha: 0 }, { input: all });
    return { f1: await pick(1, 0, 0), edge: await pick(0, 1, 0), id: await pick(0, 0, 1) };
  }
  tile(input, sx, sy = sx, ox = 0, oy = 0) { return this.node('transformation', { matrix: [sx, 0, 0, sy], offset: [ox, oy] }, { input }); }
  // layers of one noise tile, each twice as fine as the last (sx, sy: how often the first one repeats)
  async fbm(input, oct, { sx = 1, sy = sx, gain = 0.5, seed = 0 } = {}) {
    let acc = await this.tile(input, sx, sy, (seed * 0.37) % 1, (seed * 0.61) % 1), sum = 1, a = 1;
    for (let o = 1; o < oct; o++) { a *= gain; sum += a; const t = await this.tile(input, sx << o, sy << o, (o * 0.271 + seed * 0.13) % 1, (o * 0.413 + seed * 0.29) % 1); acc = await this.blend(acc, t, 'copy', a / sum); }
    return acc;
  }
  curve(input, pts) { return this.node('curve', { curve: { t: 'curve', v: { points: pts.map(([x, y]) => ({ x, y, left_broken: true, right_broken: true, locked: false })) } } }, { input }); }
  ridge(input) { return this.curve(input, [[0, 0], [0.5, 1], [1, 0]]); }
  blend(background, foreground, mode, opacity = 1, mask) { return this.node('blend', { mode: BLEND[mode], opacity }, { foreground, background, mask }); }
  levels(input, inLow, inHigh, outLow = 0, outHigh = 1, mid = 0.5) { const q = (v) => [v, v, v, 1]; return this.node('levels', { in_low: [inLow, inLow, inLow, 0], in_high: q(inHigh), in_mid: [mid, mid, mid, 0.5], out_low: [outLow, outLow, outLow, 0], out_high: q(outHigh) }, { input }); }
  colors(input, stops) { return this.node('gradient_map', { gradient: { t: 'gradient', v: { keys: stops.map(([pos, r, g, b]) => ({ pos, midpoint: 0.5, color: [lin(r), lin(g), lin(b), 1] })) } } }, { input }); }
  flat(r, g, b) { return this.node('uniform', { color: [lin(r), lin(g), lin(b), 1] }); }
  output(input, usage) { return this.node('output', { identifier: usage, usage: USAGE[usage] }, { input }); }
}
