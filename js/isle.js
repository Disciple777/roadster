/* Volcano Island's realistic look, on top of js/pbr.js: basalt and jungle, streams of lava, the lava tube, palms (see docs/graphics/isle.md). */
(function () {
  const G = window.G, T = window.THREE;

  // moving lava, for any shader: masks tMag (R hot cracks, G how cold each plate is, B ropy folds), p in metres, dir the way it
  // flows, hot 0..1. Two copies slide along and take turns, so nothing ever stretches. Returns light in rgb, crust in a
  const FLOW = `
    vec4 lavaFlow(vec2 p, vec2 dir, float t, float hot, float size){
      vec3 m = vec3(0.0), big = texture2D(tMag, p / (size * 5.3) - dir * t * 0.012).rgb;
      for (int i = 0; i < 2; i++) { float f = fract(t * 0.045 + 0.5 * float(i)); m += texture2D(tMag, (p - dir * (f - 0.5) * size * 0.9) / size + 0.37 * float(i)).rgb * (1.0 - abs(2.0 * f - 1.0)); }
      float heat = clamp(m.r * (0.55 + 0.75 * hot) + (hot - 0.5) * 0.9 - m.g * 0.55 + (big.g - 0.5) * 0.9 + (m.b - 0.5) * 0.22 + 0.16, 0.0, 1.0);
      vec3 c = mix(vec3(0.05, 0.004, 0.001), vec3(1.5, 0.12, 0.012), smoothstep(0.05, 0.38, heat)); c = mix(c, vec3(4.6, 1.15, 0.12), smoothstep(0.32, 0.7, heat)); c = mix(c, vec3(5.6, 2.3, 0.36), smoothstep(0.74, 1.0, heat));
      return vec4(c * smoothstep(0.02, 0.3, heat), 1.0 - heat); }`;

  // where the lava runs: R how far inside a stream (0.5 = its edge, 16 m from 0 to 1), G how much of its glow falls here, B how hot it is there
  // lines: [x0, z0, x1, z1, half width at both ends, heat at both ends, glow only?]
  G.lavaMap = function (lines, box, N) {
    const sd = new Float32Array(N * N).fill(-99), gl = new Float32Array(N * N), ht = new Float32Array(N * N), px = box.z / N, pz = box.w / N, far = 52;
    for (const [x0, z0, x1, z1, w0, w1, h0, h1, only] of lines) {
      const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1, w = Math.max(w0, w1) + far;
      const a0 = Math.max(0, Math.floor((Math.min(x0, x1) - w - box.x) / px)), a1 = Math.min(N - 1, Math.ceil((Math.max(x0, x1) + w - box.x) / px)), b0 = Math.max(0, Math.floor((Math.min(z0, z1) - w - box.y) / pz)), b1 = Math.min(N - 1, Math.ceil((Math.max(z0, z1) + w - box.y) / pz));
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
        const x = box.x + (a + 0.5) * px, z = box.y + (b + 0.5) * pz, t = G.clamp(((x - x0) * dx + (z - z0) * dz) / l2, 0, 1), d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t), s = w0 + (w1 - w0) * t - d, k = b * N + a, h = h0 + (h1 - h0) * t;
        if (!only && s > sd[k]) { sd[k] = s; ht[k] = h; } gl[k] = Math.max(gl[k], Math.exp(Math.min(0, s) / 11) * h * (s < -far + 6 ? Math.max(0, (s + far) / 6) : 1));
      }
    }
    const d = new Uint8Array(N * N * 4); for (let k = 0; k < N * N; k++) { d[k * 4] = G.clamp(sd[k] / 16 + 0.5, 0, 1) * 255; d[k * 4 + 1] = G.clamp(gl[k], 0, 1) * 255; d[k * 4 + 2] = ht[k] * 255; d[k * 4 + 3] = 255; }
    const t = new T.DataTexture(d, N, N); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t;
  };

  // the island: coral sand at the sea, jungle on the lower slopes, basalt columns and clinker where it is steep, black ash and
  // red cinder above, yellow sulphur round the crater, and the streams of lava with the light they throw
  G.pbrIsland = function (S, { map, box, vent, time }) {
    const m = G.pbrInject(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: T.DoubleSide }), S, {
      world: true,
      uniforms: { tCC: S.c('cliff'), tCN: S.n('cliff'), tAC: S.c('aa'), tAN: S.n('aa'), tSC: S.c('sand'), tSN: S.n('sand'), tGC: S.c('grass'), tGN: S.n('grass'), tFC: S.c('canopy'), tFN: S.n('canopy'), tW: S.wear(), tMag: S.mask('magma'), tLava: map },
      surface: `
      vec3 w1 = texture2D(tW, wp.xz / 173.0).rgb, w2 = texture2D(tW, wp.xz / 37.0 + 0.31).rgb;
      vec3 dX = dFdx(wp), dY = dFdy(wp), face = cross(dX, dY); // each spot only reads the textures it shows
      float away = length(wp - cameraPosition), y = wp.y, up = abs(wn.y); up = min(up, mix(up, abs(face.y) / max(length(face), 1e-9), 0.5));
      #define ASHY(c) mix(vec3(dot(c, vec3(0.4, 0.5, 0.1))) * vec3(1.03, 1.0, 0.98), c, 0.14)
      #define TX(t, p, sw, k) textureGrad(t, p, dX.sw * (k), dY.sw * (k))
      float big = pNoise(wp.xz / 310.0) * 0.6 + pNoise(wp.xz / 95.0 + 7.0) * 0.4;
      vec2 cq = wp.xz - uVent.xz; float cr = length(cq), ang = atan(cq.y, cq.x); vec2 down = cq / max(cr, 1.0);
      // ---- how high the jungle gets: old flows reach down through it like fingers
      float finger = pNoise(vec2(ang * 7.0 + w1.g * 0.5, cr / 420.0)) * 0.65 + pNoise(vec2(ang * 19.0, cr / 160.0 + 3.0)) * 0.35;
      float yy = y + (finger - 0.42) * 150.0 + (w1.g - 0.5) * 46.0 + (w2.g - 0.5) * 18.0, ash = smoothstep(112.0, 150.0, yy);
      vec2 lq = (wp.xz - uBox.xy) / uBox.zw; vec3 L = min(lq.x, lq.y) < 0.0 || max(lq.x, lq.y) > 1.0 ? vec3(0.0) : texture2D(tLava, lq).rgb;
      ash = max(ash, smoothstep(0.12, 0.5, L.g + (w2.g - 0.5) * 0.4)); // nothing grows beside the lava
      // ---- rock, from two sides: columns low down, clinker higher up and in between
      vec2 bl = pow(abs(wn.xz) + 0.001, vec2(6.0)); bl /= bl.x + bl.y; bl = smoothstep(0.06, 0.94, bl); bool sx = bl.x > 0.0, sz = bl.y > 0.0;
      float run = wp.x + wp.z, sway = (pNoise(vec2(run / 60.0, y / 44.0)) - 0.5) * 5.0; vec2 ux = vec2(wp.z + sway, y) / 13.0, uz = vec2(wp.x + sway, y) / 13.0, ax = vec2(wp.z, y) / 8.0, az = vec2(wp.x, y) / 8.0;
      float rub = max(smoothstep(0.5, 0.6, pNoise(vec2(run / 47.0, y / 15.0)) * 0.6 + w2.g * 0.28 + w1.g * 0.16), ash);
      bool rocky = up < 0.94; vec3 rock = vec3(0.05), rn = vec3(0.0); float rr = 0.9, held = 0.0;
      #ifdef P_DETAIL
        if (rocky) {
          vec3 nx = vec3(0.0, 0.0, 0.85), nz = nx, mx = nx, mz = nx; bool fine = away < 460.0;
          if (rub < 1.0 && fine) { if (sx) nx = pUnpack(TX(tCN, ux, zy, 1.0 / 13.0)); if (sz) nz = pUnpack(TX(tCN, uz, xy, 1.0 / 13.0)); }
          if (rub > 0.0) { if (sx) mx = pUnpack(TX(tAN, ax * 0.42, zy, 0.0525)); if (sz) mz = pUnpack(TX(tAN, az * 0.42, xy, 0.0525)); }
          nx = mix(nx, mx, rub); nz = mix(nz, mz, rub); rn = vec3(nz.x * bl.y, nx.y * bl.x + nz.y * bl.y, nx.x * bl.x) * 1.2; rr = nx.z * bl.x + nz.z * bl.y; held = rn.y * 0.4;
        }
      #endif
      float lie = up + held + (w2.g - 0.5) * 0.24 + (big - 0.5) * 0.25, cover = rocky ? smoothstep(0.62, 0.74, lie) : 1.0;
      if (cover < 1.0) {
        rock = vec3(0.0); if (rub < 1.0) { if (sx) rock += TX(tCC, ux, zy, 1.0 / 13.0).rgb * bl.x; if (sz) rock += TX(tCC, uz, xy, 1.0 / 13.0).rgb * bl.y; rock = mix(vec3(dot(rock, vec3(0.3, 0.6, 0.1))), rock, 0.7) * 1.05; }
        if (rub > 0.0) { vec3 a = vec3(0.0); if (sx) a += TX(tAC, ax * 0.42, zy, 0.0525).rgb * bl.x; if (sz) a += TX(tAC, az * 0.42, xy, 0.0525).rgb * bl.y; rock = mix(rock, ASHY(a) * 2.0, rub); }
        rock *= mix(vec3(0.7, 0.72, 0.76), vec3(1.3, 1.25, 1.2), pNoise(vec2(run / 38.0, y / 26.0)) * 0.6 + w2.b * 0.4);
        rock = mix(rock, vec3(0.05, 0.1, 0.02), smoothstep(0.4, 0.62, lie + w1.r * 0.1) * 0.75 * (1.0 - ash) * smoothstep(1.5, 6.0, y)); // creepers
      }
      // ---- the ground
      vec2 ug = wp.xz / 2.3, us = wp.xz / 4.2, ua = wp.xz / 7.0; vec3 grd = vec3(0.1), gn = vec3(0.0, 0.0, 1.0), sn = gn, an = gn, fn = vec3(0.0);
      float shore = smoothstep(3.6, 1.7, y + (w2.g - 0.5) * 4.5 + (w1.g - 0.5) * 3.0) * (1.0 - ash);
      if (cover > 0.0) {
        if (shore < 1.0 && ash < 1.0) { // jungle floor: thick grass, moss and dark leaf litter
          vec3 g = pMean(tGC); if (away < 200.0) g = mix(g, TX(tGC, ug, xz, 1.0 / 2.3).rgb, mix(1.0, 0.25, smoothstep(30.0, 200.0, away)));
          g *= mix(vec3(1.15, 1.75, 0.9), vec3(2.2, 2.7, 1.5), smoothstep(0.3, 0.75, w1.g * 0.45 + w2.b * 0.3 + big * 0.3)); g = mix(g, vec3(0.05, 0.034, 0.018) * (0.7 + w2.b), smoothstep(0.6, 0.76, w2.g * 0.7 + w1.b * 0.36) * 0.6);
          grd = g * 0.72;
          float dense = smoothstep(0.24, 0.42, big * 0.5 + w2.b * 0.3 + w1.g * 0.2) * smoothstep(9.0, 45.0, away) * smoothstep(2.0, 5.0, y); vec2 uu = wp.zx / 19.0 + w1.gb * 0.1; // leafy undergrowth between the trees
          if (dense > 0.0) { grd = mix(grd, TX(tFC, uu, zx, 1.0 / 19.0).rgb * mix(vec3(0.55, 0.95, 0.42), vec3(1.15, 1.5, 0.7), w2.g * 0.6 + w1.b * 0.4), dense * 0.88);
            #ifdef P_DETAIL
              vec3 u3 = pUnpack(TX(tFN, uu, zx, 1.0 / 19.0)); fn = vec3(u3.y, u3.x, u3.z) * dense * 0.8;
            #endif
          }
          // the woods seen from afar: up close the trees are real ones
          float wood = smoothstep(0.3, 0.44, big + 0.3 * (w1.g - 0.5)) * smoothstep(4.0, 12.0, y), crowns = smoothstep(110.0, 260.0, away);
          if (wood * crowns > 0.0) { vec2 uf = wp.xz / 62.0 + w1.rg * 0.03; vec3 tr = mix(TX(tFC, uf, xz, 1.0 / 62.0).rgb, TX(tFC, uf.yx * 0.37 + 0.2, zx, 0.006).rgb, 0.35) * mix(vec3(0.75, 1.15, 0.7), vec3(1.5, 1.6, 0.9), w2.g * 0.6 + w1.r * 0.4); grd = mix(grd, tr, wood * crowns * 0.95);
            #ifdef P_DETAIL
              fn = mix(fn, pUnpack(TX(tFN, uf, xz, 1.0 / 62.0)), wood * crowns);
            #endif
          }
        }
        if (ash > 0.0) { // black ash and clinker, red cinder towards the top, sulphur at the crater
          vec3 a = ASHY(TX(tAC, ua, xz, 1.0 / 7.0).rgb);
          #ifdef P_FAR
            a *= mix(vec3(1.0), TX(tAC, ua.yx * 0.13 + 0.4, zx, 0.0186).rgb / pMean(tAC), 0.5);
          #endif
          a *= mix(vec3(1.0, 1.0, 1.06), vec3(2.4, 2.1, 1.95), w1.b * 0.5 + w2.g * 0.5);
          float red = smoothstep(0.45, 0.7, finger * 0.7 + w1.g * 0.35) * smoothstep(170.0, 300.0, y); a = mix(a, vec3(0.13, 0.042, 0.026) * (0.6 + 0.8 * w2.b), red * 0.5);
          float rim = smoothstep(210.0, 130.0, cr) * smoothstep(0.52, 0.7, w2.g * 0.6 + w1.g * 0.45); a = mix(a, vec3(0.34, 0.29, 0.075) * (0.6 + 0.7 * w2.b), rim * 0.65);
          grd = mix(grd, a, ash);
        }
        if (shore > 0.0) { vec3 s = TX(tSC, us, xz, 1.0 / 4.2).rgb; s *= mix(vec3(0.86, 0.84, 0.82), vec3(1.12, 1.1, 1.08), w2.b * 0.5 + w1.g * 0.5); s = mix(s, vec3(0.16, 0.11, 0.06), smoothstep(0.66, 0.8, w2.g * 0.6 + w1.b * 0.42) * 0.35 * smoothstep(0.0, 1.0, y)); grd = mix(grd, s, shore); }
      }
      col = mix(rock, grd, cover);
      float tide = smoothstep(0.1, -1.5, y + (w2.g - 0.5) * 0.9); col *= mix(1.0, 0.62, tide * cover) * mix(1.0, 0.45, tide * (1.0 - cover)); // wet at the edge of the sea
      #ifdef P_DETAIL
        if (cover > 0.0 && away < 240.0) { if (shore < 1.0 && ash < 1.0 && away < 110.0) gn = pUnpack(TX(tGN, ug, xz, 1.0 / 2.3)); if (shore > 0.0) sn = pUnpack(TX(tSN, us, xz, 1.0 / 4.2)); }
        if (cover > 0.0 && ash > 0.0) { an = pUnpack(TX(tAN, ua, xz, 1.0 / 7.0)); vec3 a2 = pUnpack(TX(tAN, ua.yx * 0.13 + 0.4, zx, 0.0186)); an.xy = an.xy * 0.8 + a2.yx * 1.1; }
        vec3 dn = vec3(gn.x, 0.0, gn.y) * smoothstep(110.0, 25.0, away) + vec3(fn.x, 0.0, fn.y) * 1.3; dn = mix(dn, vec3(an.x, 0.0, an.y), ash); dn = mix(dn, vec3(sn.x, 0.0, sn.y) * 0.8, shore);
        pN = mix(rn, dn, cover); pRough = mix(rr, mix(1.0, sn.z, shore), cover); pRough = mix(pRough, 0.32, tide * 0.8);
      #endif
      // ---- lava
      if (L.g > 0.003) {
        float in1 = smoothstep(-0.8, 1.6, (L.r - 0.5) * 16.0 + (w2.g - 0.5) * 7.0 + (pNoise(wp.xz / 5.0) - 0.5) * 3.0) * step(0.02, L.r);
        if (in1 > 0.0) { vec4 f = lavaFlow(wp.xz, down, uT, L.b * (0.55 + 0.45 * smoothstep(0.0, 5.0, (L.r - 0.5) * 16.0)), 11.0); pGlow += f.rgb * in1; col = mix(col, vec3(0.012), in1); pRough = mix(pRough, 0.7, in1); }
        pGlow += (col * 1.6 + 0.012) * vec3(1.0, 0.2, 0.03) * L.g * L.g * 3.2 * (1.0 - in1) * (0.92 + 0.08 * sin(uT * 2.3 + wp.x * 0.05));
      }`,
    });
    const f = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => { f(sh); Object.assign(sh.uniforms, { uT: time, uBox: { value: box }, uVent: { value: vent } });
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform float uT; uniform vec4 uBox; uniform vec3 uVent; vec3 pGlow = vec3(0.0);\n${FLOW}\nvoid main() {`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pGlow;'); };
    return m;
  };

  // a lake or river of lava lying flat. dir: the way it flows. The attribute side runs -1..1 from bank to bank (without it: no banks)
  G.pbrLava = function (S, { time, dir, hot = 0.7, size = 13, bright = 1 }) {
    const m = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, toneMapped: false });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { tMag: { value: S.mask('magma') }, uT: time, uDir: { value: dir }, uK: { value: new T.Vector3(hot, size, bright) } });
      sh.vertexShader = 'attribute float side; varying float vSide; varying vec2 vQ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSide = side; vQ = (modelMatrix * vec4(position, 1.0)).xz;');
      sh.fragmentShader = 'uniform sampler2D tMag; uniform float uT; uniform vec2 uDir; uniform vec3 uK; varying float vSide; varying vec2 vQ;\n' + FLOW + sh.fragmentShader.replace('#include <color_fragment>', `
        float bank = smoothstep(0.62, 1.0, abs(vSide) + (texture2D(tMag, vQ / 21.0).g - 0.5) * 0.5); vec4 f = lavaFlow(vQ, uDir, uT, uK.x * (1.0 - 0.8 * bank), uK.y);
        diffuseColor.rgb = (f.rgb * (1.0 - 0.9 * bank) + vec3(0.02, 0.008, 0.005)) * uK.z;`);
    };
    m.customProgramCacheKey = () => 'lava'; return m;
  };

  // lava thrown up: a torn, streaky column. uv: x round it, y 0..1 up
  G.pbrFountain = function (S, time) {
    const m = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, toneMapped: false, transparent: true, depthWrite: false });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { tW: { value: S.wear() }, uT: time });
      sh.vertexShader = 'varying vec3 vU;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vU = vec3(uv, length((modelMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));');
      sh.fragmentShader = 'uniform sampler2D tW; uniform float uT; varying vec3 vU;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
        float h = vU.y * vU.z; vec2 q = vec2(vU.x * 2.0, h / 34.0 - uT * 0.85); float a = texture2D(tW, q).g, b = texture2D(tW, q * vec2(3.0, 1.7) + vec2(0.3, -uT * 0.4)).g, k = a * 0.6 + b * 0.55;
        diffuseColor.rgb = mix(vec3(0.42, 0.022, 0.002), vec3(2.1, 0.34, 0.025), smoothstep(0.42, 0.78, k)); diffuseColor.a = smoothstep(0.34, 0.44, k - 0.26 * vU.y * vU.y) * smoothstep(1.0, 0.86, vU.y + 0.3 * (b - 0.5));`);
    };
    m.customProgramCacheKey = () => 'fountain'; return m;
  };

  // glowing lumps flying out of a point and falling back, all worked out on the graphics card. up: metres they reach, wide: how far out
  G.lavaSparks = function (count, { up, wide, time, size = 3, speed = 1, seed = 5 }) {
    const r = G.rng(seed), a = new Float32Array(count * 4), g = new T.BufferGeometry(); for (let k = 0; k < count; k++) a.set([r() * 6.283, Math.pow(r(), 0.7), r(), r()], k * 4);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('kind', new T.BufferAttribute(a, 4));
    const on = { value: 1 }, m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: time, uUp: { value: up }, uWide: { value: wide }, uSize: { value: size }, uFast: { value: speed }, uOn: on },
      vertexShader: `attribute vec4 kind; uniform float uT, uUp, uWide, uSize, uFast; varying float vA;
        void main(){ float T = sqrt(8.0 * uUp / 9.8), life = fract(uT * uFast / T + kind.z), t = life * 2.0 - 1.0, h = uUp * (0.35 + 0.65 * kind.w * kind.w); float burst = 0.6 + 0.4 * sin(floor(uT * uFast / T + kind.z) * 2.4);
          vec3 p = vec3(cos(kind.x) * kind.y * uWide * life, h * burst * (1.0 - t * t), sin(kind.x) * kind.y * uWide * life); vA = 1.0 - life * 0.75; vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uSize * (0.4 + kind.w) * projectionMatrix[1][1] * 540.0 / -v.z, 1.5, 60.0); }`,
      fragmentShader: `uniform float uOn; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(mix(vec3(1.6, 0.12, 0.01), vec3(6.0, 2.2, 0.35), vA) * smoothstep(1.0, 0.2, d) * uOn, 1.0); }` });
    const p = new T.Points(g, m); p.frustumCulled = false; p.userData.on = on; return p;
  };

  // the inside of the lava tube: clinker with the last heat still in its cracks, most of it near the floor
  G.pbrTube = function (S, time) {
    const m = G.pbrInject(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: T.DoubleSide }), S, {
      uniforms: { tAC: S.c('aa'), tAN: S.n('aa'), tW: S.wear(), tMag: S.mask('magma') },
      surface: `
      vec3 w = texture2D(tW, uv / 23.0).rgb; vec2 q = uv.yx / 6.0; col = texture2D(tAC, q).rgb; col = mix(vec3(dot(col, vec3(0.4, 0.5, 0.1))), col, 0.35) * (1.7 + 1.8 * w.g);
      float low = pHigh.x, hot = texture2D(tMag, uv / 9.0).r * smoothstep(0.35, 0.7, w.g * 0.6 + w.b * 0.25 + (1.0 - low) * 0.34), beat = 0.8 + 0.2 * sin(uT * 0.9 + uv.y * 0.12);
      pGlow = mix(vec3(1.4, 0.12, 0.01), vec3(5.0, 1.5, 0.2), smoothstep(0.55, 0.95, hot)) * smoothstep(0.3, 0.75, hot) * smoothstep(0.95, 0.1, low) * beat;
      pGlow += (col + 0.01) * vec3(1.0, 0.36, 0.13) * (0.95 * exp(-low * 5.0) + 0.55 * exp(-abs(low - 0.55) * 7.0) + 0.06); // the glow of the floor, and of the lamps
      #ifdef P_DETAIL
        vec3 n = pUnpack(texture2D(tAN, q)); pN = vec3(n.yx * 0.9, 0.0); pRough = n.z;
      #endif`,
    });
    const f = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => { f(sh); sh.uniforms.uT = time; sh.vertexShader = 'attribute float high; varying float vHigh;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHigh = high;');
      sh.fragmentShader = 'uniform float uT; varying float vHigh; vec2 pHigh; vec3 pGlow = vec3(0.0);\n' + sh.fragmentShader.replace('void main() {', 'void main() { pHigh = vec2(vHigh);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pGlow;'); };
    return m;
  };

  // a coconut palm, 11 m tall: a leaning ringed trunk and a crown of folded, drooping fronds, dead ones hanging under it. light: for far away
  G.palmTree = function (seed, light) {
    const r = G.rng(seed), H = 11, lean = 1.1 + r() * 1.3, bend = (y) => lean * Math.pow(y / H, 1.8), rows = light ? 3 : 7;
    const trunk = [new T.CylinderGeometry(0.17, 0.27, H, light ? 4 : 7, rows, true).translate(0, H / 2, 0)];
    { const p = trunk[0].attributes.position; for (let v = 0; v < p.count; v++) { const y = p.getY(v), foot = 1 + 0.75 * Math.exp(-y * 1.6); p.setX(v, p.getX(v) * foot + bend(y)); p.setZ(v, p.getZ(v) * foot); } trunk[0].computeVertexNormals(); }
    if (!light) for (let k = 0; k < 5; k++) trunk.push(new T.OctahedronGeometry(0.19, 0).translate(bend(H) + Math.cos(k * 1.26) * 0.32, H - 0.35 - 0.12 * (k % 2), Math.sin(k * 1.26) * 0.32));
    const pos = [], uv = [], nor = [], col = [], idx = [], n = light ? 9 : 19, seg = light ? 2 : 6, v = new T.Vector3();
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), th = k * 2.39996 + r() * 0.4, dead = !light && k < 3, rise = dead ? -1.15 : -0.35 + 1.45 * t + (r() - 0.5) * 0.25, len = (dead ? 3.2 : 4.9 - 1.1 * t) * (0.9 + 0.2 * r()), wide = (light ? 1.3 : 0.84) * (dead ? 0.7 : 1), droop = dead ? 0.35 : 1.0 + 0.5 * r(), base = pos.length / 3;
      const cx = Math.cos(th), cz = Math.sin(th); let x = 0.12, y = H - 0.05 + 0.25 * t, a = rise;
      for (let i = 0; i <= seg; i++) {
        const f = i / seg, w = wide, fold = 0.32 + 0.35 * f; if (i) { a -= droop * 1.5 / seg * (0.5 + f); x += Math.cos(a) * len / seg; y += Math.sin(a) * len / seg; }
        for (const s of [-1, 0, 1]) {
          pos.push(bend(H) + cx * x - cz * s * w * Math.cos(fold), y - Math.abs(s) * w * Math.sin(fold), cz * x + cx * s * w * Math.cos(fold)); uv.push(0.5 + s * 0.5, f);
          v.set(cx * (0.35 + 0.4 * f) - cz * s * 0.35, 0.95 - 0.35 * f, cz * (0.35 + 0.4 * f) + cx * s * 0.35).normalize(); nor.push(v.x, v.y, v.z);
          const c = (0.62 + 0.38 * f) * (0.72 + 0.28 * t); if (dead) col.push(c * 1.5, c * 0.75, c * 0.5); else col.push(c, c, c);
        }
        if (i) for (const s of [0, 1]) { const q = base + (i - 1) * 3 + s; idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
      }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    return { fol: g, trunk: ADDONS.mergeGeometries(trunk.map((q) => q.toNonIndexed())) };
  };
  G.pbrPalmTrunk = (S) => G.pbrInject(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), S, {
    su: 1.6, sv: 11, uniforms: { tC: S.c('concrete'), tW: S.wear() },
    surface: `vec3 k = texture2D(tC, uv / 2.0).rgb / pMean(tC), w = texture2D(tW, uv / 5.0).rgb; float t = fract(uv.y * 4.2 + w.g * 0.5), ring = smoothstep(0.0, 0.16, t) * smoothstep(1.0, 0.7, t); col = vec3(0.23, 0.175, 0.125) * k * (0.5 + 0.6 * ring) * (0.75 + 0.5 * w.b);`,
  });

  // a roof with four slopes and a short ridge, 1 by 1 by 1, standing on y 0
  G.hipRoof = function () {
    const a = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], [0, 1, -0.2], [0, 1, 0.2]], f = [[1, 0, 4], [3, 2, 5], [0, 3, 5], [0, 5, 4], [2, 1, 4], [2, 4, 5], [0, 1, 2], [0, 2, 3]];
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(f.flatMap((t) => t.flatMap((i) => a[i])), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(f.length * 6), 2)); g.computeVertexNormals(); return g;
  };
})();
