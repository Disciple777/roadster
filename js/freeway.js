/* The expressway's realistic look, on top of js/pbr.js and the lamplight of js/street.js (see docs/graphics/highway.md):
   - a dry eight-lane road with polished tyre tracks, skid marks, a rumble strip and cat's eyes that light up in the headlights
   - behind the barrier line, one after another: sound walls grown over with ivy, planted banks, and yards with halls and containers
   - overhead sign gantries, billboards, and the ground of the city with its streets
   Nothing here can be hit: everything stands where no car gets, or high over the road like the start gantry. */
(function () {
  const G = window.G, T = window.THREE;
  const WALL = 2.3, POST = 5; // the sound wall stands this far behind the edge of the verge; metres between its posts

  // ---- the road ---------------------------------------------------------------------------------------------------
  // mask: R white paint, G tyre tracks. The strip is wide metres across; uv in metres after su, sv
  G.pbrFreeway = (S, mask, wide, len, lanes = 8, decks = false) => { const E = wide / 2 - lanes * 1.8, F = E.toFixed(2); // E: from the kerb to the first lane
    const m = G.pbrInject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true }), S, {
      su: wide, sv: len, uniforms: { tA: S.c('asphalt'), tAN: S.n('asphalt'), tKN: S.n('concrete'), tW: S.wear(), tM: mask },
      surface: `
        vec3 w = texture2D(tW, uv / 23.0).rgb, w2 = texture2D(tW, uv.yx / 71.0 + 0.2).rgb, a = texture2D(tA, uv / 2.6).rgb, k = texture2D(tM, uv / vec2(${wide.toFixed(3)}, ${len.toFixed(3)})).rgb;
        float lum = a.g / pMean(tA).g, away = length(wp - cameraPosition); a = mix(pMean(tA), a, 0.7);
        float lane = floor((uv.x - ${F}) / 3.6), lh = pHash(vec2(lane, 4.0)), lx = fract((uv.x - ${F}) / 3.6); // laid lane by lane: each a shade of its own, a tarred joint between them
        col = a * vec3(1.12, 1.1, 1.08) * (0.86 + 0.2 * lh) * (0.72 + 0.5 * w2.g);
        col *= 1.0 - 0.3 * k.g * (0.6 + 0.6 * w.b); // rubber
        float oil = smoothstep(0.3, 0.0, abs(lx - 0.5)) * (0.4 + 0.6 * w.g); col *= 1.0 - 0.16 * oil;
        // long skid marks, some of them drifting across the lane
        float sk = 0.0; for (int i = 0; i < 2; i++) { vec2 c = vec2(floor(uv.x / 7.2) + float(i) * 9.0, floor(uv.y / 58.0)); float h = pHash(c + 2.0), h2 = pHash(c.yx + 7.0), y = fract(uv.y / 58.0), x = fract(uv.x / 7.2) * 7.2 - ${F} - 4.2 * h2 - (h - 0.8) * 9.0 * y * y; sk = max(sk, step(0.72, h) * smoothstep(0.1, 0.2, y) * smoothstep(0.95, 0.5, y) * smoothstep(0.16, 0.09, min(abs(x), abs(x - 1.55)))); }
        col *= 1.0 - 0.5 * sk * (0.6 + 0.4 * w.g);
        float joint = smoothstep(0.05, 0.02, min(lx, 1.0 - lx) * 3.6 + (w.r - 0.4) * 0.05) * smoothstep(90.0, 30.0, away); col *= 1.0 - 0.45 * joint;
        float crack = smoothstep(0.34, 0.62, w.r) * smoothstep(0.42, 0.62, w2.g) * 0.6; col *= 1.0 - 0.6 * crack;
        vec2 pc = vec2(lane, floor(uv.y / 17.0)), pf = vec2(lx, fract(uv.y / 17.0)); float ph = pHash(pc + 13.0), patchy = step(0.92, ph) * step(0.03, pf.x) * step(pf.x, 0.97) * step(0.1, pf.y) * step(pf.y, 0.4 + 0.5 * fract(ph * 37.0)); col *= 1.0 - 0.34 * patchy; // filled again
        float paint = k.r * smoothstep(0.3, 0.58, lum * 0.42 + w.g * 0.6) * (1.0 - 0.6 * crack) * (1.0 - 0.5 * sk); col = mix(col, vec3(0.7, 0.69, 0.66) * (0.8 + 0.2 * lum), paint);
        float edge = ${(wide / 2).toFixed(3)} - abs(uv.x - ${(wide / 2).toFixed(3)}), rum = smoothstep(${(E - 0.78).toFixed(2)}, ${(E - 0.74).toFixed(2)}, edge) * smoothstep(${(E - 0.34).toFixed(2)}, ${(E - 0.38).toFixed(2)}, edge) * step(0.45, fract(uv.y / 0.6)); col *= 1.0 - 0.35 * rum * smoothstep(60.0, 25.0, away); // rumble strip outside the edge line
        col = mix(col, vec3(0.2, 0.18, 0.15), 0.5 * smoothstep(0.7, 0.0, edge) * w.g);
        #ifdef P_DETAIL
          vec3 n = pUnpack(texture2D(tAN, uv / 2.6)); pN = vec3(n.xy * (1.0 - 0.5 * paint) * (1.0 - 0.45 * k.g), 0.0); pRough = mix(mix(n.z, 0.56, 0.55 * k.g + 0.3 * oil), 0.5, max(paint * 0.6, patchy * 0.4));
        #endif
        // cat's eyes on the lane lines
        vec2 ce = vec2((lx > 0.5 ? lx - 1.0 : lx) * 3.6, (fract(uv.y / ${len.toFixed(3)} - 0.667) - 0.5) * ${len.toFixed(3)}); float on = step(0.5, lane + (lx > 0.5 ? 1.0 : 0.0)) * step(lane + (lx > 0.5 ? 1.0 : 0.0), ${(lanes - 0.5).toFixed(1)}), dot2 = smoothstep(0.085, 0.05, max(abs(ce.x), abs(ce.y))) * on; col = mix(col, vec3(0.6), dot2);
        ${decks ? `// the decks: a steel joint over every pier, a strip of concrete on either side of it
        float jy = abs(fract(uv.y / 28.0 + 0.5) - 0.5) * 28.0, up1 = smoothstep(1.2, 1.5, wp.y), band = up1 * smoothstep(0.75, 0.7, jy), lip = up1 * smoothstep(0.17, 0.15, jy), gap = up1 * step(jy + 0.07 * (abs(fract(uv.x / 0.24) - 0.5) * 2.0 - 0.5), 0.05);
        col = mix(col, vec3(0.17, 0.16, 0.15) * (0.6 + 0.6 * w.g) * (1.0 - 0.35 * k.g), band * 0.7); col = mix(col, vec3(0.2, 0.19, 0.18) * (0.7 + 0.5 * w.b), lip); col *= 1.0 - 0.9 * gap; pRough = mix(pRough, 0.42, lip);` : ''}
        pEye = dot2 * smoothstep(95.0, 12.0, away); pSheen = (0.25 + 0.75 * k.g) * (1.0 - 0.6 * crack);`,
    });
    const f = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh) => { f(sh); const k = G.skyU; Object.assign(sh.uniforms, { uZen: k.uZen, uHor: k.uHor, uGlow: k.uGlow });
      sh.fragmentShader = 'uniform vec3 uZen, uHor, uGlow; float pEye = 0.0, pSheen = 0.0;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 V = normalize(cameraPosition - vPwp), r = reflect(-V, vec3(0.0, 1.0, 0.0)); float f = pow(1.0 - max(V.y, 0.0), 6.0); vec3 s = mix(mix(uHor, uZen, smoothstep(0.0, 0.45, r.y)), uGlow, exp(-r.y * 14.0) * 0.6);
          totalEmissiveRadiance += s * f * 0.2 * pSheen + vec3(1.0, 0.94, 0.8) * pEye * 2.2; }`); };
    m.customProgramCacheKey = () => 'freeway' + key; return G.cityLit(m);
  };

  // ---- grass, with the bare and worn spots of a roadside -------------------------------------------------------------
  G.pbrVerge = (S) => G.cityLit(G.pbrInject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }), S, {
    world: true, uniforms: { tG: S.c('grass'), tGN: S.n('grass'), tW: S.wear() },
    surface: `
      vec3 w = texture2D(tW, wp.xz / 31.0).rgb, w2 = texture2D(tW, wp.xz / 7.0 + 0.3).rgb, g = texture2D(tG, wp.xz / 2.4).rgb;
      #ifdef P_FAR
        g *= mix(vec3(1.0), texture2D(tG, wp.zx / 13.0).rgb / pMean(tG), 0.4);
      #endif
      col = g * vec3(1.0, 0.96, 0.9) * (0.7 + 0.6 * w.g); float dry = smoothstep(0.42, 0.75, w.g * 0.6 + w2.g * 0.4); col = mix(col, vec3(dot(g, vec3(0.4, 0.5, 0.1))) * vec3(1.9, 1.6, 1.0), 0.45 * dry);
      float bare = smoothstep(0.62, 0.8, w2.g * 0.6 + w.b * 0.5); col = mix(col, vec3(0.13, 0.1, 0.072), 0.6 * bare);
      #ifdef P_DETAIL
        vec3 n = pUnpack(texture2D(tGN, wp.xz / 2.4)); pN = vec3(n.x, 0.0, n.y); pRough = n.z;
      #endif`,
  }));

  // ---- the sound wall: cast panels, ivy climbing up some of them. uv in metres: across = up, along = the lap -------------
  const wallMat = (S) => G.cityLit(G.pbrInject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }), S, {
    uniforms: { tP: S.c('panel'), tPN: S.n('panel'), tI: S.c('ivy'), tIN: S.n('ivy'), tW: S.wear() },
    surface: `
      vec2 q = uv.yx; vec3 w = texture2D(tW, q / 17.0).rgb, w2 = texture2D(tW, q / 5.0 + 0.4).rgb; float slab = floor(q.x / ${POST.toFixed(1)});
      col = texture2D(tP, q / 5.0).rgb * (0.86 + 0.2 * pHash(vec2(slab, 1.0))) * (0.7 + 0.55 * w.g); col *= 1.0 - 0.45 * smoothstep(0.9, 0.0, q.y) * (0.5 + w2.g); col *= 1.0 - 0.3 * smoothstep(0.5, 0.85, w.b) * smoothstep(1.5, 5.0, q.y);
      float reach = 7.5 * pNoise(vec2(q.x / 13.0, 3.0)) + 2.5 * pNoise(vec2(q.x / 3.1, 9.0)) - 3.4 + (w2.g - 0.5) * 2.2, top = 3.2 * (pNoise(vec2(q.x / 9.0, 21.0)) * 2.0 - 1.15) + (w2.r - 0.3), ivy = max(smoothstep(-0.12, 0.12, reach - q.y), smoothstep(-0.12, 0.12, top - (5.1 - q.y))); // from the ground up, and hanging over from behind
      vec2 iq = q / 1.45 + (w2.rg - 0.5) * 0.35; vec3 leaf = texture2D(tI, iq).rgb; leaf = mix(vec3(dot(leaf, vec3(0.3, 0.6, 0.1))), leaf, 0.78) * vec3(0.92, 0.8, 0.8) * (0.35 + 0.9 * w.g) * (0.7 + 0.6 * texture2D(tI, q / 6.7 + 0.3).g / pMean(tI).g * 0.5); col = mix(col * (1.0 - 0.45 * max(smoothstep(-0.7, 0.1, reach - q.y), smoothstep(-0.5, 0.1, top - 5.1 + q.y))), leaf, ivy);
      #ifdef P_DETAIL
        vec3 n = mix(pUnpack(texture2D(tPN, q / 5.0)), pUnpack(texture2D(tIN, iq)), ivy); pN = vec3(n.yx, 0.0); pRough = n.z;
      #endif`,
  }));

  // ---- halls and containers of sheet metal. uv in metres, colour per corner; blue of aKind marks the front with its doors ---
  const hallMat = (S, U) => { const m = G.pbrInject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0.1, vertexColors: true }), S, {
    uniforms: { tS: S.c('siding'), tSN: S.n('siding'), tW: S.wear() },
    surface: `
      vec3 w = texture2D(tW, uv / 19.0).rgb; vec4 sd = texture2D(tS, uv / 4.0); float base = smoothstep(1.3, 0.9, uv.y);
      col = vColor.rgb * sd.rgb * (0.74 + 0.5 * w.g) * (1.0 - 0.3 * smoothstep(2.5, 0.0, uv.y)); float flat1 = 0.0;
      if (vKind > 0.5) { // loading doors with a lamp over each, a concrete foot, a band under the roof
        float dx = abs(fract(uv.x / 7.0) - 0.5) * 7.0, id = floor(uv.x / 7.0), door = step(dx, 1.75) * step(uv.y, 4.1) * step(0.0, uv.y), up2 = step(0.72, pHash(vec2(id, vKind))), rim = step(dx, 1.95) * step(uv.y, 4.3) * (1.0 - door);
        vec3 dc = vec3(0.42, 0.43, 0.43) * (0.82 + 0.18 * smoothstep(0.03, 0.08, fract(uv.y / 0.52) * 0.52)) * (0.75 + 0.4 * w.g); col = mix(col, vec3(0.24, 0.23, 0.22) * (0.7 + 0.5 * w.g), base); col = mix(col, vec3(0.5, 0.4, 0.06), rim); col = mix(col, dc, door); flat1 = max(max(door, rim), base);
        float open = door * up2 * step(uv.y, 3.3); col = mix(col, vec3(0.03), open); vec2 l = vec2(dx, uv.y - 4.75); pGlow = open * vec3(1.0, 0.86, 0.6) * (0.28 + 0.4 * uv.y / 4.0) * (0.6 + 0.4 * step(0.4, fract(uv.x * 1.3 + floor(uv.y / 1.1) * 0.37))) + vec3(1.0, 0.8, 0.5) * (step(length(l), 0.16) * 3.0 + col * 1.6 * exp(-dx * dx * 0.5) * exp(-max(0.0, 4.75 - uv.y) * 0.42) * step(uv.y, 4.75));
        for (int i = 0; i < 1; i++) { float r = floor((uv.y - 5.4) / 1.5), hi = step(5.4, uv.y) * step(uv.y, 6.6) * step(0.12, fract(uv.x / 1.75)); float lt = step(0.5, pHash(vec2(floor(uv.x / 7.0), 8.0 + vKind))) * (0.45 + 0.55 * pHash(vec2(floor(uv.x / 1.75), vKind))) * (0.55 + 0.45 * smoothstep(5.4, 6.5, uv.y)) * step(0.05, abs(uv.y - 6.0)); col = mix(col, vec3(0.02, 0.025, 0.03), hi); pGlow = mix(pGlow, vec3(0.95, 0.8, 0.56) * lt * 0.34, hi); flat1 = max(flat1, hi); }
      }
      #ifdef P_DETAIL
        vec3 n = pUnpack(texture2D(tSN, uv / 4.0)); pN = vec3(n.xy * (1.0 - flat1), 0.0); pRough = mix(n.z, 0.7, flat1);
      #endif`,
  }); const f = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh) => { f(sh); sh.uniforms.uWayOn = U.on; sh.vertexShader = 'attribute float aKind; flat varying float vKind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKind = aKind;'); sh.fragmentShader = 'flat varying float vKind; uniform float uWayOn; vec3 pGlow = vec3(0.0);\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += pGlow * uWayOn;'); };
    m.customProgramCacheKey = () => 'hall' + key; return G.cityLit(m); };

  G.hallMat = hallMat;

  // ---- the ground of the city: its blocks, and streets with lamps between them. ox, oz: where the grid of houses starts -----
  G.freewayGround = (S, ox, oz) => { const U = G.freewayU, m = G.pbrInject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }), S, {
    world: true, values: { pOx: ox, pOz: oz }, uniforms: { tA: S.c('asphalt'), tG: S.c('grass'), tK: S.c('concrete'), tW: S.wear() },
    surface: `
      vec2 q = wp.xz - vec2(pOx, pOz), c = floor(q / 52.0), f = q - c * 52.0; vec3 w = texture2D(tW, wp.xz / 43.0).rgb, a = texture2D(tA, wp.xz / 3.0).rgb;
      vec2 r = abs(f - 48.4); r = min(r, 52.0 - r); float st = 1.0 - smoothstep(3.6, 3.75, min(r.x, r.y)), walk = (1.0 - smoothstep(5.0, 5.1, min(r.x, r.y))) * (1.0 - st);
      vec2 lot = floor(f / 11.5); float h = pHash(c * 5.0 + lot), away = length(wp - cameraPosition);
      vec3 yard = h < 0.36 ? texture2D(tG, wp.xz / 3.0).rgb * 0.8 : h < 0.7 ? a * 1.05 : texture2D(tK, wp.xz / 4.0).rgb * 0.24; if (h >= 0.36 && h < 0.7) yard = mix(yard, vec3(0.4), step(fract(f.x / 2.6), 0.05) * step(fract(f.y / 11.5), 0.42) * smoothstep(160.0, 60.0, away));
      col = mix(yard, a * 0.8, st); col = mix(col, texture2D(tK, wp.xz / 4.0).rgb * 0.34, walk); float line = (r.x < r.y ? step(r.x, 0.09) * step(fract(f.y / 6.0), 0.5) : step(r.y, 0.09) * step(fract(f.x / 6.0), 0.5)) * smoothstep(200.0, 80.0, away); col = mix(col, vec3(0.5, 0.36, 0.08), line * st);
      col *= 0.65 + 0.6 * w.g; vec2 lp = vec2(r.x < r.y ? r.x - 4.2 : r.y - 4.2, (fract((r.x < r.y ? f.y : f.x) / 26.0) - 0.5) * 26.0); pGlow = col * vec3(1.0, 0.72, 0.42) * 2.3 * exp(-dot(lp, lp) / 95.0); pRough = 0.92;`,
  }); const f = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh) => { f(sh); sh.uniforms.uWayOn = U.on; sh.fragmentShader = 'uniform float uWayOn; vec3 pGlow = vec3(0.0);\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += pGlow * uWayOn;'); };
    m.customProgramCacheKey = () => 'cityGround' + key; return G.cityLit(m); };
  G.freewayU = { on: { value: 0 } }; // how much the lights are on, by the time of day

  // ---- what stands where: the lap cut into stretches on both sides, with openings for the cross streets --------------------
  G.freewayPlan = function (track) {
    if (track.wayPlan) return track.wayPlan; const R = G.rng(411), out = [], L = track.length;
    for (const sg of [1, -1]) {
      const cuts = (track.crossings || []).map((X) => X.s).sort((a, b) => a - b), ends = cuts.length ? cuts.map((s, i) => [s + 9, (i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + L) - 9]) : [[0, L]]; let k = sg > 0 ? 0 : 1;
      for (const [a, b] of ends) for (let s = a; s < b - 1;) { let len = 170 + R() * 190; if (b - s - len < 110) len = b - s; out.push({ s0: s, s1: s + len, sg, kind: ['wall', 'bank', 'yard', 'bank', 'wall', 'yard', 'bank'][k++ % 7] }); s += len; }
    }
    return (track.wayPlan = out);
  };
  G.freewayAt = (track, s, sg) => { for (const p of G.freewayPlan(track)) if (p.sg === sg && G.wrap(s - p.s0, track.length) <= p.s1 - p.s0) return p.kind; return ''; };

  // ---- pictures: signs and advertisements, eight on each sheet (2 across, 4 down) -------------------------------------------
  const sheet = (draw) => G.canvasTexture(2048, 2048, (c) => { for (let i = 0; i < 8; i++) { c.save(); c.translate((i % 2) * 1024, (i >> 1) * 512); c.beginPath(); c.rect(0, 0, 1024, 512); c.clip(); c.textBaseline = 'middle'; draw(c, i, 1024, 512); c.restore(); } });
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  const SIGNS = [['CITY CENTER', 'Downtown', '', 'down'], ['HARBOR', 'Fish Market', 'EXIT 12', 'right'], ['AIRPORT', 'Terminals 1 – 4', 'EXIT 15', 'right'], ['SKYWAY LOOP', 'North', '', 'down'], ['STADIUM', 'Museum Park', 'EXIT 9', 'right'], ['RED ROCK   240', 'ATITLÁN   610', '', 'none']];
  const drawSign = (c, i, W, H) => {
    if (i > 5) { c.fillStyle = '#0b0c0d'; c.fillRect(0, 0, W, H); const t = i === 6 ? ['NO SPEED LIMIT', 'HOLD ON TIGHT'] : ['RAMPS AHEAD', 'CHECK THRUST']; // dot matrix
      c.fillStyle = '#ffb02e'; c.textAlign = 'center'; c.font = 'bold 118px Consolas, monospace'; c.fillText(t[0], W / 2, 170, W * 0.92); c.fillText(t[1], W / 2, 345, W * 0.92); c.fillStyle = 'rgba(8,9,10,0.75)'; for (let x = 0; x < W; x += 9) c.fillRect(x, 0, 3, H); for (let y = 0; y < H; y += 9) c.fillRect(0, y, W, 3); return; }
    const [a, b, exit, arrow] = SIGNS[i]; c.fillStyle = '#0d5a3a'; c.fillRect(0, 0, W, H); c.strokeStyle = '#f2f4f0'; c.lineWidth = 12; rr(c, 16, 16, W - 32, H - 32, 34); c.stroke(); c.fillStyle = '#f6f7f3'; const right = arrow === 'right', tx = right ? 60 : W / 2; c.textAlign = right ? 'left' : 'center';
    if (exit) { c.fillStyle = '#e9b91c'; rr(c, 60, 48, 270, 76, 12); c.fill(); c.fillStyle = '#14150f'; c.font = 'bold 60px Arial'; c.fillText(exit, 78, 88); c.fillStyle = '#f6f7f3'; }
    c.font = 'bold 128px Arial'; c.fillText(a, tx, exit ? 220 : 150, right ? 700 : 900); c.font = '600 96px Arial'; c.fillText(b, tx, exit ? 370 : 290, right ? 700 : 900);
    c.lineWidth = 34; c.lineCap = 'butt'; const arr = (x, y, ang) => { c.save(); c.translate(x, y); c.rotate(ang); c.fillRect(-15, -70, 30, 90); c.beginPath(); c.moveTo(-58, 10); c.lineTo(58, 10); c.lineTo(0, 84); c.fill(); c.restore(); };
    if (right) arr(870, 270, -2.35); else if (arrow === 'down') { arr(300, 408, 0); arr(724, 408, 0); }
  };
  const drawAd = (c, i, W, H) => {
    const sky = (a, b) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, W, H); }, big = (t, x, y, f, col, al = 'left', max) => { c.font = f; c.fillStyle = col; c.textAlign = al; c.fillText(t, x, y, max); }, disc = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    if (i === 0) { sky('#f4e3c4', '#e7bf86'); disc(790, 270, 180, '#fff8ea'); disc(790, 270, 150, '#5b3420'); disc(790, 262, 138, '#7d4a2a'); c.strokeStyle = '#fff8ea'; c.lineWidth = 34; c.beginPath(); c.arc(965, 270, 60, -1.3, 1.3); c.stroke(); big('MACH ONE', 60, 180, '900 120px Arial Black, Arial', '#5b2a14', 'left', 520); big('coffee, faster', 64, 310, 'italic 84px Georgia', '#8d4a22'); }
    if (i === 1) { sky('#0b1c4a', '#e0457c'); for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(255,220,120,${0.95 - k * 0.09})`; c.fillRect(620, 90 + k * 40, 330, 24 - k * 2); } big('LUNA', 60, 170, '900 170px Arial Black, Arial', '#fff'); big('HOTEL  &  ROOF BAR', 66, 310, '600 60px Arial', '#ffd9e6'); big('NEXT EXIT', 66, 415, 'bold 72px Arial', '#ffe08a'); }
    if (i === 2) { sky('#d8141c', '#8e0a12'); c.fillStyle = '#ffe11a'; c.beginPath(); c.moveTo(800, 30); c.lineTo(640, 290); c.lineTo(760, 290); c.lineTo(690, 490); c.lineTo(930, 210); c.lineTo(800, 210); c.lineTo(900, 30); c.fill(); big('THRUST', 50, 190, 'italic 900 150px Arial Black, Arial', '#fff', 'left', 600); big('ENERGY DRINK', 58, 330, 'bold 76px Arial', '#ffe11a'); }
    if (i === 3) { sky('#f3f4f2', '#cfd6da'); disc(810, 256, 205, '#17191b'); disc(810, 256, 122, '#b9c0c4'); disc(810, 256, 40, '#4b5257'); c.strokeStyle = '#3a3e42'; c.lineWidth = 12; for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283; c.beginPath(); c.moveTo(810 + Math.cos(a) * 165, 256 + Math.sin(a) * 165); c.lineTo(810 + Math.cos(a + 0.12) * 205, 256 + Math.sin(a + 0.12) * 205); c.stroke(); } big('GRIP', 50, 180, '900 190px Arial Black, Arial', '#17191b'); big('You will miss it', 58, 330, '64px Georgia', '#40474c'); big('when it is gone.', 58, 405, '64px Georgia', '#40474c'); }
    if (i === 4) { sky('#0e7f86', '#093f55'); disc(800, 300, 190, '#2f9e48'); disc(800, 300, 168, '#eaf6df'); disc(800, 300, 152, '#ef4a52'); c.fillStyle = '#2a1013'; for (let k = 0; k < 11; k++) { const a = k * 2.4, r = 30 + k * 9; c.beginPath(); c.ellipse(800 + Math.cos(a) * r, 300 + Math.sin(a) * r, 9, 15, a, 0, 7); c.fill(); } big('GUATERMELON', 50, 150, '900 96px Arial Black, Arial', '#fff', 'left', 600); big('ice cold soda', 56, 270, 'italic 84px Georgia', '#ffd4d6'); }
    if (i === 5) { sky('#1a1440', '#3b1d6e'); c.strokeStyle = '#ff5fb8'; c.lineWidth = 10; for (let k = 1; k < 6; k++) { c.globalAlpha = 1 - k * 0.15; c.beginPath(); c.arc(850, 400, k * 62, 3.5, 5.9); c.stroke(); } c.globalAlpha = 1; big('99.9', 50, 190, '900 210px Arial Black, Arial', '#ffe08a'); big('NIGHT DRIVE RADIO', 60, 370, 'bold 68px Arial', '#fff', 'left', 660); }
    if (i === 6) { sky('#fbd11e', '#f5a80f'); big('HIT A TREE?', 60, 160, '900 130px Arial Black, Arial', '#15161a', 'left', 900); big('CALL  THE  TREE  LAWYERS', 64, 300, 'bold 66px Arial', '#15161a'); c.fillStyle = '#15161a'; c.fillRect(60, 368, 904, 96); big('555 – 0199', W / 2, 418, '900 76px Arial Black, Arial', '#fbd11e', 'center'); }
    if (i === 7) { sky('#0c1016', '#28303c'); const g = c.createLinearGradient(0, 330, 0, 430); g.addColorStop(0, '#e9eef4'); g.addColorStop(1, '#5a6674'); c.fillStyle = g; c.beginPath(); c.moveTo(430, 420); c.quadraticCurveTo(450, 350, 580, 336); c.quadraticCurveTo(690, 246, 830, 316); c.quadraticCurveTo(960, 336, 984, 420); c.fill(); disc(560, 420, 48, '#07080a'); disc(872, 420, 48, '#07080a'); disc(560, 420, 26, '#8b95a0'); disc(872, 420, 26, '#8b95a0'); c.fillStyle = '#ff3b2a'; c.fillRect(956, 366, 28, 12); big('HALO', 60, 150, '200 170px Arial', '#fff'); big('Leave the ground.', 66, 285, '300 60px Arial', '#aeb9c6'); }
  };

  G.wayPics = { sheet, drawSign, drawAd };

  // ---- tools for building along a lap (also used by js/skyway.js) --------------------------------------------------------------
  G.wayKit = function (game) {
    const { scene, track, Q } = game, WO = G.WALK_OUT, up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), m4 = new T.Matrix4(), v = new T.Vector3(), k3 = new T.Vector3(), col = new T.Color(), p = {};
    const grp = new T.Group(); scene.add(grp); const put = (g, mat, cast) => { const m = new T.Mesh(g, mat); m.castShadow = !!cast && !!Q.shadows; m.receiveShadow = !!Q.shadows; grp.add(m); return m; };
    // a strip along the lap: prof = [distance outwards from the verge, height] from the road side outwards, sharp: corners stay corners. uv in metres (across, along)
    const strip = (s0, s1, sg, prof, sharp, { step = 4, flat } = {}) => { // it follows the height of the road, unless flat
      const n = Math.max(1, Math.round((s1 - s0) / step)), segs = sharp ? prof.slice(1).map((b, i) => [prof[i], b]) : [prof], pos = [], uv = [], idx = []; let run = 0;
      for (const sp of segs) { const base = pos.length / 3, w = sp.length, d = [run]; for (let k = 1; k < w; k++) d.push((run += Math.hypot(sp[k][0] - sp[k - 1][0], sp[k][1] - sp[k - 1][1])));
        for (let i = 0; i <= n; i++) { const s = s0 + ((s1 - s0) * i) / n; track.sample(G.wrap(s, track.length), p); const y = flat ? 0 : track.heightAt(s); for (let k = 0; k < w; k++) { const lat = sg * (WO + sp[k][0]); pos.push(p.x + p.rx * lat, sp[k][1] + y, p.z + p.rz * lat); uv.push(d[k], s); } }
        for (let i = 0; i < n; i++) for (let k = 0; k < w - 1; k++) { const a = base + i * w + k, b = a + 1, c = a + w, e = c + 1; if (sg > 0) idx.push(a, b, c, b, e, c); else idx.push(a, c, b, b, c, e); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    // copies, bundled by where they stand along the lap so that what is out of sight is skipped
    const many = (geo, mat, list, cast, small) => { // small: not in the reflection on the car's paint (layer 2)
       const by = new Map(); for (const o of list) { const k = o[8] | 0; if (!by.has(k)) by.set(k, []); by.get(k).push(o); }
      for (const l of by.values()) { const m = new T.InstancedMesh(geo, mat, l.length); l.forEach(([x, y, z, yaw, sx = 1, sy = 1, sz = 1, c], i) => { m.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromAxisAngle(up, yaw), k3.set(sx, sy, sz))); if (c) m.setColorAt(i, c.isColor ? c : col.set(c)); }); m.castShadow = !!cast && !!Q.shadows; m.receiveShadow = !!Q.shadows; m.computeBoundingSphere(); if (small) m.layers.set(2); grp.add(m); } };
    const at = (s, sg, out) => { track.sample(G.wrap(s, track.length), p); const lat = sg * (WO + out); return [p.x + p.rx * lat, p.z + p.rz * lat, Math.atan2(-p.tx, -p.tz)]; }, zone = (s) => Math.floor(G.wrap(s, track.length) / (track.length / 11)); game.camera.layers.enable(2);
    const paint = (g, c, kind) => { g = g.index ? g.toNonIndexed() : g; const k = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); if (kind != null) g.setAttribute('aKind', new T.BufferAttribute(new Float32Array(n).fill(kind), 1)); return g; };
    const box = (w, h, d, x, y, z, c = 0xffffff) => paint(new T.BoxGeometry(w, h, d).translate(x, y, z), c), merge = (l) => ADDONS.mergeGeometries(l);
    const place = (g, o, y = 0) => g.applyMatrix4(m4.compose(v.set(o.x, y, o.z), q.setFromAxisAngle(up, o.yaw), k3.set(1, 1, 1)));
    // a box of sheet metal: uv in metres on every side; and one of the eight pictures on a sheet
    const block = (w, h, d, c, kind) => { const parts = [], side = (len, yaw, off, k) => { const g = new T.PlaneGeometry(len, h).translate(0, h / 2, off).rotateY(yaw), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * len, u.getY(i) * h); parts.push(paint(g, c, k)); }; side(w, 0, d / 2, kind); side(w, Math.PI, d / 2, 0); side(d, Math.PI / 2, w / 2, 0); side(d, -Math.PI / 2, w / 2, 0); return parts; };
    const cell = (g, i) => { const u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, ((i % 2) + 0.004 + u.getX(k) * 0.992) / 2, 1 - ((i >> 1) + 1 - 0.004 - u.getY(k) * 0.992) / 4); return g; };
    return { grp, put, strip, many, at, zone, paint, box, merge, place, block, cell };
  };

  // ---- building it all --------------------------------------------------------------------------------------------------------
  G.buildFreeway = function (game, S) {
    const { scene, track, Q } = game, R = G.rng(512), U = G.freewayU, plan = G.freewayPlan(track), WO = G.WALK_OUT, up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), m4 = new T.Matrix4(), v = new T.Vector3(), k3 = new T.Vector3(), col = new T.Color(), p = {};
    const { put, strip, many, at, zone, paint, box, merge, place, block, cell } = G.wayKit(game);

    const grass = G.pbrVerge(S), conc = G.cityLit(G.pbrConcrete(S, { world: true, tint: 0xd8d2c8, dust: 0.5 })), wall = wallMat(S), steel = G.cityLit(new T.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.45, metalness: 0.55 }));
    const lot = G.cityLit(G.pbrInject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }), S, { world: true, uniforms: { tA: S.c('asphalt'), tAN: S.n('asphalt'), tW: S.wear() }, surface: `vec3 w = texture2D(tW, wp.xz / 29.0).rgb; col = texture2D(tA, wp.xz / 2.8).rgb * vec3(1.25, 1.2, 1.12) * (0.6 + 0.7 * w.g) * (1.0 - 0.4 * smoothstep(0.4, 0.7, w.r));
      #ifdef P_DETAIL
        vec3 n = pUnpack(texture2D(tAN, wp.xz / 2.8)); pN = vec3(n.x, 0.0, n.y); pRough = n.z;
      #endif` }));
    const L = { bar: [], grass: [], wall: [], cap: [], lot: [], fence: [] }, posts = [], fposts = [], refl = [], trees = [[], [], []], bushes = [], tufts = [], halls = [], boxes = [], roofs = [], ads = [], adPoles = [];
    const BANK = [[0.5, 0.1], [2.2, 0.35], [6, 2.3], [9.5, 4.1], [12.5, 4.5], [15, 3.9], [19.2, -0.05]], bankY = (o) => { for (let k = 1; k < BANK.length; k++) if (o <= BANK[k][0]) return G.lerp(BANK[k - 1][1], BANK[k][1], (o - BANK[k - 1][0]) / (BANK[k][0] - BANK[k - 1][0])); return 0; };
    const PAL = [0xb8c0c4, 0x7f97a8, 0xc9b48e, 0x8f4a3a, 0x59715f, 0xd8d4c8], BOX = [0xb8503a, 0x5480b4, 0x5f9c7c, 0xd29a3c, 0xa4a8ac, 0x94607f, 0xdedcd4];
    for (const z of plan) {
      const len = z.s1 - z.s0, sg = z.sg;
      L.bar.push(strip(z.s0, z.s1, sg, [[0.36, 0.12], [0.4, 0.26], [0.58, 0.5], [0.7, 1.05], [0.94, 1.05], [1.06, 0.5], [1.24, 0.26], [1.28, 0.1]], true)); // the barrier
      for (let s = z.s0 + 6; s < z.s1; s += 12) { const [x, y, yaw] = at(s, sg, 0.62); refl.push([x, 0.86, y, yaw, 1, 1, 1, null, zone(s, sg)]); }
      for (const s of [z.s0 + 0.2, z.s1 - 0.2]) { const [x, y, yaw] = at(s, sg, 0.82); posts.push([x, 0.6, y, yaw, 0.95, 1.2 / 5.5, 0.9, null, zone(s, sg)]); } // blunt ends at the openings
      if (z.kind === 'wall') {
        L.grass.push(strip(z.s0, z.s1, sg, [[1.1, 0.12], [WALL + 0.1, 0.2]])); L.grass.push(strip(z.s0, z.s1, sg, [[WALL + 0.3, 0.2], [9, 0.1], [19.2, -0.05]]));
        const n = Math.max(1, Math.round(len / POST)), d = len / n; L.wall.push(strip(z.s0, z.s1, sg, [[WALL, 0.05], [WALL + 0.001, 5.1]])); L.cap.push(strip(z.s0, z.s1, sg, [[WALL - 0.07, 5.02], [WALL - 0.07, 5.24], [WALL + 0.35, 5.24], [WALL + 0.35, 0]], true));
        for (let i = 0; i <= n; i++) { const [x, y, yaw] = at(z.s0 + i * d, sg, WALL + 0.12); posts.push([x, 2.75, y, yaw, 0.5, 1, 0.36, null, zone(z.s0 + i * d, sg)]); }
        for (let s = z.s0 + 2; s < z.s1 - 1; s += 1.6 + R() * 5) { const [x, y] = at(s, sg, WALL - 0.55 - R() * 0.3), k = 0.6 + R() * 0.7; bushes.push([x, 0.05, y, R() * 6, k, k * (0.8 + R() * 0.6), k, null, zone(s, sg)]); }
        for (let s = z.s0 + 5; s < z.s1 - 4; s += 7 + R() * 13) { const o = 6 + R() * 8, [x, y] = at(s, sg, o), k = 0.9 + R() * 0.45; trees[(R() * 3) | 0].push([x, 0, y, R() * 6, k, k, k, null, zone(s, sg)]); }
      } else if (z.kind === 'bank') {
        L.grass.push(strip(z.s0, z.s1, sg, BANK));
        for (let s = z.s0 + 4; s < z.s1 - 3; s += 5 + R() * 9) { const o = R() < 0.75 ? 9 + R() * 5 : 5 + R() * 3, [x, y] = at(s, sg, o), k = 0.75 + R() * 0.5; trees[R() < 0.5 ? 2 : (R() * 2) | 0].push([x, bankY(o) - 0.1, y, R() * 6, k, k * (0.9 + R() * 0.25), k, null, zone(s, sg)]); }
        for (let s = z.s0 + 2; s < z.s1 - 1; s += 1.1 + R() * 2.4) { const o = 1.9 + R() * R() * 9, [x, y] = at(s, sg, o), k = 0.5 + R() * 0.8; (R() < 0.62 ? bushes : tufts).push([x, bankY(o) - 0.08, y, R() * 6, k, k, k, null, zone(s, sg)]); }
      } else {
        L.lot.push(strip(z.s0, z.s1, sg, [[1.1, 0.12], [2, 0.06], [19.6, 0.02], [40, 0.0]])); L.fence.push(strip(z.s0, z.s1, sg, [[1.9, 0.1], [1.901, 2.7]]));
        for (let s = z.s0; s <= z.s1; s += 4) { const [x, y, yaw] = at(s, sg, 1.93); fposts.push([x, 1.4, y, yaw, 1, 1, 1, null, zone(s, sg)]); }
        for (let s = z.s0 + 8; s < z.s1 - 30;) { const w = Math.min(28 + R() * 30, z.s1 - s - 6), h = 8.5 + R() * 5, d = 15 + R() * 7; track.sample(G.wrap(s + w / 2, track.length), p); const lat = sg * (WO + 20 + d / 2), cx = p.x + p.rx * lat, cz = p.z + p.rz * lat, yaw = Math.atan2(-sg * p.rx, -sg * p.rz);
          if (track.distToRoad(cx, cz, 60) > WO + 14 && !G.inCrossing(track, cx, cz, w / 2 + 2)) halls.push({ x: cx, z: cz, yaw, w, h, d, c: PAL[(R() * PAL.length) | 0], k: 1 + ((R() * 40) | 0) }); s += w + 6 + R() * 16; }
        for (let s = z.s0 + 9; s < z.s1 - 12; s += 7 + R() * 16) { const o = 5 + R() * 8, n = 1 + ((R() * 3) | 0), turn = R() < 0.6; for (let k = 0; k < n; k++) { const [x, y, yaw] = at(s, sg, o + (R() - 0.5) * 0.3); boxes.push({ x, y: 0.05 + k * 2.62, z: y, yaw: yaw + (turn ? 0 : Math.PI / 2) + (R() - 0.5) * 0.04, c: BOX[(R() * BOX.length) | 0] }); } }
      }
      if (z.kind !== 'bank') for (let s = z.s0 + 45; s < z.s1 - 30; s += 170) ads.push({ s, sg, i: (ads.length * 3 + (sg > 0 ? 0 : 2)) % 8 });
    }
    for (const [k, mat, cast] of [['bar', conc, true], ['grass', grass], ['wall', wall], ['cap', conc, true], ['lot', lot]]) for (let i = 0; i < L[k].length; i += 2) put(merge(L[k].slice(i, i + 2)), mat, cast); // two neighbours at a time
    // the verge itself: grass between kerb and barrier, in place of the pavement (js/track.js leaves it to us)
    const link = G.canvasTexture(128, 128, (c, W, H) => { c.clearRect(0, 0, W, H); c.strokeStyle = 'rgba(190,196,200,0.95)'; c.lineWidth = 5; for (const [a, b, d, e] of [[0, 0, W, H], [W, 0, 0, H]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); } }, { repeat: true }); link.repeat.set(5, 5);
    const fence = G.cityLit(new T.MeshStandardMaterial({ map: link, transparent: true, depthWrite: false, side: T.DoubleSide, roughness: 0.5, metalness: 0.4 })); for (const g of L.fence) put(g, fence).layers.set(2);
    many(new T.BoxGeometry(1, 5.5, 1), conc, posts, false, true); many(new T.CylinderGeometry(0.04, 0.04, 2.7, 6), steel, fposts, false, true); many(new T.BoxGeometry(0.03, 0.1, 0.12), new T.MeshBasicMaterial({ color: new T.Color(1.5, 0.85, 0.2), toneMapped: false }), refl, false, true);
    // plants
    const hi = Q.level >= 4, kinds = [G.cardTree('oak', 5, hi ? 72 : 36), G.cardTree('oak', 21, hi ? 60 : 30), G.cardTree('pine', 9, hi ? 84 : 42)], bark = G.cityLit(new T.MeshStandardMaterial({ color: 0x4a3d33, roughness: 0.95 })), leaves = G.cityLit(G.pbrLeaves(S, 'leaves')), needles = G.cityLit(G.pbrLeaves(S, 'needles')); leaves.color.setRGB(0.9, 0.84, 0.76);
    trees.forEach((l, i) => { many(kinds[i].fol, i < 2 ? leaves : needles, l); many(kinds[i].trunk, bark, l, false, true); });
    if (Q.level >= 3) { many(G.plantCards(4, 2.3, 1.5), G.cityLit(G.pbrPlant(S, 'bush')), bushes, false, true); many(G.plantCards(3, 1.2, 0.8), G.cityLit(G.pbrPlant(S, 'tuft')), tufts, false, true); }

    // halls and containers: one mesh, uv in metres on every side
    const top = (w, d, h) => new T.BoxGeometry(w, 0.5, d).translate(0, h, 0), all = [], tops = [];
    for (const o of halls) { for (const g of block(o.w, o.h, o.d, o.c, o.k)) all.push(place(g, o)); tops.push(place(top(o.w + 0.5, o.d + 0.5, o.h), o).toNonIndexed()); for (let k = 0; k < 3; k++) tops.push(place(new T.BoxGeometry(2 + R() * 2, 1.2 + R(), 2).translate((R() - 0.5) * (o.w - 6), o.h + 0.8, (R() - 0.5) * (o.d - 5)), o).toNonIndexed()); }
    for (const o of boxes) { for (const g of block(2.44, 2.6, 12.2, o.c, 0)) all.push(place(g, o, o.y)); const g = paint(new T.PlaneGeometry(2.44, 12.2).rotateX(-Math.PI / 2).translate(0, 2.6, 0), o.c, 0); all.push(place(g, o, o.y)); }
    if (all.length) put(merge(all), hallMat(S, U), true); if (tops.length) put(merge(tops), conc, true);

    // ---- gantries: a truss from side to side with two or three signs, kept clear of ramps, crossings and the start
    const spots = []; for (let s = 260; s < track.length - 200; s += 40) { if (spots.length && s - spots[spots.length - 1] < 560) continue; if (G.nearCrossingS(track, s, 45) || track.ramps.some((r) => { const d = G.wrap(s - r.s + track.length / 2, track.length) - track.length / 2; return d > -50 && d < 190; }) || !track.clearAt(s, 12)) continue; spots.push(s); }
    const half = WO + 1.75, Y0 = 10.4, tr = [], bar = (a, b, r) => { const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A); tr.push(new T.CylinderGeometry(r, r, d.length(), 6).translate(0, d.length() / 2, 0).applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.clone().normalize())).translate(A.x, A.y, A.z)); };
    for (const y of [0, 1.7]) for (const z of [-0.75, 0.75]) bar([-half, Y0 + y, z], [half, Y0 + y, z], 0.11);
    for (let i = 0, n = 16; i < n; i++) { const a = -half + (2 * half * i) / n, b = -half + (2 * half * (i + 1)) / n; for (const z of [-0.75, 0.75]) bar([a, Y0 + (i % 2 ? 1.7 : 0), z], [b, Y0 + (i % 2 ? 0 : 1.7), z], 0.06); bar([a, Y0, i % 2 ? 0.75 : -0.75], [b, Y0, i % 2 ? -0.75 : 0.75], 0.05); }
    for (const x of [-half, half]) { for (const z of [-0.75, 0.75]) bar([x, 0, z], [x, Y0 + 1.7, z], 0.2); for (let y = 0.6; y < Y0; y += 1.6) bar([x, y, -0.75], [x, y + 1.4, 0.75], 0.06); }
    const faces = [], backs = [];
    const gants = spots.map((s, n) => { track.sample(s, p); const yaw = Math.atan2(-p.tx, -p.tz), o = { x: p.x, z: p.z, yaw }; // three pieces of the lap to read: left, middle, right
      const set = n % 3 === 0 ? [[-9.5, 0], [9.5, 1 + (n % 5)]] : n % 3 === 1 ? [[-10.5, 3], [0, 6 + ((n >> 1) % 2)], [10.5, 2]] : [[-6, 5], [8.5, 4]];
      for (const [x, i] of set) { const y = Y0 + 1.1, g = cell(new T.PlaneGeometry(9, 4.5), i).translate(x, y, 1.02); faces.push(place(g, o)); backs.push(place(new T.BoxGeometry(9.1, 4.6, 0.12).translate(x, y, 0.94), o).toNonIndexed()); }
      return [p.x, 0, p.z, yaw, 1, 1, 1, null, n]; });
    many(merge(tr), steel, gants, true);
    // ---- billboards on one leg, turned a little towards the road
    const adFaces = []; for (const a of ads) { const [x, z, yaw] = at(a.s, a.sg, 8.2), o = { x, z, yaw: yaw - a.sg * 0.24 }, h = 9.5; adFaces.push(place(cell(new T.PlaneGeometry(13, 6.5), a.i).translate(0, h + 3.25, 0.5), o)); backs.push(place(new T.BoxGeometry(13.4, 6.9, 0.7).translate(0, h + 3.25, 0.1), o).toNonIndexed(), place(new T.CylinderGeometry(0.42, 0.5, h, 10).translate(0, h / 2, 0), o).toNonIndexed(), place(new T.BoxGeometry(13.4, 0.12, 1.3).translate(0, h - 0.25, 1), o).toNonIndexed()); }
    const dark = G.cityLit(new T.MeshStandardMaterial({ color: 0x3c4146, roughness: 0.6, metalness: 0.4 })); if (backs.length) put(merge(backs), dark, true);
    const sheets = [[faces, sheet(drawSign), 0.62], [adFaces, sheet(drawAd), 0.8]].map(([f, map, k]) => { map.anisotropy = G.maxAniso || 4; const m = new T.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0, emissive: 0xffffff, emissiveMap: map }); m.userData.k = k; if (f.length) put(merge(f), m); return m; });
    const setTod = (t) => { U.on.value = G.clamp(t.lampPool * 1.9, 0.06, 1.15); for (const m of sheets) m.emissiveIntensity = m.userData.k * G.clamp(t.lampPool * 1.8, 0.05, 0.85); }; setTod(game.city ? game.city.tod : G.todOf(game.settings)); return { setTod, gantries: spots };
  };
})();
