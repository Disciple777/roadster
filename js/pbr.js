/* Realistic surfaces: textures made in ArtCraft (MaterialCraft + TextureCraft), laid over a track's land, road and rocks.
   A track gets them by having an entry in SETS and files in textures/<theme>/ (see docs/graphics/README.md).
   Tracks without an entry, and the POTATO quality level, keep the plain look. */
(function () {
  const G = window.G, T = window.THREE;

  // the flat colour shows until the file has arrived
  const SETS = {
    canyon: {
      cliff: 0xba6c46, sand: 0xd0a074, gravel: 0xb07c56, asphalt: 0x555453, concrete: 0xa69888, wear: 0x008080,
      boulder1: 0xba6c46, boulder2: 0xba6c46, hoodoo1: 0xba6c46, hoodoo2: 0xba6c46, saguaro: 0x62774a, tuft: 0xb09a60, sage: 0x8a9070,
    },
    atitlan: { // see js/lake.js
      cliff: 0x897b68, grass: 0x394418, earth: 0x624b38, shore: 0x56524d, canopy: 0x40542a, asphalt: 0x444341, concrete: 0x86847d, wear: 0x008080, water: 0x1d4650,
      lava1: 0x857963, lava2: 0x857963, lava3: 0x857963, tuft: 0x5c7030, bush: 0x30481e, agave: 0x627c70, maize: 0x708434, bougain: 0x8e1854, leaves: 0x3e5622, needles: 0x2e4624, cloud: 0xf0f0f0,
    },
    alps: { // see js/alps.js
      cliff: 0x848487, snow: 0xe6ebf1, scree: 0x77767a, forest: 0x33443a, slush: 0xd6d9dd, asphalt: 0x444341, concrete: 0x949494, stone: 0x958f85, wood: 0x6a452d, wear: 0x008080,
      lava1: 0x848487, lava2: 0x848487, lava3: 0x848487, tuft: 0x9a8258, twigs: 0x5c4840, bough: 0x3c5440,
    },
    fjord: { // see js/fjord.js
      cliff: 0x787673, heath: 0x494724, forest: 0x212c21, boards: 0xc7c4c1, slate: 0x525456, bough: 0x3c5440, heather: 0x6a5a44, falls: 0xd6e0e6,
      grass: 0x394418, shore: 0x56524d, water: 0x1d4650, cloud: 0xf0f0f0, tuft: 0x5c7030, bush: 0x30481e, leaves: 0x3e5622,
      snow: 0xe6ebf1, asphalt: 0x444341, concrete: 0x949494, stone: 0x958f85, wood: 0x6a452d, wear: 0x008080, lava1: 0x848487, lava2: 0x848487, lava3: 0x848487,
    },
  };
  SETS.city = { // see js/street.js
    brick: 0xa99f99, ashlar: 0xc3bfb6, paving: 0x82817f, roof: 0x5c5b5b, asphalt: 0x444341, concrete: 0x949494, wear: 0x008080, leaves: 0x3e5622, bush: 0x30481e,
  };
  SETS.isle = { // see js/isle.js
    cliff: 0x504b47, aa: 0x302322, sand: 0xa99b80, thatch: 0x87724f, magma: 0x408080, frond: 0x4e7628, fern: 0x4a7a26, banana: 0x5e8a2e,
    grass: 0x394418, canopy: 0x40542a, water: 0x1d4650, cloud: 0xf0f0f0, tuft: 0x5c7030, bush: 0x30481e, bougain: 0x8e1854, leaves: 0x3e5622, boards: 0xc7c4c1,
    asphalt: 0x444341, concrete: 0x949494, wear: 0x008080, lava1: 0x857963, lava2: 0x857963, lava3: 0x857963,
  };
  SETS.highway = { // see js/freeway.js
    panel: 0x928a7f, ivy: 0x374e22, siding: 0xc6c7c6, grass: 0x394418, leaves: 0x3e5622, needles: 0x2e4624, bush: 0x30481e, tuft: 0x5c7030, brick: 0xa99f99, ashlar: 0xc3bfb6, roof: 0x5c5b5b, asphalt: 0x444341, concrete: 0x949494, wear: 0x008080,
  };
  SETS.skyway = { // see js/skyway.js
    formwork: 0x8a8780, girder: 0xa3a3a2, quay: 0x7f7a74, siding: 0xc6c7c6, grass: 0x394418, leaves: 0x3e5622, bush: 0x30481e, water: 0x1d4650, paving: 0x82817f, brick: 0xa99f99, ashlar: 0xc3bfb6, roof: 0x5c5b5b, asphalt: 0x444341, concrete: 0x949494, wear: 0x008080,
  };
  // pictures a track takes from another one's folder instead of having its own copy
  const from = (track, names) => Object.fromEntries(names.split(',').map((n) => [n, track]));
  const BORROW = { fjord: Object.assign(from('atitlan', 'grass,shore,water,cloud,tuft,bush,leaves'), from('alps', 'snow,asphalt,concrete,stone,wood,wear,lava1,lava2,lava3')), city: Object.assign(from('atitlan', 'leaves,bush'), from('alps', 'asphalt,concrete,wear')),
    isle: Object.assign(from('atitlan', 'grass,canopy,water,cloud,tuft,bush,bougain,leaves,lava1,lava2,lava3'), from('alps', 'asphalt,concrete,wear'), from('fjord', 'boards')),
    highway: Object.assign(from('atitlan', 'grass,leaves,needles,bush,tuft'), from('alps', 'asphalt,concrete,wear'), from('city', 'brick,ashlar,roof')),
    skyway: Object.assign(from('atitlan', 'grass,leaves,bush,water'), from('alps', 'asphalt,concrete,wear'), from('city', 'brick,ashlar,roof,paving'), from('highway', 'siding')) };
  // see-through plants (one picture with an alpha), and the loose dirt that lies on roads and walls: [material, how much of it]
  const CARDS = 'tuft,sage,bush,agave,maize,bougain,leaves,needles,cloud,twigs,bough,heather,falls,frond,fern,banana'.split(','), DIRT = { canyon: ['sand', 1], atitlan: ['earth', 0.42], alps: ['slush', 0.6], fjord: ['heath', 0.4], city: ['asphalt', 0.12], isle: ['sand', 0.3], highway: ['asphalt', 0.2], skyway: ['asphalt', 0.2] };
  // where it snows: snow on whatever faces the sky, except in tunnels (their surfaces are darkened by vertex colour)
  const SNOWY = { alps: true };
  // where it rains: puddles on the road that mirror the sky, moss on top of the rocks
  const RAINY = { fjord: true };
  const V = 1; // raise when the files change
  const waiting = [];
  G.texturesReady = () => Promise.all(waiting);
  // behind the loading screen: wait for the files, put them on the graphics card and compile every shader at once, so
  // nothing stalls later on in a race. A slow connection goes on without them after a while; they appear when they arrive
  G.warmSurfaces = async function (game) {
    if (!waiting.length) return;
    const r = game.renderer, cap = (p, ms) => Promise.race([p, new Promise((d) => setTimeout(d, ms))]);
    await cap(G.texturesReady(), 15000);
    for (const S of Object.values(made)) for (const t of S.textures()) r.initTexture(t);
    const was = r.getRenderTarget(); if (game.composer) r.setRenderTarget(game.composer.readBuffer); // the same output settings as in the race
    const p = [r.compileAsync(game.scene, game.camera)], car = game.playerModel && game.playerModel.group;
    // the car's paint reflects the scene without the car and its headlights: other lights, so another version of every shader
    if (game.reflCam && car) { r.setRenderTarget(game.reflRT); car.visible = false; p.push(r.compileAsync(game.scene, game.reflCam.children[0])); car.visible = true; }
    r.setRenderTarget(was); await cap(Promise.all(p).catch(() => {}), 20000);
    if (game.city && game.city.bake) game.city.bake(); // what the wet street mirrors
  };

  // the current track's textures, or null when it has none. c(name) colour, n(name) normal + roughness, prop(name) geometry
  const made = {};
  G.surfaces = function (theme, Q) {
    const set = SETS[theme]; if (!set || Q.level < 2) return null;
    return made[theme + Q.level] || (made[theme + Q.level] = build(theme, set, Q));
  };
  function build(theme, set, Q) {
    const lent = BORROW[theme] || {}, dir = (name) => `textures/${lent[name] || theme}/`, size = Q.level >= 4 ? '2k/' : '1k/', cache = {};
    const tex = (file, rgb, srgb) => {
      if (cache[file]) return cache[file];
      const px = document.createElement('canvas'); px.width = px.height = 1; const x = px.getContext('2d'); x.fillStyle = rgb; x.fillRect(0, 0, 1, 1);
      const t = (cache[file] = new T.Texture(px)); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = G.maxAniso || 4; t.needsUpdate = true;
      if (srgb) t.colorSpace = T.SRGBColorSpace;
      waiting.push(new Promise((done) => {
        const im = new Image(); im.onerror = () => { console.warn('missing texture ' + file); done(); };
        im.onload = () => { t.dispose(); t.image = im; t.needsUpdate = true; done(); };
        im.src = dir(file.replace(/(_[cn])?\.webp$/, '')) + size + file + '?v=' + V;
      }));
      return t;
    };
    const hex = (name) => '#' + set[name].toString(16).padStart(6, '0');
    return {
      textures: () => Object.values(cache),
      detail: Q.level >= 3, far: Q.level >= 4, // bump and shine; a second, larger layer that hides the repeats
      c: (name) => tex(name + (CARDS.includes(name) ? '' : '_c') + '.webp', hex(name), true),
      n: (name) => tex(name + '_n.webp', '#8080e6', false),
      dirt: DIRT[theme][0], dirty: DIRT[theme][1], snowy: !!SNOWY[theme], rainy: !!RAINY[theme],
      turf: theme === 'isle' ? 'grass' : 'heath', // what grows on old wood and stone
      wear: () => tex('wear.webp', hex('wear'), false), mask: (name) => tex(name + '.webp', hex(name), false),
      prop: (name) => { const p = new ADDONS.GLTFLoader().loadAsync(dir(name) + name + '.glb?v=' + V).then((g) => { let geo; g.scene.traverse((o) => { if (o.isMesh) geo = o.geometry; }); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); return geo; }); waiting.push(p.catch(() => {})); return p; },
    };
  }

  const COMMON = `
    vec3 pN = vec3(0.0); float pRough = 0.9;
    float pHash(vec2 p){ p = fract(p*vec2(127.1, 311.7)); p += dot(p, p+19.19); return fract(p.x*p.y); }
    float pNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(pHash(i), pHash(i+vec2(1,0)), f.x), mix(pHash(i+vec2(0,1)), pHash(i+vec2(1,1)), f.x), f.y); }
    vec3 pUnpack(vec4 t){ return vec3(t.xy * 2.0 - 1.0, t.z); }
    vec3 pMean(sampler2D t){ return textureLod(t, vec2(0.5), 12.0).rgb; }
  `;
  // puts a colour step and a normal + roughness step into a standard material. surface: GLSL that sets col, pN and pRough
  // world: pN is a push in world space; otherwise it is a tangent-space tilt along vPuv
  function inject(m, S, { uniforms, values = {}, surface, su = 1, sv = 1, world, color = '#include <color_fragment>' }) {
    m.onBeforeCompile = (sh) => {
      for (const k in uniforms) sh.uniforms[k] = { value: uniforms[k] };
      for (const k in values) sh.uniforms[k] = { value: values[k] };
      sh.uniforms.pUv = { value: new T.Vector2(su, sv) }; // values, not constants: materials that only differ in these share one shader
      const decl = `varying vec3 vPwp; varying vec3 vPwn; varying vec2 vPuv;\n`;
      sh.vertexShader = 'uniform vec2 pUv;\n' + decl + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 pIM = mat4(1.0);
        #ifdef USE_INSTANCING
          pIM = instanceMatrix;
        #endif
        vPwp = (modelMatrix * pIM * vec4(position, 1.0)).xyz; vPwn = normalize(mat3(modelMatrix * pIM) * normal);
        vPuv = ${world ? 'vec2(0.0)' : 'uv * pUv'};`);
      sh.fragmentShader = decl + (S.detail ? '#define P_DETAIL\n' : '') + (S.far ? '#define P_FAR\n' : '') + Object.keys(uniforms).map((k) => `uniform sampler2D ${k};`).join('\n') + Object.keys(values).map((k) => `uniform float ${k};`).join('\n') + COMMON +
        sh.fragmentShader.replace(color, `{ vec3 col = diffuseColor.rgb; vec3 wp = vPwp, wn = normalize(vPwn); vec2 uv = vPuv; ${surface}\n diffuseColor.rgb = col; }\n${color === '#include <color_fragment>' ? color : ''}`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * pRough;')
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            #ifdef P_DETAIL
            ${world ? 'normal = normalize(normal + (viewMatrix * vec4(pN, 0.0)).xyz);' : `{
              vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vPuv), s1 = dFdy(vPuv);
              vec3 a = cross(q1, normal), b = cross(normal, q0), tx = a * s0.x + b * s1.x, ty = a * s0.y + b * s1.y; float d = max(dot(tx, tx), dot(ty, ty));
              vec3 g = normal; if (d > 1e-20) normal = normalize(normal + (tx * pN.x + ty * pN.y) * inversesqrt(d)); if (!(dot(normal, normal) > 0.5)) normal = g; // one bad pixel would spread through the bloom
            }`}
            #endif`);
    };
    m.customProgramCacheKey = () => 'pbr' + surface + S.detail + S.far + world;
    return m;
  }

  G.pbrInject = inject;

  // the desert: sandstone cliffs with their layers, rippled sand and stony ground on the flats
  G.pbrLand = (S) => inject(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: T.DoubleSide }), S, {
    world: true,
    uniforms: { tCC: S.c('cliff'), tCN: S.n('cliff'), tSC: S.c('sand'), tSN: S.n('sand'), tGC: S.c('gravel'), tGN: S.n('gravel'), tW: S.wear() },
    surface: `
      vec3 w1 = texture2D(tW, wp.xz / 173.0).rgb, w2 = texture2D(tW, wp.xz / 37.0 + 0.31).rgb;
      float flatK = smoothstep(0.66, 0.84, wn.y + (w2.g - 0.5) * 0.22);
      // ---- rock, from two sides
      vec2 bl = pow(abs(wn.xz) + 0.001, vec2(4.0)); bl /= bl.x + bl.y;
      vec2 ux = vec2(wp.z, wp.y) / 12.0, uz = vec2(wp.x, wp.y) / 12.0;
      vec3 rock = texture2D(tCC, ux).rgb * bl.x + texture2D(tCC, uz).rgb * bl.y;
      #ifdef P_FAR
        vec3 big = texture2D(tCC, ux * 0.19 + 0.4).rgb * bl.x + texture2D(tCC, uz * 0.19 + 0.7).rgb * bl.y;
        rock *= mix(vec3(1.0), big / pMean(tCC), 0.5);
      #endif
      float yy = wp.y + (w1.g - 0.5) * 9.0 + (w2.b - 0.5) * 1.6; // the layers of the land itself, uneven and slightly tilted
      float s1 = pNoise(vec2(yy * 0.21, 3.7)), s2 = pNoise(vec2(yy * 0.85, 9.2)), s3 = pNoise(vec2(yy * 2.7, 5.1));
      rock *= mix(vec3(0.72, 0.6, 0.56), vec3(1.2, 1.12, 1.06), s1 * 0.55 + s2 * 0.3 + s3 * 0.15);
      rock = mix(rock, rock * vec3(1.25, 1.75, 2.2), smoothstep(0.66, 0.82, s1) * 0.8);  // a pale bed
      rock = mix(vec3(dot(rock, vec3(0.3, 0.6, 0.1))), rock, 0.92) * vec3(1.12, 1.06, 0.92);
      rock *= 1.0 - 0.35 * smoothstep(0.7, 0.8, s2) * smoothstep(0.3, 0.6, s3);          // thin dark ones
      // ---- ground
      vec2 ug = wp.xz / 6.5;
      vec3 sand = texture2D(tSC, ug).rgb, grav = texture2D(tGC, wp.zx / 5.2).rgb;
      float gk = smoothstep(0.5, 0.68, w1.g * 0.62 + w2.g * 0.42 + (1.0 - wn.y) * 1.3);
      vec3 grd = mix(sand, grav, gk);
      grd *= mix(vec3(0.86, 0.74, 0.66), vec3(1.08, 1.06, 1.04), smoothstep(0.2, 0.8, w1.b * 0.5 + w2.g * 0.5)); // redder and paler soil
      grd *= 0.88 + 0.24 * w2.b; grd = mix(vec3(dot(grd, vec3(0.3, 0.6, 0.1))), grd, 0.8) * vec3(1.12, 1.1, 1.12); // sun-bleached
      col = mix(rock, grd, flatK);
      #ifdef P_DETAIL
        vec3 nx = pUnpack(texture2D(tCN, ux)), nz = pUnpack(texture2D(tCN, uz));
        vec3 rn = vec3(nz.x * bl.y, nx.y * bl.x + nz.y * bl.y, nx.x * bl.x);
        #ifdef P_FAR
          vec3 fx = pUnpack(texture2D(tCN, ux * 0.19 + 0.4)), fz = pUnpack(texture2D(tCN, uz * 0.19 + 0.7));
          rn = rn * 0.9 + vec3(fz.x * bl.y, fx.y * bl.x + fz.y * bl.y, fx.x * bl.x) * 1.1;
        #endif
        vec3 sn = pUnpack(texture2D(tSN, ug)), gn = pUnpack(texture2D(tGN, wp.zx / 5.2));
        vec3 dn = mix(vec3(sn.x, 0.0, sn.y), vec3(gn.y, 0.0, gn.x), gk);
        pN = mix(rn, dn, flatK); pRough = mix(nx.z * bl.x + nz.z * bl.y, mix(sn.z, gn.z, gk), flatK);
      #endif`,
  });

  // a road through the desert: worn asphalt, sealed cracks, chipped paint, sand blown in from the edges
  // mask: R white paint, G tyre tracks, B yellow paint. The strip is wide metres across; its uv runs 0..1 across and one tile every len metres
  const road = (S, mask, wide, len) => inject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true }), S, {
    su: wide, sv: len,
    uniforms: { tA: S.c('asphalt'), tAN: S.n('asphalt'), tS: S.c(S.dirt), tSN: S.n(S.dirt), tW: S.wear(), tM: mask }, values: { pDirty: S.dirty, pCrack: S.dirty < 1 ? 0.6 : 1 },
    surface: `
      vec3 a = texture2D(tA, uv / 2.6).rgb, m = texture2D(tM, uv / vec2(${wide.toFixed(3)}, ${len.toFixed(3)})).rgb;
      vec3 w = texture2D(tW, uv / 23.0).rgb, w2 = texture2D(tW, uv.yx / 71.0 + 0.2).rgb;
      float lum = a.g / pMean(tA).g; a = mix(pMean(tA), a, 0.72);
      col = a * (0.78 + 0.5 * w2.g) * vec3(1.05, 1.0, 0.95);
      col *= 1.0 - 0.36 * m.g * (0.55 + 0.6 * w.b);
      float crack = smoothstep(0.3, 0.62, w.r) * smoothstep(0.35, 0.6, w2.g) * pCrack; col *= 1.0 - 0.6 * crack;
      float paint = max(m.r, m.b) * smoothstep(0.42 - 0.16 * m.b, 0.72 - 0.16 * m.b, lum * 0.42 + w.g * 0.6) * (1.0 - 0.6 * crack);
      col = mix(col, mix(vec3(0.66, 0.64, 0.58), vec3(0.72, 0.42, 0.05), step(m.r, m.b - 0.1)) * (0.8 + 0.2 * lum), paint);
      float edge = abs(uv.x / ${(wide / 2).toFixed(3)} - 1.0);
      float drift = smoothstep(0.86, 1.12, edge + (w2.g - 0.5) * 0.5 + (w.g - 0.5) * 0.3) * pDirty;
      float dust = clamp(drift * 0.95 + 0.1 * w2.b * (1.0 - m.g), 0.0, 1.0);
      ${S.snowy ? `float open = smoothstep(0.6, 0.97, vColor.r), thin = smoothstep(0.42, 0.7, w2.g * 0.6 + w.b * 0.4) * (1.0 - 0.85 * m.g) * (0.4 + 0.6 * smoothstep(0.3, 0.7, lum * 0.5 + w.g * 0.4));
      drift = smoothstep(0.85, 1.03, edge + (w2.g - 0.5) * 0.36 + (w.g - 0.5) * 0.22); dust = clamp(max(drift, thin * 0.34) * open, 0.0, 1.0); drift *= open;
      col = mix(col, texture2D(tS, uv / 4.0).rgb * mix(0.62, 0.96, drift), dust);`
      : 'col = mix(col, texture2D(tS, uv / 4.0).rgb * vec3(0.95, 0.88, 0.82), dust);'}
      #ifdef P_DETAIL
        vec3 n = pUnpack(texture2D(tAN, uv / 2.6)), sn = pUnpack(texture2D(tSN, uv / 4.0));
        pN = vec3(mix(n.xy * (1.0 - 0.5 * paint), sn.xy * 0.5, drift), 0.0); pRough = mix(mix(n.z, 0.62, paint), 1.0, dust);
      #endif${S.rainy ? `
      // damp all over, water standing in the worn tracks and the low spots
      float open = smoothstep(0.6, 0.97, vColor.r), pool = smoothstep(0.54, 0.62, pNoise(uv / vec2(2.6, 11.0)) * 0.5 + pNoise(uv / vec2(0.9, 2.6) + 4.0) * 0.17 + w2.g * 0.3 + m.g * 0.1 - lum * 0.05) * open * (1.0 - drift);
      col *= mix(1.0, 0.95, open) * (1.0 - 0.4 * pool); pN *= 1.0 - 0.9 * pool; pRough = mix(mix(pRough, 0.55, 0.5 * open), 0.12, pool);
      pWater = max(pool, 0.3 * open * (1.0 - drift));` : ''}`,
  });
  // rainy tracks: the road mirrors the sky, not the city lights that the cars' paint shows
  G.pbrRoad = (S, ...a) => {
    const m = road(S, ...a); if (!S.rainy) return m; const f = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => { f(sh); const k = G.skyU; Object.assign(sh.uniforms, { uZen: k.uZen, uHor: k.uHor, uGlow: k.uGlow });
      sh.fragmentShader = 'uniform vec3 uZen, uHor, uGlow; float pWater = 0.0;\n' + sh.fragmentShader.replace('#include <lights_fragment_maps>', '').replace('#include <emissivemap_fragment>', `{
        vec3 V = normalize(vViewPosition), N = normalize(normal), r = (vec4(reflect(-V, N), 0.0) * viewMatrix).xyz; r.y = abs(r.y) + 0.004;
        float f = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 s = mix(uHor, uZen, smoothstep(-0.02, 0.45, r.y)); s = mix(s, uGlow, exp(-r.y * 14.0) * 0.6);
        totalEmissiveRadiance += s * min(f, 0.55) * pWater; }`); };
    return m;
  };

  // cast concrete with dust on it. su, sv: how many metres the strip's uv 0..1 covers. world: take it from the position instead
  G.pbrConcrete = (S, { su = 1, sv = 1, world = false, tint = 0xffffff, dust = 0.35, shade = true } = {}) => inject(new T.MeshStandardMaterial({ color: tint, roughness: 1, metalness: 0, side: T.DoubleSide, vertexColors: shade && !world }), S, {
    su, sv, world, values: { pDust: dust * S.dirty },
    uniforms: Object.assign({ tC: S.c('concrete'), tCN: S.n('concrete'), tS: S.c(S.dirt), tW: S.wear() }, S.snowy ? { tNC: S.c('snow') } : {}),
    surface: `
      ${world ? `vec3 b3 = pow(abs(wn), vec3(6.0)); b3 /= b3.x + b3.y + b3.z;
      vec4 cx = vec4(wp.zy, 0.0, 0.0) / 4.0, cy = vec4(wp.xz, 0.0, 0.0) / 4.0, cz = vec4(wp.xy, 0.0, 0.0) / 4.0;
      vec3 k = texture2D(tC, cx.xy).rgb * b3.x + texture2D(tC, cy.xy).rgb * b3.y + texture2D(tC, cz.xy).rgb * b3.z; vec2 wu = wp.xz + wp.y;`
      : `vec3 k = texture2D(tC, uv.yx / 4.0).rgb; vec2 wu = uv;`}
      vec3 w = texture2D(tW, wu / 19.0).rgb;${S.snowy ? ' col *= vec3(0.86, 0.98, 1.12);' : ''}
      col *= k * (0.8 + 0.4 * w.g); col *= 1.0 - 0.28 * smoothstep(0.45, 0.8, w.r);
      col = mix(col, texture2D(tS, wu / 4.0).rgb, pDust * smoothstep(0.35, 0.8, w.b * 0.5 + w.g * 0.5));
      #ifdef P_DETAIL
        ${world ? `vec3 a1 = pUnpack(texture2D(tCN, cx.xy)), a2 = pUnpack(texture2D(tCN, cy.xy)), a3 = pUnpack(texture2D(tCN, cz.xy));
        pN = vec3(0.0, a1.y, a1.x) * b3.x + vec3(a2.x, 0.0, a2.y) * b3.y + vec3(a3.x, a3.y, 0.0) * b3.z; pRough = a1.z * b3.x + a2.z * b3.y + a3.z * b3.z;`
        : `vec3 n = pUnpack(texture2D(tCN, uv.yx / 4.0)); pN = vec3(n.yx, 0.0); pRough = n.z;`}
      #endif
      ${S.snowy ? `float lie = smoothstep(0.55, 0.8, ${world ? 'wn.y' : 'abs(wn.y)'} + (w.g - 0.5) * 0.5) * (0.72 + 0.28 * smoothstep(0.3, 0.6, w.b));
      #ifdef USE_COLOR
        lie *= smoothstep(0.6, 0.97, vColor.r);
      #endif
      col = mix(col, texture2D(tNC, ${world ? 'wp.xz' : 'uv'} / 3.0).rgb * (0.82 + 0.18 * w.g), lie); pN *= 1.0 - 0.7 * lie;` : ''}`,
  });

  // a rock or cactus with its own TextureCraft textures
  G.pbrProp = (S, name) => inject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }), S, {
    uniforms: Object.assign({ tP: S.c(name), tPN: S.n(name) }, S.snowy ? { tNC: S.c('snow') } : S.rainy ? { tNC: S.c('heath') } : {}),
    surface: `col *= texture2D(tP, uv).rgb;
      #ifdef P_DETAIL
        vec3 n = pUnpack(texture2D(tPN, uv)); pN = vec3(n.xy * 1.2, 0.0); pRough = n.z;
      #endif
      ${S.snowy ? 'float lie = smoothstep(0.42, 0.62, wn.y + (pNoise(wp.xz * 1.7 + wp.y) - 0.5) * 0.35); col = mix(col, texture2D(tNC, wp.xz / 4.0).rgb, lie); pN *= 1.0 - 0.75 * lie;' : S.rainy ? 'float lie = smoothstep(0.62, 0.85, wn.y + (pNoise(wp.xz * 1.3 + wp.y) - 0.5) * 0.7); col = mix(col * vec3(0.86, 0.88, 0.9), texture2D(tNC, wp.xz / 3.0).rgb * 1.1, lie * 0.9);' : ''}`,
  });

  // a silty river: ripples running down it, darker where it is deep, the sky in it at a low angle
  G.pbrRiver = (S, wave, time, icy) => { // icy: green meltwater between plates of ice
    const m = inject(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: T.DoubleSide }), S, { world: true, uniforms: { tV: wave, tW: S.wear() }, surface: `
      vec2 q = wp.xz; vec3 w = texture2D(tW, q / 61.0 + pTime * 0.004).rgb, v = texture2D(tW, q / 23.0 - pTime * 0.011).rgb;
      col = mix(vec3(0.05, 0.085, 0.06), vec3(0.11, 0.115, 0.07), smoothstep(0.3, 0.7, w.g)) * (0.9 + 0.2 * v.r);
      vec3 a = texture2D(tV, q / 13.0 + vec2(pTime * 0.03, pTime * 0.05)).rgb, b = texture2D(tV, q.yx / 5.3 + vec2(-pTime * 0.06, pTime * 0.04)).rgb;
      pN = vec3(a.r - 0.5, 0.0, b.r - 0.5) * 0.5 + vec3(b.g - 0.5, 0.0, a.g - 0.5) * 0.4; pN *= 0.45; pRough = 0.07;${icy ? ` vec3 ic = texture2D(tW, q / 83.0).rgb; float ice = smoothstep(0.47, 0.51, ic.g * 0.7 + texture2D(tW, q / 19.0).g * 0.3);
      col = mix(col * vec3(0.75, 1.5, 1.9), vec3(0.62, 0.7, 0.76) * (0.8 + 0.3 * ic.b), ice); pN *= 1.0 - 0.8 * ice; pRough = mix(0.07, 0.55, ice);` : ''}` });
    const f = m.onBeforeCompile; m.onBeforeCompile = (sh) => { f(sh); sh.uniforms.pTime = time; sh.fragmentShader = 'uniform float pTime;\n' + sh.fragmentShader; }; return m;
  };

  // roughens a smooth shape (the arch): pushes its points in and out by up to about amt metres, the same for points in the same place
  G.roughen = function (mesh, amt, seed = 0) {
    mesh.updateWorldMatrix(true, false); const p = mesh.geometry.attributes.position, n = mesh.geometry.attributes.normal, a = new T.Vector3(), N = (x, y, z) => Math.sin(x * 1.3 + Math.sin(y * 0.9 + seed) * 2) * Math.sin(y * 1.1 + Math.sin(z * 1.2) * 2) * Math.cos(z * 0.8 + x * 0.5 + seed);
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i); const k = amt * (0.6 * N(a.x * 0.35, a.y * 0.35, a.z * 0.35) + 0.3 * N(a.x, a.y * 1.3, a.z) + 0.25 * Math.sign(Math.sin(a.y * 1.9 + Math.sin(a.x * 0.3))) * 0.6);
      p.setXYZ(i, a.x + n.getX(i) * k, a.y + n.getY(i) * k * 0.5, a.z + n.getZ(i) * k);
    }
    mesh.geometry.computeVertexNormals(); return mesh;
  };

  // dry grass and sagebrush: crossed cards, lit like the ground they stand on
  G.pbrPlant = (S, name) => new T.MeshStandardMaterial({ map: Object.assign(S.c(name), { wrapS: T.ClampToEdgeWrapping, wrapT: T.ClampToEdgeWrapping }), alphaTest: 0.35, side: T.DoubleSide, roughness: 1 });
  G.plantCards = (n, w, h) => {
    const parts = []; for (let k = 0; k < n; k++) parts.push(new T.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY((k / n) * Math.PI));
    const g = ADDONS.mergeGeometries(parts), nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0); return g;
  };
})();
