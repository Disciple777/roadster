/* The skyway's realistic look, on top of js/pbr.js, the lamplight of js/street.js and the kit of js/freeway.js (see docs/graphics/skyway.md):
   - concrete decks with steel girders on shaped piers, parapets with a rail, glass wind screens, the city's streets below
   - a harbour: the long viaduct crosses its basin as a cable-stayed bridge, with quays, a container port, a marina and a mole with a light
   Nothing here can be hit: it all stands outside the walls of the road, under it, or far above it. */
(function () {
  const G = window.G, T = window.THREE;
  const BAY = { x0: -430, x1: 140, z0: 300, zl: 640, zr: 680 }, SEA = -2.2, PARK = { x: 440, z: -400, r: 104 }, PORT = { x0: 150, x1: 480, z0: 520 }; // metres: the basin, the shores left and right of it; the park inside the loop; the port
  const SPAN = [4060, 4320], DECKED = [3950, 4430], GROUND = -0.12; // the bridge's two pylons, and from where to where its cables reach (metres along the lap)
  const wet = (x, z, pad = 0) => z > (x < BAY.x0 - pad ? BAY.zl : x > BAY.x1 + pad ? BAY.zr : BAY.z0) - pad;
  // where the city keeps its houses out
  G.skyFree = (x, z, r) => wet(x, z, r + 16) || Math.hypot(x - PARK.x, z - PARK.z) < PARK.r + r * 0.7 || (x > PORT.x0 - r && x < PORT.x1 + r && z > PORT.z0 - r);
  // the sun goes down over the sea, ahead of whoever drives the bridge
  G.skySun = (t) => (t.stars || t.sunDir[1] > 0.3 || t.sunDir[1] < 0.14 ? t : Object.assign({}, t, { sunDir: [-0.84, 0.15, 0.5] }));
  const U = { on: { value: 0 }, time: { value: 0 } };
  const glowing = (m, tag) => { const f = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { f(sh, r); sh.uniforms.uSkyOn = U.on; sh.fragmentShader = 'uniform float uSkyOn; vec3 pGlow = vec3(0.0);\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += pGlow * uSkyOn;'); }; m.customProgramCacheKey = () => tag + key; return m; };

  // ---- a wall material from its picture. along the lap: uv = (metres up, metres along); otherwise by world position, from the sides
  const walls = (S, name, { size = 4, tint = 0xffffff, along = false, tide = false, flood = 0, metal = 0, shine = 1, deep = 0.85 } = {}) => G.cityLit(G.pbrInject(new T.MeshStandardMaterial({ color: tint, roughness: shine, metalness: metal, side: T.DoubleSide }), S, {
    world: !along, values: { pSize: size, pDeep: deep }, uniforms: { tF: S.c(name), tFN: S.n(name), tW: S.wear() },
    surface: `
      ${along ? 'vec2 q = uv.yx; vec3 k = texture2D(tF, q / pSize).rgb;'
      : `vec3 b3 = pow(abs(wn), vec3(8.0)); b3 /= b3.x + b3.y + b3.z; vec2 q = vec2(wp.x + wp.z, wp.y); vec3 k = texture2D(tF, wp.zy / pSize).rgb * b3.x + texture2D(tF, wp.xz / pSize).rgb * b3.y + texture2D(tF, wp.xy / pSize).rgb * b3.z;`}
      vec3 w = texture2D(tW, q / 19.0).rgb, w2 = texture2D(tW, q / 6.3 + 0.3).rgb;
      col *= mix(pMean(tF), k, pDeep) * (0.72 + 0.5 * w.g); col *= 1.0 - 0.3 * smoothstep(0.5, 0.8, w.b) * w2.g; float wetK = 0.0;
      ${tide ? `float t = wp.y + (w2.g - 0.5) * 0.5; col = mix(col, vec3(0.045, 0.055, 0.03) * (0.7 + 0.8 * w2.b), smoothstep(-0.75, -1.35, t)); wetK = smoothstep(-1.2, -1.7, t); col *= 1.0 - 0.4 * wetK;` : ''}
      ${flood ? `float fy = wp.y - ${flood.toFixed(1)}; pGlow = col * vec3(1.0, 0.8, 0.58) * (1.5 * exp(-max(fy, 0.0) / 17.0) * step(0.0, fy) + 0.9 * exp(-max(fy - 25.0, 0.0) / 14.0) * step(25.0, fy)) * (1.0 - 0.6 * abs(wn.y));` : ''} // floodlit from the deck and from the crossbeam
      #ifdef P_DETAIL
        ${along ? 'vec3 n = pUnpack(texture2D(tFN, q / pSize)); pN = vec3(n.yx, 0.0); pRough = n.z;'
        : `vec3 a1 = pUnpack(texture2D(tFN, wp.zy / pSize)), a2 = pUnpack(texture2D(tFN, wp.xz / pSize)), a3 = pUnpack(texture2D(tFN, wp.xy / pSize)); pN = vec3(0.0, a1.y, a1.x) * b3.x + vec3(a2.x, 0.0, a2.y) * b3.y + vec3(a3.x, a3.y, 0.0) * b3.z; pRough = a1.z * b3.x + a2.z * b3.y + a3.z * b3.z;`}
        pRough = mix(pRough, 0.3, wetK);
      #endif`,
  }));
  // flat ground of one picture, by world position
  const flat = (S, name, size, tint = [1, 1, 1], more = '') => G.cityLit(G.pbrInject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }), S, { world: true, values: { pSize: size, pR: tint[0], pG: tint[1], pB: tint[2] }, uniforms: { tF: S.c(name), tFN: S.n(name), tW: S.wear() }, surface: `
      vec3 w = texture2D(tW, wp.xz / 29.0).rgb; col = texture2D(tF, wp.xz / pSize).rgb * vec3(pR, pG, pB) * (0.62 + 0.65 * w.g) * (1.0 - 0.3 * smoothstep(0.45, 0.7, w.r)); float away = length(wp - cameraPosition); ${more}
      #ifdef P_DETAIL
        vec3 n = pUnpack(texture2D(tFN, wp.xz / pSize)); pN = vec3(n.x, 0.0, n.y); pRough = n.z;
      #endif` }));

  // ---- the water of the harbour: waves, the sky and the sun in it, and the town, the deck and their lights mirrored by looking up where a ray would end
  const harbour = (S) => {
    const m = G.pbrInject(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), S, { world: true, uniforms: { tV: S.n('water'), tW: S.wear() }, surface: `
      vec2 q = wp.xz; float away = length(wp - cameraPosition); vec3 w = texture2D(tW, q / 97.0 + pTime * 0.002).rgb;
      col = mix(vec3(0.008, 0.03, 0.036), vec3(0.018, 0.05, 0.048), w.g);
      vec3 a = texture2D(tV, q / 17.0 + vec2(pTime * 0.021, pTime * 0.033)).rgb, b = texture2D(tV, q.yx / 6.1 + vec2(-pTime * 0.05, pTime * 0.037)).rgb, c = texture2D(tV, q / 71.0 - vec2(pTime * 0.008, pTime * 0.005)).rgb;
      vec2 t = (a.xy - 0.5) * 0.5 + (b.yx - 0.5) * 0.4 * smoothstep(160.0, 20.0, away) + (c.xy - 0.5) * 0.45; t *= 0.32 * (0.55 + 0.7 * w.b); pTilt = t; pN = vec3(t.x, 0.0, t.y); pRough = 1.0;` }); // the sun's glitter is worked out below
    const f = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh) => { f(sh); const k = G.skyU; Object.assign(sh.uniforms, { uZen: k.uZen, uHor: k.uHor, uGlow: k.uGlow, uSun: k.uSun, uNight: k.uNight, pTime: U.time, uSkyOn: U.on });
      sh.fragmentShader = 'uniform vec3 uZen, uHor, uGlow, uSun; uniform float pTime, uNight, uSkyOn; vec2 pTilt = vec2(0.0);\n' + sh.fragmentShader.replace('#include <lights_fragment_maps>', '').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 V = normalize(cameraPosition - vPwp), N = normalize(vec3(pTilt.x, 1.0, pTilt.y)), r = reflect(-V, N); r.y = abs(r.y) + 0.003; float f = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0), sd = max(dot(r, normalize(uSun)), 0.0), low = smoothstep(0.5, 0.1, uSun.y);
          vec3 s = mix(uHor, uZen, smoothstep(0.0, 0.5, r.y)); s = mix(s, uGlow, exp(-r.y * 9.0) * 0.55 * (1.0 - uNight)); s += uGlow * (pow(sd, 10.0) * 0.3 + pow(sd, 36.0) * 0.55 + pow(sd, 160.0) * 0.9) * low * (1.0 - uNight);
          if (r.z < -0.02) { // the houses behind the quay
            float inB = step(${BAY.x0.toFixed(1)}, vPwp.x) * step(vPwp.x, ${BAY.x1.toFixed(1)}), z1 = mix(vPwp.x < 0.0 ? ${(BAY.zl - 30).toFixed(1)} : ${(BAY.zr - 30).toFixed(1)}, ${(BAY.z0 - 34).toFixed(1)}, inB), d = (z1 - vPwp.z) / r.z, hx = vPwp.x + r.x * d, y = r.y * d, id = floor(hx / 23.0), h = 9.0 + 34.0 * pow(pHash(vec2(id, 3.0)), 2.0) + 60.0 * step(0.86, pHash(vec2(id, 8.0)));
            vec2 c2 = vec2(floor(hx / 3.4), floor(y / 3.6)), fw = fract(vec2(hx / 3.4, y / 3.6)); float lit = step(1.0 - 0.3 * uSkyOn, pHash(c2 + id)) * step(0.2, fw.x) * step(0.25, fw.y);
            vec3 town = mix(uHor * mix(0.24, 0.05, uNight), uGlow * 0.12, pHash(vec2(id, 1.0))) + vec3(1.0, 0.72, 0.4) * lit * 0.8 * uSkyOn + vec3(1.0, 0.6, 0.3) * 0.35 * uSkyOn * exp(-y * 0.35); s = mix(s, town, smoothstep(h + 1.5, h - 1.5, y) * smoothstep(900.0, 300.0, d)); }
          float dz = (505.0 - vPwp.z) / (abs(r.z) < 0.001 ? 0.001 : r.z), dx = vPwp.x + r.x * dz, dy = r.y * dz + ${SEA.toFixed(1)}, top = 9.6 - pow((dx + 113.0) / 330.0, 2.0) * 4.6; // the deck of the bridge
          if (dz > 0.0 && dx > ${BAY.x0.toFixed(1)} && dx < ${BAY.x1.toFixed(1)}) s = mix(s, uHor * mix(0.14, 0.03, uNight) + vec3(0.05, 0.32, 0.6) * smoothstep(0.35, 0.1, abs(dy - top + 0.4)) * uSkyOn, smoothstep(top - 2.8, top - 2.2, dy) * smoothstep(top + 1.5, top + 0.9, dy) * smoothstep(420.0, 160.0, dz));
          totalEmissiveRadiance += s * min(f, 0.86); }`); };
    m.customProgramCacheKey = () => 'harbour' + key; return m;
  };

  // ---- boats and cars, painted by vertex colour, length along z, waterline / wheels at y 0 ----------------------------------------
  const paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([k.r, k.g, k.b], i); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
  const bx = (w, h, d, x, y, z, c) => paint(new T.BoxGeometry(w, h, d).translate(x, y, z), c), cyl = (r0, r1, h, x, y, z, c, n = 6) => paint(new T.CylinderGeometry(r0, r1, h, n).translate(x, y, z), c);
  // a hull: outline [z, half width] from stern to bow, from the keel y0 (narrower by k) up to y1
  const hull = (line, y0, y1, k, c, deck) => { const v = [], L = line.length, tri = (...p) => p.forEach((q) => v.push(...q)); for (const s of [1, -1]) for (let i = 0; i < L - 1; i++) { const [za, wa] = line[i], [zb, wb] = line[i + 1], A = [s * wa * k, y0, za * 0.97], B = [s * wb * k, y0, zb * 0.97], C = [s * wa, y1, za], D = [s * wb, y1, zb]; if (s > 0) tri(A, C, B, B, C, D); else tri(A, B, C, B, D, C); }
    const w0 = line[0]; tri([-w0[1] * k, y0, w0[0] * 0.97], [w0[1] * k, y0, w0[0] * 0.97], [w0[1], y1, w0[0]], [-w0[1] * k, y0, w0[0] * 0.97], [w0[1], y1, w0[0]], [-w0[1], y1, w0[0]]);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.computeVertexNormals();
    const d = []; for (let i = 0; i < L - 1; i++) { const [za, wa] = line[i], [zb, wb] = line[i + 1]; for (const p of [[-wa, za], [wa, za], [-wb, zb], [wa, za], [wb, zb], [-wb, zb]]) d.push(p[0] * 0.97, y1 - 0.12, p[1]); } const e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(d, 3)); e.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(d.length / 3 * 2), 2)); e.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(d.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    return [paint(g, c), paint(e, deck)]; };
  const yacht = (c) => ADDONS.mergeGeometries([...hull([[4.6, 1.1], [2, 1.55], [-1.5, 1.45], [-4, 0.7], [-5.4, 0.04]], -0.4, 0.95, 0.62, c, 0xb58a5c), bx(1.7, 0.5, 3.4, 0, 1.1, -0.4, 0xf2efe8), bx(1.74, 0.2, 2.6, 0, 1.15, -0.4, 0x1b2228), cyl(0.05, 0.08, 12.5, 0, 7, -1.2, 0xd9dcde), bx(0.09, 0.09, 4.6, 0, 2.3, 1.2, 0xd9dcde), bx(0.3, 0.32, 4.2, 0, 2.5, 1.2, 0x2f4a72), bx(1.6, 0.05, 0.05, 0, 8.4, -1.2, 0xd9dcde)]);
  const parked = () => ADDONS.mergeGeometries([bx(1.78, 0.62, 4.3, 0, 0.62, 0, 0xffffff), bx(1.5, 0.5, 2.2, 0, 1.15, 0.2, 0x10151a), bx(1.42, 0.06, 1.7, 0, 1.42, 0.2, 0xffffff), bx(1.82, 0.5, 0.62, 0, 0.32, 1.35, 0x0c0c0d), bx(1.82, 0.5, 0.62, 0, 0.32, -1.35, 0x0c0c0d), bx(1.5, 0.12, 0.04, 0, 0.74, 2.16, 0x7a0f0c), bx(1.5, 0.12, 0.04, 0, 0.7, -2.16, 0xe8e6da)]);

  // ---- building it all --------------------------------------------------------------------------------------------------------------
  G.buildSkyway = function (game, S) {
    const { track, Q, scene } = game, R = G.rng(733), WO = G.WALK_OUT, L = track.length, { put, strip, many, at, zone: zone11, box, merge, place, block, cell } = G.wayKit(game), p = {}, up = new T.Vector3(0, 1, 0), hi = Q.level >= 4, zone = (s) => zone11(s) >> 1; // six bundles a lap
    const H = (s) => track.heightAt(G.wrap(s, L)), crossed = (s) => track.cross[Math.floor(G.wrap(s, L) / track.ds) % track.N], pos = (s) => { track.sample(G.wrap(s, L), p); return p; }, over = (s) => { pos(s); return wet(p.x, p.z); };
    // stretches of the lap where test holds, cut into pieces that can be skipped when out of sight
    const runs = (test, max = 420) => { const out = []; let a = null; for (let s = 0; s <= L; s += 4) { const ok = s < L && test(s); if (ok && a == null) a = s; if (a != null && (!ok || s - a >= max)) { if (s - a > 3) out.push([a, Math.min(s, L)]); a = ok ? s : null; } } return out; };
    const conc = walls(S, 'formwork'), concL = walls(S, 'formwork', { along: true }), pale = walls(S, 'formwork', { tint: 0xf4efe6 }), steel = walls(S, 'girder', { along: true, tint: 0x9fb8bc, metal: 0.1 }), steelW = walls(S, 'girder', { tint: 0x9fb8bc, metal: 0.1 }), quay = walls(S, 'quay', { tide: true }), pier = walls(S, 'formwork', { tide: true });
    const rail = G.cityLit(new T.MeshStandardMaterial({ color: 0xa8aeb2, roughness: 0.38, metalness: 0.6 })), dark = G.cityLit(new T.MeshStandardMaterial({ color: 0x3c4146, roughness: 0.6, metalness: 0.4 })), painted = G.cityLit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: T.DoubleSide }));
    const pave = flat(S, 'paving', 3.6, [0.8, 0.78, 0.74]), lot = flat(S, 'asphalt', 2.8, [1.2, 1.15, 1.08]), grass = G.pbrVerge(S);

    // ---- the decks -------------------------------------------------------------------------------------------------------------------
    const lit = new T.MeshBasicMaterial({ color: new T.Color(0.25, 1.6, 3.2), side: T.DoubleSide, toneMapped: false }), o2 = { step: 2 }, high = runs((s) => H(s) > 0.9), all = runs(() => true);
    for (const [a, b] of all) put(merge([1, -1].map((sg) => strip(a, b, sg, [[-0.46, 0.14], [-0.42, 0.34], [-0.3, 0.52], [-0.26, 1.08], [0.02, 1.08], [0.02, -0.3], [0.2, -0.34], [0.2, -0.62], [0.0, -0.7], [-1.7, -1.12]], true, o2))), concL, true);
    for (const [a, b] of high) {
      put(strip(a, b, 1, [[-1.7, -1.12], [-2 * WO + 1.7, -1.12]], true, o2), concL, true);
      put(merge([-5.2, 5.2].map((c) => strip(a, b, 1, [[c + 1.25 - WO, -1.1], [c + 0.95 - WO, -2.15], [c - 0.95 - WO, -2.15], [c - 1.25 - WO, -1.1]], true, o2))), steel, true);
      put(merge([1, -1].map((sg) => strip(a, b, sg, [[0.215, -0.42], [0.216, -0.54]], false, o2))), lit).layers.set(2);
    }
    for (const [a, b] of runs(() => true, 1000)) put(merge([1, -1].map((sg) => strip(a, b, sg, [[-0.16, 1.42], [-0.08, 1.42], [-0.08, 1.36], [-0.16, 1.36], [-0.16, 1.42]], true))), rail).layers.set(2);
    const posts = [], y0 = []; for (const sg of [1, -1]) for (let s = 0; s < L; s += 4) { const [x, z, yaw] = at(s, sg, -0.12); posts.push([x, H(s) + 1.22, z, yaw, 1, 1, 1, null, zone(s)]); } if (hi) many(new T.BoxGeometry(0.06, 0.34, 0.1), rail, posts, false, true);

    // ---- wind screens of glass along the open bends
    const pane = new T.MeshStandardMaterial({ color: 0x6fb4ba, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false }), ribs = [];
    for (const [a, b, sg] of [[1330, 1560, 1], [1700, 1960, -1], [3700, 3900, 1], [4470, 4620, -1]]) { put(strip(a, b, sg, [[-0.12, 1.44], [-0.12, 2.75]], true), pane).layers.set(2); put(strip(a, b, sg, [[-0.18, 2.75], [-0.06, 2.75], [-0.06, 2.83], [-0.18, 2.83], [-0.18, 2.75]], true), rail).layers.set(2); for (let s = a; s <= b; s += 4) { const [x, z, yaw] = at(s, sg, 0); ribs.push([x, H(s), z, yaw + (sg > 0 ? 0 : Math.PI), 1, 1, 1, null, zone(s)]); } }
    many(new T.BoxGeometry(0.07, 1.4, 0.09).translate(-0.02, 2.1, 0), rail, ribs, false, true);

    // ---- piers: a wide head on a shaft, every 28 m; in the basin they stand on footings in the water
    const spots = []; for (let i = 0; i < track.N; i += 14) { const s = i * track.ds; if (track.py[i] > 2.6 && !track.cross[i] && !(s > SPAN[0] - 40 && s < SPAN[1] + 40)) spots.push(s); }
    const shafts = [[], []], heads = [], feet = [];
    for (const s of spots) { pos(s); const yaw = Math.atan2(-p.tx, -p.tz), h = H(s) - 2.15, w = wet(p.x, p.z), y = w ? -7 : -0.3, z = zone(s), hh = Math.min(2.4, h - 0.3); heads.push([p.x, h, p.z, yaw, 1, hh, 1, null, z]); shafts[w ? 1 : 0].push([p.x, y, p.z, yaw, 1, h - hh - y + 0.05, 1, null, z]); if (w) feet.push([p.x, SEA + 0.35, p.z, yaw, 1, 1, 1, null, z]); }
    const shape = (l) => { const c = new T.Shape(); l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); return c; }, ex = (sh, d, o = {}) => new T.ExtrudeGeometry(sh, Object.assign({ depth: d, bevelEnabled: false }, o)).translate(0, 0, -d / 2);
    const plan = shape([[-2, -0.75], [-1.65, -1.1], [1.65, -1.1], [2, -0.75], [2, 0.75], [1.65, 1.1], [-1.65, 1.1], [-2, 0.75]]), shaft = new T.ExtrudeGeometry(plan, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2), head = ex(shape([[-2, -1], [2, -1], [7.6, -0.28], [7.6, 0], [-7.6, 0], [-7.6, -0.28]]), 2.2);
    many(shaft, conc, shafts[0], true); many(shaft, pier, shafts[1], true); many(head, conc, heads, true); many(new T.CylinderGeometry(3.6, 3.8, 1.6, 20).scale(1.7, 1, 1), pier, feet, true);

    // ---- footbridges, exactly where they were (these can be hit, js/track.js)
    const amber = new T.MeshBasicMaterial({ color: new T.Color(4, 1.6, 0.15), toneMapped: false }), glass = new T.MeshStandardMaterial({ color: 0x89b8d8, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.28 }), bits = { st: [], co: [], ra: [], am: [], gl: [] };
    for (const b of track.bridges) { const o = { x: b.x, z: b.z, yaw: Math.atan2(-b.tx, -b.tz) }, W = 2 * b.hw, D = 2 * b.hl, h = b.y1 - b.y0, base = wet(b.x, b.z) ? H(b.s) - 1.6 : -0.3, raw = (g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('color'); return place(g, o); }, add = (k, w, y1, d, x, y, z) => bits[k].push(raw(new T.BoxGeometry(w, y1, d).translate(x, y, z)));
      add('st', W, h, D - 0.3, 0, b.y0 + h / 2, 0); for (const sz of [-1, 1]) { add('st', W, 0.22, 0.3, 0, b.y0 + 0.11, sz * (b.hl - 0.15)); add('st', W, 0.22, 0.3, 0, b.y1 - 0.11, sz * (b.hl - 0.15)); for (let x = -b.hw + 1; x < b.hw; x += 2) add('st', 0.14, h, 0.26, x, b.y0 + h / 2, sz * (b.hl - 0.13)); add('gl', W, 1.05, 0.05, 0, b.y1 + 0.55, sz * (b.hl - 0.12)); add('ra', W, 0.08, 0.12, 0, b.y1 + 1.12, sz * (b.hl - 0.12)); for (let x = -b.hw; x <= b.hw; x += 2) add('ra', 0.06, 1.1, 0.06, x, b.y1 + 0.55, sz * (b.hl - 0.12)); add('am', W - 0.4, 0.12, 0.05, 0, b.y0 + 0.11, sz * (b.hl + 0.02)); }
      for (const sx of [-1, 1]) { add('co', 1.3, b.y0 - base, 1.7, sx * (b.hw - 1.2), (b.y0 + base) / 2, 0); if (base > 0) add('st', 3.4, 0.7, 1.9, sx * (b.hw - 2.4), base + 0.3, 0); } }
    for (const [k, m, cast] of [['st', steelW, true], ['co', conc, true], ['ra', rail], ['am', amber], ['gl', glass]]) { const m2 = put(merge(bits[k]), m, cast); if (!cast) m2.layers.set(2); }

    // ---- the bridge: two pylons, and cables fanning out from them to both edges of the deck
    const TOP = 58, legX = WO + 2.3, bar = (a, b, r, n = 6) => { const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A); return new T.CylinderGeometry(r, r, d.length(), n, 1, true).translate(0, d.length() / 2, 0).applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.normalize())).translate(A.x, A.y, A.z); }, cables = [], lampsUp = [], white = G.cityLit(new T.MeshStandardMaterial({ color: 0xa4a8a8, roughness: 0.5, metalness: 0.1 }));
    const legs = [], strips = []; for (const s0 of SPAN) { pos(s0); const o = { x: p.x, z: p.z, yaw: Math.atan2(-p.tx, -p.tz) }, y = H(s0), leg = (sx, ya, yb, xa, xb, w, d) => { const g = new T.BoxGeometry(w, 1, d, 1, 1, 1).translate(0, 0.5, 0), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const k = a.getY(i); a.setXYZ(i, a.getX(i) * (1 - 0.3 * k) + sx * (xa + (xb - xa) * k), ya + (yb - ya) * k, a.getZ(i) * (1 - 0.25 * k)); } g.computeVertexNormals(); return g; };
      for (const sx of [-1, 1]) { legs.push(place(leg(sx, -8, y + 24, legX + 1.6, legX - 0.2, 2.6, 4.4), o), place(leg(sx, y + 24, y + TOP, legX - 0.2, 3.1, 1.95, 3.4), o)); strips.push(place(bar([sx * (legX + 0.35), y + 2, 2.28], [sx * (legX - 0.2), y + 24, 1.72], 0.07), o), place(bar([sx * (legX - 0.2), y + 24, 1.78], [sx * 3.1, y + TOP - 1, 1.34], 0.07), o)); }
      for (const [w, h, d, yy] of [[2 * legX + 4, 2.2, 3.6, y - 3.4], [2 * legX + 1, 2.0, 2.8, y + 24], [11.4, 1.5, 2.6, y + 44], [8, 2.4, 2.9, y + TOP - 0.6]]) legs.push(place(new T.BoxGeometry(w, h, d).translate(0, yy, 0), o));
      feet.length = 0; legs.push(place(new T.CylinderGeometry(6.2, 6.6, 3, 24).scale(2.5, 1, 1).translate(0, SEA - 0.4, 0), o)); lampsUp.push([o.x, y + TOP + 0.9, o.z]);
      const q = {}; for (const dir of [-1, 1]) for (let k = 1; k <= 10; k++) for (const sg of [1, -1]) { const s = s0 + dir * (k * 12.2 + 3), hh = y + TOP - 3 - (10 - k) * 2.5, t = (hh - y - 24) / (TOP - 24), lx = legX - 0.2 + (3.1 - legX + 0.2) * t; track.sample(s, q); const lat = sg * (WO + 0.95); cables.push(bar([p.x + p.rx * sg * lx, hh, p.z + p.rz * sg * lx], [q.x + q.rx * lat, H(s) + 0.2, q.z + q.rz * lat], 0.085, 5)); } }
    put(merge(legs), glowing(walls(S, 'formwork', { size: 8, tint: 0xeef4ff, tide: true, deep: 0.45, flood: 9.6 }), 'flood'), true); put(merge(cables), white, hi); put(merge(strips), new T.MeshBasicMaterial({ color: new T.Color(0.35, 1.5, 2.8), toneMapped: false }));
    for (const sg of [1, -1]) put(strip(DECKED[0], DECKED[1], sg, [[0.2, 0.25], [1.35, 0.25], [1.35, -1.0], [0.2, -1.3]], true, o2), steel, true), put(strip(DECKED[0], DECKED[1], sg, [[1.37, -0.3], [1.371, -0.42]], false, o2), lit).layers.set(2); // the beam the cables hold
    const red = new T.MeshBasicMaterial({ color: new T.Color(6, 0.3, 0.2), toneMapped: false }); for (const l of lampsUp) { const m = new T.Mesh(new T.SphereGeometry(0.45, 10, 8), red); m.position.set(...l); scene.add(m); }

    // ---- the ground: the city's blocks in three plates around the water, and what lies along the lap ------------------------------------
    const town = G.freewayGround(S, track.minX - Q.cityRange, track.minZ - Q.cityRange), plate = (x0, x1, z0, z1, mat, y) => { const g = new T.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2); return put(g, mat); }, FAR = 2600;
    plate(-FAR, FAR, -FAR, BAY.z0, town, GROUND); plate(-FAR, BAY.x0, BAY.z0, BAY.zl, town, GROUND); plate(BAY.x1, FAR, BAY.z0, BAY.zr, town, GROUND);
    plate(-FAR, FAR, BAY.z0 - 5, FAR, harbour(S), SEA);
    const dry = (s) => !over(s), low = (s) => H(s) < 0.3, free = (s) => dry(s) && !G.nearCrossingS(track, s, 11), F = { flat: true }, trees = [[], []], bushes = [], cars = [], CAR = [0xd8d8d6, 0x24272b, 0x8a9096, 0x7a1d1a, 0x2a4668, 0xb9b2a2, 0x40584a, 0xe8e6e0];
    const lay = new Map(), bed = (g, mat, s) => { const k = Math.floor(s / 1100); if (!lay.has(mat)) lay.set(mat, []); (lay.get(mat)[k] = lay.get(mat)[k] || []).push(g); }; // pieces of ground, bundled per kilometre
    const okay = (x, z, r) => track.distToRoad(x, z, 40) > r && !G.inCrossing(track, x, z, 2) && !wet(x, z, 1.5);
    // street level: a wide pavement with trees between the wall and the shops
    for (const sg of [1, -1]) {
      for (const [a, b] of runs((s) => low(s) && free(s) && ![...Array(3)].some((_, k) => crossed(s + (k - 1) * 8)))) { bed(strip(a, b, sg, [[0.0, 0.05], [7.6, 0.03]], false, F), pave, a); for (let s = a + 6; s < b - 5; s += 13) { const [x, z] = at(s, sg, 3.4); if (okay(x, z, WO + 2.4)) { const k = 0.62 + R() * 0.2; trees[(R() * 2) | 0].push([x, 0, z, R() * 6, k, k * 1.12, k, null, zone(s)]); } } }
      // below the decks: parking under them, then a street and a pavement with trees
      for (const [a, b] of runs((s) => H(s) > 2.4 && dry(s) && !crossed(s) && !crossed(s + 30) && !crossed(s - 30))) {
        bed(strip(a, b, sg, [[-WO, -0.05], [3.5, -0.05]], false, F), lot, a); bed(strip(a, b, sg, [[3.5, -0.04], [10.5, -0.04]], false, F), lot, a); bed(strip(a, b, sg, [[3.4, -0.05], [3.42, 0.08], [3.75, 0.08], [3.77, -0.05]], true, F), conc, a); bed(strip(a, b, sg, [[10.5, -0.05], [10.52, 0.1], [17, 0.08]], true, F), pave, a);
        for (let s = a + 5; s < b - 4; s += 11) { const [x, z] = at(s, sg, 12.6); if (okay(x, z, WO + 6)) { const k = 0.62 + R() * 0.26; trees[(R() * 2) | 0].push([x, 0, z, R() * 6, k, k, k, null, zone(s)]); } }
        for (let s = a + 3; s < b - 3; s += 2.7) if (R() < 0.62 && Math.abs((G.wrap(s, L) % 28) - 14) < 11) { const [x, z, yaw] = at(s, sg, -3.4); if (H(s) > 3) cars.push([x, -0.05, z, yaw + Math.PI / 2 + (R() < 0.5 ? Math.PI : 0), 1, 1, 1, CAR[(R() * 8) | 0], zone(s)]); }
        for (let s = a + 8; s < b - 8; s += 9 + R() * 34) { const lane = R() < 0.5 ? 5.2 : 8.8, [x, z, yaw] = at(s, sg, lane); if (okay(x, z, WO + 3)) cars.push([x, -0.04, z, yaw + (lane > 7 ? 0 : Math.PI), 1, 1, 1, CAR[(R() * 8) | 0], zone(s)]); }
      }
      // where it climbs: a planted slope against the wall
      for (const [a, b] of runs((s) => H(s) >= 0.3 && H(s) <= 2.4 && free(s) && !crossed(s))) { bed(strip(a, b, sg, [[0.1, 0.5], [2.4, 0.42], [6.5, -0.05]], false, F), grass, a); for (let s = a + 1; s < b - 1; s += 1.5 + R() * 2) { const [x, z] = at(s, sg, 0.8 + R() * 3.4), k = 0.5 + R() * 0.7; if (okay(x, z, WO + 0.5)) bushes.push([x, 0.3, z, R() * 6, k, k, k, null, zone(s)]); } }
    }
    for (const [mat, l] of lay) for (const g of l) if (g) put(merge(g), mat);
    // the park in the loop: grass, trees, a round pond with a path about it
    { const disc = (r0, r1, mat, y) => put(new T.RingGeometry(r0, r1, 56).rotateX(-Math.PI / 2).translate(PARK.x, y, PARK.z), mat); disc(0.01, PARK.r - 6, grass, -0.06); disc(27, 31, pave, -0.02); for (let k = 0; k < 4; k++) { const g = new T.PlaneGeometry(3, PARK.r - 38).rotateX(-Math.PI / 2).translate(0, -0.03, 31 + (PARK.r - 38) / 2).rotateY(k * Math.PI / 2 + 0.6).translate(PARK.x, 0, PARK.z); put(g, pave); }
      const pond = harbour(S), w = put(new T.CircleGeometry(20, 40).rotateX(-Math.PI / 2).translate(PARK.x, 0.0, PARK.z), pond); w.renderOrder = 1; put(new T.TorusGeometry(20.2, 0.35, 8, 60).rotateX(Math.PI / 2).translate(PARK.x, 0, PARK.z), pale);
      for (let k = 0; k < (hi ? 170 : 90); k++) { const a = R() * 6.283, r = 35 + Math.sqrt(R()) * (PARK.r - 44), x = PARK.x + Math.cos(a) * r, z = PARK.z + Math.sin(a) * r, u = 0.75 + R() * 0.55; if (okay(x, z, WO + 5)) trees[(R() * 2) | 0].push([x, -0.1, z, R() * 6, u, u, u, null, 40]); } }

    // ---- the harbour: walls of granite with a coping, a promenade, lamps, moorings -----------------------------------------------------
    const edges = [[[-1500, BAY.zl], [BAY.x0, BAY.zl]], [[BAY.x0, BAY.zl], [BAY.x0, BAY.z0]], [[BAY.x0, BAY.z0], [BAY.x1, BAY.z0]], [[BAY.x1, BAY.z0], [BAY.x1, BAY.zr]], [[BAY.x1, BAY.zr], [1500, BAY.zr]]], wallsQ = [], cope = [], bol = [], lampQ = [], headQ = [], glowQ = [];
    edges.forEach(([[ax, az], [bx2, bz]], n) => { const dx = bx2 - ax, dz = bz - az, len = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), nx = dz / len, nz = -dx / len, o = { x: (ax + bx2) / 2, z: (az + bz) / 2, yaw }; // inland is to the right of a to b
      wallsQ.push(place(new T.PlaneGeometry(len, 8).rotateY(Math.PI / 2).translate(0, -4, 0), o)); cope.push(place(new T.BoxGeometry(1.3, 0.42, len + 1.3).translate(0, 0.02, 0), o));
      const ix = -nx, iz = -nz; put(place(new T.PlaneGeometry(13, len).rotateX(-Math.PI / 2).translate(-7, GROUND + 0.05 + n * 0.004, 0), o), n === 4 ? lot : pave);
      for (let s = 9; s < len - 5; s += 13) { const x = ax + (dx * s) / len, z = az + (dz * s) / len; bol.push([x + ix * 0.1, 0.2, z + iz * 0.1, 0, 1, 1, 1, null, 60 + n]); }
      for (let s = 14; s < len - 8; s += 26) { const x = ax + (dx * s) / len + ix * 3, z = az + (dz * s) / len + iz * 3; if (Math.abs(z - 505) < 14) continue; lampQ.push([x, 0, z, 0, 1, 1, 1, null, 60 + n]); headQ.push([x, 5.2, z, 0, 1, 1, 1, null, 60 + n]); glowQ.push([x, GROUND + 0.1, z, 0, 15, 1, 15, null, 60 + n]); if (n < 4 && s + 13 < len) { const k = 0.6 + R() * 0.25, x2 = x + (dx * 13) / len + ix * 5, z2 = z + (dz * 13) / len + iz * 5; if (okay(x2, z2, WO + 6)) trees[(R() * 2) | 0].push([x2, 0, z2, R() * 6, k, k, k, null, 60 + n]); } } });
    put(merge(wallsQ), quay); put(merge(cope), pale); many(merge([new T.CylinderGeometry(0.22, 0.28, 0.6, 8).translate(0, 0.3, 0), new T.CylinderGeometry(0.36, 0.3, 0.2, 8).translate(0, 0.65, 0)]), dark, bol, false, true); many(new T.CylinderGeometry(0.06, 0.1, 5.2, 6).translate(0, 2.6, 0), dark, lampQ, false, true);
    const bulb = new T.MeshBasicMaterial({ color: new T.Color(4, 2.9, 1.7), toneMapped: false }), pool = new T.MeshBasicMaterial({ map: G.softSprite(), color: 0x000000, blending: T.AdditiveBlending, transparent: true, depthWrite: false }); many(new T.SphereGeometry(0.26, 10, 8), bulb, headQ); many(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pool, glowQ, false, true);
    // the marina: three pontoons full of yachts, in the corner nearest the town
    const planks = [], berths = [[], [], []]; for (let k = 0; k < 3; k++) { const x = 28 + k * 38; planks.push([x, SEA + 0.35, BAY.z0 + 62, 0, 1, 1, 1]); for (let j = 0; j < 17; j++) for (const sg of [-1, 1]) if (R() < 0.82) { const z = BAY.z0 + 10 + j * 6.4; berths[(R() * 3) | 0].push([x + sg * 7.4, SEA, z + (R() - 0.5) * 0.6, sg * Math.PI / 2 * (R() < 0.85 ? 1 : -1), 1, 0.9 + R() * 0.3, 1]); } }
    many(new T.BoxGeometry(2.6, 0.7, 124), pave, planks); const fleet = [0xf1efe9, 0x27405e, 0xe9e4d8].map((c, i) => { const m = new T.InstancedMesh(yacht(c), painted, Math.max(1, berths[i].length)), q = new T.Matrix4(); berths[i].forEach(([x, y, z, yaw, , sy], j) => m.setMatrixAt(j, q.compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(up, yaw), new T.Vector3(1, sy, 1)))); m.computeBoundingSphere(); m.layers.set(2); scene.add(m); return m; });
    // moored and sailing boats out in the open
    const boats = [[-395, 380, 0.1], [-398, 420, 3.2], [-392, 466, 0.05], [-250, 390, 1.9], [-120, 700, 1.2], [60, 860, 4.4], [-320, 800, 2.2], [-640, 760, 1.7]].map(([x, z, yaw], i) => { const m = new T.Mesh(i < 4 && G.fishingBoat ? G.fishingBoat([0xf0ece2, 0x2f6a8a, 0xa8301f, 0x2a8f7a][i]) : yacht(0xf1efe9), painted); m.position.set(x, SEA, z); m.rotation.y = yaw; m.scale.setScalar(i < 4 ? 1.15 : 1.5); m.layers.set(2); scene.add(m); return m; });
    // the container port: stacks, a ship alongside, three cranes over it
    const BOX = [0xb8503a, 0x5480b4, 0x5f9c7c, 0xd29a3c, 0xa4a8ac, 0x94607f, 0xdedcd4], stacks = [], hall = G.hallMat(S, U), can = (x, y, z, yaw) => { const c = BOX[(R() * 7) | 0], o = { x, z, yaw }; for (const g of block(2.44, 2.6, 12.2, c, 0)) stacks.push(place(g, o, y)); const t = paint(new T.PlaneGeometry(2.44, 12.2).rotateX(-Math.PI / 2).translate(0, 2.6, 0), c); t.setAttribute('aKind', new T.BufferAttribute(new Float32Array(6), 1)); stacks.push(place(t, o, y)); };
    for (let r = 0; r < 7; r++) for (let k = 0; k < 18; k++) { const x = PORT.x0 + 26 + r * 40 + (k % 6) * 2.6, z = 562 + ((k / 6) | 0) * 13.4 + (r % 2) * 4, n = ((R() * 4.6) | 0); if (!G.inCrossing(track, x, z, 8)) for (let y = 0; y < n; y++) can(x, y * 2.62, z, 0); }
    plate(BAY.x1 + 1, PORT.x1 + 30, 545, BAY.zr - 1, lot, GROUND + 0.075);
    const SH = { x: 318, z: BAY.zr + 15 }; for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) { const n = 2 + ((R() * 3.4) | 0); for (let y = 0; y < n; y++) can(SH.x - 62 + r * 13, 5.2 + y * 2.62, SH.z - 9.2 + k * 2.62, Math.PI / 2); }
    put(merge(stacks), hall, true).layers.set(2);
    const ship = merge([...hull([[82, 9], [76, 11.4], [-52, 11.4], [-70, 7], [-84, 0.3]], -3, 1.4, 0.9, 0x6d1d18, 0x6b4038), ...hull([[82.5, 9.2], [76, 11.5], [-52, 11.5], [-71, 7.6], [-87, 0.3]], 1.4, 7.4, 1, 0x1d3048, 0x7a3a30), bx(20, 17, 9, 0, 15, 66, 0xeeebe2), bx(24, 2.6, 6, 0, 24.6, 65, 0xeeebe2), bx(24.2, 1.2, 6.2, 0, 24.8, 65, 0x12181e), ...[10, 13, 16, 19].map((y) => bx(20.2, 0.9, 7.6, 0, y, 66, 0x1a2229)), bx(5, 8, 5, 0, 20, 75, 0xc8641e), cyl(0.2, 0.3, 9, 0, 30, 65, 0xeeebe2)]);
    { const m = put(ship, painted, true); m.position.set(SH.x, SEA, SH.z); m.rotation.y = -Math.PI / 2; }
    const crane = (c) => { const g = [], b2 = (a, b, r) => g.push(paint(bar(a, b, r, 4), c)); for (const x of [-9, 9]) { for (const z of [-9, 9]) b2([x, 0, z], [x, 40, z], 0.75); b2([x, 14, -9], [x, 14, 9], 0.6); b2([x, 40, -9], [x, 40, 9], 0.7); b2([x, 14, -9], [x, 40, 9], 0.4); } for (const z of [-9, 9]) { b2([-9, 14, z], [9, 14, z], 0.6); b2([-9, 40, z], [9, 40, z], 0.6); } for (const x of [-2.6, 2.6]) b2([x, 42, -26], [x, 42, 44], 0.7); for (let z = -26; z <= 44; z += 7) b2([-2.6, 42, z], [2.6, 42, z], 0.3); for (const x of [-2.6, 2.6]) { b2([x, 40, 9], [0, 60, 7], 0.5); b2([x, 42, 40], [0, 60, 7], 0.22); b2([x, 42, 24], [0, 60, 7], 0.22); b2([x, 42, -24], [0, 60, 7], 0.25); } g.push(bx(7, 4, 9, 0, 45, -16, 0xe8e5dc), bx(3, 2.6, 3, 0, 39, 22, 0xe8e5dc), bx(2.6, 0.5, 12.4, 0, 24, 22, 0xd8a01c)); b2([-1, 24, 22], [-1, 40, 22], 0.06); b2([1, 24, 22], [1, 40, 22], 0.06); return merge(g); };
    { const l = [[236, 0x2f6fa8], [318, 0x2f6fa8], [392, 0xc2452e]]; for (const [x, c] of l) { const m = put(crane(c), painted); m.layers.set(2); m.position.set(x, 0, BAY.zr - 11); const e = new T.Mesh(new T.SphereGeometry(0.4, 8, 6), red); e.position.set(x, 60.6, BAY.zr - 4); scene.add(e); } }
    // the mole with its light, against the evening sun
    const mole = [new T.BoxGeometry(9, 5, 150).translate(BAY.x0 - 34, SEA + 0.4, BAY.zl + 75), new T.CylinderGeometry(7, 7.6, 5.4, 20).translate(BAY.x0 - 34, SEA + 0.6, BAY.zl + 152)]; put(merge(mole), quay, true);
    { const x = BAY.x0 - 34, z = BAY.zl + 152, m = put(merge([cyl(1.7, 2.5, 6, 0, 3, 0, 0xf1efe9, 18), cyl(1.45, 1.7, 4, 0, 8, 0, 0xb8352a, 18), cyl(1.2, 1.45, 4, 0, 12, 0, 0xf1efe9, 18), cyl(2, 2, 0.3, 0, 14.1, 0, 0x2b2f33, 18), cyl(0.2, 1.3, 1.3, 0, 17, 0, 0xb8352a, 18)]), painted, true); m.position.set(x, 1.2, z); const e = new T.Mesh(new T.CylinderGeometry(0.85, 0.85, 1.8, 12), new T.MeshBasicMaterial({ color: new T.Color(6, 4.6, 2.4), toneMapped: false })); e.position.set(x, 16.5, z); scene.add(e); }

    // ---- plants, cars
    const kinds = [G.cardTree('oak', 5, hi ? 72 : 36), G.cardTree('oak', 21, hi ? 60 : 30)], bark = G.cityLit(new T.MeshStandardMaterial({ color: 0x4a3d33, roughness: 0.95 })), leaves = G.cityLit(G.pbrLeaves(S, 'leaves')); leaves.color.setRGB(0.92, 0.88, 0.8); trees.forEach((l, i) => { many(kinds[i].fol, leaves, l, false, i > 0); many(kinds[i].trunk, bark, l, false, true); });
    if (Q.level >= 3) many(G.plantCards(4, 2.3, 1.5), G.cityLit(G.pbrPlant(S, 'bush')), bushes, false, true); many(parked(), painted, cars, false, true);

    // ---- billboards beside the decks, on legs that stand in the street below
    const ads = [], legsA = []; [[1290, 1], [1640, -1], [2060, 1], [3720, -1], [4640, 1], [4600, -1], [700, 1], [3300, -1], [5150, 1]].forEach(([s, sg], n) => { const [x, z, yaw] = at(s, sg, 14), h = H(s) + 5; if (!okay(x, z, WO + 7)) return; const o = { x, z, yaw: yaw - sg * 0.3 }; ads.push(place(cell(new T.PlaneGeometry(13, 6.5), (n * 3 + 1) % 8).translate(0, h + 3.25, 0.5), o)); for (const g of [new T.BoxGeometry(13.4, 6.9, 0.7).translate(0, h + 3.25, 0.1), new T.BoxGeometry(0.8, h, 0.8).translate(-3, h / 2, 0), new T.BoxGeometry(0.8, h, 0.8).translate(3, h / 2, 0), new T.BoxGeometry(13.4, 0.12, 1.3).translate(0, h - 0.25, 1)]) legsA.push(place(g, o)); });
    const map = G.wayPics.sheet(G.wayPics.drawAd); map.anisotropy = G.maxAniso || 4; const adM = new T.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0, emissive: 0xffffff, emissiveMap: map }); if (ads.length) { put(merge(ads), adM); put(merge(legsA), dark, true); }

    const setTod = (t) => { const k = t.lampPool; U.on.value = G.freewayU.on.value = G.clamp(k * 1.9, 0.06, 1.15); adM.emissiveIntensity = 0.8 * G.clamp(k * 1.8, 0.05, 0.85); pool.color.setRGB(1, 0.74, 0.46).multiplyScalar(k * 0.8); bulb.color.setRGB(4, 2.9, 1.7).multiplyScalar(G.clamp(k * 3, 0.25, 1)); };
    setTod(game.city ? game.city.tod : G.skySun(G.todOf(game.settings)));
    const update = (dt) => { const t = (U.time.value += dt); fleet.forEach((m, i) => { m.position.y = Math.sin(t * 0.9 + i * 2) * 0.05; }); boats.forEach((b, i) => { b.position.y = SEA + Math.sin(t * 0.8 + i) * 0.07; b.rotation.z = Math.sin(t * 0.7 + i * 1.7) * 0.025; }); };
    return { setTod, update };
  };
})();
