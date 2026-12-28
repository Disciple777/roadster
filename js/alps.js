/* Alpine's realistic look, on top of js/pbr.js: snow and rock, snow-laden spruces, timber, masonry (see docs/graphics/alps.md). */
(function () {
  const G = window.G, T = window.THREE;

  // the mountains: wind-blown snow, grey rock where it is steep with snow on every ledge, loose stones under the cliffs,
  // spruce forest on the far slopes. Also used on loose rock and on the snow that lies on roofs
  G.pbrAlpine = (S) => G.pbrInject(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: T.DoubleSide }), S, {
    world: true,
    uniforms: { tCC: S.c('cliff'), tCN: S.n('cliff'), tNC: S.c('snow'), tNN: S.n('snow'), tGC: S.c('scree'), tGN: S.n('scree'), tFC: S.c('forest'), tFN: S.n('forest'), tW: S.wear() },
    surface: `
      vec3 w1 = texture2D(tW, wp.xz / 173.0).rgb, w2 = texture2D(tW, wp.xz / 37.0 + 0.31).rgb;
      vec3 dX = dFdx(wp), dY = dFdy(wp), face = cross(dX, dY); // each spot only reads the textures it shows
      float away = length(wp - cameraPosition), y = wp.y, up = abs(wn.y); up = min(up, mix(up, abs(face.y) / max(length(face), 1e-9), 0.6)); // the smoothed slope hides how steep a gorge wall is
      #define TX(t, p, sw, k) textureGrad(t, p, dX.sw * (k), dY.sw * (k))
      float big = pNoise(wp.xz / 310.0) * 0.6 + pNoise(wp.xz / 95.0 + 7.0) * 0.4;
      // ---- where the rock's own ledges are: they catch the snow. From two sides, or only the one it faces
      vec2 bl = pow(abs(wn.xz) + 0.001, vec2(6.0)); bl /= bl.x + bl.y; bl = smoothstep(0.06, 0.94, bl); vec2 ux = vec2(wp.z, y) / 13.0, uz = vec2(wp.x, y) / 13.0;
      bool rocky = up < 0.86, sx = bl.x > 0.0, sz = bl.y > 0.0; float held = 0.0, rr = 1.0; vec3 rock = vec3(0.2), rn = vec3(0.0);
      #ifdef P_DETAIL
        if (rocky) {
          vec3 nx = vec3(0.0), nz = nx, fx = nx, fz = nx; bool fine = away < 420.0;
          if (sx) { if (fine) nx = pUnpack(TX(tCN, ux, zy, 1.0 / 13.0)); fx = pUnpack(TX(tCN, ux * 0.16 + 0.4, zy, 0.0123)); }
          if (sz) { if (fine) nz = pUnpack(TX(tCN, uz, xy, 1.0 / 13.0)); fz = pUnpack(TX(tCN, uz * 0.16 + 0.7, xy, 0.0123)); }
          rn = vec3(nz.x * bl.y, nx.y * bl.x + nz.y * bl.y, nx.x * bl.x); vec3 f2 = vec3(fz.x * bl.y, fx.y * bl.x + fz.y * bl.y, fx.x * bl.x);
          held = rn.y * 0.42 + f2.y * 0.72; rn = rn * 0.9 + f2 * 1.1; rr = fx.z * bl.x + fz.z * bl.y;
        }
      #endif
      float lie = up + held + (w2.g - 0.5) * 0.16 + (w1.b - 0.5) * 0.14 + (big - 0.5) * 0.3 + 0.05 * smoothstep(80.0, 400.0, y); // how well snow holds here
      float cover = rocky ? smoothstep(0.55, 0.64, lie) : 1.0;
      if (cover < 1.0) {
        rock = vec3(0.0); if (sx) rock += TX(tCC, ux, zy, 1.0 / 13.0).rgb * bl.x; if (sz) rock += TX(tCC, uz, xy, 1.0 / 13.0).rgb * bl.y;
        #ifdef P_FAR
          vec3 rb = vec3(0.0); if (sx) rb += TX(tCC, ux * 0.16 + 0.4, zy, 0.0123).rgb * bl.x; if (sz) rb += TX(tCC, uz * 0.16 + 0.7, xy, 0.0123).rgb * bl.y; rock *= mix(vec3(1.0), rb / pMean(tCC), 0.7);
        #endif
        rock *= vec3(0.82, 0.96, 1.12) * mix(vec3(0.5, 0.51, 0.54), vec3(0.95, 0.93, 0.91), pNoise(vec2((wp.x + wp.z) / 11.0, y / 45.0)) * 0.6 + w2.b * 0.4);
      }
      // ---- snow, at two sizes, bluer in the hollows
      vec2 un = wp.xz / 8.5; vec3 snow = vec3(0.8), sn = vec3(0.0, 0.0, 0.75); vec2 sl = vec2(0.0);
      if (cover > 0.0) {
        snow = pMean(tNC); if (away < 260.0) snow = mix(snow, TX(tNC, un, xz, 1.0 / 8.5).rgb, 0.7);
        #ifdef P_FAR
          snow *= mix(vec3(1.0), TX(tNC, un.yx * 0.19 + 0.4, zx, 0.02235).rgb / pMean(tNC), 0.5);
        #endif
        snow *= mix(vec3(0.88, 0.93, 1.01), vec3(1.03), smoothstep(0.25, 0.7, w1.g * 0.5 + w2.b * 0.5));
        #ifdef P_DETAIL
          if (away < 260.0) { sn = pUnpack(TX(tNN, un, xz, 1.0 / 8.5)); sl = sn.xy; }
          #ifdef P_FAR
            sl = sl * 0.7 + pUnpack(TX(tNN, un.yx * 0.19 + 0.4, zx, 0.02235)).yx * 0.9;
          #endif
        #endif
      }
      // ---- loose stones showing through at the foot of the cliffs
      float stony = cover * smoothstep(0.88, 0.76, up) * smoothstep(0.5, 0.66, w2.g * 0.6 + w1.g * 0.4) * 0.85; vec3 gn = vec3(0.0, 0.0, 1.0); vec2 ug = wp.zx / 6.0;
      vec3 scree = vec3(0.2);
      if (stony > 0.0) { scree = TX(tGC, ug, zx, 1.0 / 6.0).rgb;
        #ifdef P_DETAIL
          gn = pUnpack(TX(tGN, ug, zx, 1.0 / 6.0));
        #endif
        stony *= smoothstep(0.75, 0.35, abs(gn.x) + abs(gn.y) + w2.r * 0.4) * 0.6 + 0.25; }
      vec3 grd = mix(snow, scree, stony * 0.7);
      // ---- spruce forest seen from afar: up close the trees are real ones
      float wood = smoothstep(0.46, 0.56, big + 0.3 * (w1.g - 0.5) + 0.12 * (w2.g - 0.5)) * smoothstep(12.0, 40.0, y) * smoothstep(300.0, 210.0, y + (w1.b - 0.5) * 90.0) * smoothstep(0.5, 0.62, up) * smoothstep(150.0, 330.0, away);
      vec3 fn = vec3(0.0);
      if (wood * cover > 0.0) { vec2 uf = wp.xz / 96.0 + w1.rg * 0.03; vec3 tr = mix(TX(tFC, uf, xz, 1.0 / 96.0).rgb, TX(tFC, uf.yx * 0.37 + 0.2, zx, 0.0039).rgb, 0.35) * vec3(1.15, 1.2, 1.3); grd = mix(grd, tr, wood * 0.92);
        #ifdef P_DETAIL
          fn = pUnpack(TX(tFN, uf, xz, 1.0 / 96.0));
        #endif
      }
      col = mix(rock, grd, cover);
      #ifdef P_DETAIL
        #ifdef P_FAR
          // ice crystals: a few of them flash at the eye, others as it moves
          float near = smoothstep(42.0, 6.0, away);
          if (near > 0.0) { vec3 V = normalize(cameraPosition - wp); vec2 q = wp.xz * 21.0; float h = pHash(floor(q)), k = fract(h * 91.7 + dot(V, vec3(13.1, 17.7, 11.3))); col += vec3(1.6) * step(0.965, k) * step(0.55, h) * smoothstep(0.32, 0.1, length(fract(q) - 0.5)) * near * cover * (1.0 - stony); }
        #endif
        vec3 dn = vec3(sl.x, 0.0, sl.y) * 0.55; dn = mix(dn, vec3(gn.y, 0.0, gn.x), stony * 0.7); dn = mix(dn, vec3(fn.x, 0.0, fn.y) * 1.3, wood);
        pN = mix(rn * 1.15, dn, cover); pRough = mix(rr, mix(sn.z, 1.0, max(stony, wood)), cover);
      #endif`,
  });

  // timber or masonry, laid over a building by its position. snow: how much lies on whatever faces the sky
  G.pbrBuilt = (S, name, { size = 3, tint = 0xffffff, snow = 1 } = {}) => G.pbrInject(new T.MeshStandardMaterial({ color: tint, roughness: 1, metalness: 0 }), S, {
    world: true, values: { pSize: size, pLie: snow }, uniforms: { tB: S.c(name), tBN: S.n(name), tNC: S.c('snow'), tW: S.wear() },
    surface: `
      vec3 b3 = pow(abs(wn), vec3(6.0)); b3 /= b3.x + b3.y + b3.z; vec3 w = texture2D(tW, (wp.xz + wp.y) / 17.0).rgb;
      col *= (texture2D(tB, wp.zy / pSize).rgb * b3.x + texture2D(tB, wp.xz / pSize).rgb * b3.y + texture2D(tB, wp.xy / pSize).rgb * b3.z) * (0.78 + 0.44 * w.g);
      #ifdef P_DETAIL
        vec3 a1 = pUnpack(texture2D(tBN, wp.zy / pSize)), a2 = pUnpack(texture2D(tBN, wp.xz / pSize)), a3 = pUnpack(texture2D(tBN, wp.xy / pSize));
        pN = vec3(0.0, a1.y, a1.x) * b3.x + vec3(a2.x, 0.0, a2.y) * b3.y + vec3(a3.x, a3.y, 0.0) * b3.z; pRough = a1.z * b3.x + a2.z * b3.y + a3.z * b3.z;
      #endif
      float lie = smoothstep(0.5, 0.75, wn.y + (w.g - 0.5) * 0.4) * pLie + smoothstep(0.62, 0.8, w.g) * 0.3 * pLie * (1.0 - b3.y);
      col = mix(col, texture2D(tNC, wp.xz / 5.0).rgb, clamp(lie, 0.0, 1.0)); pN *= 1.0 - 0.8 * clamp(lie, 0.0, 1.0);`,
  });

  // a spruce: whorls of drooping boughs, long at the foot and short at the top. cards: boughs in the lowest whorl
  G.spruceTree = function (seed, { whorls = 18, cards = 9, R = 2.9, H = 13, big = 1, bent = true } = {}) {
    const r = G.rng(seed), leaf = [], v = new T.Vector3(), n = new T.Vector3();
    const trunk = new T.CylinderGeometry(0.03, 0.27, H * 0.97, 6, 1, true).translate(0, H * 0.485 - 0.4, 0);
    for (let k = 0; k < whorls; k++) {
      const t = k / (whorls - 1), y00 = H * (0.09 + 0.87 * Math.pow(t, 0.92)), len0 = (R * Math.pow(1 - t, 0.8) + 0.42) * (0.9 + 0.2 * r()), c = Math.max(3, Math.round(cards * (1 - 0.6 * t))), turn = r() * 6.283;
      for (let j = 0; j < c; j++) {
        const len = len0 * (0.8 + 0.35 * r()), wid = Math.min(len, 0.8 + len * 0.46) * big, th = turn + (j + (r() - 0.5) * 0.5) / c * 6.283, lift = -0.34 + 1.05 * t * t + (r() - 0.5) * 0.2, roll = (r() - 0.5) * 1.1;
        const y0 = y00 + (r() - 0.5) * (H / whorls) * 1.3 * (1 - t);
        const g = new T.PlaneGeometry(wid, len, 1, bent ? 2 : 1), p = g.attributes.position, nr = g.attributes.normal, col = new Float32Array(p.count * 3), cx = Math.cos(th), cz = Math.sin(th);
        for (let i = 0; i < p.count; i++) {
          const u = (p.getY(i) / len + 0.5), s = p.getX(i), out = u * len, droop = -0.16 * len * u * u; // the tip hangs under the snow
          const x = out * Math.cos(lift), y = y0 + out * Math.sin(lift) + droop + s * Math.sin(roll), side = s * Math.cos(roll);
          p.setXYZ(i, cx * x - cz * side, y, cz * x + cx * side);
          n.set(cx * (0.35 + 0.65 * u), 0.75, cz * (0.35 + 0.65 * u)).normalize(); nr.setXYZ(i, n.x, n.y, n.z);
          col.fill((0.34 + 0.66 * u) * (0.8 + 0.2 * t), i * 3, i * 3 + 3); // dark near the trunk
        }
        g.setAttribute('color', new T.BufferAttribute(col, 3)); leaf.push(g);
      }
    }
    return { fol: ADDONS.mergeGeometries(leaf), trunk: trunk.toNonIndexed() };
  };

  // the boughs: snow lies on top of them, underneath they are dark green
  G.pbrBough = (S) => {
    const m = G.pbrPlant(S, 'bough'); m.vertexColors = true; m.alphaTest = 0.4; m.roughness = 0.9; m.envMapIntensity = 0.5;
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 tx = vMapUv * 512.0; float lod = 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx)))); diffuseColor.a *= 1.0 + max(0.0, lod) * 0.25;
        vec3 g = normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition))); float top = (vec4(g, 0.0) * viewMatrix).y; // the side being looked at: does it face the sky?
        float white = smoothstep(0.25, 0.6, min(diffuseColor.r, diffuseColor.b)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.05, 0.035), white * smoothstep(0.12, -0.12, top)); }`)
      .replace('#include <color_fragment>', `{ float white = smoothstep(0.3, 0.65, diffuseColor.b); diffuseColor.rgb *= mix(vColor * vec3(1.15, 1.4, 1.1), vec3(1.0), white * 0.6); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); };
    m.customProgramCacheKey = () => 'bough'; return m;
  };
})();
