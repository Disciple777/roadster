/* The city's realistic look, on top of js/pbr.js (see docs/graphics/city.md):
   - lamplight: a small map says where the two nearest street lamps are, so any surface can work out its own light (cityLamp)
   - a wet road that mirrors the real street: both sides are photographed once into a long strip (bake) and the road looks rays up in it
   - facades of brick, cut stone and glass with recessed windows and rooms behind them; shops with names; neon signs */
(function () {
  const G = window.G, T = window.THREE;
  const HEAD = 8.8, CELL = 3, TALL = 64; // height of the lamps; metres per spot of the lamp map; metres of facade in the strip
  const U = { tLamps: { value: null }, tLampY: { value: null }, uLampBox: { value: new T.Vector4(0, 0, 1, 1) }, uLampCol: { value: new T.Color(0) }, uGlowCol: { value: new T.Color(0) }, tStripR: { value: null }, tStripL: { value: null }, uLap: { value: 1 } };
  G.streetU = U;

  // on the skyway the road under each lamp has a height of its own (tLampY)
  const decks = () => G.TRACK && G.TRACK.theme === 'skyway', high = (s) => (decks() ? s.replace('uniform sampler2D tLamps;', 'uniform sampler2D tLamps, tLampY;').replace('float e = 0.0;', 'float e = 0.0; vec2 ly = textureLod(tLampY, q, 0.0).rg;').replace('8.8 - p.y', '8.8 + (i == 0 ? ly.x : ly.y) - p.y').replace('max(p.y, 0.0)', 'max(p.y - ly.x, 0.0)') : s);
  const LAMP = `
    uniform sampler2D tLamps; uniform vec4 uLampBox; uniform vec3 uLampCol, uGlowCol;
    vec3 cityLamp(vec3 p, vec3 n){
      vec2 q = (p.xz - uLampBox.xy) / uLampBox.zw; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec3(0.0);
      vec4 l = textureLod(tLamps, q, 0.0); float e = 0.0;
      for (int i = 0; i < 2; i++) { vec3 L = vec3((i == 0 ? l.xy : l.zw) - p.xz, ${HEAD.toFixed(1)} - p.y).xzy; float d2 = dot(L, L) + 7.0, d = sqrt(d2); e += 86.0 * max(dot(n, L), 0.0) / (d2 * d) * smoothstep(0.02, 0.4, L.y / d) * smoothstep(44.0, 26.0, d); }
      return uLampCol * e + uGlowCol * exp(-max(p.y, 0.0) / 13.0) * smoothstep(60.0, 20.0, distance(l.xy, p.xz)); // and what the whole street throws back
    }
`;

  // where the lamps are: for every spot of the city the two nearest ones
  G.streetLamps = function (track, list) {
    const pad = 60, x0 = track.minX - pad, z0 = track.minZ - pad, nx = Math.ceil((track.maxX - track.minX + 2 * pad) / CELL), nz = Math.ceil((track.maxZ - track.minZ + 2 * pad) / CELL), a = new Float32Array(nx * nz * 4).fill(1e5), best = new Float32Array(nx * nz * 2).fill(1e9), hs = new Float32Array(nx * nz * 2);
    for (const [lx, lz, ly = 0] of list) for (let j = Math.max(0, Math.floor((lz - z0 - 48) / CELL)); j < Math.min(nz, (lz - z0 + 48) / CELL); j++) for (let i = Math.max(0, Math.floor((lx - x0 - 48) / CELL)); i < Math.min(nx, (lx - x0 + 48) / CELL); i++) {
      const k = j * nx + i, d = (x0 + (i + 0.5) * CELL - lx) ** 2 + (z0 + (j + 0.5) * CELL - lz) ** 2;
      if (d < best[k * 2]) { hs[k * 2 + 1] = hs[k * 2]; hs[k * 2] = ly; best[k * 2 + 1] = best[k * 2]; a[k * 4 + 2] = a[k * 4]; a[k * 4 + 3] = a[k * 4 + 1]; best[k * 2] = d; a[k * 4] = lx; a[k * 4 + 1] = lz; } else if (d < best[k * 2 + 1]) { hs[k * 2 + 1] = ly; best[k * 2 + 1] = d; a[k * 4 + 2] = lx; a[k * 4 + 3] = lz; }
    }
    const t = new T.DataTexture(a, nx, nz, T.RGBAFormat, T.FloatType); t.needsUpdate = true; // nearest spot, exact positions: no blur to go wrong
    if (decks()) { const y = new T.DataTexture(hs, nx, nz, T.RGFormat, T.FloatType); y.needsUpdate = true; U.tLampY.value = y; }
    U.tLamps.value = t; U.uLampBox.value.set(x0, z0, nx * CELL, nz * CELL);
  };
  G.streetTod = (t) => { U.uLampCol.value.setRGB(1, 0.74, 0.46).multiplyScalar(t.lampPool * 3.5); U.uGlowCol.value.setRGB(1, 0.8, 0.62).multiplyScalar(t.lampPool * 0.3); };

  // lamplight on any material that stands in the street
  G.cityLit = function (m, gloss = 0) {
    const f = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, r) => { f.call(m, sh, r); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 vCp; varying vec3 vCn;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        { mat4 cM = modelMatrix;
        #ifdef USE_INSTANCING
          cM = modelMatrix * instanceMatrix;
        #endif
        vCp = (cM * vec4(transformed, 1.0)).xyz; vCn = mat3(cM) * normal; }`);
      sh.fragmentShader = 'varying vec3 vCp; varying vec3 vCn;\n' + high(LAMP) + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * cityLamp(vCp, normalize(vCn))' + (gloss ? ' * 0.3;' : ';') + (gloss ? ` { vec3 cR = reflect(normalize(vCp - cameraPosition), normalize(vCn)); vec4 cl = textureLod(tLamps, (vCp.xz - uLampBox.xy) / uLampBox.zw, 0.0);${decks() ? ' vec2 cy = textureLod(tLampY, (vCp.xz - uLampBox.xy) / uLampBox.zw, 0.0).rg;' : ''} for (int i = 0; i < 2; i++) { vec3 cL = vec3((i == 0 ? cl.xy : cl.zw) - vCp.xz, ${HEAD.toFixed(1)}${decks() ? ' + (i == 0 ? cy.x : cy.y)' : ''} - vCp.y).xzy; float cd = length(cL); totalEmissiveRadiance += uLampCol * ${gloss.toFixed(2)} * pow(max(dot(cR, cL / cd), 0.0), 260.0) * smoothstep(40.0, 10.0, cd); } }` : '')); };
    m.customProgramCacheKey = () => 'lit' + gloss + key + f.toString().length; m.userData.lit = true; return m;
  };

  G.streetCar = (group) => { if (U.tLamps.value) group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && !m.userData.lit) { G.cityLit(m, m.clearcoat ? 1.2 : 0.3); m.needsUpdate = true; } }); };

  // ---- the road and the pavement -------------------------------------------------------------------------------
  // side: 0 the road, 1 / -1 the pavement on the right / left. wide: metres across, len: metres per tile of the strip's uv
  const street = (S, { side, wide, len, mask }) => {
    const m = G.pbrInject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true }), S, {
      su: wide, sv: len, values: { pSide: side },
      uniforms: Object.assign({ tA: S.c(mask ? 'asphalt' : 'paving'), tAN: S.n(mask ? 'asphalt' : 'paving'), tW: S.wear() }, mask ? { tM: mask } : {}),
      surface: `
        vec3 w = texture2D(tW, uv / 23.0).rgb, w2 = texture2D(tW, uv.yx / 71.0 + 0.2).rgb;
        ${mask ? `vec3 a = texture2D(tA, uv / 2.6).rgb, k = texture2D(tM, uv / vec2(${wide.toFixed(3)}, ${len.toFixed(3)})).rgb;
        float lum = a.g / pMean(tA).g; a = mix(pMean(tA), a, 0.75);
        col = a * vec3(0.8, 0.86, 0.95) * (0.62 + 0.5 * w2.g); col *= 1.0 - 0.36 * k.g * (0.55 + 0.6 * w.b);
        // squares cut open and filled again, a shade darker or lighter
        vec2 pc = vec2(floor(uv.x / 3.6), floor(uv.y / 9.0)), pf = fract(uv / vec2(3.6, 9.0)); float ph = pHash(pc + 3.0), patchy = step(0.86, ph) * step(0.12, pf.x) * step(pf.x, 0.8) * step(0.1, pf.y) * step(pf.y, 0.3 + 0.6 * fract(ph * 37.0)); col *= 1.0 - 0.3 * patchy * smoothstep(110.0, 50.0, length(wp - cameraPosition));
        float crack = smoothstep(0.32, 0.62, w.r) * smoothstep(0.35, 0.6, w2.g) * 0.7; col *= 1.0 - 0.6 * crack;
        float paint = max(k.r, k.b) * smoothstep(0.36 - 0.16 * k.b, 0.66 - 0.16 * k.b, lum * 0.42 + w.g * 0.6) * (1.0 - 0.6 * crack);
        col = mix(col, mix(vec3(0.62, 0.62, 0.6), vec3(0.68, 0.38, 0.04), step(k.r, k.b - 0.1)) * (0.8 + 0.2 * lum), paint);
        float low = k.g * 0.12 + smoothstep(${(wide / 2 - 1.6).toFixed(2)}, ${(wide / 2 - 0.2).toFixed(2)}, abs(uv.x - ${(wide / 2).toFixed(2)})) * 0.16; // worn tracks and gutters hold water
        // a manhole now and then
        vec2 mh = vec2(uv.x - 1.8 - 3.6 * floor(6.0 * pHash(vec2(floor(uv.y / 37.0), 5.0))), mod(uv.y, 37.0) - 18.0); float ml = length(mh), lid = 1.0 - smoothstep(0.33, 0.35, ml); col = mix(col, vec3(0.045) * (1.0 + step(0.5, fract(mh.x * 9.0)) * step(0.5, fract(mh.y * 9.0))), lid); col *= 1.0 - 0.6 * smoothstep(0.03, 0.0, abs(ml - 0.36));`
        : `vec2 q = uv.yx / 3.6; vec3 a = texture2D(tA, q).rgb; float lum = 1.0, paint = 0.0, lid = 0.0, low = 0.0; col = mix(pMean(tA), a, 0.85) * (0.7 + 0.55 * w2.g) * 0.8;`}
        float pool = smoothstep(0.49, 0.6, pNoise(uv / vec2(2.8, 12.0)) * 0.46 + pNoise(uv / vec2(0.9, 2.6) + 4.0) * 0.16 + w2.g * 0.3 + low - lum * 0.05);
        col *= 1.0 - 0.45 * pool;
        #ifdef P_DETAIL
          vec3 n = pUnpack(texture2D(tAN, ${mask ? 'uv / 2.6' : 'q'})); pN = vec3((${mask ? 'n.xy' : 'n.yx'}) * (1.0 - 0.5 * paint) * (1.0 - 0.93 * pool), 0.0);
        #endif
        pWet = pool; pLocal = uv;`,
    });
    const f = m.onBeforeCompile, key = m.customProgramCacheKey(), taps = S.detail ? 7 : 3;
    m.onBeforeCompile = (sh) => { f(sh); Object.assign(sh.uniforms, U, { uZen: G.skyU.uZen, uHor: G.skyU.uHor });
      sh.fragmentShader = `float pWet = 0.0; vec2 pLocal = vec2(0.0); uniform sampler2D tStripR, tStripL; uniform float uLap; uniform vec3 uZen, uHor;\n` + high(LAMP) + `
        vec4 strip(float sg, float s, float h, float lod){ vec2 q = vec2(s / uLap, h / ${TALL.toFixed(1)}); return h < 0.0 || h > ${TALL.toFixed(1)} ? vec4(0.0) : sg > 0.0 ? textureLod(tStripR, vec2(1.0 - q.x, q.y), lod) : textureLod(tStripL, q, lod); }
        ` + sh.fragmentShader.replace('#include <lights_fragment_maps>', '').replace('#include <emissivemap_fragment>', `{
        vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz), V = normalize(cameraPosition - vPwp);
        float lat = pSide == 0.0 ? pLocal.x - ${(wide / 2).toFixed(3)} : pSide * ${(G.ROAD_HALF + wide / 2).toFixed(3)} + (pLocal.x - ${(wide / 2).toFixed(3)}), F = ${(G.WALK_OUT + 1.5).toFixed(2)};
        vec3 lit = cityLamp(vPwp, wn);
        float px = ${(S.far ? 8192 : 4096).toFixed(1)} / uLap; // spots of the strip per metre
        for (int i = 0; i < 2; i++) { float sg = i == 0 ? 1.0 : -1.0, d = F - sg * lat; lit += (strip(sg, pLocal.y, 1.8, 4.0).rgb * 0.75 + strip(sg, pLocal.y, 9.0, 5.0).rgb * 0.5) * 1.5 * (d * 0.12 + 0.5) / (1.0 + d * d * 0.07); } // the light that falls out of the shops
        totalEmissiveRadiance += diffuseColor.rgb * lit;
        // the mirror: which way is across and which along, then where the ray meets the houses
        vec3 da = dFdx(vPwp), db = dFdy(vPwp); vec2 ua = dFdx(pLocal), ub = dFdy(pLocal); float det = ua.x * ub.y - ua.y * ub.x;
        if (abs(det) > 1e-14) {
          vec2 across = normalize((da.xz * ub.y - db.xz * ua.y) / det), along = normalize((db.xz * ua.x - da.xz * ub.x) / det);
          vec3 N = normalize(mix(vec3(0.0, 1.0, 0.0), wn, mix(0.3, 0.12, pWet))), R = reflect(-V, N); R.y = abs(R.y) + 0.002;
          float ra = dot(R.xz, across), rs = dot(R.xz, along), sg = ra < 0.0 ? -1.0 : 1.0, t = min((F * sg - lat) / (abs(ra) < 0.02 ? 0.02 * sg : ra), 420.0), s = pLocal.y + rs * t, h = R.y * t;
          float bend = smoothstep(60.0, 170.0, t); // far along the street a straight ray misses the curve: soften it there
          float blur = mix(mix(0.2, 0.012, pWet), 0.3, bend), foot = max(length(vec2(dFdx(vPwp.x), dFdy(vPwp.z))) * 0.6, blur * 0.22 * t) * px, lod = clamp(log2(max(foot, 1.0)), 0.0, 7.0), wide = blur * t * 0.9 + 0.02; vec4 c = vec4(0.0); float sum = 0.0;
          for (int i = 0; i < ${taps}; i++) { float k = (float(i) - ${((taps - 1) / 2).toFixed(1)}) / ${((taps - 1) / 2).toFixed(1)}, q = exp(-k * k * 1.6); c += strip(sg, s, max(h + k * wide * 1.5, 0.05), lod) * q; sum += q; } // wet tar smears lights upright
          c /= sum; vec3 sky = mix(uHor, uZen, smoothstep(0.0, 0.5, R.y));
          float f = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
          totalEmissiveRadiance += (c.rgb * min(1.0, 1.8 / max(max(c.r, c.g), max(c.b, 0.01))) + sky * (1.0 - c.a)) * min(f, 0.75) * mix(0.6, 1.0, pWet);
        } }`); };
    m.customProgramCacheKey = () => 'street' + key + (mask ? 1 : 0); return m;
  };
  G.pbrStreet = (S, mask, wide, len) => street(S, { side: 0, wide, len, mask });
  G.pbrPavement = (S, side, len) => street(S, { side, wide: G.WALK_OUT + 1.6 - G.ROAD_HALF, len }); // up to the walls of the houses

  // photographs both sides of the street, straight on and piece by piece, into two long pictures
  G.streetBake = function (game) {
    const { renderer: r, scene, track, Q } = game, W = Q.level >= 4 ? 8192 : 4096, H = W / 64, n = Q.level >= 4 ? 256 : 128, w = W / n, cam = new T.OrthographicCamera(-1, 1, TALL, 0, 0.1, 110), p = {}, at = new T.Vector3();
    for (const k of ['tStripR', 'tStripL']) if (!U[k].rt) { const rt = (U[k].rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter })); rt.texture.wrapS = T.RepeatWrapping; r.initRenderTarget(rt); U[k].value = rt.texture; }
    U.uLap.value = track.length;
    const was = { rt: r.getRenderTarget(), bg: scene.background, auto: r.autoClear, sh: r.shadowMap.autoUpdate, a: r.getClearAlpha(), c: r.getClearColor(new T.Color()) }, seen = scene.children.map((o) => o.visible), first = game.player ? game.player.pos : at;
    scene.children.forEach((o) => { if (!o.isLight && !(o.userData && o.userData.strip)) o.visible = false; });
    scene.background = null; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setClearColor(0, 0);
    for (const [k, sg] of [['tStripR', 1], ['tStripL', -1]]) {
      const rt = U[k].rt; rt.viewport.set(0, 0, W, H); rt.scissor.set(0, 0, W, H); rt.scissorTest = false; r.setRenderTarget(rt); r.clear(); rt.texture.generateMipmaps = false; rt.scissorTest = true;
      for (let i = 0; i < n; i++) {
        track.sample(((i + 0.5) / n) * track.length, p); const half = track.length / n / 2; cam.left = -half; cam.right = half; cam.updateProjectionMatrix();
        cam.position.set(p.x + p.rx * sg * 11, 0, p.z + p.rz * sg * 11); cam.lookAt(at.set(p.x + p.rx * sg * 40, 0, p.z + p.rz * sg * 40)); cam.updateMatrixWorld();
        const x = sg > 0 ? W - (i + 1) * w : i * w; rt.viewport.set(x, 0, w, H); rt.scissor.set(x, 0, w, H); if (i === n - 1) rt.texture.generateMipmaps = true; r.setRenderTarget(rt); r.render(scene, cam);
      }
    }
    scene.children.forEach((o, i) => { o.visible = seen[i]; }); scene.background = was.bg; r.shadowMap.autoUpdate = was.sh; r.autoClear = was.auto; r.setClearColor(was.c, was.a); r.setRenderTarget(was.rt);
  };

  // ---- names and neon -------------------------------------------------------------------------------------------
  const NAMES = ['CORNER BAKERY', 'NOODLE HOUSE', 'BLUE NOTE RECORDS', 'CITY PHARMACY', 'LUCKY DRY CLEAN', 'GOLDEN WOK', 'PAPER & INK', 'THE TAILOR', 'NIGHT OWL DINER', 'FRESH FLOWERS', 'BARBER', 'ESPRESSO', 'OPTICS', 'HARDWARE', 'PIZZA BY THE SLICE', 'SECOND HAND BOOKS',
    'CAMERA REPAIR', 'WINE & SPIRITS', 'SHOE DOCTOR', 'DELI', 'TOY WORKSHOP', 'LAUNDROMAT', 'TEA ROOM', 'GUITARS', 'MARKET', 'ORBIT CAFE', 'LOCKSMITH', 'VINTAGE', 'SUSHI', 'BIKE SHOP', 'JEWELLERY', 'GALLERY'];
  const names = () => G.canvasTexture(1024, 2048, (c, W, H) => { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const f = ['bold 44px Georgia', '600 46px Arial', 'bold italic 46px Georgia', '900 44px Arial Black, Arial']; NAMES.forEach((t, i) => { c.font = f[i % 4]; c.fillText(t, W / 2, (i + 0.5) * 64, W * 0.94); }); }, { srgb: false });
  const UPRIGHT = ['HOTEL', 'CINEMA', 'BAR', 'JAZZ', 'RAMEN', 'CLUB', 'DINER', 'PIZZA'], LEVEL = ['OPEN 24H', 'KARAOKE', 'COCKTAILS', 'ARCADE', 'PHARMACY', 'BILLIARDS', 'TATTOO', 'LIVE MUSIC'];
  // one picture: 8 upright signs above, 8 level ones below
  G.neonAtlas = () => G.canvasTexture(1024, 1024, (c, W, H) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const tube = (draw) => { for (const [w, a, b] of [[15, 0.1, 8], [8, 0.22, 4], [4, 0.95, 0]]) { c.lineWidth = w; c.strokeStyle = `rgba(255,255,255,${a})`; c.shadowBlur = b; c.shadowColor = '#fff'; draw(); } c.shadowBlur = 0; };
    UPRIGHT.forEach((t, i) => { const x = i * 128, n = t.length, st = 440 / n; c.font = `bold ${Math.min(74, st * 0.92)}px Arial`; tube(() => { c.strokeRect(x + 16, 16, 96, 480); for (let k = 0; k < n; k++) c.strokeText(t[k], x + 64, 36 + st * (k + 0.5)); }); });
    LEVEL.forEach((t, i) => { const x = (i % 2) * 512, y = 512 + (i >> 1) * 128; c.font = 'italic bold 68px Georgia'; tube(() => { c.strokeText(t, x + 256, y + 58, 460); c.beginPath(); c.moveTo(x + 50, y + 108); c.lineTo(x + 462, y + 108); c.stroke(); }); });
  }, { srgb: false });
  G.neonSpot = (up, i) => (up ? [i / 8, 0.5, 1 / 8, 0.5] : [(i % 2) / 2, 0.5 - ((i >> 1) + 1) / 8, 0.5, 1 / 8]);

  // ---- facades --------------------------------------------------------------------------------------------------
  // the same bays and floors as makeBuildingMaterial in js/city.js: aStyle = (0 glass, 1 brick, 2 stone, 3 ribbon windows; seed; floor height; bay width)
  G.cityFacade = function (tod, S) {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 }), u = (m.userData.u = { uLit: { value: 0 }, uWin: { value: 0 }, uSkyRef: { value: new T.Color() }, uDark: { value: 0 } });
    m.userData.setTod = (t) => { u.uLit.value = t.litRatio; u.uWin.value = t.win; u.uSkyRef.value.set(t.horizon).lerp(new T.Color(t.glow), 0.5); u.uDark.value = t.stars; }; m.userData.setTod(tod);
    const tx = { tBC: S.c('brick'), tBN: S.n('brick'), tSC: S.c('ashlar'), tSN: S.n('ashlar'), tKC: S.c('concrete'), tRC: S.c('roof'), tRN: S.n('roof'), tW: S.wear(), tName: names() };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, U); for (const k in tx) sh.uniforms[k] = { value: tx[k] };
      sh.vertexShader = 'attribute vec4 aStyle; varying vec3 vWPos; varying vec3 vWN; varying float vFaceU; flat varying vec3 vTan; flat varying vec4 vSty; flat varying vec2 vFaceWT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 bIM = modelMatrix * instanceMatrix; vWPos = (bIM * vec4(position, 1.0)).xyz; vWN = normalize(mat3(bIM) * normal);
        vec3 bS = vec3(length(bIM[0].xyz), length(bIM[1].xyz), length(bIM[2].xyz)); float sideX = step(0.5, abs(normal.x));
        vFaceU = mix((position.x + 0.5) * bS.x, (position.z + 0.5) * bS.z, sideX); vTan = sideX > 0.5 ? bIM[2].xyz / bS.z : bIM[0].xyz / bS.x;
        vFaceWT = vec2(mix(bS.x, bS.z, sideX), (bIM * vec4(0.0, 1.0, 0.0, 1.0)).y); vSty = aStyle;`);
      sh.fragmentShader = (S.detail ? '#define P_DETAIL\n' : '') + `
        uniform float uLit, uWin, uDark; uniform vec3 uSkyRef; ${Object.keys(tx).map((k) => `uniform sampler2D ${k};`).join(' ')}
        varying vec3 vWPos; varying vec3 vWN; varying float vFaceU; flat varying vec3 vTan; flat varying vec4 vSty; flat varying vec2 vFaceWT;
        vec3 bN = vec3(0.0), bLight = vec3(0.0); float bRough = 0.85, bMetal = 0.0;
        float bh21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
        float rectAA(vec2 f, vec4 r, vec2 aw){ vec2 a = smoothstep(r.xy - aw, r.xy + aw, f), b = 1.0 - smoothstep(r.zw - aw, r.zw + aw, f); return a.x*a.y*b.x*b.y; }
        float inR(vec2 f, vec4 r){ vec2 a = step(r.xy, f) * step(f, r.zw); return a.x * a.y; }
        // looks into a box behind the wall. p: where the eye enters (metres), d: its direction (z = inwards). returns which side it meets (0 back, 1 ceiling, 2 floor, 3 side) and where
        vec4 room(vec2 p, vec3 d, vec3 size){ vec3 t = vec3(((d.x > 0.0 ? size.x : 0.0) - p.x) / d.x, ((d.y > 0.0 ? size.y : 0.0) - p.y) / d.y, size.z / d.z); float k = min(t.x, min(t.y, t.z)); vec3 q = vec3(p, 0.0) + d * k; return vec4(q, k == t.z ? 0.0 : k == t.y ? (d.y > 0.0 ? 1.0 : 2.0) : 3.0); }
        ` + high(LAMP) + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 bn = normalize(vWN), wall = diffuseColor.rgb, eye = vWPos - cameraPosition; float sty = floor(vSty.x + 0.5), seed = vSty.y * 97.0, fh = vSty.z, bay = vSty.w, u = vFaceU, W = vFaceWT.x, top = vFaceWT.y, y = vWPos.y;
          const float gH = 4.6; vec2 gx = dFdx(vec2(u, y)), gy = dFdy(vec2(u, y)); vec3 wr0 = texture2D(tW, vec2(u + seed * 3.0, y) / 31.0).rgb;
          vec3 rx = dFdx(vWPos), ry = dFdy(vWPos);
          if (abs(bn.y) < 0.5) {
            float pier = sty == 1.0 ? 0.9 : (sty == 0.0 ? 0.3 : 0.6), nb = max(1.0, floor((W - 2.0 * pier) / bay + 0.5)), bw = (W - 2.0 * pier) / nb;
            vec2 g = vec2((u - pier) / bw, (y - gH) / fh), aw = (abs(gx) + abs(gy)) / vec2(bw, fh) * 0.7 + 1e-4; float far = smoothstep(0.18, 0.5, max(aw.x, aw.y));
            vec2 cell = floor(g), f = fract(g); float nFl = floor((top - 1.5 - gH) / fh), body = step(0.0, g.x) * step(g.x, nb) * step(0.0, g.y) * step(cell.y, nFl - 1.0);
            vec4 wr = sty == 0.0 ? vec4(0.02, 0.24, 0.98, 0.985) : sty == 1.0 ? vec4(0.27, 0.25, 0.73, 0.80) : sty == 2.0 ? vec4(0.2, 0.2, 0.8, 0.84) : vec4(-0.01, 0.30, 1.01, 0.86);
            vec3 d = vec3(dot(eye, vTan), eye.y, max(-dot(eye, bn), 1e-3)); d /= d.z; // one metre inwards
            float win = rectAA(f, wr, aw) * body, deep = sty == 1.0 ? 0.2 : sty == 2.0 ? 0.34 : sty == 3.0 ? 0.16 : 0.0;

            // ---- wall
            vec3 tint = wall; vec2 bt = vec2(0.0);
            if (win < 0.99 || sty == 0.0) {
              if (sty == 1.0) { vec2 q = vec2(u, y) / 2.4; wall = mix(vec3(dot(wall, vec3(0.3, 0.6, 0.1))), wall, 0.72) * textureGrad(tBC, q, gx / 2.4, gy / 2.4).rgb * 2.0;
                #ifdef P_DETAIL
                  vec3 n = textureGrad(tBN, q, gx / 2.4, gy / 2.4).rgb; bt = (n.xy * 2.0 - 1.0) * 1.1; bRough = n.z;
                #endif
              } else if (sty == 2.0) { vec2 q = vec2(u, y - gH) / vec2(3.6, fh); wall *= textureGrad(tSC, q, gx / 3.6, gy / fh).rgb * 1.75;
                #ifdef P_DETAIL
                  vec3 n = textureGrad(tSN, q, gx / 3.6, gy / fh).rgb; bt = (n.xy * 2.0 - 1.0) * 0.9; bRough = n.z;
                #endif
              } else if (sty == 3.0) { vec2 q = vec2(u / 1.2, y / fh * 2.0), pf = fract(q); vec2 pw = (abs(gx) + abs(gy)) / vec2(1.2, fh * 0.5) + 1e-4; float seam = 1.0 - rectAA(pf, vec4(0.012, 0.008, 0.988, 0.992), pw); wall *= mix(vec3(1.0), textureGrad(tKC, vec2(u, y) / 4.0, gx / 4.0, gy / 4.0).rgb * 2.6, 0.45) * (0.94 + 0.12 * bh21(floor(q) + seed)) * (1.0 - 0.45 * seam * (1.0 - far)); bRough = 0.5; bMetal = 0.25;
              } else { wall = mix(vec3(0.05, 0.065, 0.08), vec3(0.16, 0.17, 0.18), step(f.y, 0.07) * (1.0 - far)); bRough = 0.2; bMetal = 0.4; float ax = min(f.x, 1.0 - f.x) * bw; wall = mix(vec3(0.17, 0.18, 0.19), wall, mix(smoothstep(0.03, 0.05 + aw.x * bw, ax), 1.0, far)); }
              // stone round the windows of masonry, a sill below, a keystone above
              if (sty == 1.0 || sty == 2.0) { vec2 b = vec2(0.12 / bw, 0.14 / fh); float fr = max(rectAA(f, vec4(wr.x - b.x * 1.6, wr.y - b.y * 1.5, wr.z + b.x * 1.6, wr.y), aw), rectAA(f, vec4(wr.x - b.x, wr.w, wr.z + b.x, wr.w + b.y * 1.7), aw)) * body * (1.0 - far * 0.6); wall = mix(wall, vec3(0.5, 0.48, 0.44) * (0.75 + 0.4 * wr0.g), fr); bt *= 1.0 - fr; bt.y += fr * 0.25; }
              float band = (smoothstep(gH - 0.42, gH - 0.38, y) * step(y, gH) + step(top - 1.2, y)) * step(0.5, sty); wall = mix(wall, tint * 0.4 + 0.16, band * 0.7); bt *= 1.0 - band;
              wall *= mix(0.6, 1.0, smoothstep(0.0, 7.0, y)) * (0.68 + 0.5 * wr0.g) * (1.0 - 0.45 * smoothstep(0.5, 0.85, wr0.b)); // soot and rain
            }
            vec3 paint = wall, glow = vec3(0.0); float glass = 0.0, ao = 1.0;

            // ---- windows, set back into the wall
            if (win > 0.01 && y > gH) {
              vec2 q = f; float jamb = 0.0; if (deep > 0.0) { q = f + d.xy * deep / vec2(bw, fh); jamb = (1.0 - inR(q, sty == 3.0 ? vec4(-9.0, wr.y, 9.0, wr.w) : wr)) * (1.0 - far); }
              vec2 sz = (wr.zw - wr.xy) * vec2(bw, fh), wq = clamp((q - wr.xy) / (wr.zw - wr.xy), 0.0, 1.0), wm = wq * sz, em = min(wm, sz - wm), pw = aw * vec2(bw, fh);
              float office = sty == 1.0 ? 0.0 : 1.0, frame = 0.0; // sashes
              if (sty == 1.0) frame = max(1.0 - smoothstep(0.05, 0.05 + pw.x, em.x), max(1.0 - smoothstep(0.05, 0.05 + pw.y, em.y), 1.0 - smoothstep(0.03, 0.03 + pw.y, abs(wm.y - sz.y * 0.5))));
              else if (sty == 2.0) frame = max(1.0 - smoothstep(0.06, 0.06 + pw.x, em.x), max(1.0 - smoothstep(0.06, 0.06 + pw.y, em.y), max(1.0 - smoothstep(0.03, 0.03 + pw.x, abs(wm.x - sz.x * 0.5)), 1.0 - smoothstep(0.03, 0.03 + pw.y, abs(wm.y - sz.y * 0.7)))));
              else if (sty == 3.0) { float mf = fract(g.x * 4.0) ; frame = max(1.0 - smoothstep(0.02, 0.03 + aw.x * 4.0, min(mf, 1.0 - mf)), 1.0 - smoothstep(0.05, 0.05 + pw.y, em.y)); }
              else frame = 1.0 - smoothstep(0.03, 0.04 + pw.x, em.x);
              frame *= 1.0 - far;
              // which room is it: homes one or two windows wide, offices up to five
              float span = office > 0.5 ? 5.0 : 2.0, rid = floor(cell.x / span); vec2 rc = vec2(rid, cell.y); float rk = bh21(rc + seed), r2 = bh21(rc.yx + seed * 0.53 + 7.0), r3 = bh21(rc + seed * 1.3 + 2.0), x0 = rid * span, wide = min(span, nb - x0);
              float lit = step(rk, uLit * 1.15), dim = office > 0.5 ? 0.16 + 0.75 * r3 * r3 : 0.2 + 0.9 * r3 * r3; // few rooms are equally bright
              vec3 wc = office > 0.5 ? mix(vec3(1.0, 0.72, 0.44), vec3(0.8, 0.9, 1.0), smoothstep(0.45, 0.95, r2)) : r2 > 0.93 ? vec3(0.35, 0.5, 1.0) : mix(vec3(1.0, 0.5, 0.2), vec3(1.0, 0.78, 0.52), r2);
              vec3 in3 = vec3(0.0);
              #ifdef P_DETAIL
              if (far < 0.95) {
                vec3 box = vec3(wide * bw, fh - 0.35, office > 0.5 ? 6.5 : 4.2); vec4 h = room(vec2((g.x - x0) * bw + d.x * deep, clamp((q.y) * fh, 0.02, box.y - 0.02)), d, box);
                vec3 wc2 = mix(vec3(0.72, 0.66, 0.58), 0.45 + 0.5 * vec3(bh21(rc + 11.0), bh21(rc + 12.0), bh21(rc + 13.0)), office > 0.5 ? 0.15 : 0.45); float deepK = 1.0 - 0.45 * h.z / box.z;
                if (h.w == 1.0) { in3 = vec3(0.75); if (office > 0.5) { vec2 lp = abs(fract(vec2(h.x / 2.4, h.z / 1.9)) - 0.5); in3 += 2.6 * step(lp.x, 0.36) * step(lp.y, 0.1); } else in3 += 2.5 * smoothstep(0.5, 0.0, length(h.xz - box.xz * 0.5)); }
                else if (h.w == 2.0) in3 = vec3(0.24, 0.2, 0.17);
                else { in3 = wc2 * (0.5 + 0.5 * h.y / box.y); float pu = h.w == 0.0 ? h.x : h.z; // doors, pictures, shelves
                  float it = floor(pu / 1.5), pf = fract(pu / 1.5), kind = bh21(vec2(it, rk * 31.0)); if (kind > 0.72) in3 *= 1.0 - 0.6 * step(0.2, pf) * step(pf, 0.8) * step(h.y, 2.1); else if (kind > 0.4) in3 = mix(in3, vec3(bh21(vec2(it, 2.0)), bh21(vec2(it, 5.0)), 0.4) * 0.7, step(0.25, pf) * step(pf, 0.75) * step(1.2, h.y) * step(h.y, 1.9)); }
                in3 *= deepK;
                // things standing a step behind the glass: desks and screens, sofas, plants, now and then somebody
                vec3 fp = vec3((g.x - x0) * bw, q.y * fh, 0.0) + d * 1.3; float fi = floor(fp.x / 1.3), ff = fract(fp.x / 1.3), fk = bh21(vec2(fi, rk * 57.0)), tall = fk > 0.85 ? 1.72 : fk > 0.5 ? 1.15 : fk > 0.25 ? 0.78 : 0.0, thin = fk > 0.85 ? 0.17 : fk > 0.5 ? 0.24 : 0.42;
                in3 *= 1.0 - 0.8 * step(fp.y, tall - (fk > 0.85 ? 0.25 * smoothstep(0.08, 0.17, abs(ff - 0.5)) : 0.0)) * step(abs(ff - 0.5), thin) * step(1.3, h.z);
                // curtains and blinds just behind the pane
                float bl = bh21(cell + seed + 3.0); if (office < 0.5) { float cu = step(abs(wq.x - 0.5), 0.5) * step(0.5 - 0.42 * bl, abs(wq.x - 0.5)); in3 = mix(in3, vec3(0.6, 0.55, 0.48) * (0.75 + 0.25 * sin(wq.x * 60.0)), max(cu * step(0.25, bl), step(0.8, bl) * 0.9)); } else in3 = mix(in3, vec3(0.62) * (0.8 + 0.2 * step(0.5, fract(wm.y * 9.0))), step(1.0 - 0.7 * bl, wq.y) * step(0.62, bl) * 0.85);
              }
              #endif
              in3 = mix(in3 * 0.62, vec3(0.42 + 0.12 * r3), max(far, ${S.detail ? '0.0' : '1.0'}));
              vec3 through = wc * in3 * mix(0.012, dim, lit) * uWin * 1.5; through = mix(through, wc * 0.42 * dim * lit * uWin * 1.4, far);
              float fres = 0.04 + 0.96 * pow(1.0 - clamp(1.0 / length(d), 0.0, 1.0), 4.0); vec3 R = reflect(normalize(eye), bn); // the pane mirrors sky and the lights across the street
              vec3 mir = uSkyRef * mix(0.55, 1.0, step(0.0, R.y)) * (sty == 0.0 ? 1.0 : 0.7); vec2 mc = floor(vec2(dot(R, vTan) / max(dot(R, bn), 0.05) * 9.0 + u * 0.4, R.y / max(dot(R, bn), 0.05) * 7.0 + y * 0.3)); mir += uDark * step(0.86, bh21(mc + 3.0)) * step(-0.2, R.y) * vec3(0.9, 0.7, 0.45) * 0.5 * (1.0 - far);
              vec3 pane = through * (1.0 - fres) + mir * (fres + 0.05); vec3 rim = sty == 1.0 ? mix(vec3(0.5, 0.49, 0.46), vec3(0.05, 0.08, 0.07), step(0.5, vSty.y)) : vec3(0.07, 0.075, 0.08);
              float gl = (1.0 - frame) * (1.0 - jamb); glass = win * gl; glow = pane * glass; paint = mix(paint, mix(rim, tint * 0.8, jamb), win * (1.0 - gl)); paint = mix(paint, vec3(0.012), glass); ao = 1.0 - 0.45 * win * jamb; glow += win * jamb * tint * wc * lit * dim * uWin * 0.16;
              bt *= 1.0 - win; bRough = mix(bRough, mix(0.5, 0.06, gl), win); bMetal *= 1.0 - win;
            }

            // ---- shops on the ground floor (a lobby under towers)
            if (y < gH) {
              float n = max(1.0, floor(W / 6.5 + 0.5)), sw = W / n, su = u / sw, sf = fract(su), sId = floor(su), sa = (abs(gx.x) + abs(gy.x)) / sw + 1e-4, ya = abs(gx.y) + abs(gy.y) + 1e-4, lobby = sty == 0.0 ? 1.0 : 0.0;
              float open = lobby > 0.5 ? 1.0 : step(0.22, bh21(vec2(sId, seed * 3.1))), e = lobby > 0.5 ? 0.02 : 0.07, yT = lobby > 0.5 ? 4.2 : 3.3, h0 = bh21(vec2(sId, seed + 4.0)), h1 = bh21(vec2(sId, seed + 6.0)), h2 = bh21(vec2(sId, seed + 8.0)), sfar = smoothstep(0.02, 0.09, sa);
              vec4 or = vec4(e, 0.45, 1.0 - e, yT); float hole = rectAA(vec2(sf, y), or, vec2(sa, ya)); vec2 q = vec2(sf, y) + d.xy * 0.3 / vec2(sw, 1.0); float jamb = (1.0 - inR(q, or)) * (1.0 - sfar);
              float door = 0.62 + 0.0 * h1, fr = max(1.0 - smoothstep(0.05 / sw, 0.05 / sw + sa, min(abs(q.x - door), min(abs(q.x - door + 0.17), min(q.x - e, 1.0 - e - q.x)))), 1.0 - smoothstep(0.05, 0.05 + ya, min(abs(q.y - 2.55), yT - q.y))) * (1.0 - 0.7 * sfar);
              vec3 sc = h0 < 0.5 ? vec3(1.0, 0.68, 0.38) : h0 < 0.8 ? vec3(1.0, 0.86, 0.68) : vec3(0.8, 0.92, 1.0), in3 = vec3(0.45); 
              #ifdef P_DETAIL
              if (sfar < 0.98) {
                vec3 box = vec3(sw * (1.0 - 2.0 * e), yT - 0.05, lobby > 0.5 ? 9.0 : 5.0); vec4 h = room(vec2((clamp(q.x, e, 1.0 - e) - e) * sw, clamp(q.y - 0.05, 0.02, box.y - 0.02)), d, box); vec3 base = mix(vec3(0.6, 0.55, 0.48), 0.35 + 0.5 * vec3(h1, h2, bh21(vec2(sId, 9.0))), 0.35);
                if (h.w == 1.0) { vec2 lp = fract(vec2(h.x / 1.3, h.z / 1.3)) - 0.5; in3 = vec3(0.4) + 5.0 * smoothstep(0.13, 0.06, length(lp)); }
                else if (h.w == 2.0) in3 = vec3(0.34, 0.28, 0.22) * (0.8 + 0.4 * step(0.5, fract(floor(h.x / 0.6) * 0.5 + floor(h.z / 0.6) * 0.5)));
                else { float pu = h.w == 0.0 ? h.x : h.z + 20.0; in3 = base * (0.55 + 0.6 * h.y / box.y); // shelves of goods
                  if (lobby < 0.5) { float row = floor(h.y / 0.5), fy = fract(h.y / 0.5), pw2 = 0.1 + 0.16 * bh21(vec2(row, sId + 11.0)), pi = floor(pu / pw2); float good = step(0.08, fy) * step(fy, 0.3 + 0.55 * bh21(vec2(pi, row + 5.0))) * step(h.y, 2.4) * step(0.12, fract(pu / pw2)); float gv = bh21(vec2(pi, row + 1.0)); vec3 pc = mix(vec3(0.12 + 0.6 * gv), vec3(bh21(vec2(floor(pi / 3.0), row + 1.0)), bh21(vec2(floor(pi / 3.0), row + 2.0)), bh21(vec2(floor(pi / 3.0), row + 3.0))) * 0.8, 0.4) * base * 1.5;
                    float px2 = fract(pu / 1.1), hang = step(0.12, px2) * step(px2, 0.88) * step(1.1, h.y) * step(h.y, 2.1); vec3 alt = mix(in3, in3 * (0.35 + 0.9 * vec3(bh21(vec2(floor(pu / 1.1), 1.0)), bh21(vec2(floor(pu / 1.1), 2.0)), bh21(vec2(floor(pu / 1.1), 3.0)))), hang); in3 = h2 > 0.42 ? mix(in3 * mix(1.0, 0.45, step(h.y, 2.5)), pc, good) : alt; }
                  else in3 *= 1.0 - 0.5 * step(0.75, fract(pu / 1.8)); }
                in3 *= 1.0 - 0.35 * h.z / box.z;
                // the window display, and people inside
                for (int i = 0; i < 2; i++) { float z = i == 0 ? 0.7 : 2.6, st = i == 0 ? 0.62 : 1.1; vec3 fp = vec3((q.x - e) * sw, q.y, 0.0) + d * z; float fi = floor(fp.x / st), ff = fract(fp.x / st) - 0.5, fk = bh21(vec2(fi + sId * 7.0, seed + float(i) * 3.0)), tall = i == 0 ? (fk > 0.35 ? 0.75 + 0.75 * fk : 0.0) : fk > 0.72 ? 1.72 : fk > 0.5 ? 1.0 : 0.0, th = i == 0 ? 0.2 + 0.2 * fract(fk * 9.0) : fk > 0.72 ? 0.2 - 0.08 * step(1.45, fp.y) : 0.45;
                  float on = step(fp.y, tall) * step(abs(ff), th) * step(z, h.z) * step(0.0, fp.y) * (lobby > 0.5 && i == 0 ? 0.0 : 1.0); vec3 oc = i == 0 ? mix(vec3(0.1 + 0.5 * fract(fk * 13.0)), vec3(fract(fk * 13.0), fract(fk * 29.0), fract(fk * 47.0)) * 0.7, 0.4) : vec3(0.05, 0.05, 0.06); in3 = mix(in3, oc, on); }
              }
              #endif
              in3 = mix(in3, vec3(0.5), sfar); float br = (0.45 + 0.75 * h2) * uWin * (lobby > 0.5 ? 0.6 : 0.95), slat = 0.75 + 0.25 * smoothstep(0.2, 0.5, abs(fract(q.y * 7.0) - 0.5) * 2.0);
              float gl = hole * (1.0 - jamb) * (1.0 - fr) * open, shut = hole * (1.0 - open) * (1.0 - jamb), rail = hole * (1.0 - jamb) * fr * open; float fres = 0.04 + 0.96 * pow(1.0 - clamp(1.0 / length(d), 0.0, 1.0), 4.0);
              paint = mix(paint, vec3(0.06, 0.062, 0.068) + 0.1 * vec3(h1, h2, h0) * step(0.5, h1), rail); paint = mix(paint, vec3(0.26, 0.27, 0.28) * slat * (0.7 + 0.5 * wr0.g), shut); paint = mix(paint, vec3(0.012), gl); glow = (sc * in3 * br * (1.0 - fres) + uSkyRef * fres * 0.6) * gl + sc * br * 0.2 * hole * jamb * open * tint; ao = 1.0 - 0.5 * hole * jamb; bt *= 1.0 - hole; bRough = mix(bRough, mix(0.5, 0.05, gl), hole); bMetal *= 1.0 - hole; glass = gl;
              // the name over the shop
              if (lobby < 0.5) { vec4 br4 = vec4(e + 0.015, 3.5, 1.0 - e - 0.015, 4.12); float board = rectAA(vec2(sf, y), br4, vec2(sa, ya)); if (board > 0.0) { float id = floor(bh21(vec2(sId, seed + 21.0)) * 32.0), len = sw * (br4.z - br4.x), a = clamp((sf - br4.x) / (br4.z - br4.x), 0.0, 1.0), b = (y - br4.y) / 0.62; a = (a - 0.5) * len / (0.62 * 14.0) + 0.5; float in2 = step(0.0, a) * step(a, 1.0);
                float way = dot(cross(vec3(0.0, 1.0, 0.0), bn), vTan) < 0.0 ? -1.0 : 1.0; a = 0.5 + (a - 0.5) * way; float ink = textureGrad(tName, vec2(a, 1.0 - (id + 1.0 - b) / 32.0), vec2(way * gx.x / 8.7, gx.y / 19.8), vec2(way * gy.x / 8.7, gy.y / 19.8)).r * in2; vec3 hue = 0.5 + 0.5 * cos(6.2832 * (h1 + vec3(0.0, 0.33, 0.67))); vec3 bc = mix(vec3(0.03), hue * 0.14, step(0.4, h2));
                float box = step(0.72, h0); paint = mix(paint, mix(bc, vec3(0.75), ink * (1.0 - box)), board); vec3 lc = mix(vec3(1.0, 0.86, 0.66), 0.25 + hue, 0.5); glow = mix(glow, open * uWin * mix(lc * ink * 1.25, (lc * 0.55 + 0.1) * (1.0 - 0.9 * ink), box), board); bt *= 1.0 - board; } }
            }

            // ---- light: the lamps, the street's own glow, floodlit crowns on some of the tall stone ones
            vec3 wn = normalize(bn + (vTan * bt.x + vec3(0.0, bt.y, 0.0)) * 0.9); bN = wn - bn; bLight = paint * cityLamp(vWPos, wn) * ao * (1.0 - glass) + glow;
            float crown = step(45.0, top) * step(0.55, fract(vSty.y * 7.3)) * step(0.5, sty) * uDark; bLight += paint * vec3(1.0, 0.72, 0.42) * crown * 1.5 * exp(-max(0.0, top - y) / 9.0) * (1.0 - glass);
            diffuseColor.rgb = paint * ao;
          } else if (bn.y > 0.5) {
            vec2 q = vWPos.xz / 6.0; diffuseColor.rgb = texture2D(tRC, q).rgb * (0.7 + 0.6 * texture2D(tW, vWPos.xz / 41.0).g);
            #ifdef P_DETAIL
              vec3 n = texture2D(tRN, q).rgb; bN = vec3(n.x * 2.0 - 1.0, 0.0, 1.0 - n.y * 2.0) * 0.8; bRough = n.z;
            #endif
            bLight = diffuseColor.rgb * uGlowCol * 0.25;
          }
        }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bMetal;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(bN, 0.0)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += bLight;');
    };
    m.customProgramCacheKey = () => 'cityFacade' + S.detail; return m;
  };

  // ---- what hangs on the houses and stands along them -----------------------------------------------------------------
  const paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
  const box = (w, h, d, x, y, z, c = 0xffffff) => paint(new T.BoxGeometry(w, h, d).translate(x, y, z), c), merge = (l) => ADDONS.mergeGeometries(l);
  // a cornice in steps, with blocks under it: 1 x 1 x 1, laid on like the plain one it replaces
  G.corniceGeo = () => merge([box(1, 0.34, 1, 0, 0.83, 0), box(0.985, 0.26, 0.985, 0, 0.55, 0), box(0.968, 0.42, 0.968, 0, 0.21, 0)]);

  G.streetProps = function (game, S, blds) {
    const { scene, track, Q } = game, R = G.rng(77), m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v = new T.Vector3(), k3 = new T.Vector3(1, 1, 1), col = new T.Color(), p = {};
    const add = (geo, mat, list, strip = true) => { if (!list.length) return; const m = new T.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, yaw, sx = 1, sy = 1, sz = 1, c], i) => { m.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromAxisAngle(up, yaw), k3.set(sx, sy, sz))); if (c != null) m.setColorAt(i, col.set(c)); }); m.frustumCulled = false; m.castShadow = !!Q.shadows; m.receiveShadow = !!Q.shadows; m.userData.strip = strip; scene.add(m); return m; };
    const iron = G.cityLit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 })), matte = G.cityLit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
    // fire escapes on the brick houses, air conditioners in some windows
    const esc = [], ac = [];
    for (const b of blds) {
      if (!b.row || b.style !== 1) continue; track.sample(b.s, p); const nx = -b.sg * p.rx, nz = -b.sg * p.rz, yaw = Math.atan2(nx, nz), pier = 0.9, nb = Math.max(1, Math.round((b.w - 2 * pier) / b.bay)), bw = (b.w - 2 * pier) / nb, hp = b.podiumH || b.h, nFl = Math.floor((hp - 1.5 - 4.6) / b.fh);
      const at = (lx, out) => [b.x + p.tx * lx + nx * (b.d / 2 + out), b.z + p.tz * lx + nz * (b.d / 2 + out)];
      if (nb > 2 && nFl > 1 && R() < 0.6) { const c = Math.floor(R() * (nb - 1)), lx = -b.w / 2 + pier + (c + 1) * bw; for (let f = 0; f < nFl; f++) { const [x, z] = at(lx, 0); esc.push([x, 4.6 + f * b.fh + b.fh * 0.12, z, yaw, bw * 1.8 * (f % 2 ? 1 : -1), b.fh, 1]); } }
      for (let f = 0; f < nFl; f++) for (let c = 0; c < nb; c++) if (R() < 0.09) { const [x, z] = at(-b.w / 2 + pier + (c + 0.5) * bw, 0.12); ac.push([x, 4.6 + (f + 0.25) * b.fh, z, yaw]); }
    }
    const I = 0x17191b, fire = [box(1, 0.05, 1.1, 0, 0, 0.55, I), box(1, 0.04, 0.04, 0, 0.32, 1.1, I), box(1, 0.04, 0.04, 0, 0.17, 1.1, I)]; for (let i = 0; i <= 12; i++) fire.push(box(0.012, 0.31, 0.03, -0.5 + i / 12, 0.16, 1.1, I)); for (const s of [-0.5, 0.5]) fire.push(box(0.012, 0.03, 1.1, s, 0.32, 0.55, I));
    for (const z of [0.42, 0.86]) fire.push(paint(new T.BoxGeometry(1.2, 0.045, 0.05).rotateZ(Math.atan2(1, 0.68)).translate(0, 0.5, z), I)); for (let i = 1; i < 10; i++) fire.push(box(0.07, 0.012, 0.44, -0.34 + 0.068 * i, i / 10, 0.64, I));
    const fe = merge(fire), pos = fe.attributes.position; void pos; const twoSided = iron.clone(); G.cityLit(twoSided); twoSided.side = T.DoubleSide; add(fe, twoSided, esc);
    add(merge([box(0.7, 0.42, 0.55, 0, 0.21, 0.1, 0xa8a69e), box(0.6, 0.32, 0.02, 0, 0.21, 0.385, 0x4a4a48)]), matte, ac);
    // along the house fronts, behind the barrier line where no car can go: planters, bins, benches, paper boxes, hydrants
    const kinds = [[], [], [], [], []], leafy = [];
    for (const sg of [1, -1]) for (let s = 6 + R() * 6; s < track.length; s += 5 + R() * 9) {
      if (G.nearCrossingS(track, s, 6)) continue; track.sample(s, p); const lat = sg * (G.WALK_OUT + 0.55), x = p.x + p.rx * lat, z = p.z + p.rz * lat, r = R(), kind = r < 0.34 ? 0 : r < 0.56 ? 1 : r < 0.72 ? 2 : r < 0.9 ? 3 : 4, yaw = Math.atan2(-sg * p.rx, -sg * p.rz);
      kinds[kind].push([x, 0.16, z, yaw, 1, 1, 1, kind === 3 ? [0x9a2f22, 0x22508a, 0xc79a28, 0x2f6b46][(R() * 4) | 0] : 0xffffff]); if (kind === 0) leafy.push([x, 0.62, z, R() * 6, 0.9 + R() * 0.4, 0.8 + R() * 0.5, 0.9 + R() * 0.4]);
    }
    const geo = [merge([box(1.5, 0.55, 0.6, 0, 0.28, 0, 0x77736b), box(1.38, 0.06, 0.48, 0, 0.55, 0, 0x2a2018)]),
      merge([paint(new T.CylinderGeometry(0.28, 0.24, 0.85, 14).translate(0, 0.43, 0), 0x25382e), paint(new T.CylinderGeometry(0.31, 0.31, 0.07, 14).translate(0, 0.88, 0), 0x15181a)]),
      merge([box(1.7, 0.05, 0.13, 0, 0.45, -0.16, 0x7a5230), box(1.7, 0.05, 0.13, 0, 0.45, 0, 0x7a5230), box(1.7, 0.05, 0.13, 0, 0.45, 0.16, 0x7a5230), box(1.7, 0.13, 0.05, 0, 0.68, -0.25, 0x7a5230), box(1.7, 0.13, 0.05, 0, 0.86, -0.28, 0x7a5230), box(0.07, 0.9, 0.5, -0.7, 0.45, -0.06, 0x1b1d1f), box(0.07, 0.9, 0.5, 0.7, 0.45, -0.06, 0x1b1d1f)]),
      merge([box(0.5, 0.75, 0.42, 0, 0.72, 0), box(0.4, 0.4, 0.02, 0, 0.82, 0.215, 0x15171a), box(0.1, 0.36, 0.1, -0.15, 0.18, 0, 0x202224), box(0.1, 0.36, 0.1, 0.15, 0.18, 0, 0x202224)]),
      merge([paint(new T.CylinderGeometry(0.12, 0.14, 0.62, 10).translate(0, 0.31, 0), 0x9c2416), paint(new T.SphereGeometry(0.14, 10, 8).translate(0, 0.63, 0), 0x9c2416), paint(new T.CylinderGeometry(0.07, 0.07, 0.42, 8).rotateZ(Math.PI / 2).translate(0, 0.44, 0), 0x8a8578)])];
    kinds.forEach((l, i) => add(geo[i], matte, l)); if (Q.level >= 3) add(G.plantCards(4, 1.5, 0.95), G.cityLit(G.pbrPlant(S, 'bush')), leafy, false);
  };

  // neon: upright signs stick out over the pavement so that drivers can read them, level ones hang flat on the wall
  G.streetNeon = function (game, blds) {
    const { scene, track, Q } = game, R = G.rng(91), COL = [[5, 0.3, 1.6], [0.3, 3.2, 5], [5, 1.5, 0.2], [0.7, 4.6, 0.8], [5, 0.25, 0.25], [2.2, 0.9, 5], [5, 3.4, 1.4]], tex = G.neonAtlas(), list = [], back = [], p = {}, m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v = new T.Vector3(), k = new T.Vector3();
    for (const b of blds) { if (!b.row || b.h < 12) continue; const r = R(); if (r > 0.62) continue; track.sample(b.s, p); const nx = -b.sg * p.rx, nz = -b.sg * p.rz, side = (R() - 0.5) * (b.w - 4), blade = r < 0.4, face = Math.atan2(nx, nz), i = (R() * 8) | 0, c = COL[(R() * COL.length) | 0], out = b.d / 2;
      if (blade) { const h = 5.5 + R() * 2.5, w = h / 4, y = 5.2 + h / 2 + R() * Math.max(0, Math.min(6, b.h - h - 7)), o = out + 0.35 + w / 2; for (const s of [0, Math.PI]) { const yaw = face + Math.PI / 2 + s; list.push([b.x + p.tx * side + nx * o + Math.sin(yaw) * 0.13, y, b.z + p.tz * side + nz * o + Math.cos(yaw) * 0.13, yaw, w, h, G.neonSpot(true, i), c]); } back.push([b.x + p.tx * side + nx * o, y, b.z + p.tz * side + nz * o, face + Math.PI / 2, w, h, 0.2]); }
      else { const w = 5 + R() * 2.5, h = w / 4, y = Math.min(b.h - 2, 6 + R() * 5); list.push([b.x + p.tx * side * 0.6 + nx * (out + 0.22), y, b.z + p.tz * side * 0.6 + nz * (out + 0.22), face, w, h, G.neonSpot(false, i), c]); }
    }
    const g = new T.PlaneGeometry(1, 1), at = new Float32Array(list.length * 4), m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ map: tex, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), list.length), col = new T.Color();
    list.forEach((s, i) => { m.setMatrixAt(i, m4.compose(v.set(s[0], s[1], s[2]), q.setFromAxisAngle(up, s[3]), k.set(s[4], s[5], 1))); m.setColorAt(i, col.setRGB(...s[7])); at.set(s[6], i * 4); }); g.setAttribute('aSpot', new T.InstancedBufferAttribute(at, 4));
    m.material.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec4 aSpot;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = aSpot.xy + uv * aSpot.zw;'); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'float hot = diffuseColor.r;\n#include <color_fragment>\n diffuseColor.rgb = diffuseColor.rgb * 0.8 + vec3(0.7) * smoothstep(0.75, 1.0, hot);'); };
    m.frustumCulled = false; m.userData.strip = true; scene.add(m);
    const bg = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), G.cityLit(new T.MeshStandardMaterial({ color: 0x14161a, roughness: 0.5, metalness: 0.3 })), back.length); back.forEach((s, i) => bg.setMatrixAt(i, m4.compose(v.set(s[0], s[1], s[2]), q.setFromAxisAngle(up, s[3]), k.set(s[4], s[5], s[6])))); bg.frustumCulled = false; bg.castShadow = !!Q.shadows; bg.userData.strip = true; scene.add(bg);
  };
})();
