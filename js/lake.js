/* Lake Atitlán's realistic look, on top of js/pbr.js: the highlands, the lake, trees, painted walls (see docs/graphics/atitlan.md). */
(function () {
  const G = window.G, T = window.THREE;

  // the highlands: meadow and ploughed fields near the road, forest crowns on the far slopes, bare earth and volcanic
  // rock where it is steep, dark sand and pebbles at the water, grey ash on the volcano tops. Also used on loose rock
  G.pbrHighland = (S) => G.pbrInject(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: T.DoubleSide }), S, {
    world: true,
    uniforms: { tCC: S.c('cliff'), tCN: S.n('cliff'), tGC: S.c('grass'), tGN: S.n('grass'), tEC: S.c('earth'), tEN: S.n('earth'), tSC: S.c('shore'), tSN: S.n('shore'), tFC: S.c('canopy'), tFN: S.n('canopy'), tW: S.wear() },
    surface: `
      vec3 w1 = texture2D(tW, wp.xz / 173.0).rgb, w2 = texture2D(tW, wp.xz / 37.0 + 0.31).rgb;
      float away = length(wp - cameraPosition), y = wp.y, up = abs(wn.y) + (w2.g - 0.5) * 0.16;
      // each spot only reads the textures it shows: skipping needs the sizes of a pixel on the land worked out first
      vec3 dX = dFdx(wp), dY = dFdy(wp);
      #define TX(t, p, sw, k) textureGrad(t, p, dX.sw * (k), dY.sw * (k))
      float big = pNoise(wp.xz / 310.0) * 0.6 + pNoise(wp.xz / 95.0 + 7.0) * 0.4;
      // ---- meadow, at two sizes so it doesn't repeat
      vec2 ug = wp.xz / 2.3, ue = wp.zx / 5.0;
      vec3 grass = texture2D(tGC, ug).rgb, soil = texture2D(tEC, ue).rgb;
      #ifdef P_FAR
        grass *= mix(vec3(1.0), texture2D(tGC, ug.yx * 0.21 + 0.4).rgb / pMean(tGC), 0.45);
      #endif
      grass = mix(pMean(tGC), grass, mix(1.0, 0.55, smoothstep(20.0, 140.0, away)));
      grass *= mix(vec3(1.75, 1.65, 1.7), vec3(3.3, 2.5, 3.2), smoothstep(0.3, 0.75, w1.g * 0.5 + big * 0.55)); // lusher and drier parts
      grass *= 0.8 + 0.4 * w2.b;
      float bare = smoothstep(0.66, 0.84, w2.g * 0.75 + w1.b * 0.35);
      vec3 grd = mix(grass, soil * vec3(1.25, 1.35, 1.4), bare * 0.6);
      // ---- milpa: small fields of maize and beans in strips on the gentle slopes
      vec2 fq = mat2(0.88, 0.47, -0.47, 0.88) * wp.xz + (pNoise(wp.xz / 60.0) - 0.5) * 14.0, fc = floor(fq / vec2(46.0, 31.0)), fe = abs(fract(fq / vec2(46.0, 31.0)) - 0.5);
      float fh = pHash(fc + 3.0), field = step(0.5, fh) * smoothstep(0.5, 0.62, big + 0.12 * w1.g) * smoothstep(0.86, 0.95, up) * smoothstep(3.0, 7.0, y) * smoothstep(0.495, 0.47, max(fe.x, fe.y));
      float dir = step(0.75, fh), row = sin((dir > 0.5 ? fq.x : fq.y) * 3.9 + w2.g * 2.0) * smoothstep(170.0, 40.0, away);
      vec3 crop = mix(vec3(0.075, 0.105, 0.028), vec3(0.2, 0.165, 0.075), fract(fh * 7.3));
      crop = mix(crop, soil * 1.4, smoothstep(0.05, -0.5, row) * 0.8) * (0.85 + 0.3 * w2.b);
      grd = mix(grd, crop, field * 0.9);
      // ---- forest: up close the trees are real ones, over dark ground
      float wood = smoothstep(0.42, 0.6, big + 0.22 * (w1.g - 0.5) + 0.2 * smoothstep(60.0, 220.0, y)) * (1.0 - field) * smoothstep(2.0, 8.0, y);
      float crowns = smoothstep(70.0, 210.0, away); vec2 uf = wp.xz / 74.0 + w1.rg * 0.03;
      bool farT = crowns > 0.0 || y > 120.0, sheerT = up < 0.7, beachT = y < 4.0; // where the crowns, the rock and the shore are
      vec3 tree = grass * 0.6;
      if (farT) tree = mix(TX(tFC, uf, xz, 1.0 / 74.0).rgb, TX(tFC, uf.yx * 0.37 + 0.2, zx, 0.005).rgb, 0.35) * mix(vec3(1.0, 1.02, 1.1), vec3(1.35, 1.2, 1.1), big);
      grd = mix(grd, mix(grd * 0.72, tree, crowns), wood);
      // ---- steep: earth, then rock from two sides
      vec2 bl = pow(abs(wn.xz) + 0.001, vec2(4.0)); bl /= bl.x + bl.y; vec2 ux = vec2(wp.z, y) / 11.0, uz = vec2(wp.x, y) / 11.0;
      vec3 rock = vec3(0.2);
      if (sheerT) { rock = TX(tCC, ux, zy, 1.0 / 11.0).rgb * bl.x + TX(tCC, uz, xy, 1.0 / 11.0).rgb * bl.y;
      #ifdef P_FAR
        vec3 rb = TX(tCC, ux * 0.17 + 0.4, zy, 0.01545).rgb * bl.x + TX(tCC, uz * 0.17 + 0.7, xy, 0.01545).rgb * bl.y; rock *= mix(vec3(1.0), rb / pMean(tCC), 0.6);
      #endif
      }
      float gully = pNoise(vec2((wp.x + wp.z) / 9.0, y / 70.0)) * 0.6 + w2.b * 0.4;
      rock *= mix(vec3(0.42, 0.42, 0.42), vec3(0.86, 0.82, 0.78), gully);
      float steep = smoothstep(0.80, 0.66, up), sheer = smoothstep(0.7, 0.52, up);
      float hang = smoothstep(0.5, 0.66, w1.g * 0.45 + w2.g * 0.35 + gully * 0.3) * smoothstep(0.3, 0.55, up); // green that holds on to the slope
      vec3 bank = mix(soil * vec3(1.15, 1.2, 1.2), rock, sheer); bank = mix(bank, mix(grass * 0.75, tree, crowns), hang * 0.85);
      col = mix(grd, bank, steep);
      // ---- the volcanoes: forest, then scrub, then ash
      float yy = y + (big - 0.5) * 150.0 + (w1.g - 0.5) * 60.0, ash = smoothstep(430.0, 580.0, yy);
      col = mix(col, tree * 0.9, smoothstep(230.0, 330.0, yy) * (1.0 - ash) * 0.85);
      col = mix(col, mix(vec3(0.12, 0.108, 0.1), vec3(0.23, 0.2, 0.175), gully), ash);
      // ---- the shore, wet at the waterline, and the lake bed
      float beach = 1.0 - smoothstep(0.4, 2.6, y + (w2.g - 0.5) * 2.4);
      vec2 us = wp.xz / 3.0; if (beachT) col = mix(col, TX(tSC, us, xz, 1.0 / 3.0).rgb * mix(1.45, 0.6, smoothstep(-0.7, -1.4, y + 0.3 * w2.b)), beach);
      #ifdef P_DETAIL
        vec3 gn = vec3(0.0), sn = vec3(0.0, 0.0, 1.0), fn = vec3(0.0), nx = vec3(0.0, 0.0, 1.0), nz = nx, en = pUnpack(texture2D(tEN, ue));
        if (away < 110.0) gn = pUnpack(TX(tGN, ug, xz, 1.0 / 2.3)); if (beachT) sn = pUnpack(TX(tSN, us, xz, 1.0 / 3.0)); if (crowns > 0.0) fn = pUnpack(TX(tFN, uf, xz, 1.0 / 74.0));
        if (sheerT) { nx = pUnpack(TX(tCN, ux, zy, 1.0 / 11.0)); nz = pUnpack(TX(tCN, uz, xy, 1.0 / 11.0)); }
        vec3 rn = vec3(nz.x * bl.y, nx.y * bl.x + nz.y * bl.y, nx.x * bl.x);
        float near = smoothstep(110.0, 25.0, away);
        vec3 dn = mix(vec3(gn.x, 0.0, gn.y) * near * 0.9, vec3(en.y, 0.0, en.x), bare * 0.6), tn = vec3(fn.x, 0.0, fn.y) * 1.3 * crowns;
        dn = mix(dn, tn, wood * crowns); dn = mix(dn, mix(mix(vec3(en.y, 0.0, en.x), rn * 1.2, sheer), tn, hang * 0.85 * crowns), steep);
        dn = mix(dn, vec3(sn.x, 0.0, sn.y), beach);
        pN = dn; pRough = mix(mix(1.0, nx.z * bl.x + nz.z * bl.y, sheer * steep), mix(sn.z, 0.35, smoothstep(-0.7, -1.4, y)), beach);
      #endif`,
  });

  // what the lake needs to know of the land: its lit colour and its height, one texel per terrain point
  G.landMap = function (H, nx, nz, cell, sun, { tints = [[0.085, 0.2, 0.17], [0.11, 0.165, 0.15], [0.04, 0.12, 0.13]], tops = [430, 580] } = {}) { // tints: red, green, blue of the ground, the rock and the tops
    const d = new Float32Array(nx * nz * 4), n = new T.Vector3(), at = (x, z) => H[G.clamp(z, 0, nz - 1) * nx + G.clamp(x, 0, nx - 1)], ss = (a, b, v) => { const t = G.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      n.set(at(x - 1, z) - at(x + 1, z), 2 * cell, at(x, z - 1) - at(x, z + 1)).normalize();
      const h = at(x, z), lit = 0.42 + 1.0 * Math.max(0, n.dot(sun)), rock = 1 - ss(0.6, 0.78, n.y), ash = ss(tops[0], tops[1], h), k = (z * nx + x) * 4;
      tints.forEach(([g, r, a], c) => { d[k + c] = lit * G.lerp(G.lerp(g, r, rock * 0.7), a, ash); }); d[k + 3] = h;
    }
    const half = new Uint16Array(d.length); for (let k = 0; k < d.length; k++) half[k] = T.DataUtils.toHalfFloat(d[k]);
    const t = new T.DataTexture(half, nx, nz, T.RGBAFormat, T.HalfFloatType); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t;
  };

  // the lake. Its colour comes from the depth under it; it mirrors the sky and, on high and ultra, the hills and volcanoes,
  // found by walking along the mirrored ray over the height map (no second drawing of the scene)
  G.pbrLake = function (S, { map, rect, sky, time, shallow = 'vec3(0.075, 0.17, 0.13)', deep = 'vec3(0.006, 0.042, 0.072)', mirror = '0.82' }) {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0, transparent: true, envMapIntensity: 0 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { tLand: { value: map }, tV: { value: S.n('water') }, tW: { value: S.wear() }, uRect: { value: rect }, uT: time, uZen: sky.uZen, uHor: sky.uHor, uGlow: sky.uGlow, uSunD: sky.uSun });
      sh.vertexShader = 'varying vec3 vPwp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPwp = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = `varying vec3 vPwp; uniform sampler2D tLand, tV, tW; uniform vec4 uRect; uniform float uT; uniform vec3 uZen, uHor, uGlow, uSunD; vec3 lakeN; float lakeFoam;
        vec4 landAt(vec2 p){ vec2 q = (p - uRect.xy) / uRect.zw; vec4 t = texture2D(tLand, q); if (min(q.x, q.y) < 0.0 || max(q.x, q.y) > 1.0) t.a = -60.0; return t; }\n` + sh.fragmentShader
        .replace('#include <color_fragment>', `{
          float away = length(vPwp - cameraPosition), depth = max(0.0, vPwp.y - landAt(vPwp.xz).a); vec2 q = vPwp.xz;
          vec3 w = texture2D(tW, q / 190.0 + uT * 0.0016).rgb, v = texture2D(tW, q / 47.0 - uT * 0.004).rgb;
          vec2 a = texture2D(tV, q / 34.0 + vec2(uT * 0.010, uT * 0.016)).xy, b = texture2D(tV, q.yx / 13.0 + vec2(-uT * 0.021, uT * 0.017)).xy, c = texture2D(tV, q / 4.6 + vec2(uT * 0.05, -uT * 0.034)).xy;
          vec2 n = (a - 0.5) * 0.55 + (b.yx - 0.5) * 0.4 + (c - 0.5) * 0.5 * smoothstep(90.0, 12.0, away);
          float calm = smoothstep(0.35, 0.65, w.g); // smooth lanes between the ruffled water
          lakeN = normalize(vec3(n.x, 1.0, n.y) * vec3(mix(0.5, 0.2, calm) * mix(1.0, 0.3, smoothstep(60.0, 700.0, away)), 1.0, mix(0.5, 0.2, calm) * mix(1.0, 0.3, smoothstep(60.0, 700.0, away))));
          vec3 body = mix(${shallow}, ${deep}, 1.0 - exp(-depth * 0.22));
          float lap = sin(depth * 9.0 - uT * 1.1 + v.g * 7.0) * 0.5 + 0.5;
          lakeFoam = smoothstep(0.55, 0.05, depth + (v.r + w.g) * 0.12) * smoothstep(0.35, 0.8, lap * 0.6 + v.g * 0.55);
          diffuseColor = vec4(mix(body, vec3(0.75, 0.8, 0.8), lakeFoam * 0.7), mix(0.12, 0.97, 1.0 - exp(-depth * 0.75)) );
          diffuseColor.a = max(diffuseColor.a, lakeFoam * 0.8);
        }`)
        .replace('#include <lights_fragment_maps>', '') // not the city lights the cars mirror: the real sky and land, below
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(lakeN, 0.0)).xyz);')
        .replace('#include <emissivemap_fragment>', `{
          vec3 V = normalize(cameraPosition - vPwp), r = reflect(-V, lakeN); r.y = abs(r.y) + 0.004;
          float f = 0.02 + 0.98 * pow(1.0 - max(dot(lakeN, V), 0.0), 5.0); f = min(f, ${mirror});
          vec3 s = mix(uHor, uZen, smoothstep(-0.02, 0.45, r.y)); s = mix(s, uGlow, exp(-r.y * 14.0) * 0.6); s = mix(s, s * vec3(0.86, 0.95, 1.06), smoothstep(0.1, 0.6, r.y));
          ${S.far ? `float t = 14.0, was = 0.0; float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); t *= 1.0 + 0.1 * jit;
          for (int i = 0; i < 28; i++) { // longer and longer steps, then a closer look where the ray went into a hill
            vec3 p = vPwp + r * t; vec4 l = landAt(p.xz);
            if (l.a > p.y) { float lo = was, hi = t; for (int k = 0; k < 4; k++) { float md = (lo + hi) * 0.5; p = vPwp + r * md; vec4 q = landAt(p.xz); if (q.a > p.y) { hi = md; l = q; } else lo = md; }
              float lum = max(uHor.r, max(uHor.g, uHor.b)); float fd = (hi + length(vPwp - cameraPosition)) * fogDensity; s = mix(l.rgb * lum * 1.25, fogColor, 1.0 - exp(-fd * fd)); break; }
            was = t; t *= 1.22; if (p.y > 900.0) break;
          }` : ''}
          diffuseColor.rgb *= 1.0 - f; diffuseColor.a = mix(diffuseColor.a, 1.0, f); totalEmissiveRadiance += s * f * (1.0 - lakeFoam * 0.7);
        }`);
    };
    m.customProgramCacheKey = () => 'lake' + S.far + shallow; return m;
  };

  // ---- trees made of cards: a trunk with branches, and leafy or needled sprigs round a crown
  // big: how much larger each card is, for the light version seen from far away
  G.cardTree = function (kind, seed, cards, big = 1) {
    const r = G.rng(seed), wood = [], leaf = [], pine = kind === 'pine', H = pine ? 13 : 8.5, q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3();
    const limb = (a, b, r0, r1, sides) => { const d = b.clone().sub(a), g = new T.CylinderGeometry(r1, r0, d.length(), sides, 1, true).translate(0, d.length() / 2, 0); g.applyQuaternion(q.setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())); g.translate(a.x, a.y, a.z); wood.push(g); };
    const lean = new T.Vector3((r() - 0.5) * 1.2, 0, (r() - 0.5) * 1.2), stem = (t) => new T.Vector3(lean.x * t * t, t * H * (pine ? 0.97 : 0.62) - 0.4, lean.z * t * t);
    limb(stem(0), stem(0.5), pine ? 0.26 : 0.34, pine ? 0.18 : 0.24, 7); limb(stem(0.5), stem(1), pine ? 0.18 : 0.24, 0.05, 6);
    const mid = new T.Vector3(lean.x * 0.7, pine ? H * 0.66 : H * 0.66, lean.z * 0.7);
    const spots = [];
    for (let k = 0; k < cards; k++) {
      const u = (k + 0.5) / cards, th = k * 2.39996 + r() * 0.6;
      if (pine) { // layers of boughs, wide low down and short at the top, with gaps between them
        const layer = Math.floor(u * 7) / 7, h = 0.34 + 0.64 * layer + (r() - 0.5) * 0.035, w = (3.1 * Math.pow(1 - layer, 0.75) + 0.45) * (0.35 + 0.65 * Math.sqrt(r()));
        const c = stem(h / 0.97); spots.push([c.x + Math.cos(th) * w, h * H + w * 0.12, c.z + Math.sin(th) * w, 1.35 + 0.6 * (1 - layer) + 0.45 * r()]);
      } else { // a few rounded masses of leaves
        const b = k % 6, ba = b * 1.047 * 2 + seed, br = b ? 1.9 : 0.4, y = 1 - 2 * ((Math.floor(k / 6) + 0.5) / Math.ceil(cards / 6)), rr = Math.sqrt(1 - y * y), R1 = (b ? 1.75 : 2.1) * (0.85 + 0.3 * r());
        spots.push([mid.x + Math.cos(ba) * br + Math.cos(th) * rr * R1, mid.y + (b % 2 ? 0.5 : -0.35) + (b ? 0 : 1.2) + y * R1 * 0.85, mid.z + Math.sin(ba) * br + Math.sin(th) * rr * R1, 1.9 + 0.7 * r()]);
        if (k < 6) limb(stem(0.6 + 0.06 * k), new T.Vector3(mid.x + Math.cos(ba) * br, mid.y, mid.z + Math.sin(ba) * br), 0.12, 0.04, 5);
      }
    }
    if (pine && big === 1) for (let k = 0; k < 14; k++) { const h = 0.36 + 0.5 * (k / 14), th = k * 2.4, w = 2.6 * Math.pow(1 - (h - 0.34) / 0.64, 0.75); const c = stem(h / 0.97); limb(c, new T.Vector3(c.x + Math.cos(th) * w, c.y + w * 0.12, c.z + Math.sin(th) * w), 0.06, 0.02, 4); }
    for (const [x, y, z, s] of spots) {
      const g = new T.PlaneGeometry(s * big, s * big), out = v.set(x - mid.x, (y - mid.y) * (pine ? 0.5 : 1), z - mid.z), far = Math.min(1, out.length() / (pine ? 3 : 3.4));
      g.applyQuaternion(q.setFromEuler(e.set(pine ? -1.15 + (r() - 0.5) * 1.3 : (r() - 0.5) * 2.4, r() * 6.283, r() * 6.283, 'YXZ'))); g.translate(x, y, z);
      out.normalize(); out.y += 0.45; out.normalize(); const nr = g.attributes.normal, col = new Float32Array(12), c = (0.5 + 0.5 * far) * (0.78 + 0.22 * G.clamp((y - mid.y) / 3 + 0.5, 0, 1));
      for (let i = 0; i < 4; i++) { nr.setXYZ(i, out.x, out.y, out.z); col.fill(c, i * 3, i * 3 + 3); } g.setAttribute('color', new T.BufferAttribute(col, 3)); leaf.push(g);
    }
    return { fol: ADDONS.mergeGeometries(leaf), trunk: ADDONS.mergeGeometries(wood.map((g) => g.toNonIndexed())) };
  };

  // leaves: lit by the direction of the crown, not of the card; some sun comes through; the cut-out doesn't thin out with distance
  G.pbrLeaves = (S, name, shaded = true) => {
    const m = G.pbrPlant(S, name), pine = name === 'needles'; if (pine) m.color.setRGB(1.7, 1.6, 1.45); m.vertexColors = shaded; m.alphaTest = 0.42; m.roughness = 0.85; m.envMapIntensity = 0.5;
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 tx = vMapUv * 512.0; float lod = 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx)))); diffuseColor.a *= 1.0 + max(0.0, lod) * ${pine ? 0.1 : 0.3}; }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); };
    m.customProgramCacheKey = () => 'leaves' + pine; return m;
  };

  // a painted wall, roof or slab keeps its own picture (or colour) and gets the grain, stains and bumps of plaster and concrete
  G.pbrWall = (S, o, much = 0.75) => G.pbrInject(new T.MeshStandardMaterial(Object.assign({ metalness: 0 }, o, { roughness: 1 })), S, {
    world: true, values: { pMuch: much, pGloss: o.roughness || 1 }, uniforms: { tC: S.c('concrete'), tCN: S.n('concrete'), tW: S.wear() },
    surface: `
      vec3 b3 = pow(abs(wn), vec3(6.0)); b3 /= b3.x + b3.y + b3.z;
      vec3 k = texture2D(tC, wp.zy / 3.2).rgb * b3.x + texture2D(tC, wp.xz / 3.2).rgb * b3.y + texture2D(tC, wp.xy / 3.2).rgb * b3.z, w = texture2D(tW, (wp.xz + wp.y) / 9.0).rgb;
      col *= mix(vec3(1.0), k / pMean(tC), pMuch) * (1.08 - 0.32 * pMuch * smoothstep(0.35, 0.8, w.b)); col = mix(vec3(dot(col, vec3(0.3, 0.6, 0.1))), col, 0.86);
      #ifdef P_DETAIL
        vec3 a1 = pUnpack(texture2D(tCN, wp.zy / 3.2)), a2 = pUnpack(texture2D(tCN, wp.xz / 3.2)), a3 = pUnpack(texture2D(tCN, wp.xy / 3.2));
        pN = (vec3(0.0, a1.y, a1.x) * b3.x + vec3(a2.x, 0.0, a2.y) * b3.y + vec3(a3.x, a3.y, 0.0) * b3.z) * 0.8;
      #endif
      pRough = pGloss;`,
  });
})();
