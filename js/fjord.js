/* Devil's Fjord's realistic look, on top of js/pbr.js: gneiss and heath, falling water, boarded houses, boats (see docs/graphics/fjord.md). */
(function () {
  const G = window.G, T = window.THREE;

  // the walls of the fjord: ice-polished rock with black water marks, heath and grass on every ledge that can hold them,
  // spruce woods on the far slopes, old snow on the tops, seaweed at the waterline
  G.pbrFjord = (S) => G.pbrInject(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: T.DoubleSide }), S, {
    world: true,
    uniforms: { tCC: S.c('cliff'), tCN: S.n('cliff'), tHC: S.c('heath'), tHN: S.n('heath'), tGC: S.c('grass'), tGN: S.n('grass'), tFC: S.c('forest'), tFN: S.n('forest'), tSC: S.c('shore'), tSN: S.n('shore'), tNC: S.c('snow'), tW: S.wear() },
    surface: `
      vec3 w1 = texture2D(tW, wp.xz / 173.0).rgb, w2 = texture2D(tW, wp.xz / 37.0 + 0.31).rgb;
      vec3 dX = dFdx(wp), dY = dFdy(wp), face = cross(dX, dY); // each spot only reads the textures it shows
      float away = length(wp - cameraPosition), y = wp.y, up = abs(wn.y); up = min(up, mix(up, abs(face.y) / max(length(face), 1e-9), 0.6));
      #define TX(t, p, sw, k) textureGrad(t, p, dX.sw * (k), dY.sw * (k))
      float big = pNoise(wp.xz / 310.0) * 0.6 + pNoise(wp.xz / 95.0 + 7.0) * 0.4;
      // ---- the rock's own ledges hold the soil. From two sides, or only the one it faces
      vec2 bl = pow(abs(wn.xz) + 0.001, vec2(6.0)); bl /= bl.x + bl.y; bl = smoothstep(0.06, 0.94, bl); vec2 ux = vec2(wp.z, y) / 15.0, uz = vec2(wp.x, y) / 15.0;
      { vec2 v = vec2(wp.x + wp.z, y); vec2 bend = vec2(pNoise(v / 83.0), pNoise(v / 61.0 + 9.0)) * 3.2 + vec2(pNoise(v.yx / 29.0), pNoise(v.yx / 23.0 + 4.0)) * 0.7; ux += bend; uz += bend; } // bent, so that the picture never lines up with itself
      bool rocky = up < 0.93, sx = bl.x > 0.0, sz = bl.y > 0.0; float held = 0.0, rr = 0.9; vec3 rock = vec3(0.2), rn = vec3(0.0);
      #ifdef P_DETAIL
        if (rocky) {
          vec3 nx = vec3(0.0, 0.0, 0.8), nz = nx, fx = nx, fz = nx; bool fine = away < 420.0;
          if (sx) { if (fine) nx = pUnpack(TX(tCN, ux, zy, 1.0 / 15.0)); fx = pUnpack(TX(tCN, ux * 0.16 + 0.4, zy, 0.01067)); }
          if (sz) { if (fine) nz = pUnpack(TX(tCN, uz, xy, 1.0 / 15.0)); fz = pUnpack(TX(tCN, uz * 0.16 + 0.7, xy, 0.01067)); }
          rn = vec3(nz.x * bl.y, nx.y * bl.x + nz.y * bl.y, nx.x * bl.x); vec3 f2 = vec3(fz.x * bl.y, fx.y * bl.x + fz.y * bl.y, fx.x * bl.x);
          held = rn.y * 0.34 + f2.y * 0.6; rn = rn * 0.9 + f2 * 1.2; rr = fx.z * bl.x + fz.z * bl.y;
        }
      #endif
      float lie = up + held + (w2.g - 0.5) * 0.2 + (w1.b - 0.5) * 0.16 + (big - 0.5) * 0.3;
      float cover = rocky ? smoothstep(0.64, 0.74, lie) : 1.0, wet = 0.0;
      if (cover < 1.0) {
        rock = vec3(0.0); if (sx) rock += TX(tCC, ux, zy, 1.0 / 15.0).rgb * bl.x; if (sz) rock += TX(tCC, uz, xy, 1.0 / 15.0).rgb * bl.y;
        #ifdef P_FAR
          vec3 rb = vec3(0.0); if (sx) rb += TX(tCC, ux * 0.16 + 0.4, zy, 0.01067).rgb * bl.x; if (sz) rb += TX(tCC, uz * 0.16 + 0.7, xy, 0.01067).rgb * bl.y; rock *= mix(vec3(1.0), rb / pMean(tCC), 0.55);
        #endif
        float run = (wp.x + wp.z) * 0.7; // water marks, long and upright
        wet = smoothstep(0.52, 0.8, pNoise(vec2(run / 14.0 + w2.g * 0.8, y / 120.0)) * 0.6 + pNoise(vec2(run / 4.3 + w2.b, y / 60.0 + 5.0)) * 0.2 + w1.g * 0.25);
        rock *= mix(vec3(0.8, 0.82, 0.86), vec3(1.32, 1.28, 1.22), pNoise(vec2(run / 38.0, y / 30.0)) * 0.6 + w2.b * 0.4) * (1.0 - 0.55 * wet);
        rock = mix(rock, vec3(0.1, 0.12, 0.045), smoothstep(0.42, 0.62, lie) * 0.55 * (1.0 - wet)); // moss creeping over the edge
      }
      // ---- heath, and greener grass low down and along the road
      vec2 uh = wp.xz / 5.5, ug = wp.xz / 2.3, um = wp.zx / 13.0; vec3 grd = vec3(0.08, 0.09, 0.04), hn = vec3(0.0, 0.0, 1.0), gn = hn, mn = hn;
      float lush = smoothstep(0.62, 0.4, big * 0.7 + w2.g * 0.35 + smoothstep(20.0, 170.0, y) * 0.22), slab = 0.0;
      if (cover > 0.0) {
        vec3 he = pMean(tHC), gr = pMean(tGC);
        if (lush < 1.0) { he = TX(tHC, uh, xz, 1.0 / 5.5).rgb;
          #ifdef P_FAR
            he *= mix(vec3(1.0), TX(tHC, uh.yx * 0.17 + 0.4, zx, 0.0309).rgb / pMean(tHC), 0.6);
          #endif
        }
        if (lush > 0.0 && away < 180.0) gr = mix(gr, TX(tGC, ug, xz, 1.0 / 2.3).rgb, mix(0.9, 0.0, smoothstep(30.0, 180.0, away)));
        gr *= mix(vec3(1.5, 1.75, 1.3), vec3(2.6, 2.3, 2.0), smoothstep(0.3, 0.75, w1.g * 0.5 + w2.b * 0.5));
        grd = mix(he * vec3(1.4, 1.36, 1.3), gr * vec3(1.15, 1.08, 1.1), lush) * (0.95 + 0.5 * w2.b);
        // bare slabs lying in the heath
        slab = smoothstep(0.6, 0.72, w2.g * 0.62 + w1.g * 0.4 + (1.0 - up) * 0.35) * (1.0 - 0.6 * lush);
        if (slab > 0.0) { vec3 sr = TX(tCC, um, zx, 1.0 / 13.0).rgb * 0.95; grd = mix(grd, sr, slab); }
      }
      // ---- spruce and birch woods seen from afar: up close the trees are real ones
      float wood = smoothstep(0.44, 0.56, big + 0.3 * (w1.g - 0.5) + 0.12 * (w2.g - 0.5)) * smoothstep(3.0, 14.0, y) * smoothstep(250.0, 160.0, y + (w1.b - 0.5) * 90.0) * smoothstep(0.45, 0.6, up + held * 0.4) * smoothstep(150.0, 330.0, away);
      vec3 fn = vec3(0.0);
      if (wood > 0.0) { vec2 uf = wp.xz / 90.0 + w1.rg * 0.03; vec3 tr = mix(TX(tFC, uf, xz, 1.0 / 90.0).rgb, TX(tFC, uf.yx * 0.37 + 0.2, zx, 0.0041).rgb, 0.35) * mix(vec3(1.3, 1.45, 1.1), vec3(2.6, 2.5, 1.3), smoothstep(0.55, 0.75, w2.g * 0.6 + w1.r * 0.4)); grd = mix(grd, tr, wood * 0.94); cover = max(cover, wood * 0.9);
        #ifdef P_DETAIL
          fn = pUnpack(TX(tFN, uf, xz, 1.0 / 90.0));
        #endif
      }
      col = mix(rock, grd, cover);
      // ---- last winter's snow on the tops
      float white = smoothstep(235.0, 330.0, y + (w1.g - 0.5) * 120.0 + (w2.g - 0.5) * 50.0) * smoothstep(0.5, 0.6, lie);
      if (white > 0.0) col = mix(col, TX(tNC, wp.xz / 8.5, xz, 1.0 / 8.5).rgb * 0.92, white);
      // ---- the shore: pebbles where it is flat, black rock and seaweed at the waterline, the sea bed
      float beach = smoothstep(2.4, 0.6, y + (w2.g - 0.5) * 2.0) * smoothstep(0.6, 0.8, up); vec2 us = wp.xz / 3.0; vec3 sn = hn;
      if (beach > 0.0) col = mix(col, TX(tSC, us, xz, 1.0 / 3.0).rgb * 1.2, beach);
      float tide = smoothstep(1.6, -0.3, y + (w2.b - 0.5) * 1.6); col *= mix(1.0, 0.3, tide); col = mix(col, vec3(0.075, 0.055, 0.012) * (0.5 + w2.g), smoothstep(-0.4, -1.2, y + (w2.g - 0.5) * 0.8) * 0.85);
      #ifdef P_DETAIL
        if (cover > 0.0 && away < 260.0) { if (lush < 1.0) hn = pUnpack(TX(tHN, uh, xz, 1.0 / 5.5)); if (lush > 0.0 && away < 110.0) gn = pUnpack(TX(tGN, ug, xz, 1.0 / 2.3)); if (slab > 0.0) mn = pUnpack(TX(tCN, um, zx, 1.0 / 13.0)); }
        if (beach > 0.0) sn = pUnpack(TX(tSN, us, xz, 1.0 / 3.0));
        float near = smoothstep(110.0, 25.0, away);
        vec3 dn = mix(vec3(hn.x, 0.0, hn.y), vec3(gn.x, 0.0, gn.y) * near * 0.9, lush); dn = mix(dn, vec3(mn.y, 0.0, mn.x), slab); dn = mix(dn, vec3(fn.x, 0.0, fn.y) * 1.3, wood);
        pN = mix(rn * 1.1, dn, cover); pN = mix(pN, vec3(sn.x, 0.0, sn.y), beach) * (1.0 - 0.6 * white);
        pRough = mix(mix(rr, 0.42, wet), mix(1.0, 0.75, slab), cover); pRough = mix(pRough, 0.3, tide);
      #endif`,
  });

  // boards, slates or masonry laid along each face of a building, whichever way it stands: upright boards stay upright
  G.pbrFace = (S, name, { size = 2, tint = 0xffffff, moss = 0, across = false } = {}) => G.pbrInject(new T.MeshStandardMaterial({ color: tint, roughness: 1, metalness: 0 }), S, {
    world: true, values: { pSize: size, pMoss: moss }, uniforms: { tB: S.c(name), tBN: S.n(name), tHC: S.c(S.turf), tW: S.wear() },
    surface: `
      float fl = length(wn.xz); vec2 sd = fl > 0.02 ? vec2(-wn.z, wn.x) / fl : vec2(1.0, 0.0); vec3 dn = fl > 0.02 ? vec3(-wn.x * wn.y, fl * fl, -wn.z * wn.y) / fl : vec3(0.0, 0.0, 1.0);
      vec2 q = vec2(dot(wp.xz, sd), fl > 0.02 ? wp.y / max(fl, 0.02) : wp.z) / pSize;${across ? ' q = q.yx;' : ''} vec3 w = texture2D(tW, (wp.xz + wp.y) / 13.0).rgb;
      col *= texture2D(tB, q).rgb * (0.8 + 0.4 * w.g);
      float grow = pMoss * smoothstep(0.42, 0.72, w.b * 0.6 + w.g * 0.4 + wn.y * 0.2); col = mix(col, texture2D(tHC, wp.xz / 3.0).rgb * 1.1, grow);
      #ifdef P_DETAIL
        vec3 n = pUnpack(texture2D(tBN, q));${across ? ' n.xy = n.yx;' : ''} pN = (vec3(sd.x, 0.0, sd.y) * n.x + dn * n.y) * (1.0 - 0.5 * grow); pRough = mix(n.z, 1.0, grow);
      #endif`,
  });

  // falling water. uv: x 0..1 from side to side, y in metres down. wide: metres across. sky: the colours of the time of day
  G.pbrFalls = function (S, { wide, time, sky, thick = 1, speed = 1 }) {
    const m = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: T.DoubleSide, map: S.c('falls') });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: time, uHor: sky.uHor, uZen: sky.uZen, tW: { value: S.wear() }, uWide: { value: wide }, uThick: { value: thick }, uFast: { value: speed } });
      sh.vertexShader = 'varying vec2 vF;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = uv;');
      sh.fragmentShader = 'varying vec2 vF; uniform float uT, uWide, uThick, uFast; uniform vec3 uHor, uZen; uniform sampler2D tW;\n' + sh.fragmentShader.replace('#include <map_fragment>', `{
        vec2 p = vec2(vF.x * uWide, vF.y); float t = uT * uFast; // the water speeds up as it falls: stretched further down
        float s = sqrt(p.y + 6.0) * 5.2;
        vec4 a = texture2D(map, vec2(p.x / 9.0, (s - t * 15.0) / 26.0)), b = texture2D(map, vec2(p.x / 3.7 + 0.37, (s - t * 19.0) / 15.0)), c = texture2D(map, vec2(p.x / 27.0 + 0.6, (s - t * 11.0) / 60.0));
        float torn = texture2D(tW, vec2(p.x / 31.0, (s - t * 9.0) / 90.0)).g, edge = min(vF.x, 1.0 - vF.x) * uWide;
        float al = max(a.a * 0.9, b.a * 0.75) * (0.45 + 0.75 * c.a) * smoothstep(0.0, min(uWide * 0.3, 5.0), edge + (torn - 0.6) * min(uWide * 0.3, 5.0)) * mix(1.0, smoothstep(0.25, 0.6, torn), 0.5);
        float lum = max(uHor.r, max(uHor.g, uHor.b));
        diffuseColor.rgb = mix(a.rgb, b.rgb, 0.45) * mix(uHor, vec3(lum), 0.6) * 1.45; diffuseColor.a = clamp(al * uThick, 0.0, 0.96) * smoothstep(0.0, 2.0, p.y);
      }`);
    };
    m.customProgramCacheKey = () => 'falls'; return m;
  };

  // a small wooden fishing boat, about 9 m long, painted by vertex colour; its bow points along -z and the waterline is at y 0
  G.fishingBoat = function (hull) {
    const parts = [], paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); g.computeVertexNormals(); parts.push(g); };
    const box = (w, h, d, x, y, z, c) => paint(new T.BoxGeometry(w, h, d).translate(x, y, z), c);
    const rings = 12, side = (up0, up1, w0, w1, c) => { // a strip of planking from keel height to rail height, round the whole hull
      const v = [], at = (k, f) => { const t = k / rings, z = 4.4 - 9 * t, b = Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + 0.78 * (1 - t))), 0.62) * (t > 0.999 ? 0 : 1), w = (w0 + (w1 - w0) * f) * b, sheer = 0.75 * Math.pow(Math.max(0, t - 0.35), 1.6); return [w, up0 + (up1 - up0) * f + sheer * f, z - (t > 0.6 ? 0.5 * f * (t - 0.6) : 0)]; };
      for (const sg of [-1, 1]) for (let k = 0; k < rings; k++) { const q = [at(k, 0), at(k + 1, 0), at(k, 1), at(k + 1, 1)].map(([x, y, z]) => [x * sg, y, z]); const o = sg > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]; for (const i of o) v.push(...q[i]); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); paint(g, c);
    };
    side(-0.6, 0.12, 0.7, 1.3, 0x5a2018); side(0.12, 0.95, 1.3, 1.62, hull); side(0.95, 1.12, 1.68, 1.7, 0x2c2824);
    box(2.5, 0.08, 6.4, 0, 0.62, 0.9, 0x8a6a48); box(2.4, 0.9, 0.12, 0, 0.55, 4.35, hull);
    box(1.7, 1.75, 1.9, 0, 1.5, 1.7, 0xe9e6de); box(2.0, 0.12, 2.3, 0, 2.43, 1.6, 0x3a4248); box(1.74, 0.55, 1.5, 0, 1.95, 1.62, 0x141a20); box(1.4, 0.55, 1.94, 0, 1.95, 1.7, 0x141a20);
    paint(new T.CylinderGeometry(0.06, 0.09, 4.4, 6).translate(0, 2.8, -0.9), 0x9a7a52); paint(new T.CylinderGeometry(0.04, 0.05, 2.9, 5).rotateX(1.15).translate(0, 2.1, 0.3), 0x9a7a52);
    box(0.7, 0.5, 0.7, 0.45, 0.9, -1.7, 0xc85a1e); box(0.6, 0.45, 0.6, -0.5, 0.88, -2.2, 0x2f6f9a);
    return ADDONS.mergeGeometries(parts);
  };
})();
