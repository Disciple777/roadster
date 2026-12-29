// wild.js — the land around the wild circuits (RED ROCK, ALPINE): a terrain heightfield carved to fit the road (mesas,
// mountains, chasms under the gaps), tunnels and avalanche galleries, the cliff faces and broken bridges at the gaps,
// warning signs, the rock arch, the trestle and viaduct with their trains, the cable cars, and the decor.
// Everything here is looks only: the physics lives in track.js (decks, holes, roofs, spans) and car.js.
(function () {
  const T = THREE;

  // ---------- noise ----------
  const hash = (x, z) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const vnoise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, z, o = 4) => { let s = 0, a = 0.5, f = 1, n = 0; for (let k = 0; k < o; k++) { s += a * vnoise(x * f + k * 17.3, z * f - k * 9.1); n += a; f *= 2.03; a *= 0.5; } return s / n; };
  const ridge = (x, z) => { let s = 0, a = 0.5, f = 1, n = 0; for (let k = 0; k < 5; k++) { const r = 1 - Math.abs(vnoise(x * f + 31, z * f - 7) * 2 - 1); s += a * r * r; n += a; f *= 2.07; a *= 0.5; } return s / n; };
  const sstep = (a, b, x) => { const t = G.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  G.buildWild = function (game, city) {
    const { scene, track: tr, Q } = game;
    const D = G.TRACK, theme = D.theme, alps = theme === 'alps', isle = theme === 'isle', fjord = theme === 'fjord', atit = theme === 'atitlan', sea = isle || fjord || atit;
    const N = tr.N, ds = tr.ds, WO = G.WALK_OUT;
    const R = G.rng(alps ? 777 : isle ? 999 : fjord ? 888 : atit ? 502 : 555);
    const W = { update: null, setTod: null }, surf = G.surfaces(G.TRACK.theme, game.Q);
    const anim = []; // per-frame movers: (dt, t) => void

    // ================= terrain heightfield =================
    const cell = Q.level >= 4 ? 10 : Q.level >= 3 ? 12 : Q.level >= 2 ? 16 : 20;
    const M = 1400;
    const x0 = tr.minX - M, z0 = tr.minZ - M;
    const nx = Math.ceil((tr.maxX + M - x0) / cell) + 1, nz = Math.ceil((tr.maxZ + M - z0) / cell) + 1, n = nx * nz;
    const H = new Float32Array(n), dist = new Float32Array(n).fill(1e9), near = new Int32Array(n).fill(-1);
    // exact distance to the road close to it...
    const RAD = 90, rc = Math.ceil(RAD / cell);
    for (let i = 0; i < N; i++) {
      const px = tr.px[i], pz = tr.pz[i], cx = Math.round((px - x0) / cell), cz = Math.round((pz - z0) / cell);
      for (let a = -rc; a <= rc; a++) for (let b = -rc; b <= rc; b++) {
        const gx = cx + a, gz = cz + b;
        if (gx < 0 || gz < 0 || gx >= nx || gz >= nz) continue;
        const k = gz * nx + gx, d = Math.hypot(x0 + gx * cell - px, z0 + gz * cell - pz);
        if (d < dist[k]) { dist[k] = d; near[k] = i; }
      }
    }
    // ...and a chamfer sweep for everything further out (carrying the nearest sample along)
    const D1 = cell, D2 = cell * Math.SQRT2;
    const relax = (k, j, w) => { if (dist[j] + w < dist[k]) { dist[k] = dist[j] + w; near[k] = near[j]; } };
    for (let gz = 0; gz < nz; gz++) for (let gx = 0; gx < nx; gx++) {
      const k = gz * nx + gx;
      if (gx > 0) relax(k, k - 1, D1);
      if (gz > 0) { relax(k, k - nx, D1); if (gx > 0) relax(k, k - nx - 1, D2); if (gx < nx - 1) relax(k, k - nx + 1, D2); }
    }
    for (let gz = nz - 1; gz >= 0; gz--) for (let gx = nx - 1; gx >= 0; gx--) {
      const k = gz * nx + gx;
      if (gx < nx - 1) relax(k, k + 1, D1);
      if (gz < nz - 1) { relax(k, k + nx, D1); if (gx < nx - 1) relax(k, k + nx + 1, D2); if (gx > 0) relax(k, k + nx - 1, D2); }
    }
    // inside the loop? (scanline crossings of the centre line, per terrain row)
    const inside = new Uint8Array(n);
    {
      const P = []; for (let i = 0; i < N; i += 4) P.push([tr.px[i], tr.pz[i]]);
      for (let gz = 0; gz < nz; gz++) {
        const z = z0 + gz * cell, xs = [];
        for (let k = 0; k < P.length; k++) {
          const [ax, az] = P[k], [bx, bz] = P[(k + 1) % P.length];
          if ((az <= z) !== (bz <= z)) xs.push(ax + (z - az) / (bz - az) * (bx - ax));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const a = Math.max(0, Math.ceil((xs[k] - x0) / cell)), b = Math.min(nx - 1, Math.floor((xs[k + 1] - x0) / cell));
          for (let gx = a; gx <= b; gx++) inside[gz * nx + gx] = 1;
        }
      }
    }
    const isTunnel = (i) => tr.roof[i] > 0 && !(tunnelOf(i) || {}).side;
    const tunnelOf = (i) => tr.tunnels.find((t) => tr.sd(i * ds, t.s0) >= 0 && tr.sd(t.s1, i * ds) >= 0);
    // tunnel mouths: a heightfield can't drop from the mountain top to the road in a vertical face, so each portal gets a
    // notch: the land stays down at road level for the first PLEAD metres of the tunnel and PNOTCH metres either side of
    // it. A rock headwall with the opening in it closes the notch in front and a rock lid closes it on top (portals
    // below), and any land triangle that still reaches into the tube is dropped from the mesh
    const PLEAD = cell * 1.6 + 2, PNOTCH = WO + 2 + cell * 1.5, PHALF = PNOTCH + cell * 1.5 + 1;
    const portalDepth = (i) => { const t = tunnelOf(i); return t ? Math.min(tr.sd(i * ds, t.s0), tr.sd(t.s1, i * ds)) : 1e9; };

    // distant buttes / peaks scattered off the road
    const buttes = [];
    for (let k = 0; k < (alps || sea ? 0 : 46); k++) {
      const bx = tr.minX - 900 + R() * (tr.maxX - tr.minX + 1800), bz = tr.minZ - 900 + R() * (tr.maxZ - tr.minZ + 1800);
      const gx = Math.round((bx - x0) / cell), gz = Math.round((bz - z0) / cell);
      const r0 = 28 + R() * 110;
      if (dist[gz * nx + gx] < r0 + 70) continue;
      buttes.push({ x: bx, z: bz, r: r0, h: 22 + R() * (r0 < 60 ? 110 : 70) });
    }

    // VOLCANO ISLAND: the cone stands inside the loop, nudged towards the high road so it looms over the caldera leap;
    // sea stacks stand off the coast
    const VX = (tr.minX + tr.maxX) / 2 + 80, VZ = (tr.minZ + tr.maxZ) / 2 + 120, VH = 470, VR = 820, CRATER = VH * 0.62;
    W.volcano = { x: VX, z: VZ, y: CRATER }; const SPILL = isle ? [230, 1250, 1790, 2900, 3850, 4650].map((s) => { const p = tr.sample(s, {}); return Math.atan2(p.z - VZ, p.x - VX); }) : []; // each faces a stretch of the road
    const stacks = [];
    if (isle) for (let k = 0; k < 60 && stacks.length < 18; k++) {
      const bx = tr.minX - 600 + R() * (tr.maxX - tr.minX + 1200), bz = tr.minZ - 600 + R() * (tr.maxZ - tr.minZ + 1200);
      const gx = Math.round((bx - x0) / cell), gz = Math.round((bz - z0) / cell), r0 = 14 + R() * 34;
      if (inside[gz * nx + gx] || dist[gz * nx + gx] < r0 + 130) continue;
      stacks.push({ x: bx, z: bz, r: r0, h: 24 + R() * 60 });
    }
    // LAGO DE ATITLÁN: San Pedro, Tolimán and Atitlán south of the lake, Cerro de Oro on its shore
    const VOLC = [{ x: -650, z: 1250, h: 600, r: 650 }, { x: 500, z: 1150, h: 640, r: 600 }, { x: 950, z: 1450, h: 820, r: 740 }];
    const CERRO = { x: 110, z: 540, h: 62, r: 120 };
    for (let gz = 0; gz < nz; gz++) for (let gx = 0; gx < nx; gx++) {
      const k = gz * nx + gx, x = x0 + gx * cell, z = z0 + gz * cell, d = dist[k], i = near[k];
      const rh = tr.py[i];
      let h;
      if (isle) {
        if (inside[k]) {
          // jungle hills rising to the volcano, a crater at its top
          const dc = Math.hypot(x - VX, z - VZ);
          let cone = VH * Math.pow(Math.max(0, 1 - dc / VR), 1.6) + 22 * ridge(x / 240, z / 240) * (1 - sstep(VR * 0.3, VR, dc));
          if (dc < 140) cone += (CRATER - cone) * (1 - sstep(70, 140, dc));
          if (surf) { // gullies down its sides, and gaps in the rim where the lava spills over
            const an = Math.atan2(z - VZ, x - VX), tw = 1.6 * fbm(x / 170, z / 170, 3), q = dc / VR;
            cone -= (30 * Math.pow(Math.abs(Math.sin(an * 8 + tw * 3)), 0.7) + 13 * Math.abs(Math.sin(an * 19 + tw * 5))) * sstep(0.2, 0.36, q) * (1 - sstep(0.6, 0.95, q)) * sstep(170, 290, d);
            if (dc < 230) for (const a of SPILL) { const off = Math.abs(Math.atan2(Math.sin(an - a), Math.cos(an - a))) * dc; if (off < 52) cone += Math.min(0, CRATER + 2 - Math.max(0, dc - 80) * 0.12 - cone) * (1 - sstep(12, 52, off)) * (1 - sstep(200, 230, dc)); }
          }
          h = Math.max(rh * (1 - sstep(30, 240, d)), cone * sstep(10, 140, d)) + 16 * fbm(x / 150, z / 150, 3) * sstep(15, 160, d);
        } else {
          // beach, then the sea floor; where the road runs high it's a cliff coast
          h = rh * (1 - sstep(25, 180, d)) - 18 * sstep(30, 300, d) + 2.5 * fbm(x / 60, z / 60, 3);
          for (const b of stacks) {
            const bd = Math.hypot(x - b.x, z - b.z), rr = b.r * (0.8 + 0.4 * fbm(x / 30 + b.x, z / 30, 2));
            if (bd < rr + 14) h = Math.max(h, b.h * (1 - sstep(rr, rr + 12, bd)) - 18 * sstep(rr, rr + 12, bd));
          }
        }
      } else if (atit) {
        if (inside[k]) {
          // the lake: a strip of shore under the road, then a beach (low road) or a cliff (high road) into deep water
          h = (rh + 1) * (1 - sstep(WO + 6, WO + (rh > 14 ? 45 : 120), d)) - 50 * sstep(WO + 30, WO + 300, d) + 3 * fbm(x / 60, z / 60, 3);
          // Cerro de Oro, a lone hill on the south shore
          const dc = Math.hypot(x - CERRO.x, z - CERRO.z);
          if (dc < CERRO.r + 30) h = Math.max(h, CERRO.h * Math.pow(Math.max(0, 1 - dc / CERRO.r), 1.2) + 6 * fbm(x / 40, z / 40, 2) - 4);
        } else {
          // the highlands, and the three volcanoes standing over the south shore
          h = rh + sstep(20, 320, d) * (60 + 240 * ridge(x / 520, z / 520)) + 8 * fbm(x / 120, z / 120, 3);
          for (const v of VOLC) {
            const dv = Math.hypot(x - v.x, z - v.z);
            if (dv > v.r) continue;
            let cone = v.h * Math.pow(1 - dv / v.r, 1.45) + 30 * ridge(x / 200, z / 200) * (1 - dv / v.r);
            if (surf) { // barrancos: deep gullies the rain has cut down the sides
              const an = Math.atan2(z - v.z, x - v.x), tw = 1.6 * fbm(x / 170, z / 170, 3), q = dv / v.r;
              cone -= (34 * Math.pow(Math.abs(Math.sin(an * 7 + tw * 3)), 0.7) + 15 * Math.abs(Math.sin(an * 17 + tw * 5))) * sstep(0.06, 0.3, q) * (1 - sstep(0.55, 0.95, q)) * sstep(230, 330, d);
            }
            if (dv < 60) cone -= 25 * (1 - dv / 60); // a shallow crater
            const f = sstep(15, 220, d);
            h = Math.max(h, cone * f + rh * (1 - f));
          }
        }
      } else if (fjord) {
        if (inside[k]) {
          // the massif the road is cut into: it rises straight off the inside of the road
          h = rh + sstep(20, 300, d) * (60 + 380 * ridge(x / 600, z / 600)) + 6 * fbm(x / 90, z / 90, 3);
        } else {
          // a sheer wall down from the road into deep water, the fjord, then the far wall of the fjord
          h = (rh + 2) * (1 - sstep(WO + 6, WO + 70, d)) - 40 * sstep(WO + 20, WO + 140, d) + sstep(420, 800, d) * (180 + 520 * ridge(x / 700, z / 700)) + 4 * fbm(x / 50, z / 50, 3);
        }
      } else if (!alps) {
        // desert floor, mesas wherever the road climbs high, buttes in the distance
        h = 2.6 * fbm(x / 170, z / 170) + 1.1 * fbm(x / 35, z / 35, 2);
        if (rh > 4 && !tr.hole[i]) {
          const Rm = 30 + rh * 3.1 + 34 * (fbm(x / 90, z / 90, 3) - 0.5);
          h = Math.max(h, (rh - 0.4 + (d > 30 ? 3 * fbm(x / 60, z / 60, 2) : 0)) * (1 - sstep(Rm, Rm + 16, d)));
        }
        for (const b of buttes) {
          const bd = Math.hypot(x - b.x, z - b.z), rr = b.r * (0.85 + 0.3 * fbm(x / 50 + b.x, z / 50, 2));
          if (bd < rr + 20) h = Math.max(h, b.h * (1 - sstep(rr, rr + 18, bd)));
        }
      } else {
        // snowy valley inside the loop, mountains around it rising from the road
        const valley = inside[k] ? rh * (1 - sstep(40, 380, d)) : rh;
        const m = (inside[k] ? sstep(120, 520, d) * (30 + 120 * ridge(x / 520, z / 520)) : sstep(50, 520, d) * (110 + 420 * ridge(x / 650, z / 650)));
        h = valley + m + 6 * fbm(x / 120, z / 120, 3);
      }
      // the rock a tunnel goes through (all but the notch at each mouth)
      const notch = isTunnel(i) && d < PNOTCH && portalDepth(i) < PLEAD;
      if (isTunnel(i) && d < 110 && !notch) h = Math.max(h, (rh + tr.roof[i] + 28 + 10 * fbm(x / 40, z / 40, 2)) * (1 - sstep(60, 110, d)) + h * sstep(60, 110, d));
      // the road corridor: flat under the road, then a cut or a fill out to the natural ground
      if (!isTunnel(i) || notch) {
        const w = 1 - sstep(WO + cell * 0.8, WO + cell * 0.8 + (alps ? 30 : isle ? 36 : fjord ? 14 : atit ? 22 : 42), d);
        h = h + (rh - 0.35 - h) * w;
      }
      H[k] = h;
    }
    // chasms under the gaps: a canyon across the road that meanders off on either side
    for (const g of tr.gaps) {
      if (g.inTunnel) continue;
      const c = tr.sample(g.s0 + g.len / 2, {}), seed = g.s0 * 0.013;
      const cs = Math.ceil(700 / cell), cgx = Math.round((c.x - x0) / cell), cgz = Math.round((c.z - z0) / cell);
      g.meander = (u) => 26 * Math.sin(u / 85 + seed) * sstep(g.big ? 140 : 25, g.big ? 300 : 140, Math.abs(u));
      g.hw = (u) => g.len / 2 + 1 + (g.big ? Math.max(0, Math.abs(u) - 140) * 0.2 : Math.max(0, Math.abs(u) - 30) * 0.06);
      for (let a = -cs; a <= cs; a++) for (let b = -cs; b <= cs; b++) {
        const gx = cgx + a, gz = cgz + b;
        if (gx < 0 || gz < 0 || gx >= nx || gz >= nz) continue;
        const k = gz * nx + gx, x = x0 + gx * cell - c.x, z = z0 + gz * cell - c.z;
        const along = x * c.tx + z * c.tz, u = x * c.rx + z * c.rz;
        if (Math.abs(u) > 650) continue;
        const fl = g.floor + (sea ? Math.max(0, Math.abs(u) - 180) * 0.5 : 0);
        if (sea && fl >= H[k]) continue;
        // never cut into another stretch of the circuit
        if (dist[k] < WO + 30 && Math.abs(tr.sd(near[k] * ds, g.s0 + g.len / 2)) > g.len / 2 + 80) continue;
        const hw = g.hw(u), f = 1 - sstep(hw - cell * 1.15, hw, Math.abs(along - g.meander(u)));
        if (f > 0) H[k] = H[k] + (fl + 1.5 * fbm(x / 20, z / 20, 2) - H[k]) * f;
      }
    }
    const hAt = (x, z) => {
      const fx = G.clamp((x - x0) / cell, 0, nx - 1.001), fz = G.clamp((z - z0) / cell, 0, nz - 1.001);
      const gx = Math.floor(fx), gz = Math.floor(fz), u = fx - gx, v = fz - gz, k = gz * nx + gx;
      return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + nx] * (1 - u) + H[k + nx + 1] * u) * v;
    };
    const slopeAt = (x, z) => Math.hypot(hAt(x + 3, z) - hAt(x - 3, z), hAt(x, z + 3) - hAt(x, z - 3)) / 6;
    const distAt = (x, z) => dist[G.clamp(Math.round((z - z0) / cell), 0, nz - 1) * nx + G.clamp(Math.round((x - x0) / cell), 0, nx - 1)];
    W.hAt = hAt;
    // Volcano Island's streams of lava: each runs down the steepest way from a gap in the rim until it nears the road
    let flows = null;
    if (isle && surf) {
      const lines = [], glowOnly = true; W.waterTime = { value: 0 };
      SPILL.forEach((a, n) => {
        let x = VX + Math.cos(a) * 215, z = VZ + Math.sin(a) * 215, y = hAt(x, z), dx = Math.cos(a), dz = Math.sin(a); const run = [[VX + dx * 60, VZ + dz * 60], [VX + dx * 140, VZ + dz * 140], [x, z]], most = 70 + 60 * G.wrap(n * 0.618 + 0.3, 1);
        for (let i = 0; i < most; i++) {
          const gx = hAt(x + 9, z) - hAt(x - 9, z), gz = hAt(x, z + 9) - hAt(x, z - 9), l = Math.hypot(gx, gz); if (l < 0.8) break;
          dx = dx * 0.45 - (gx / l) * 0.55; dz = dz * 0.45 - (gz / l) * 0.55; const k = Math.hypot(dx, dz) || 1; dx /= k; dz /= k; // it keeps some of its way
          x += dx * 7; z += dz * 7; const ny = hAt(x, z); if (distAt(x, z) < WO + 42 || ny < 4 || ny > y + 5) break; y = ny; run.push([x, z]);
        }
        const wide = (i) => (8 + 6 * vnoise(i * 0.21, n * 7 + 3)) * (1 - 0.55 * sstep(0.7, 1, i / run.length)), hot = (i) => 1 - 0.6 * (i / run.length);
        for (let i = 1; i < run.length; i++) lines.push([...run[i - 1], ...run[i], wide(i - 1), wide(i), hot(i - 1), hot(i)]);
      });
      lines.push([VX, VZ, VX, VZ, 84, 84, 0.9, 0.9, glowOnly]);
      for (const g of tr.gaps) if (g.lava && !g.inTunnel) { const c = tr.sample(g.s0 + g.len / 2, {}), at = (u) => [c.x + c.rx * u + c.tx * g.meander(u), c.z + c.rz * u + c.tz * g.meander(u)]; const wet = (u) => { const [x, z] = at(u), y = hAt(x, z); return y < g.floor + 3.4 && y > g.floor - 4; }; for (let u = -420; u < 420; u += 20) if (wet(u) && wet(u + 20)) lines.push([...at(u), ...at(u + 20), g.hw(u) * 0.75, g.hw(u + 20) * 0.75, 0.75, 0.75, glowOnly]); }
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const l of lines) { a0 = Math.min(a0, l[0], l[2]); a1 = Math.max(a1, l[0], l[2]); b0 = Math.min(b0, l[1], l[3]); b1 = Math.max(b1, l[1], l[3]); }
      const box = new T.Vector4(a0 - 140, b0 - 140, a1 - a0 + 280, b1 - b0 + 280); flows = { map: G.lavaMap(lines, box, Q.level >= 4 ? 1024 : 768), box, vent: new T.Vector3(VX, CRATER, VZ), time: W.waterTime }; W.flows = lines.length;
    }

    // mesh
    {
      const pos = new Float32Array(n * 3);
      for (let gz = 0; gz < nz; gz++) for (let gx = 0; gx < nx; gx++) { const k = gz * nx + gx; pos.set([x0 + gx * cell, H[k], z0 + gz * cell], k * 3); }
      const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
      let q = 0;
      // is this point inside a tunnel tube (between its walls, over the road, under its ceiling)?
      const inTube = (x, y, z, i) => {
        for (let it = 0; it < 3; it++) i = ((i + Math.round(((x - tr.px[i]) * tr.tx[i] + (z - tr.pz[i]) * tr.tz[i]) / ds)) % N + N) % N;
        if (!isTunnel(i)) return false;
        const lat = (z - tr.pz[i]) * tr.tx[i] - (x - tr.px[i]) * tr.tz[i], y0 = tr.heightAt(i * ds + (x - tr.px[i]) * tr.tx[i] + (z - tr.pz[i]) * tr.tz[i]);
        return Math.abs(lat) < WO + 0.3 && y > y0 + 0.02 && y < y0 + tr.roof[i] + 0.2;
      };
      const pierces = (a, b, c) => {
        const ka = near[a]; if (ka < 0 || !(isTunnel(ka) || isTunnel(near[b]) || isTunnel(near[c]))) return false;
        if (Math.min(dist[a], dist[b], dist[c]) > WO + cell * 1.5) return false;
        const P = [a, b, c].map((k) => [x0 + (k % nx) * cell, H[k], z0 + Math.floor(k / nx) * cell]);
        const S = 8;
        for (let u = 0; u <= S; u++) for (let v = 0; u + v <= S; v++) {
          const wa = 1 - (u + v) / S, wb = u / S, wc = v / S;
          if (inTube(P[0][0] * wa + P[1][0] * wb + P[2][0] * wc, P[0][1] * wa + P[1][1] * wb + P[2][1] * wc, P[0][2] * wa + P[1][2] * wb + P[2][2] * wc, ka)) return true;
        }
        return false;
      };
      for (let gz = 0; gz < nz - 1; gz++) for (let gx = 0; gx < nx - 1; gx++) {
        const a = gz * nx + gx, b = a + 1, c = a + nx, d = c + 1; if (flows && Math.max(H[a], H[b], H[c], H[d]) < -10) continue; // the deep sea floor is never seen
        if (!pierces(a, c, b)) { idx[q++] = a; idx[q++] = c; idx[q++] = b; }
        if (!pierces(b, c, d)) { idx[q++] = b; idx[q++] = c; idx[q++] = d; }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setIndex(new T.BufferAttribute(idx.subarray(0, q), 1));
      g.computeVertexNormals();
      const ground = new T.Mesh(g, (W.landMat = surf ? (atit ? G.pbrHighland(surf) : alps ? G.pbrAlpine(surf) : fjord ? G.pbrFjord(surf) : isle ? G.pbrIsland(surf, flows) : G.pbrLand(surf)) : landMaterial(theme)));
      ground.receiveShadow = Q.shadows; ground.frustumCulled = false;
      scene.add(ground);
    }
    if (sea && surf) {
      const time = W.waterTime || { value: 0 }, look = isle ? { shallow: 'vec3(0.05, 0.27, 0.25)', deep: 'vec3(0.004, 0.06, 0.1)', mirror: '0.6' } : fjord ? { shallow: 'vec3(0.05, 0.105, 0.085)', deep: 'vec3(0.008, 0.03, 0.038)' } : {}, land = isle ? { tints: [[0.06, 0.06, 0.05], [0.11, 0.055, 0.042], [0.035, 0.055, 0.04]], tops: [112, 150] } : fjord ? { tints: [[0.075, 0.15, 0.62], [0.085, 0.15, 0.66], [0.035, 0.145, 0.7]], tops: [250, 340] } : {}, rect = new T.Vector4(x0 - cell / 2, z0 - cell / 2, nx * cell, nz * cell);
      const lake = new T.Mesh(new T.PlaneGeometry(20000, 20000), G.pbrLake(surf, { map: G.landMap(H, nx, nz, cell, city.sunDir, land), rect, sky: city.skyU, time, ...look }));
      lake.rotation.x = -Math.PI / 2; lake.position.set((tr.minX + tr.maxX) / 2, -1.6, (tr.minZ + tr.maxZ) / 2); lake.renderOrder = 1; scene.add(lake);
      anim.push((dt) => { time.value += dt; }); W.waterTime = time;
    } else if (sea) {
      // the ocean: one big sheet, see-through enough that the turquoise shallows show
      const waveTex = G.canvasTexture(256, 256, (ctx, Wd, Ht) => {
        const r = G.rng(23); ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, Wd, Ht);
        for (let k = 0; k < 400; k++) { const g = 100 + r() * 120 | 0; ctx.strokeStyle = `rgba(${g},${g},${g},0.5)`; ctx.lineWidth = 1 + r() * 2; ctx.beginPath(); const x = r() * Wd, y = r() * Ht; ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10, y - 4, x + 20 + r() * 20, y); ctx.stroke(); }
      }, { repeat: true });
      waveTex.repeat.set(400, 400);
      const seaMat = new T.MeshStandardMaterial({ color: fjord ? 0x163f4c : atit ? 0x1d5a6e : 0x1b86a8, roughness: fjord || atit ? 0.12 : 0.18, metalness: 0.35, transparent: true, opacity: fjord ? 0.94 : atit ? 0.9 : 0.84, bumpMap: waveTex, bumpScale: 0.6, depthWrite: false });
      const sea = new T.Mesh(new T.PlaneGeometry(20000, 20000), seaMat);
      sea.rotation.x = -Math.PI / 2; sea.position.set((tr.minX + tr.maxX) / 2, -1.6, (tr.minZ + tr.maxZ) / 2); sea.renderOrder = 1;
      scene.add(sea);
      anim.push((dt) => { waveTex.offset.x += dt * 0.004; waveTex.offset.y += dt * 0.0025; });
    }

    // ================= rock / snow / wood / steel materials =================
    const rockMat = W.landMat; // the land shader also reads well on instanced rock (strata by world height)
    const steel = new T.MeshStandardMaterial({ color: alps || fjord || atit ? 0x3a3f46 : isle ? 0x3a2e28 : 0x5a3a28, roughness: 0.6, metalness: 0.6 });
    const conc = surf ? G.pbrConcrete(surf, { world: true }) : new T.MeshStandardMaterial({ color: alps || fjord || atit ? 0x8c8f94 : isle ? 0x5e5652 : 0xa08470, roughness: 0.9 });
    const dark = new T.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.9 });
    const m4 = new T.Matrix4(), qq = new T.Quaternion(), ps = new T.Vector3(), sc = new T.Vector3(), up = new T.Vector3(0, 1, 0), eu = new T.Euler();
    const yawOf = (p) => Math.atan2(-p.tx, -p.tz); // local -Z down the road, local +X to its right

    // a strip along the road between two samples (like track.ribbon, for a stretch)
    const strip = (i0, i1, latA, yA, latB, yB, vLen = 8) => {
      const rows = i1 - i0 + 1, pos = new Float32Array(rows * 6), uv = new Float32Array(rows * 4), idx = [];
      for (let r = 0; r < rows; r++) {
        const i = (i0 + r) % N, rx = -tr.tz[i], rz = tr.tx[i], y = tr.py[i];
        pos.set([tr.px[i] + rx * latA, yA + y, tr.pz[i] + rz * latA, tr.px[i] + rx * latB, yB + y, tr.pz[i] + rz * latB], r * 6);
        uv.set([0, (r * ds) / vLen, 1, (r * ds) / vLen], r * 4);
        if (r < rows - 1) { const a = r * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    };
    const idxOf = (s) => Math.round(G.wrap(s, tr.length) / ds);

    // ================= tunnels & galleries =================
    const tileTex = G.canvasTexture(256, 256, (ctx, Wd, Ht) => {
      ctx.fillStyle = alps || fjord || atit ? '#b9bcbf' : isle ? '#4a3c36' : '#c2a68e'; ctx.fillRect(0, 0, Wd, Ht);
      const r = G.rng(13);
      for (let i = 0; i < 3000; i++) { const g = r() * 40 | 0; ctx.fillStyle = `rgba(${g},${g},${g},0.25)`; ctx.fillRect(r() * Wd, r() * Ht, 2, 2); }
      ctx.strokeStyle = 'rgba(40,40,40,0.55)'; ctx.lineWidth = 3;
      for (let k = 0; k <= 4; k++) { ctx.beginPath(); ctx.moveTo(0, k * Ht / 4); ctx.lineTo(Wd, k * Ht / 4); ctx.stroke(); ctx.beginPath(); ctx.moveTo(k * Wd / 4, 0); ctx.lineTo(k * Wd / 4, Ht); ctx.stroke(); }
      // dirty lower band
      const gr = ctx.createLinearGradient(0, 0, Wd, 0); gr.addColorStop(0, 'rgba(20,20,20,0.6)'); gr.addColorStop(0.35, 'rgba(20,20,20,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, Wd, Ht);
    }, { repeat: true });
    const wallMat = surf ? G.pbrConcrete(surf, { su: 5, sv: 6, tint: 0x9a9088, dust: 0.2, shade: false }) : new T.MeshStandardMaterial({ map: tileTex, color: 0x9a9a9a, roughness: 0.6, metalness: 0.05, side: T.DoubleSide });
    const ceilMat = new T.MeshStandardMaterial({ color: 0x25272b, roughness: 0.95, side: T.DoubleSide });
    const dashTex = G.canvasTexture(16, 128, (ctx, Wd, Ht) => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, Wd, Ht); ctx.fillStyle = '#fff'; ctx.fillRect(0, 8, Wd, Ht * 0.55); }, { repeat: true, srgb: false });
    const tubeLight = new T.MeshBasicMaterial({ map: dashTex, color: alps ? new T.Color(3.2, 2.9, 2.4) : fjord ? new T.Color(1.6, 2.8, 4) : isle ? new T.Color(4.5, 1.1, 0.2) : new T.Color(4, 1.9, 0.55), toneMapped: false, side: T.DoubleSide });
    const poolMat = new T.MeshBasicMaterial({ map: G.softSprite(), color: alps ? new T.Color(0.45, 0.43, 0.38) : fjord ? new T.Color(0.2, 0.34, 0.48) : isle ? new T.Color(0.75, 0.2, 0.05) : new T.Color(0.6, 0.34, 0.12), blending: T.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const pools = [];
    for (const t of tr.tunnels) {
      const i0 = idxOf(t.s0), i1 = i0 + Math.round((t.s1 - t.s0) / ds), h = t.h, side = t.side || 0;
      const g = new T.Group();
      const tube = isle && surf; if (tube) {
        // a lava tube: the same room, its walls and roof lumpy and hollowed outwards, never into the road
        const cut = []; for (let k = 0; k <= 8; k++) cut.push([-WO - 0.05, (k / 8) * (h - 1.2), -1, 0.1]); for (let k = 1; k < 12; k++) { const l = (k / 12) * 2 - 1; cut.push([l * (WO + 0.05), h - 1.2 * Math.abs(l), l * 0.7, 1]); } for (let k = 8; k >= 0; k--) cut.push([WO + 0.05, (k / 8) * (h - 1.2), 1, 0.1]);
        const pos = [], uv = [], high = [], idx = [], C = cut.length, rows = i1 - i0 + 1; let arc = 0; const along = cut.map((c, k) => (k ? (arc += Math.hypot(c[0] - cut[k - 1][0], c[1] - cut[k - 1][1])) : 0));
        for (let r = 0; r < rows; r++) { const i = (i0 + r) % N, rx = -tr.tz[i], rz = tr.tx[i], ease = Math.min(1, Math.min(r, rows - 1 - r) / 6);
          cut.forEach(([l, y, nl, ny], k) => { const s = r * ds, out = ease * (0.15 + 1.5 * vnoise(s / 4.5 + 40, along[k] / 3.6) + 0.5 * vnoise(s / 1.9, along[k] / 1.6 + 9)) * (y < 0.01 ? 0.3 : 1), a = l + nl * out; pos.push(tr.px[i] + rx * a, tr.py[i] + y + ny * out - (y < 0.01 ? 0.3 : 0), tr.pz[i] + rz * a); uv.push(along[k], s); high.push(y / h); if (r && k) { const q = r * C + k; idx.push(q, q - 1, q - C, q - 1, q - C - 1, q - C); } }); }
        const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); tg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); tg.setAttribute('high', new T.Float32BufferAttribute(high, 1)); tg.setIndex(idx); tg.computeVertexNormals();
        const m = new T.Mesh(tg, G.pbrTube(surf, W.waterTime)); m.castShadow = Q.shadows; m.receiveShadow = true; g.add(m);
      }
      for (const sg of tube ? [] : [-1, 1]) {
        if (sg === side) continue; // the gallery's open side
        g.add(new T.Mesh(strip(i0, i1, sg * (WO + 0.05), 0, sg * (WO + 0.05), h - 1.2, 6), wallMat));
        g.add(new T.Mesh(strip(i0, i1, sg * (WO - 0.6), h - 1.9, sg * (WO - 0.6), h - 1.6, 3.2), tubeLight)); // light line
      }
      const ceil = tube ? [] : [new T.Mesh(strip(i0, i1, -WO - 0.05, h - 1.2, 0, h, 8), ceilMat), new T.Mesh(strip(i0, i1, 0, h, WO + 0.05, h - 1.2, 8), ceilMat)];
      for (const m of ceil) { m.castShadow = Q.shadows; m.receiveShadow = true; g.add(m); }
      for (let i = i0 + 3; i < i1 - 2; i += 6) pools.push(i % N);
      if (side) {
        // gallery: concrete roof slab with snow on it, pillars along the open side
        g.add(new T.Mesh(strip(i0, i1, -WO - 1.2, h + 1.0, WO + 1.2, h + 1.0, 8), surf ? W.landMat : new T.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.9 })));
        g.add(new T.Mesh(strip(i0, i1, side * (WO + 1.2), h + 1.0, side * (WO + 1.2), h - 1.2, 8), conc));
        const cnt = Math.floor((i1 - i0) / 5), pil = new T.InstancedMesh(new T.BoxGeometry(1.1, 1, 1.4), conc, cnt);
        for (let k = 0; k < cnt; k++) {
          const i = (i0 + k * 5 + 2) % N, p = tr.sample(i * ds, {}), y = tr.py[i];
          m4.compose(ps.set(p.x + p.rx * side * (WO + 0.6), y + (h - 0.6) / 2, p.z + p.rz * side * (WO + 0.6)), qq.setFromAxisAngle(up, yawOf(p)), sc.set(1, h - 0.6, 1));
          pil.setMatrixAt(k, m4);
        }
        pil.castShadow = Q.shadows; g.add(pil);
      }
      // portals
      for (const [s, dir] of [[t.s0, 1], [t.s1, -1]]) {
        const p = tr.sample(s, {}), y = tr.heightAt(s), port = new T.Group();
        port.position.set(p.x, y, p.z); port.rotation.y = yawOf(p);
        if (side) {
          const lint = new T.Mesh(new T.BoxGeometry(2 * (WO + 2), 2.2, 3), conc); lint.position.set(0, h + 1.1, 0); port.add(lint);
        } else {
          // the mountain's face with the mouth cut out of it: legs either side and the rock over the opening, up to the
          // lid over the notch (the land behind is down at road level, see PLEAD)
          // local +Z * dir looks back down the road at the approaching car; the face's front sits just in front of the portal
          const top = h + 30, legW = PHALF - WO - 0.05, fz = -dir * 1.2;
          // its skyline: full height over the mouth, falling away to the shoulders so the ends sink into the hillside
          const topAt = (lat) => h + 5 + (top - h - 5) * (1 - sstep(WO + 5, PHALF, Math.abs(lat))) + 2.5 * (fbm(lat / 8 + s * 0.01, 3.7, 2) - 0.5);
          const face = (w, hh, cx, cy) => {
            const g = new T.BoxGeometry(w, hh, 3.2, Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(hh / 4)), 1), pa = g.attributes.position;
            for (let v = 0; v < pa.count; v++) { const vx = pa.getX(v) + cx, vy = pa.getY(v) + cy; if (vy > h + 0.5) pa.setY(v, h + 0.5 + (vy - h - 0.5) * (topAt(vx) - h - 0.5) / (top - h - 0.5) - cy); }
            // a rough rock face: push the front vertices in and out a little (never into the opening)
            for (let v = 0; v < pa.count; v++) {
              const vx = pa.getX(v) + cx, vy = pa.getY(v) + cy;
              if (pa.getZ(v) * dir < 1) continue; // front face only
              const edge = Math.abs(vx) < WO + 0.1 ? vy - h : Math.abs(vx) - WO; // flat round the opening
              const k = G.clamp((edge - 1) / 4, 0, 1);
              pa.setZ(v, pa.getZ(v) + dir * k * (3.2 * fbm(vx / 9 + s * 0.01, vy / 7, 3) - 1.2));
            }
            g.computeVertexNormals();
            const m = new T.Mesh(g, rockMat); m.position.set(cx, cy, fz); port.add(m);
          };
          for (const sg of [-1, 1]) face(legW, top + 4, sg * (WO + 0.05 + legW / 2), top / 2 - 2);
          face(2 * WO + 0.2, top - h, 0, (top + h) / 2);
          // a concrete frame round the opening
          const lint = new T.Mesh(new T.BoxGeometry(2 * (WO + 2.2), 2.2, 3.8), conc); lint.position.set(0, h + 1.1, dir * 0.9); port.add(lint);
          for (const sg of [-1, 1]) { const leg = new T.Mesh(new T.BoxGeometry(2.2, h, 3.8), conc); leg.position.set(sg * (WO + 1.1), h / 2, dir * 0.9); port.add(leg); }
          // the lid over the notch: the mountain's own surface (same shape as the land around it), starting level with
          // the top of the face and sinking a little under the land at its far edges so no seam shows from above
          const iP = idxOf(s), aEnd = PLEAD + cell * 1.5 + 3, nL = Math.ceil(aEnd / ds), nC = Math.ceil((2 * PHALF) / (cell / 2));
          const lp = [], li = [];
          for (let r = 0; r <= nL; r++) {
            const i = (((iP + dir * r) % N) + N) % N, a = r * ds, rx = -tr.tz[i], rz = tr.tx[i];
            for (let c = 0; c <= nC; c++) {
              const lat = -PHALF + (2 * PHALF * c) / nC, x = tr.px[i] + rx * lat, z = tr.pz[i] + rz * lat;
              let yy = tr.py[i] + h + 28 + 10 * fbm(x / 40, z / 40, 2);
              const f = sstep(0, cell * 1.5, a);
              yy = (y + topAt(lat)) * (1 - f) + yy * f;
              yy -= 3 * Math.max(sstep(PHALF - cell, PHALF, Math.abs(lat)), sstep(aEnd - cell, aEnd, a));
              lp.push(x, Math.max(yy, tr.py[i] + h + 1), z);
              if (r < nL && c < nC) { const k = r * (nC + 1) + c; li.push(k, k + nC + 1, k + 1, k + 1, k + nC + 1, k + nC + 2); }
            }
          }
          const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); lg.setIndex(li); lg.computeVertexNormals();
          const lid = new T.Mesh(lg, rockMat); lid.receiveShadow = true; lid.castShadow = Q.shadows; g.add(lid);
        }
        // name board over the mouth
        const board = new T.Mesh(new T.PlaneGeometry(14, 1.8), signMaterial(t.name, '#ffd23a', '#121315'));
        board.position.set(0, h + 1.1, side ? dir * 1.56 : dir * 2.86); if (dir < 0) board.rotation.y = Math.PI; port.add(board);
        port.traverse((o) => { if (o.isMesh) { o.castShadow = Q.shadows; o.receiveShadow = true; } });
        g.add(port);
      }
      scene.add(g);
    }
    if (pools.length) {
      const pm = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, pools.length);
      pools.forEach((i, k) => { m4.compose(ps.set(tr.px[i], tr.py[i] + 0.03, tr.pz[i]), qq.identity(), sc.set(11, 1, 11)); pm.setMatrixAt(k, m4); });
      pm.frustumCulled = false; scene.add(pm);
    }

    // ================= gaps: cliff faces, warning lights, broken bridges, the pit in the tunnel, water =================
    const lights = []; // [x, y, z, kind] kind 0 = red edge, 1 = green landing
    const stripeTex = G.canvasTexture(256, 32, (ctx, Wd, Ht) => { for (let x = -Ht; x < Wd; x += 32) { ctx.fillStyle = '#f5c518'; ctx.beginPath(); ctx.moveTo(x, Ht); ctx.lineTo(x + 16, Ht); ctx.lineTo(x + 16 + Ht, 0); ctx.lineTo(x + Ht, 0); ctx.fill(); } }, { repeat: true });
    const stripeMat = new T.MeshStandardMaterial({ map: stripeTex, roughness: 0.6, color: 0xffffff, emissive: 0x332200, polygonOffset: true, polygonOffsetFactor: -2 });
    stripeTex.repeat.set(6, 1);
    for (const g of tr.gaps) {
      for (const [s, face] of [[g.s0, 1], [g.s1, -1]]) {
        const p = tr.sample(s, {}), y = tr.heightAt(s), far = face < 0;
        let bot = g.floor - 2;
        if (!g.inTunnel) { bot = 1e9; for (let l = -WO - 6; l <= WO + 6; l += 4) { const q = tr.sample(s + face * 7, {}); bot = Math.min(bot, hAt(q.x + q.rx * l, q.z + q.rz * l) - 3); } bot = Math.max(bot, g.floor - 2); }
        const depth = y - bot;
        const width = g.inTunnel ? 2 * WO : 2 * (WO + 7);
        // the cliff (or the shaft wall in the tunnel) under the road end, facing into the gap
        const cg = new T.PlaneGeometry(width, depth, 10, 6);
        if (!g.inTunnel) {
          // ragged rock: narrows into a V as it goes down, bulges in and out, uneven bottom edge
          const pa = cg.attributes.position;
          for (let v = 0; v < pa.count; v++) {
            const x = pa.getX(v), y = pa.getY(v), k = (depth / 2 - y) / depth; // 0 at the road, 1 at the bottom
            const jig = Math.sin(x * 0.7 + y * 0.9 + s) * 0.5 + Math.sin(x * 1.9 - y * 1.3) * 0.5;
            pa.setX(v, x * (1 - 0.5 * k * k));
            if (k > 0.02) { pa.setZ(v, jig * 1.6 * Math.sqrt(k)); pa.setY(v, y + jig * 1.2 * k); }
          }
          cg.computeVertexNormals();
        }
        const cliff = new T.Mesh(cg, g.inTunnel && !flows ? dark : rockMat);
        cliff.position.set(p.x, y - depth / 2, p.z);
        cliff.rotation.y = yawOf(p) + (face > 0 ? Math.PI : 0);
        scene.add(cliff);
        // hazard stripe along the edge, lights along it: red on the take-off side, green where you land
        if (!(g.kick && !far)) {
          const st = new T.Mesh(new T.PlaneGeometry(2 * G.ROAD_HALF, 1.2).rotateX(-Math.PI / 2), stripeMat);
          st.position.set(p.x - p.tx * face * 0.7, y + 0.02, p.z - p.tz * face * 0.7); st.rotation.y = yawOf(p); scene.add(st);
        }
        for (let l = -WO + 0.6; l <= WO - 0.5; l += (2 * WO - 1.1) / 7) lights.push([p.x + p.rx * l - p.tx * face * 0.2, y + (g.kick && !far ? g.kick.h + 0.25 : 0.25), p.z + p.rz * l - p.tz * face * 0.2, far ? 1 : 0]);
      }
      if (g.inTunnel) {
        // the shaft: side walls down to the bottom, a glow from below
        const i0 = idxOf(g.s0), i1 = idxOf(g.s1);
        const rel = g.floor - tr.heightAt(g.s0);
        for (const sg of [-1, 1]) scene.add(new T.Mesh(strip(i0, i1, sg * WO, 0, sg * WO, rel, 6), flows ? rockMat : dark));
        const glow = new T.Mesh(strip(i0, i1, -WO, rel + 0.5, WO, rel + 0.5, 6), flows ? G.pbrLava(surf, { time: W.waterTime, dir: new T.Vector2(tr.tx[i0 % N], tr.tz[i0 % N]), hot: 0.75, size: 9 }) : new T.MeshBasicMaterial({ color: fjord ? new T.Color(0.2, 0.9, 1.8) : new T.Color(1.6, 0.25, 0.05), toneMapped: false }));
        scene.add(glow);
      }
      if (g.broken) buildBrokenBridge(g);
      if (g.water) buildWater(g);
      if (g.lava) buildLava(g);
      // warning signs ahead of it (on the roadside, or hung from the roof in a tunnel)
      for (const back of [300, 170]) {
        const s = g.s0 - (g.kick ? g.kick.len : 0) - back, p = tr.sample(s, {}), y = tr.heightAt(s), roof = tr.roofAt(s);
        if (tr.gapAt(s)) continue;
        const txt = back > 200 ? g.name : (g.kick ? 'FULL SPEED' : 'HOLD THRUST'), sub = back > 200 ? Math.round(g.len) + ' m GAP AHEAD' : g.kick ? 'JUMP ' + Math.round(g.len) + ' m' : 'NO ROAD ' + Math.round(g.len) + ' m';
        const mat = signMaterial(txt, back > 200 ? '#ffd23a' : '#ff4a3a', '#141518', sub);
        if (roof) {
          const b = new T.Mesh(new T.PlaneGeometry(12, 2.6), mat);
          b.position.set(p.x, y + roof - 2.6, p.z); b.rotation.y = yawOf(p) + Math.PI; scene.add(b);
        } else {
          for (const sg of [-1, 1]) {
            const grp = new T.Group(); grp.position.set(p.x + p.rx * sg * (WO + 2.6), y, p.z + p.rz * sg * (WO + 2.6)); grp.rotation.y = yawOf(p) + Math.PI - sg * 0.25;
            const b = new T.Mesh(new T.PlaneGeometry(7, 3.4), mat); b.position.y = 5.2; grp.add(b);
            const back2 = new T.Mesh(new T.BoxGeometry(7.2, 3.6, 0.2), dark); back2.position.set(0, 5.2, -0.12); grp.add(back2);
            for (const px of [-2.6, 2.6]) { const post = new T.Mesh(new T.BoxGeometry(0.25, 4, 0.25), steel); post.position.set(px, 2, -0.2); grp.add(post); }
            scene.add(grp);
          }
        }
      }
    }
    const lampGeo = new T.SphereGeometry(0.22, 8, 6);
    const edgeL = new T.InstancedMesh(lampGeo, new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), lights.length);
    lights.forEach((l, k) => { m4.makeTranslation(l[0], l[1], l[2]); edgeL.setMatrixAt(k, m4); });
    edgeL.frustumCulled = false; scene.add(edgeL);
    const lcol = new T.Color();
    anim.push((dt, t) => {
      const on = Math.sin(t * 9) > 0;
      lights.forEach((l, k) => edgeL.setColorAt(k, l[3] ? lcol.setRGB(0.3, 4, 1.2) : on ? lcol.setRGB(6, 0.3, 0.1) : lcol.setRGB(0.5, 0.03, 0.02)));
      edgeL.instanceColor.needsUpdate = true;
    });

    // a steel truss bridge torn apart over the gap: girders run out over the drop on both sides and stop, ragged
    function buildBrokenBridge(g) {
      const parts = [];
      const add = (s, l, y, w, hgt, len, yawAdd = 0, roll = 0) => {
        const p = tr.sample(s, {});
        parts.push({ x: p.x + p.rx * l, y: y.abs, z: p.z + p.rz * l, yaw: yawOf(p) + yawAdd, roll, w, hgt, len });
      };
      for (const [a, b, h0] of [[g.s0 - 46, g.s0 + 7, g.hNear], [g.s1 - 7, g.s1 + 46, g.hFar]]) {
        for (const sg of [-1, 1]) {
          const l = sg * (WO + 0.45);
          for (let s = a; s < b; s += 6) {
            const torn = s > g.s0 && s < g.s1, droop = torn ? (s < g.s0 + 10 ? (s - g.s0) * 0.35 : (g.s1 - s) * 0.35) : 0;
            add(s + 3, l, { abs: h0 + 4.2 - droop }, 0.35, 0.45, 6.2, 0, torn ? sg * 0.05 : 0);   // top chord
            add(s, l, { abs: h0 + 2.1 - droop * 0.5 }, 0.3, 4.2, 0.3);                           // post
            add(s + 3, l, { abs: h0 + 2.1 - droop * 0.7 }, 0.22, 0.22, 7.2, 0, 0.6 * (((s / 6) | 0) % 2 ? 1 : -1)); // diagonal
            if (torn || s < a + 1 || s > b - 7) continue;
            add(s, 0, { abs: h0 + 4.4 }, 2 * WO + 1, 0.3, 0.35); // cross beam overhead
          }
        }
        // the deck slab, hanging off the end over the drop
        const end = a < g.s0 ? g.s0 : g.s1, dir = a < g.s0 ? 1 : -1;
        add(end + dir * 3.2, 0, { abs: h0 - 0.9 - 0.8 }, 2 * WO, 1.4, 6.5, 0, 0);
      }
      const box = new T.BoxGeometry(1, 1, 1);
      const mesh = new T.InstancedMesh(box, steel, parts.length);
      parts.forEach((q, k) => {
        qq.setFromEuler(eu.set(q.roll, q.yaw, 0, 'YXZ'));
        m4.compose(ps.set(q.x, q.y, q.z), qq, sc.set(q.w, q.hgt, q.len)); mesh.setMatrixAt(k, m4);
      });
      mesh.castShadow = Q.shadows; mesh.receiveShadow = true; mesh.frustumCulled = false;
      scene.add(mesh);
      // piers standing in the gorge under the two ends
      for (const [s, h0] of [[g.s0 - 30, g.hNear], [g.s1 + 30, g.hFar]]) {
        const p = tr.sample(s, {}), fy = Math.min(hAt(p.x, p.z), h0 - 4);
        for (const sg of [-1, 1]) {
          const pier = new T.Mesh(new T.BoxGeometry(2.2, h0 - fy, 3), conc);
          pier.position.set(p.x + p.rx * sg * (WO - 1), (h0 + fy) / 2 - 1, p.z + p.rz * sg * (WO - 1)); pier.rotation.y = yawOf(p);
          scene.add(pier);
        }
      }
    }

    function buildWater(g) {
      const c = tr.sample(g.s0 + g.len / 2, {}), pos = [], idx = [], y = g.floor + 2.4;
      const S = 64, E = 640;
      for (let k = 0; k <= S; k++) {
        const u = -E + (2 * E * k) / S, a = g.meander(u), hw = g.hw(u) * 0.75;
        for (const sg of [-1, 1]) pos.push(c.x + c.rx * u + c.tx * (a + sg * hw), y, c.z + c.rz * u + c.tz * (a + sg * hw));
        if (k < S) { const q = k * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      let river = null;
      if (surf) { const time = { value: 0 }; anim.push((dt) => { time.value += dt; }); river = G.pbrRiver(surf, surf.n(atit ? 'water' : alps ? 'snow' : 'sand'), time, alps); }
      const water = new T.Mesh(geo, river || new T.MeshStandardMaterial({ color: alps ? 0x7fa8bd : 0x3a8c96, roughness: alps ? 0.3 : 0.12, metalness: 0.1, emissive: alps ? 0x0c1820 : 0x082226, side: T.DoubleSide }));
      scene.add(water);
    }

    // a lava river along the bottom of the chasm (only where the chasm was carved: never hanging over the sea)
    function lavaMaterial(k = 1) {
      const tex = G.canvasTexture(256, 256, (ctx, Wd, Ht) => {
        const r = G.rng(71);
        ctx.fillStyle = '#ff5a10'; ctx.fillRect(0, 0, Wd, Ht);
        for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(255,${200 + r() * 55 | 0},${60 + r() * 80 | 0},${0.35 + r() * 0.4})`; ctx.beginPath(); ctx.ellipse(r() * Wd, r() * Ht, 6 + r() * 20, 3 + r() * 8, r() * 3, 0, 7); ctx.fill(); }
        // dark crust plates drifting on it
        for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(${30 + r() * 30 | 0},${8 + r() * 8 | 0},4,${0.55 + r() * 0.4})`; ctx.beginPath(); const x = r() * Wd, y = r() * Ht; ctx.moveTo(x, y); for (let j = 0; j < 6; j++) ctx.lineTo(x + (r() - 0.5) * 34, y + (r() - 0.5) * 34); ctx.fill(); }
      }, { repeat: true });
      const m = new T.MeshBasicMaterial({ map: tex, color: new T.Color(2.4 * k, 1.1 * k, 0.5 * k), toneMapped: false, side: T.DoubleSide });
      anim.push((dt) => { tex.offset.y -= dt * 0.035; });
      return m;
    }
    function buildLava(g) {
      const c = tr.sample(g.s0 + g.len / 2, {}), y = g.floor + 2.4, S = 96, E = 420, pos = [], uv = [], idx = [];
      const ok = [];
      for (let k = 0; k <= S; k++) {
        const u = -E + (2 * E * k) / S, a = g.meander(u), hw = g.hw(u) * 0.8;
        for (const sg of [-1, 1]) { pos.push(c.x + c.rx * u + c.tx * (a + sg * hw), y, c.z + c.rz * u + c.tz * (a + sg * hw)); uv.push(sg < 0 ? 0 : hw / 12, u / 24); }
        ok.push(hAt(c.x + c.rx * u + c.tx * a, c.z + c.rz * u + c.tz * a) < y + 1 && hAt(c.x + c.rx * u + c.tx * a, c.z + c.rz * u + c.tz * a) > g.floor - 4);
      }
      for (let k = 0; k < S; k++) if (ok[k] || ok[k + 1]) { const q = k * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
      if (flows) {
        geo.setAttribute('side', new T.Float32BufferAttribute(Float32Array.from({ length: S * 2 + 2 }, (_, k) => (k & 1 ? 1 : -1)), 1)); scene.add(new T.Mesh(geo, G.pbrLava(surf, { time: W.waterTime, dir: new T.Vector2(c.rx, c.rz), hot: 0.57, size: 13, bright: 0.8 })));
        for (const u of [-46, 30, 74]) { const s = G.lavaSparks(Q.level >= 4 ? 70 : 30, { up: 9, wide: 7, time: W.waterTime, size: 0.5, seed: 9 + u }), a = g.meander(u); s.position.set(c.x + c.rx * u + c.tx * a, y, c.z + c.rz * u + c.tz * a); scene.add(s); }
      } else scene.add(new T.Mesh(geo, W.lavaMat || (W.lavaMat = lavaMaterial())));
      // the heat haze: a soft glow hanging over the river
      const glow = new T.Sprite(new T.SpriteMaterial({ map: G.softSprite(), color: new T.Color(1, 0.35, 0.08), blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: flows ? 0.2 : 0.7 }));
      glow.position.set(c.x, y + (flows ? 14 : 6), c.z); glow.scale.set(g.len * 2.2, 26, 1); scene.add(glow);
    }

    // ================= spans over the road =================
    for (const sp of tr.spans || []) {
      const g = new T.Group();
      g.position.set(sp.x, 0, sp.z); g.rotation.y = yawOf(sp);
      const groundAt = (u) => hAt(sp.x + sp.rx * u, sp.z + sp.rz * u);
      if (sp.kind === 'arch') {
        // two sandstone spires out of the river canyon, joined by a natural arch you fly under
        const Rr = WO + 12, tube = 4.2, cy = sp.y0 - Rr + tube;
        const arc = new T.Mesh(new T.TorusGeometry(Rr, tube, surf ? 28 : 8, surf ? 90 : 26, Math.PI), rockMat);
        if (surf) G.roughen(arc, 1.3);
        arc.position.y = cy; arc.scale.z = 1.2; g.add(arc);
        for (const sg of [-1, 1]) {
          const fy = Math.min(groundAt(sg * Rr), sp.base - 30);
          const sp1 = new T.Mesh(new T.CylinderGeometry(tube * (surf ? 0.98 : 1.15), tube * 1.9, cy - fy + 2, surf ? 36 : 9, surf ? 40 : 4), rockMat);
          if (surf) G.roughen(sp1, 1.3, sg);
          sp1.position.set(sg * Rr, (cy + fy) / 2, 0); g.add(sp1);
        }
      } else if (sp.kind === 'trestle' || sp.kind === 'viaduct') {
        const E = 320, via = sp.kind === 'viaduct';
        const deckMat = via && surf ? G.pbrBuilt(surf, 'stone', { size: 5.2 }) : via ? new T.MeshStandardMaterial({ color: 0x8d8a83, roughness: 0.95 }) : steel;
        const deck = new T.Mesh(new T.BoxGeometry(2 * E, sp.y1 - sp.y0, 6), deckMat); deck.position.y = (sp.y0 + sp.y1) / 2; g.add(deck);
        for (const sg of [-0.9, 0.9]) { const rail = new T.Mesh(new T.BoxGeometry(2 * E, 0.25, 0.15), steel); rail.position.set(0, sp.y1 + 0.12, sg); g.add(rail); }
        // legs (lattice towers) or stone piers, never inside the road corridor
        const step = via ? 34 : 26, legs = [];
        for (let u = -E + step / 2; u < E; u += step) {
          if (Math.abs(u) < WO + 8) continue;
          legs.push([u, groundAt(u)]);
        }
        let pm;
        if (via) {
          pm = new T.InstancedMesh(new T.BoxGeometry(5, 1, 6.5), deckMat, legs.length);
          legs.forEach(([u, fy], k) => { const hgt = sp.y0 - fy + 2; m4.compose(ps.set(u, fy - 2 + hgt / 2, 0), qq.identity(), sc.set(1, hgt, 1)); pm.setMatrixAt(k, m4); });
        } else {
          // steel lattice towers: a square frustum with a cross-braced see-through skin
          const lat = G.canvasTexture(64, 64, (ctx, Wd, Ht) => {
            ctx.clearRect(0, 0, Wd, Ht); ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
            ctx.strokeRect(2, 2, Wd - 4, Ht - 4); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Wd, Ht); ctx.moveTo(Wd, 0); ctx.lineTo(0, Ht); ctx.stroke();
          }, { repeat: true });
          lat.repeat.set(1, 7);
          const lm = new T.MeshStandardMaterial({ color: 0x5a3020, map: lat, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.7, metalness: 0.4 });
          const tg = new T.CylinderGeometry(2.4, 4.2, 1, 4, 1, true); tg.rotateY(Math.PI / 4); tg.translate(0, 0.5, 0);
          pm = new T.InstancedMesh(tg, lm, legs.length);
          legs.forEach(([u, fy], k) => { const hgt = sp.y0 - fy + 1; m4.compose(ps.set(u, fy - 1, 0), qq.identity(), sc.set(1, hgt, 1)); pm.setMatrixAt(k, m4); });
        }
        let k = legs.length;
        pm.count = k; pm.castShadow = Q.shadows; g.add(pm);
        if (via) {
          // a stone spandrel wall over each bay with the arch cut out of it
          const bayW = step - 5, rr = bayW / 2, hgtW = rr + 1.2;
          const shp = new T.Shape(); shp.moveTo(-bayW / 2, -hgtW); shp.lineTo(bayW / 2, -hgtW); shp.lineTo(bayW / 2, 0); shp.lineTo(-bayW / 2, 0); shp.lineTo(-bayW / 2, -hgtW);
          const hole = new T.Path(); hole.moveTo(-rr, -hgtW); hole.absarc(0, -hgtW, rr, Math.PI, 0, true); hole.lineTo(-rr, -hgtW); shp.holes.push(hole);
          const sg = new T.ExtrudeGeometry(shp, { depth: 6.5, bevelEnabled: false }); sg.translate(0, 0, -3.25);
          const am = new T.InstancedMesh(sg, deckMat, legs.length + 1);
          let a = 0;
          for (let j = 0; j + 1 < legs.length; j++) if (legs[j + 1][0] - legs[j][0] < step + 1) { m4.compose(ps.set((legs[j][0] + legs[j + 1][0]) / 2, sp.y0, 0), qq.identity(), sc.set(1, 1, 1)); am.setMatrixAt(a++, m4); }
          am.count = a; g.add(am);
        } else {
          // a girder span over the road, deep enough to read as the bit holding the track up
          for (const sz of [-2.8, 2.8]) { const gd = new T.Mesh(new T.BoxGeometry(2 * (WO + 9), 2.2, 0.4), steel); gd.position.set(0, sp.y0 + 1.1, sz); g.add(gd); }
        }
        // the train: rolls across, out of sight, and back round
        const train = makeTrain(via);
        train.position.y = sp.y1 + 0.2; g.add(train);
        const len = train.userData.len, speed = via ? 22 : 15, off = R() * 100;
        anim.push((dt, t) => { train.position.x = G.wrap(t * speed + off, 2 * E + len + 400) - E - len / 2 - 200; train.visible = Math.abs(train.position.x) < E + len; });
      } else if (sp.kind === 'gondola') {
        // two cables high over the jump, towers on the slopes, red cabins going both ways
        const cy = sp.y0 + 2.7 + 3.2;
        for (const off of [-3.5, 3.5]) {
          const cab = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 2 * sp.E, 5), steel); cab.rotation.z = Math.PI / 2; cab.position.set(0, cy, off); g.add(cab);
        }
        for (const u of [-sp.E + 10, -140, 140, sp.E - 10]) {
          const fy = groundAt(u), hgt = cy - fy + 2;
          const tw = new T.Mesh(new T.BoxGeometry(1.4, hgt, 1.4), steel); tw.position.set(u, fy + hgt / 2 - 1, 0); g.add(tw);
          const arm = new T.Mesh(new T.BoxGeometry(1, 0.8, 9), steel); arm.position.set(u, cy + 0.6, 0); g.add(arm);
        }
        const cabGeo = new T.BoxGeometry(3.2, 2.7, 2.5), red = new T.MeshStandardMaterial({ color: 0xd4191f, roughness: 0.35, metalness: 0.3 });
        const winMat = new T.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.05, metalness: 0.6, emissive: 0x332a18 });
        const cabs = sp.cabins.map((c) => {
          const cg = new T.Group();
          const body = new T.Mesh(cabGeo, red); body.position.y = 1.35; body.castShadow = Q.shadows; cg.add(body);
          const win = new T.Mesh(new T.BoxGeometry(3.25, 0.9, 2.55), winMat); win.position.y = 1.85; cg.add(win);
          const rod = new T.Mesh(new T.BoxGeometry(0.15, 3.2, 0.15), steel); rod.position.y = 2.7 + 1.6; cg.add(rod);
          scene.add(cg);
          return [c, cg];
        });
        anim.push(() => { for (const [c, cg] of cabs) { cg.position.set(c.x, c.y0, c.z); cg.rotation.y = yawOf(sp); } });
      } else if (sp.kind === 'rope') {
        // a sagging plank bridge strung across the gorge, a few planks gone, rope handrails, timber posts on each rim
        const wood = flows ? G.pbrFace(surf, 'boards', { size: 1.2, tint: 0x8a6a48, moss: 0.3 }) : new T.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.95 }), rope = new T.MeshStandardMaterial({ color: 0xb89a66, roughness: 1 });
        const U = 32, yAt = (u) => sp.y0 + 0.6 + 3 * (u / U) * (u / U), planks = [];
        for (let u = -U + 0.6; u < U; u += 0.9) if (R() > 0.12) planks.push(u);
        const pm = new T.InstancedMesh(new T.BoxGeometry(0.7, 0.18, 2.6), wood, planks.length);
        planks.forEach((u, k) => { m4.compose(ps.set(u, yAt(u), 0), qq.setFromEuler(eu.set((R() - 0.5) * 0.12, 0, Math.atan(6 * u / (U * U)))), sc.set(1, 1, 1)); pm.setMatrixAt(k, m4); });
        g.add(pm);
        for (const z of [-1.4, 1.4]) for (const dy of [0.15, 1.1]) {
          const pts = []; for (let k = 0; k <= 24; k++) { const u = -U + (2 * U * k) / 24; pts.push(new T.Vector3(u, yAt(u) + dy, z)); }
          g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.07, 5), rope));
        }
        for (const sg of [-1, 1]) for (const z of [-1.5, 1.5]) {
          const fy = Math.min(groundAt(sg * (U + 1)), yAt(U) - 1), hgt = yAt(U) + 2 - fy;
          const post = new T.Mesh(new T.CylinderGeometry(0.22, 0.28, hgt, 6), wood); post.position.set(sg * (U + 1), fy + hgt / 2, z); g.add(post);
        }
      } else if (sp.kind === 'geyser') {
        // two lava fountains out of the caldera, taking turns: bubbles and a glow first, then a column you must not touch
        const gp = tr.gapAt(sp.s), ly = gp ? gp.floor + 2.4 : sp.base - 40;
        const colMat = flows ? G.pbrFountain(surf, W.waterTime) : new T.MeshBasicMaterial({ map: (W.lavaMat || (W.lavaMat = lavaMaterial())).map, color: new T.Color(3, 1.2, 0.35), toneMapped: false });
        const cols = sp.cols.map((c) => {
          const col = new T.Mesh(new T.CylinderGeometry(2.0, 2.8, 1, 12, 1, true).translate(0, 0.5, 0), colMat); col.position.set(c.lat, ly, 0); g.add(col);
          const crown = new T.Mesh(new T.SphereGeometry(3.2, 10, 6), colMat); g.add(crown);
          const glow = new T.Sprite(new T.SpriteMaterial({ map: G.softSprite(), color: new T.Color(1, 0.4, 0.1), blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
          glow.scale.set(16, 16, 1); if (flows) { glow.scale.set(15, 22, 1); glow.material.color.setRGB(0.5, 0.12, 0.02); } g.add(glow);
          const ring = new T.Mesh(new T.RingGeometry(1.4, 3.4, 20), new T.MeshBasicMaterial({ color: new T.Color(4, 1.4, 0.3), toneMapped: false, transparent: true, side: T.DoubleSide, depthWrite: false }));
          ring.rotation.x = -Math.PI / 2; ring.position.set(c.lat, ly + 0.2, 0); g.add(ring);
          const drops = flows && G.lavaSparks(Q.level >= 4 ? 160 : 60, { up: 24, wide: 11, time: W.waterTime, size: 0.8, seed: 40 + c.lat }); if (drops) { drops.position.set(c.lat, ly, 0); g.add(drops); }
          return { c, col, crown, glow, ring, drops };
        });
        anim.push((dt, t) => {
          for (const o of cols) {
            const c = o.c, on = c.h > 0.01, top = c.y1;
            o.col.visible = o.crown.visible = on; if (o.drops) o.drops.visible = on;
            if (on) { o.col.scale.y = Math.max(0.1, top - ly); o.crown.position.set(c.lat, top, 0); o.crown.scale.set(1 + 0.15 * Math.sin(t * 20), 0.55, 1 + 0.15 * Math.cos(t * 17)); if (flows) o.crown.visible = false; }
            o.glow.position.set(c.lat, on ? top : ly + 3, 0);
            o.glow.material.opacity = on ? 1 : c.warn * (0.6 + 0.4 * Math.sin(t * 30));
            o.ring.material.opacity = c.warn ? 0.4 + 0.6 * c.warn : on ? 0.8 : 0;
            o.ring.scale.setScalar(1 + (c.warn ? 0.4 * Math.sin(t * 25) : 0));
          }
        });
      } else if (sp.kind === 'falls') {
        // a rock lip juts out of the mountain over the jump, and a river pours off its whole edge down to the fjord:
        // you fly under the lip and straight through the curtain
        const xa = -(WO + 14), xb = WO + 90, top = sp.y0 + 4, lw = xb - xa;
        const lipMat = surf ? rockMat : new T.MeshStandardMaterial({ color: 0x3b3e42, roughness: 0.92, flatShading: true });
        for (let k = 0; k < 9; k++) {
          const f = k / 8, x = xa + 6 + f * (lw - 12), kk = 7 + 5 * f + R() * 3;
          const rk = new T.Mesh(surf ? new T.IcosahedronGeometry(1, 12) : new T.DodecahedronGeometry(1, 0), lipMat);
          rk.position.set(x, top + kk * 0.35, (R() - 0.5) * 4); rk.scale.set(kk * 1.4, kk * 0.6, 9 + R() * 4); rk.rotation.set(R() * 0.4, R() * 3, R() * 0.4); g.add(rk);
          if (surf) { rk.updateMatrix(); rk.geometry.applyMatrix4(rk.matrix); rk.position.set(0, 0, 0); rk.scale.set(1, 1, 1); rk.rotation.set(0, 0, 0); rk.geometry.computeVertexNormals(); G.roughen(rk, 2.2, k); }
        }
        if (surf) for (let k = 0, u = xb - 4; k < 14; k++, u += 11) { // the lip grows out of the mountain
          const kk = 9 + k * 1.6, rk = new T.Mesh(new T.IcosahedronGeometry(1, 12), rockMat); rk.geometry.scale(kk * 1.5, kk * 0.8, 13 + k * 1.5).rotateY(k * 1.3).translate(u, top + 2 + k * 0.9, (R() - 0.5) * 5); rk.geometry.computeVertexNormals(); G.roughen(rk, 2.4, k + 20); g.add(rk);
          if (groundAt(u) > top + 12) break;
        }
        if (surf) { // three curtains, thrown outwards at the top, bulging and thinning
          const hgt = top + 1.8;
          for (const [dz, thick, speed, part] of [[0, 1, 1, 1], [2.6, 0.6, 0.88, 0.94], [-2, 0.55, 1.1, 0.97]]) {
            const w = lw * part, pg = new T.PlaneGeometry(w, hgt, 48, 10), p = pg.attributes.position, uv = pg.attributes.uv;
            for (let v = 0; v < p.count; v++) { const x = p.getX(v), dn = Math.max(0, hgt / 2 - p.getY(v)); p.setZ(v, dz + 1.3 * Math.sin(x * 0.21 + dz) + 0.7 * Math.sin(x * 0.53 + dz * 2) + 5.5 * Math.sqrt(dn / hgt)); uv.setXY(v, x / w + 0.5, dn); }
            const sh = new T.Mesh(pg, G.pbrFalls(surf, { wide: w, time: W.waterTime, sky: city.skyU, thick, speed })); sh.position.set((xa + xb) / 2, top - hgt / 2, 0); sh.renderOrder = 2; g.add(sh);
          }
        } else {
        const streak = G.canvasTexture(128, 256, (ctx, Wd, Ht) => {
          const r = G.rng(43); ctx.clearRect(0, 0, Wd, Ht);
          for (let k = 0; k < 260; k++) {
            const x = r() * Wd, a = 0.15 + r() * 0.5, w = 1 + r() * 4, y = r() * Ht, l = 30 + r() * 140;
            ctx.fillStyle = `rgba(235,245,255,${a})`; ctx.fillRect(x, y, w, l); if (y + l > Ht) ctx.fillRect(x, y - Ht, w, l);
          }
        }, { repeat: true });
        const hgt = top + 1.6;
        streak.repeat.set(lw / 14, hgt / 30);
        const wm = new T.MeshBasicMaterial({ map: streak, color: new T.Color(0.9, 0.97, 1.05), transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide });
        const sheets = [];
        for (const [dz, sc0, sp0] of [[0, 1, 1], [1.5, 1.3, 0.8], [-1.2, 0.8, 1.25]]) {
          const tx = streak.clone(); tx.needsUpdate = true; tx.repeat.set(lw / 14 * sc0, hgt / 30 * sc0);
          const m = wm.clone(); m.map = tx; m.opacity = dz ? 0.45 : 0.8;
          const sh = new T.Mesh(new T.PlaneGeometry(lw, hgt), m); sh.position.set((xa + xb) / 2, top - hgt / 2, dz); g.add(sh);
          sheets.push([tx, sp0]);
        }
        anim.push((dt) => { for (const [tx, v] of sheets) tx.offset.y += dt * 1.1 * v; });
        }
        // spray where it hits the water, and a veil of mist half way down
        const mist = new T.SpriteMaterial({ map: G.softSprite(), color: 0xe8f2f8, transparent: true, depthWrite: false, opacity: 0.55 });
        if (surf) { mist.opacity = 0.34; const lit = () => { const h = city.skyU.uHor.value; mist.color.copy(h).multiplyScalar(1.35); }; anim.push(lit); }
        for (let k = 0; k < (surf ? 22 : 10); k++) {
          const ms = new T.Sprite(mist); const sz = 30 + R() * 40;
          ms.position.set(xa + R() * lw, k < 7 ? 2 + R() * 10 : top * (0.3 + R() * 0.4), (R() - 0.5) * 16); ms.scale.set(sz, sz * 0.6, 1); g.add(ms);
        }
        g.userData.noShadow = true;
      } else if (sp.kind === 'kite') {
        // a giant barrilete from Sumpango flying over the Mirador leap: a paper disc of rings and petals, a fringe of
        // tissue-paper tassels, a bamboo frame behind it and four tethers down to the rims of the gorge
        const KR = 11.5, cy = sp.y0 + KR;
        const tex = G.canvasTexture(1024, 1024, (ctx, Wd) => {
          const c = Wd / 2, cols = ['#e8262a', '#f2c230', '#1d5fbf', '#16a34a', '#f08a2a', '#d94f9a', '#7a2bbf', '#ffffff', '#0fa3b1'];
          ctx.clearRect(0, 0, Wd, Wd);
          const rings = [[1.0, 32], [0.84, 24], [0.68, 16], [0.52, 12], [0.36, 8]];
          rings.forEach(([rr, nseg], ri) => {
            for (let k = 0; k < nseg; k++) {
              const a0 = (k / nseg) * Math.PI * 2, a1 = ((k + 1) / nseg) * Math.PI * 2;
              ctx.fillStyle = cols[(k + ri * 3) % cols.length];
              ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, c * rr * 0.98, a0, a1); ctx.closePath(); ctx.fill();
              ctx.fillStyle = cols[(k + ri * 3 + 4) % cols.length];
              const am = (a0 + a1) / 2, r0 = c * (rr - 0.14), r1 = c * rr * 0.95;
              ctx.beginPath(); ctx.moveTo(c + Math.cos(a0) * r0, c + Math.sin(a0) * r0); ctx.lineTo(c + Math.cos(am) * r1, c + Math.sin(am) * r1); ctx.lineTo(c + Math.cos(a1) * r0, c + Math.sin(a1) * r0); ctx.closePath(); ctx.fill();
            }
            ctx.strokeStyle = '#141414'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(c, c, c * rr * 0.98, 0, 7); ctx.stroke();
          });
          ctx.fillStyle = '#0f7a3a'; ctx.beginPath(); ctx.arc(c, c, c * 0.22, 0, 7); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath();
          for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 - Math.PI / 2, r = k % 2 ? c * 0.08 : c * 0.19; ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); }
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.arc(c, c, c * 0.06, 0, 7); ctx.fill();
        });
        const face = new T.MeshStandardMaterial({ map: tex, roughness: 0.85, side: T.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 });
        const disc = new T.Mesh(new T.CircleGeometry(KR, 48), face); disc.position.y = cy; g.add(disc);
        // tassel fringe round the rim, fluttering
        const tcol = [0xe8262a, 0xf2c230, 0x1d5fbf, 0x16a34a, 0xd94f9a, 0xf08a2a], NT = 72;
        const tas = new T.InstancedMesh(new T.PlaneGeometry(1.1, 2.6).translate(0, -1.3, 0), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: T.DoubleSide }), NT);
        const tcl = new T.Color(), flut = [];
        for (let k = 0; k < NT; k++) { tas.setColorAt(k, tcl.set(tcol[k % tcol.length])); flut.push(R() * 6); }
        const setTas = (t) => {
          for (let k = 0; k < NT; k++) {
            const a = (k / NT) * Math.PI * 2, w = Math.sin(t * 5 + flut[k]) * 0.35;
            m4.compose(ps.set(Math.cos(a) * (KR - 0.2), cy + Math.sin(a) * (KR - 0.2), 0.05), qq.setFromEuler(eu.set(w, 0, a + Math.PI / 2 + w * 0.4)), sc.set(1, 1, 1));
            tas.setMatrixAt(k, m4);
          }
          tas.instanceMatrix.needsUpdate = true;
        };
        setTas(0); g.add(tas);
        anim.push((dt, t) => setTas(t));
        // bamboo frame behind it
        const bamboo = new T.MeshStandardMaterial({ color: 0xb89a5a, roughness: 0.8 });
        for (let k = 0; k < 4; k++) {
          const b = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, KR * 2, 6), bamboo);
          b.position.set(0, cy, 0.4); b.rotation.z = (k / 4) * Math.PI; g.add(b);
        }
        // tethers down to the rims fore and aft of the gorge
        const tether = new T.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 1 });
        const gp = tr.gapAt(sp.s), reach = gp ? gp.len / 2 + 40 : 60;
        for (const [ax, along] of [[-KR * 0.7, -reach], [KR * 0.7, -reach], [-KR * 0.7, reach], [KR * 0.7, reach]]) {
          const bx = ax * 2.2, wx = sp.x + sp.rx * bx + sp.tx * along, wz = sp.z + sp.rz * bx + sp.tz * along;
          const a = new T.Vector3(ax, cy + (along < 0 ? -KR * 0.6 : KR * 0.6), 0), b = new T.Vector3(bx, hAt(wx, wz), -along);
          const rope = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 1, 4).translate(0, 0.5, 0), tether);
          rope.position.copy(a); rope.scale.y = a.distanceTo(b);
          rope.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize()); g.add(rope);
        }
        g.userData.noShadow = true;
      } else if (sp.kind === 'rocks') {
        // boulders bouncing down off the hillside, across the road and on into the lake
        const rm = new T.MeshStandardMaterial({ color: 0x4a423c, roughness: 0.95, flatShading: true });
        const ax = new T.Vector3(sp.rx, 0, sp.rz).cross(up).normalize(), road = tr.heightAt(sp.s);
        const bs = sp.rocks.map((c, k) => {
          const geo = new T.DodecahedronGeometry(c.r, 1), pa = geo.attributes.position;
          for (let v = 0; v < pa.count; v++) { const f = 0.85 + 0.3 * vnoise(pa.getX(v) * 0.9 + k * 5, pa.getY(v) * 0.9 + pa.getZ(v) * 0.7); pa.setXYZ(v, pa.getX(v) * f, pa.getY(v) * f, pa.getZ(v) * f); }
          geo.computeVertexNormals();
          const m = new T.Mesh(geo, rm); m.castShadow = Q.shadows; scene.add(m);
          return [c, m];
        });
        const dust = new T.SpriteMaterial({ map: G.softSprite(), color: 0x9a8a70, transparent: true, depthWrite: false, opacity: 0.45 });
        const puffs = bs.map(() => { const p = new T.Sprite(dust); p.scale.set(7, 4, 1); scene.add(p); return p; });
        anim.push(() => {
          bs.forEach(([c, m], k) => {
            const onRoad = Math.abs(c.u) < WO + 1, gy = onRoad ? road : hAt(c.x, c.z);
            const hop = Math.abs(Math.sin(c.u * 0.16 + k)) * (onRoad ? 0.8 : 2.2);
            m.position.set(c.x, gy + c.r * 0.85 + hop, c.z);
            m.quaternion.setFromAxisAngle(ax, -c.u / c.r);
            m.visible = Math.abs(c.u) < sp.E - 3 && gy > -1.2;
            puffs[k].position.set(c.x, gy + 1.5, c.z); puffs[k].visible = m.visible && hop < 0.4;
          });
        });
        // warning signs on the way in
        const back = tr.sample(sp.s - 160, {}), wy = tr.heightAt(sp.s - 160), mat = signMaterial('FALLING ROCKS', '#ffd23a', '#141518', 'DO NOT STOP');
        for (const sg of [-1, 1]) {
          const grp = new T.Group(); grp.position.set(back.x + back.rx * sg * (WO + 2.6), wy, back.z + back.rz * sg * (WO + 2.6)); grp.rotation.y = yawOf(back) + Math.PI - sg * 0.25;
          const b = new T.Mesh(new T.PlaneGeometry(7, 3.4), mat); b.position.y = 5.2; grp.add(b);
          for (const px of [-2.6, 2.6]) { const post = new T.Mesh(new T.BoxGeometry(0.25, 4, 0.25), steel); post.position.set(px, 2, -0.2); grp.add(post); }
          scene.add(grp);
        }
      } else if (sp.kind === 'ship') {
        // an old galleon wedged across the gorge, keel up high: you fly underneath it
        const wood = flows ? G.pbrFace(surf, 'boards', { size: 2.6, tint: 0x54422f, moss: 0.7, across: true }) : new T.MeshStandardMaterial({ color: 0x4a3322, roughness: 0.95 }), dk = new T.MeshStandardMaterial({ color: 0x2a1d14, roughness: 1 });
        const L = 38, Bm = 10, Hh = 7, shp = new T.Shape();
        // the hull's side profile in local X (along the ship) / Y: a flat keel, the bow and stern swept up
        shp.moveTo(-L / 2 + 6, 0); shp.lineTo(L / 2 - 7, 0); shp.quadraticCurveTo(L / 2 - 1, 0.5, L / 2 + 2, Hh + 2.5);
        shp.lineTo(L / 2 - 4, Hh + 1); shp.lineTo(-L / 2 + 4, Hh + 1); shp.lineTo(-L / 2 + 1, Hh + 4.5); shp.lineTo(-L / 2 - 1, Hh + 4.5); shp.quadraticCurveTo(-L / 2, 1, -L / 2 + 6, 0);
        const hg = new T.ExtrudeGeometry(shp, { depth: Bm - 4, bevelEnabled: true, bevelSize: 1.2, bevelThickness: 2, bevelSegments: 3, curveSegments: 6 });
        hg.translate(0, 0, -(Bm - 4) / 2);
        // round the bottom: pull the low vertices in so the hull reads as a hull, not a box
        const pa = hg.attributes.position;
        for (let v = 0; v < pa.count; v++) { const y = pa.getY(v), k = 1 - Math.min(1, Math.max(0, y) / (Hh * 0.8)); pa.setZ(v, pa.getZ(v) * (1 - 0.55 * k * k)); }
        hg.computeVertexNormals();
        const hull = new T.Mesh(hg, wood); hull.position.y = sp.y0; g.add(hull);
        const band = new T.Mesh(new T.BoxGeometry(L - 12, 0.5, Bm + 0.4), dk); band.position.set(0, sp.y0 + Hh * 0.7, 0); g.add(band);
        // broken masts leaning off it, torn sails
        const sail = new T.MeshStandardMaterial({ color: 0xcfc2a0, roughness: 1, side: T.DoubleSide });
        [[-8, 14, 0.25], [4, 22, -0.18], [13, 10, 0.5]].forEach(([u, hgt, lean]) => {
          const m = new T.Mesh(new T.CylinderGeometry(0.35, 0.5, hgt, 7).translate(0, hgt / 2, 0), wood); m.position.set(u, sp.y0 + Hh, 0); m.rotation.z = lean; m.rotation.x = lean * 0.6; g.add(m);
          const sg = new T.PlaneGeometry(hgt * 0.55, hgt * 0.4, 4, 3), sa = sg.attributes.position;
          for (let v = 0; v < sa.count; v++) { sa.setZ(v, Math.sin(sa.getX(v) * 0.7) * 0.8); if (sa.getY(v) < -hgt * 0.1 && R() < 0.4) sa.setY(v, sa.getY(v) + R() * 2); }
          sg.computeVertexNormals();
          const sl = new T.Mesh(sg, sail); sl.rotation.y = Math.PI / 2; sl.position.y = hgt * 0.62; m.add(sl);
        });
        if (flows) { // gun ports, wales, the rail, the bowsprit, windows in the stern
          const bits = [], pt = (x, y, z, w, h, d, r = 0, m = dk) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, sp.y0 + y, z); b.rotation.z = r; g.add(b); bits.push(b); };
          for (const z of [-1, 1]) {
            for (let k = 0; k < 8; k++) if (k !== 3) { pt(-12 + k * 3.3, Hh * 0.5, z * (Bm / 2 + 0.06), 1.15, 1.05, 0.25); pt(-12 + k * 3.3, Hh * 0.5 + 0.85, z * (Bm / 2 + 0.4), 1.25, 0.12, 0.9, 0, wood); }
            for (const y of [0.28, 0.86]) pt(0, Hh * y, z * (Bm / 2 + 0.08), L - 9 + y * 4, 0.28, 0.35);
            for (let k = 0; k < 15; k++) if (k % 7 !== 4) pt(-14 + k * 2, Hh + 1.75, z * (Bm / 2 - 0.4), 0.2, 1.5, 0.2, (k * 37 % 5 - 2) * 0.05, wood); pt(-4, Hh + 2.45, z * (Bm / 2 - 0.4), 20, 0.18, 0.28, 0.01, wood);
            for (const u of [-1, 1]) pt(-L / 2 - 1.15, Hh + 1.2 + u * 0.95, z * 1.7, 0.2, 1.2, 1.5);
          }
          const bow = new T.Mesh(new T.CylinderGeometry(0.16, 0.36, 11, 7).translate(0, 5.5, 0), wood); bow.position.set(L / 2, sp.y0 + Hh + 1.2, 0); bow.rotation.z = -1.15; g.add(bow);
        }
        // hawsers down to the rims holding it
        for (const sg of [-1, 1]) {
          const ax = sg * (L / 2 - 2), ay = sp.y0 + Hh, bx = sg * (L / 2 + 10), by = groundAt(bx);
          const rr = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 1, 4).translate(0, 0.5, 0), dk);
          rr.position.set(ax, ay, 0); rr.scale.y = Math.hypot(bx - ax, by - ay); rr.rotation.z = Math.atan2(-(bx - ax), by - ay); g.add(rr);
        }
      }
      g.traverse((o) => { if (o.isMesh && !(g.userData.noShadow && o.material.transparent)) { o.castShadow = o.castShadow || Q.shadows; o.receiveShadow = true; } });
      scene.add(g);
    }

    function makeTrain(swiss) {
      const g = new T.Group();
      const cols = swiss ? [0xc8141b, 0xc8141b, 0xc8141b, 0xc8141b] : [0xe0a020, 0x6b3a26, 0x2e4a5c, 0x7a6a50, 0x3d3d40, 0x6b3a26, 0x8a2e20, 0x2e4a5c];
      let x = 0;
      cols.forEach((c, k) => {
        const len = swiss ? 24 : k ? 15 : 20, hgt = swiss ? 4 : k ? 3.6 : 4.4;
        const car = new T.Mesh(new T.BoxGeometry(len, hgt, 3.1), new T.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.3 }));
        car.position.set(x + len / 2, hgt / 2 + 0.6, 0); g.add(car);
        if (swiss) {
          const win = new T.Mesh(new T.BoxGeometry(len - 1, 1, 3.15), new T.MeshStandardMaterial({ color: 0x0b0e12, emissive: 0x6a5530, emissiveIntensity: 1.2, roughness: 0.1 }));
          win.position.set(x + len / 2, 2.9, 0); g.add(win);
        }
        if (!k) {
          const lamp = new T.Mesh(new T.BoxGeometry(0.3, 0.5, 1.6), new T.MeshBasicMaterial({ color: new T.Color(6, 5.4, 4), toneMapped: false }));
          lamp.position.set(-0.1, 1.8, 0); g.add(lamp);
        }
        x += len + 0.8;
      });
      g.userData.len = x;
      return g;
    }

    // ================= decor =================
    const placeScatter = (count, ok) => {
      const out = [];
      for (let k = 0; k < count * 6 && out.length < count; k++) {
        const x = tr.minX - 700 + R() * (tr.maxX - tr.minX + 1400), z = tr.minZ - 700 + R() * (tr.maxZ - tr.minZ + 1400);
        const d = distAt(x, z), y = hAt(x, z);
        if (ok(x, z, d, y)) out.push([x, y, z, R()]);
      }
      return out;
    };
    const instance = (geo, mat, list, f) => {
      const m = new T.InstancedMesh(geo, mat, list.length);
      list.forEach((it, k) => { f(it, m4, k); m.setMatrixAt(k, m4); });
      m.castShadow = Q.shadows; m.receiveShadow = true; m.frustumCulled = false;
      scene.add(m); return m;
    };
    const dens = Q.cityDensity;
    // the sculpted and textured version of a rock or plant takes over from the simple one when its files are in
    const sculpted = (name, list, f, old = [], split = false) => { // split: in four parts, so the ones out of sight are skipped
      if (!surf || !(surf.detail || name.startsWith('hoodoo')) || !list.length) return; // low quality: only the towers beside the road
      const mat = G.pbrProp(surf, name); if (isle) mat.color.setRGB(0.36, 0.33, 0.32); // black basalt
      const mx = (tr.minX + tr.maxX) / 2, mz = (tr.minZ + tr.maxZ) / 2, parts = split ? [0, 1, 2, 3].map((q) => list.filter((c) => (c[0] > mx) + 2 * (c[2] > mz) === q)).filter((p) => p.length) : [list];
      surf.prop(name).then((geo) => { for (const list of parts) {
        const m = instance(geo, mat, list, f), tc = new T.Color();
        list.forEach((c, k) => m.setColorAt(k, tc.setRGB((name === 'saguaro' ? 1.05 : 0.86) + 0.26 * G.wrap(c[3] * 17, 1), 0.86 + 0.22 * G.wrap(c[3] * 17 + 0.1, 1), 0.86 + 0.22 * G.wrap(c[3] * 29, 1))));
        if (split) { m.computeBoundingSphere(); m.frustumCulled = true; } }
        for (const o of old) scene.remove(o);
      }, () => {});
    };
    const offRoad = (d, pad) => d > WO + pad;
    // with realistic surfaces the island's plants grow right up to the edge of the chasms
    const notChasm = (x, z) => flows ? !tr.gaps.some((g) => { if (g.inTunnel) return false; const c = tr.sample(g.s0 + g.len / 2, {}), a = (x - c.x) * c.tx + (z - c.z) * c.tz, u = (x - c.x) * c.rx + (z - c.z) * c.rz; return Math.abs(u) < 660 && Math.abs(a - g.meander(u)) < g.hw(u) + 7; }) : !tr.gaps.some((g) => { const c = tr.sample(g.s0 + g.len / 2, {}); return Math.hypot(x - c.x, z - c.z) < g.len + 40; });
    // Lake Atitlán and Alpine with realistic surfaces: trees, boulders, small plants. At the lake: pines and broad-leaved trees, boulders, maize fields, coffee, maguey, bougainvillea, grass
    function highland(trees, houses, rocks) {
      // planted in patches of land: the ones out of sight are skipped, far ones get the light shape, and small plants vanish
      const patches = [], V3 = new T.Vector3(); game.camera.layers.enable(2); // layer 2: too small to show in the car's paint
      const plant = (geo, mat, list, f, a, b, { size = 480, light = null, lightAt = 170, gone = 1e9, shadow = false } = {}) => {
        const cells = new Map(); for (const c of list) { const k = Math.floor(c[0] / size) + ',' + Math.floor(c[2] / size); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(c); }
        for (const part of cells.values()) {
          const m = instance(geo, mat, part, f); if (b) tinted(m, part, a, b);
          m.computeBoundingSphere(); m.frustumCulled = true; m.castShadow = shadow && Q.shadows; if (gone < 1e9) m.layers.set(2); patches.push({ m, c: m.boundingSphere.center, r: m.boundingSphere.radius, geo, light, lightAt, gone });
        }
      };
      let tick = 0; const sort = () => { if (tick++ % 6) return; const cam = game.camera.position; for (const p of patches) { const d = V3.copy(p.c).sub(cam).length() - p.r; p.m.visible = d < p.gone; if (isle && p.gone > 1e8) p.m.layers.set(d > 120 ? 2 : 0); if (p.light) p.m.geometry = d > p.lightAt ? p.light : p.geo; } };
      anim.push(sort);
      const r = G.rng(4711), hi = Q.level >= 4, tint = new T.Color(), clear = (x, z, pad) => !houses.some((c) => Math.abs(c[0] - x) < pad && Math.abs(c[2] - z) < pad);
      const tinted = (m, list, a, b) => { list.forEach((c, k) => { const h = G.wrap(c[3] * 3571, 1), g = G.wrap(c[3] * 911, 1); m.setColorAt(k, tint.setRGB(a + b * h, a + b * (0.5 * h + 0.5 * g), a + b * g)); }); return m; };
      // trees: the ones the track always had, and more of them to fill the woods
      const all = trees.filter((c) => clear(c[0], c[2], 8)), want = all.length + Math.round((hi ? 3600 : 900) * dens);
      for (let k = 0; k < want * 8 && all.length < want; k++) {
        let x, z; if (k % 3) { const p = tr.sample(r() * tr.length, {}), lat = (r() < 0.5 ? -1 : 1) * (WO + 7 + r() * r() * 330); x = p.x + p.rx * lat; z = p.z + p.rz * lat; } else { const c = all[Math.floor(r() * all.length)]; x = c[0] + (r() - 0.5) * 34; z = c[2] + (r() - 0.5) * 34; } // along the road, or next to another tree
        const y = hAt(x, z), d = distAt(x, z), big = vnoise(x / 95, z / 95);
        if (d < WO + 6 || y < (alps ? -2 : 1.5) || y > (alps ? 270 : fjord ? 215 : isle ? 118 : 480) || slopeAt(x, z) > 0.85 || (k % 3 && big < 0.42) || !clear(x, z, 9) || !notChasm(x, z)) continue;
        all.push([x, y, z, r()]);
      }
      if (alps || fjord) { // the fjord: birches low down and among the spruces
        const birch = fjord ? all.filter((c) => G.wrap(c[3] * 331, 1) < 0.5 - c[1] / 500) : [], set = new Set(birch); spruces(birch.length ? all.filter((c) => !set.has(c)) : all, plant); if (birch.length) birches(birch, plant);
      } else {
      const bark = G.pbrWall(surf, { color: 0x54402f, roughness: 1 }, 0.9), kinds = isle ? (hi ? [['oak', 5, 78], ['oak', 12, 68]] : [['oak', 5, 54]]) : hi ? [['pine', 3, 120], ['pine', 8, 104], ['oak', 5, 96], ['oak', 12, 84]] : [['pine', 3, 60], ['oak', 5, 54]], mats = isle ? { oak: G.pbrLeaves(surf, 'leaves') } : { pine: G.pbrLeaves(surf, 'needles'), oak: G.pbrLeaves(surf, 'leaves') }; if (isle) mats.oak.color.setRGB(0.85, 1.15, 0.7);
      kinds.forEach(([kind, seed, cards], n) => {
        const geo = G.cardTree(kind, seed, cards), far = G.cardTree(kind, seed, kind === 'pine' ? 30 : 24, 1.75);
        const list = all.filter((c) => Math.floor(G.wrap(c[3] * 7919, 1) * kinds.length) === n);
        const put = (c, m) => { const h = G.wrap(c[3] * 541, 1), k = isle ? 0.75 + h * h * 1.15 : 0.62 + h * 0.62; m.compose(ps.set(c[0], c[1] - 0.3, c[2]), qq.setFromAxisAngle(up, h * 40), sc.set(k * (0.9 + 0.25 * G.wrap(h * 7, 1)), k * (0.88 + 0.3 * G.wrap(h * 13, 1)), k)); };
        plant(geo.fol, mats[kind], list, put, 0.85, 0.45, { light: far.fol, shadow: true });
        plant(geo.trunk, bark, list, put, 0, 0, { light: far.trunk, gone: 380, shadow: true });
      });
      }
      if (isle) {
        const spread = (count) => { const out = []; for (let k = 0; k < count * 6 && out.length < count; k++) { const p = tr.sample(r() * tr.length, {}), lat = (r() < 0.5 ? -1 : 1) * (WO + 5 + r() * r() * 60), x = p.x + p.rx * lat, z = p.z + p.rz * lat, y = hAt(x, z); if (y > -0.7 && y < 45 && distAt(x, z) > WO + 4 && slopeAt(x, z) < 0.6 && notChasm(x, z) && clear(x, z, 6)) out.push([x, y, z, r()]); } return out; };
        // coconut palms: thick along the beach, scattered higher up
        const palms = placeScatter(Math.round((hi ? 2100 : 760) * dens), (x, z, d, y) => offRoad(d, 4) && d < 420 && y > -0.9 && y < 60 && slopeAt(x, z) < 0.5 && notChasm(x, z) && clear(x, z, 6)).concat(spread(Math.round((hi ? 640 : 220) * dens)));
        const leaf = G.pbrLeaves(surf, 'frond'), bark = G.pbrPalmTrunk(surf); leaf.color.setRGB(1.25, 1.2, 1.1);
        for (let n = 0; n < 2; n++) {
          const geo = G.palmTree(5 + n * 9), far = G.palmTree(5 + n * 9, true), list = palms.filter((c) => Math.floor(G.wrap(c[3] * 7919, 1) * 2) === n);
          const put = (c, m) => { const h = G.wrap(c[3] * 541, 1), k = 0.72 + h * 0.6; m.compose(ps.set(c[0], c[1] - 0.25, c[2]), qq.setFromAxisAngle(up, h * 40), sc.set(k, k * (0.8 + 0.45 * G.wrap(h * 13, 1)), k)); };
          plant(geo.fol, leaf, list, put, 0.85, 0.4, { size: 400, light: far.fol, lightAt: 50, shadow: true }); plant(geo.trunk, bark, list, put, 0, 0, { size: 400, light: far.trunk, lightAt: 50, gone: 300, shadow: true });
        }
      }
      // boulders
      const put = (c, m) => { const k = (0.8 + c[3] * c[3] * 4) * 1.2; m.compose(ps.set(c[0], c[1] + k * 0.12, c[2]), qq.setFromEuler(eu.set((c[3] * 31 % 1 - 0.5) * 0.7, c[3] * 90, (c[3] * 57 % 1 - 0.5) * 0.7)), sc.set(k * 1.25, k * 0.95, k * 1.1)); };
      if (surf.detail) for (let n = 0; n < 3; n++) sculpted('lava' + (n + 1), rocks.filter((c, k) => k % 3 === n), put, [], isle); else instance(new T.DodecahedronGeometry(1, 1), rockMat, rocks, put);
      // small plants
      const spots = (count, near, far, ok = () => true) => {
        const out = []; for (let k = 0; k < count * 4 && out.length < count; k++) {
          const p = tr.sample(r() * tr.length, {}), lat = (r() < 0.5 ? -1 : 1) * (WO + near + r() * r() * far), x = p.x + p.rx * lat, z = p.z + p.rz * lat, y = hAt(x, z);
          if (distAt(x, z) > WO + 1 && y > (alps ? -2 : 0.8) && slopeAt(x, z) < 0.7 && clear(x, z, 5) && notChasm(x, z) && ok(x, z)) out.push([x, y, z, r()]);
        } return out;
      };
      const plants = (name, list, w, h, a = 0.8, b = 0.4, cards = 3) => {
        if (!list.length) return; const mat = G.pbrLeaves(surf, name, false);
        plant(G.plantCards(cards, w, h), mat, list, (c, mm) => { const k = 0.6 + c[3] * 0.8; mm.compose(ps.set(c[0], c[1] - 0.06, c[2]), qq.setFromAxisAngle(up, c[3] * 50), sc.set(k, k * (0.8 + 0.4 * G.wrap(c[3] * 13, 1)), k)); }, a, b, { size: hi ? (isle ? 400 : 260) : 420, gone: h * (hi ? 230 : 110), shadow: Q.level >= 5 && h > 1.2 });
      };
      const few = dens * (hi ? 1 : 0.4);
      if (alps) { // what still stands above the snow
        plants('tuft', spots(Math.round(1500 * few), 1.4, 70, (x, z) => vnoise(x / 30, z / 30) > 0.52), 0.9, 0.55, 0.85, 0.3);
        plants('twigs', spots(Math.round(800 * few), 2, 120, (x, z) => vnoise(x / 45, z / 45) > 0.5), 1.0, 1.5, 1.7, 0.8);
        return;
      }
      if (fjord) {
        plants('tuft', spots(Math.round(6200 * few), 1.4, 60), 0.95, 0.58, 0.85, 0.5);
        plants('heather', spots(Math.round(3600 * few), 1.6, 90, (x, z) => vnoise(x / 28, z / 28) > 0.5), 0.95, 0.6, 0.8, 0.4);
        plants('bush', spots(Math.round(1300 * few), 3, 130, (x, z) => vnoise(x / 40, z / 40) > 0.45), 1.9, 1.5, 0.8, 0.5);
        return;
      }
      if (isle) {
        const inland = (x, z) => hAt(x, z) > 2.6 && hAt(x, z) < 125;
        plants('tuft', spots(Math.round(5200 * few), 1.4, 60, inland), 1.0, 0.66, 0.8, 0.5);
        plants('fern', spots(Math.round(4200 * few), 2, 110, (x, z) => inland(x, z) && vnoise(x / 34, z / 34) > 0.36), 1.9, 1.35, 0.8, 0.45);
        plants('banana', spots(Math.round(1500 * few), 3, 120, (x, z) => inland(x, z) && vnoise(x / 46, z / 46) > 0.42), 3.2, 2.9, 0.8, 0.45);
        plants('bush', spots(Math.round(1500 * few), 3, 130, inland), 2.4, 2.0);
        plants('tuft', spots(Math.round(900 * few), 2, 60, (x, z) => hAt(x, z) < 2.6), 0.9, 0.7, 1.1, 0.4); // beach grass
        const yard = []; for (const c of houses) for (let k = 0; k < 4; k++) { const a = r() * 6.283, x = c[0] + Math.cos(a) * 6.6, z = c[2] + Math.sin(a) * 6.6; if (distAt(x, z) > WO + 3 && hAt(x, z) > 0.4) yard.push([x, hAt(x, z), z, r()]); }
        plants('bougain', yard.filter((c, k) => k & 1), 2.6, 2.1, 0.85, 0.3); plants('banana', yard.filter((c, k) => !(k & 1)), 3.0, 2.8, 0.85, 0.4);
        return;
      }
      plants('tuft', spots(Math.round(7000 * few), 1.4, 60), 1.0, 0.62, 0.85, 0.5);
      plants('bush', spots(Math.round(1700 * few), 3, 130, (x, z) => vnoise(x / 40, z / 40) > 0.45), 2.3, 1.9);
      plants('agave', spots(Math.round(420 * few), 2, 70), 2.1, 1.35, 0.85, 0.3);
      const garden = []; for (const c of houses) for (let k = 0; k < 3; k++) { const a = r() * 6.283, x = c[0] + Math.cos(a) * 7.5, z = c[2] + Math.sin(a) * 7.5; if (distAt(x, z) > WO + 3 && hAt(x, z) > 0.5 && !houses.some((o) => o !== c && Math.hypot(o[0] - x, o[2] - z) < 6)) garden.push([x, hAt(x, z), z, r()]); }
      plants('bougain', garden, 2.8, 2.3, 0.85, 0.3);
      // milpa: maize in rows on the flatter ground
      const maize = []; for (let k = 0, f = 0; k < 400 && f < Math.round(46 * few); k++) {
        const s = r() * tr.length, sg = r() < 0.5 ? -1 : 1, w = 8 + Math.floor(r() * 9), lat0 = WO + 6 + r() * 34, p = tr.sample(s, {}), mx = p.x + p.rx * sg * (lat0 + w), mz = p.z + p.rz * sg * (lat0 + w);
        if (hAt(mx, mz) < 2 || slopeAt(mx, mz) > 0.28) continue; f++;
        for (let a = 0; a < 15; a++) for (let b = 0; b < w; b++) {
          const x = p.x + p.rx * sg * (lat0 + b * 1.5) + p.tx * (a * 1.15 + r() * 0.3), z = p.z + p.rz * sg * (lat0 + b * 1.5) + p.tz * (a * 1.15 + r() * 0.3);
          if (r() < 0.93 && distAt(x, z) > WO + 4 && hAt(x, z) > 1.5 && slopeAt(x, z) < 0.4 && clear(x, z, 6) && notChasm(x, z)) maize.push([x, hAt(x, z), z, r()]);
        }
      }
      plants('maize', maize, 1.7, 2.2, 0.8, 0.45, 2);
    }


    // Volcano Island with realistic surfaces: palms, jungle, huts on stilts, boats, and the crater with its lake of lava and smoke
    function island() {
      const V = W.volcano, time = W.waterTime, hi = Q.level >= 4, q2 = new T.Quaternion(), o = new T.Vector3(), ax = new T.Vector3(1, 0, 0);
      const trees = placeScatter(Math.round(1400 * dens), (x, z, d, y) => offRoad(d, 5) && d < 650 && y > 3 && y < 118 && slopeAt(x, z) < 0.8 && notChasm(x, z));
      const rocks = placeScatter(Math.round(300 * dens), (x, z, d, y) => offRoad(d, 3) && d < 600 && y > -3 && notChasm(x, z));
      const huts = [];
      for (let k = 0; k < 900 && huts.length < Math.round(46 * dens); k++) {
        const s = G.wrap(-400 + R() * 900, tr.length), sg = R() < 0.5 ? -1 : 1, lat = sg * (WO + 10 + R() * 60), p = tr.sample(s, {}), x = p.x + p.rx * lat, z = p.z + p.rz * lat;
        if (distAt(x, z) < WO + 9 || slopeAt(x, z) > 0.3 || hAt(x, z) < -3.4 || !notChasm(x, z) || huts.some((c) => Math.hypot(c[0] - x, c[2] - z) < 15)) continue;
        huts.push([x, Math.max(hAt(x, z), -1.4), z, R(), yawOf(p) + (sg > 0 ? Math.PI / 2 : -Math.PI / 2) + (R() - 0.5) * 0.7]); // the door looks at the road
      }
      // ---- the huts: a deck on posts, cane walls, a deep thatched roof, a ladder. Local +z is the front
      const L = { wall: [], wood: [], post: [], roof: [], dark: [], glow: [] };
      const put = ([c, x, y, z, w, h, d, tilt = 0], m) => m.compose(o.set(x, y, z).applyAxisAngle(up, c[4]).add(ps.set(c[0], c[1], c[2])), qq.setFromAxisAngle(up, c[4]).multiply(q2.setFromAxisAngle(ax, tilt)), sc.set(w, h, d));
      for (const c of huts) {
        const w = 5.2 + c[3] * 1.8, d = 4.4 + G.wrap(c[3] * 7, 1) * 1.2, y0 = 1.9, h = 2.5, top = y0 + h;
        L.wood.push([c, 0, y0 - 0.1, 0.9, w + 1, 0.2, d + 2.8]); L.wall.push([c, 0, y0 + h / 2, -0.2, w, h, d]);
        L.roof.push([c, 0, top - 0.55, 0.5, w + 2.4, 3.1 + c[3], d + 3.4]);
        for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) L.post.push([c, x * w * 0.48, y0 - 2.3, z * d * 0.46 - 0.2, 0.22, 4.4, 0.22]);
        for (const x of [-1, 1]) { L.post.push([c, x * (w / 2 + 0.3), y0 - 0.6, d / 2 + 2, 0.18, 5.6, 0.18], [c, x * (w / 2 + 0.05), y0 + h / 2, d / 2 - 0.15, 0.16, h, 0.16]);
          L.wood.push([c, x * (w / 4 + 0.65), y0 + 0.85, d / 2 + 2, w / 2 - 0.9, 0.1, 0.1], [c, x * (w / 4 + 0.65), y0 + 0.45, d / 2 + 2, w / 2 - 0.9, 0.07, 0.07]); // the rail of the porch
          const lit = G.wrap(c[3] * 53 + x * 3.1, 1) < 0.6 ? L.glow : L.dark, wx = x * w * 0.31; lit.push([c, wx, y0 + 1.45, d / 2 - 0.18, 0.9, 0.85, 0.08]);
          for (const [a, b, ww, hh] of [[0, 0.47, 1.1, 0.1], [0, -0.47, 1.1, 0.1], [0.5, 0, 0.1, 0.95], [-0.5, 0, 0.1, 0.95], [0, 0, 0.06, 0.9]]) L.wood.push([c, wx + a, y0 + 1.45 + b, d / 2 - 0.14, ww, hh, 0.1]);
          L.wood.push([c, x * 0.55, y0 - 1.1, d / 2 + 2.7, 0.12, 2.9, 0.14, -0.5]); }
        L.dark.push([c, 0, y0 + 1, d / 2 - 0.17, 0.95, 2, 0.08]); for (let k = 0; k < 5; k++) L.wood.push([c, 0, y0 - 0.3 - k * 0.45, d / 2 + 2.3 + k * 0.245, 1.1, 0.08, 0.2]);
      }
      const box = new T.BoxGeometry(1, 1, 1), F = (name, k) => G.pbrFace(surf, name, k), add = (geo, mat, list, shade = true) => { if (!list.length) return null; const m = instance(geo, mat, list, put); m.computeBoundingSphere(); m.frustumCulled = true; if (!shade) m.castShadow = false; return m; };
      if (huts.length) {
        add(box, F('boards', { size: 1.1, tint: 0xa88458 }), L.wall); add(box, F('boards', { size: 1.6, tint: 0x7c6044, across: true }), L.wood); add(new T.CylinderGeometry(0.5, 0.6, 1, 7), G.pbrPalmTrunk(surf), L.post);
        add(G.hipRoof(), F('thatch', { size: 3.4, moss: 0.35 }), L.roof); add(box, new T.MeshStandardMaterial({ color: 0x100c09, roughness: 0.8 }), L.dark, false); W.chaletWin = add(box, new T.MeshBasicMaterial({ color: new T.Color(1.6, 0.8, 0.28), toneMapped: false }), L.glow, false);
      }
      highland(trees, huts, rocks);
      // ---- boats at anchor off the beach
      const berths = [];
      for (let k = 0; k < 24; k++) {
        const p = tr.sample(G.wrap(-520 + k * 46, tr.length), {}), h = G.wrap(k * 0.618 + 0.13, 1), side = k & 1 ? 1 : -1; let lat = WO + 14; while (lat < 210 && hAt(p.x + p.rx * lat * side, p.z + p.rz * lat * side) > -3.1) lat += 3;
        const x = p.x + p.rx * (lat + h * 26) * side, z = p.z + p.rz * (lat + h * 26) * side; if (lat < 210 && hAt(x, z) < -2.8 && distAt(x, z) > WO + 14) berths.push([x, z, yawOf(p) + (h - 0.5) * 2.6, h]);
      }
      const hullM = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: T.DoubleSide }), eu2 = new T.Euler();
      const fleet = [0xf0ece2, 0x2a8f9a, 0xd8a02c].map((hull, n) => [G.fishingBoat(hull), berths.filter((b, k) => k % 3 === n)]).filter((f) => f[1].length).map(([geo, list]) => [instance(geo, hullM, list, (b, m) => m.makeTranslation(b[0], -1.6, b[1])), list]);
      anim.push((dt, t) => { for (const [m, list] of fleet) { list.forEach((b, k) => { const f = b[3] * 9; m4.compose(ps.set(b[0], -1.62 + 0.12 * Math.sin(t * 1.1 + f), b[1]), qq.setFromEuler(eu2.set(0.035 * Math.sin(t * 0.9 + f), b[2] + 0.05 * Math.sin(t * 0.23 + f), 0.06 * Math.sin(t * 1.3 + f * 2))), sc.set(1, 1, 1)); m.setMatrixAt(k, m4); }); m.instanceMatrix.needsUpdate = true; } });
      // ---- the crater
      const lake = new T.Mesh(new T.CircleGeometry(82, 48), G.pbrLava(surf, { time, dir: new T.Vector2(0.8, 0.6), hot: 0.62, size: 30, bright: 1.2 })); lake.rotation.x = -Math.PI / 2; lake.position.set(V.x, V.y + 4, V.z); scene.add(lake);
      const cg = new T.Sprite(new T.SpriteMaterial({ map: G.softSprite(), color: new T.Color(1, 0.3, 0.06), blending: T.AdditiveBlending, transparent: true, depthWrite: false })); cg.position.set(V.x, V.y + 60, V.z); cg.scale.set(380, 190, 1); scene.add(cg);
      const spit = G.lavaSparks(hi ? 260 : 90, { up: 130, wide: 75, time, size: 5, speed: 0.8 }); spit.position.set(V.x, V.y + 6, V.z); scene.add(spit);
      // the column of ash: rolls up out of the crater and leans away with the wind, lit red from below
      const cloud = Object.assign(surf.c('cloud'), { wrapS: T.ClampToEdgeWrapping, wrapT: T.ClampToEdgeWrapping }), smoke = new T.SpriteMaterial({ map: cloud, transparent: true, depthWrite: false }), puffs = [], n = hi ? 30 : 18;
      for (let k = 0; k < n; k++) { const s = new T.Sprite(smoke.clone()); s.material.rotation = R() * 6.283; scene.add(s); puffs.push([s, k / n, R(), R()]); }
      anim.push((dt, t) => {
        cg.material.opacity = 0.7 + 0.2 * Math.sin(t * 1.7) + 0.1 * Math.sin(t * 4.3);
        const hz = city.skyU.uHor.value, li = Math.max(hz.r, hz.g, hz.b);
        for (const [s, ph, a, b] of puffs) {
          const u = G.wrap(t / 70 + ph, 1), sz = 115 + 450 * Math.pow(u, 0.8), sway = 20 + 90 * u, red = Math.pow(1 - u, 7) * 0.55, k = (0.05 + 0.06 * a + 0.13 * u) * li;
          s.position.set(V.x + 640 * Math.pow(u, 1.7) + Math.sin(a * 40 + u * 5) * sway, V.y + 40 + 620 * Math.pow(u, 0.8), V.z - 320 * Math.pow(u, 1.7) + Math.cos(b * 40 + u * 4) * sway);
          s.scale.set(sz * 1.25, sz, 1); s.material.rotation += dt * (a - 0.5) * 0.12; s.material.color.setRGB(k * (0.7 + 0.3 * hz.r / li) + red, k * (0.7 + 0.3 * hz.g / li) + red * 0.22, k * (0.7 + 0.3 * hz.b / li) + red * 0.05);
          s.material.opacity = 0.95 * Math.min(1, u * 9) * Math.pow(1 - u, 1.1);
        }
      });
    }

    // Alpine's spruces, in three shapes, plus small young ones
    function spruces(all, plant) {
      const hi = Q.level >= 4, mat = G.pbrBough(surf), bark = G.pbrWall(surf, { color: 0x4a3a30, roughness: 1 }, 0.9);
      const kinds = hi ? [[3, { whorls: 19, cards: 9, R: 2.6, H: 14 }], [8, { whorls: 16, cards: 10, R: 2.9, H: 11 }], [21, { whorls: 21, cards: 8, R: 2.2, H: 15 }]] : [[3, { whorls: 11, cards: 7, R: 2.7, H: 13, big: 1.25, bent: false }]];
      kinds.forEach(([seed, o], n) => {
        const geo = G.spruceTree(seed, o), far = G.spruceTree(seed, Object.assign({}, o, { whorls: 9, cards: 5, big: 1.8, bent: false }));
        const list = all.filter((c) => Math.floor(G.wrap(c[3] * 7919, 1) * kinds.length) === n);
        const put = (c, m) => { const h = G.wrap(c[3] * 541, 1), k = h < 0.18 ? 0.28 + h : 0.58 + h * 0.6; m.compose(ps.set(c[0], c[1] - 0.3, c[2]), qq.setFromAxisAngle(up, h * 40), sc.set(k * (0.9 + 0.25 * G.wrap(h * 7, 1)), k * (0.88 + 0.3 * G.wrap(h * 13, 1)), k)); };
        plant(geo.fol, mat, list, put, 0.8, 0.4, { light: far.fol, lightAt: hi ? 150 : 90, shadow: true });
        plant(geo.trunk, bark, list, put, 0, 0, { gone: 260, shadow: true });
      });
    }
    // mountain birches: slim, white-barked, light green
    function birches(all, plant) {
      const hi = Q.level >= 4, mat = G.pbrLeaves(surf, 'leaves'), bark = G.pbrWall(surf, { color: 0xcac6bc, roughness: 1 }, 0.95);
      (hi ? [[5, 84], [12, 72]] : [[5, 48]]).forEach(([seed, cards], n, kinds) => {
        const geo = G.cardTree('oak', seed, cards), far = G.cardTree('oak', seed, 24, 1.75), list = all.filter((c) => Math.floor(G.wrap(c[3] * 7919, 1) * kinds.length) === n);
        const put = (c, m) => { const h = G.wrap(c[3] * 541, 1), k = 0.42 + h * 0.5; m.compose(ps.set(c[0], c[1] - 0.3, c[2]), qq.setFromAxisAngle(up, h * 40), sc.set(k * 0.66, k * (1.15 + 0.4 * G.wrap(h * 13, 1)), k * 0.66)); };
        mat.color.setRGB(1.35, 1.12, 1.2); plant(geo.fol, mat, list, put, 0.95, 0.5, { light: far.fol, shadow: true }); plant(geo.trunk, bark, list, put, 0, 0, { light: far.trunk, gone: 380, shadow: true });
      });
    }

    // the fjord's houses: painted boards (falu red, ochre, white) on a stone footing, white trim, slate or grass on the roof.
    // Boathouses stand on posts at the water with a jetty, and fishing boats lie at their moorings
    function rorbuer(ch) {
      const red = [], pale = [], ochre = [], stone = [], trim = [], glow = [], dark = [], slate = [], grass = [], posts = [], gR = [], gP = [], gO = [], q2 = new T.Quaternion(), ax = new T.Vector3(0, 0, 1), o = new T.Vector3();
      const put = ([c, x, y, z, w, h, d, roll = 0], m) => m.compose(o.set(x, y, z).applyAxisAngle(up, c[4]).add(ps.set(c[0], c[1], c[2])), qq.setFromAxisAngle(up, c[4]).multiply(q2.setFromAxisAngle(ax, roll)), sc.set(w, h, d));
      const house = (c, { w, d, h1, tilt, shore }) => {
        const pick = G.wrap(c[3] * 97, 1), [walls, ends] = shore || pick < 0.62 ? [red, gR] : pick < 0.82 ? [ochre, gO] : [pale, gP], rise = (w / 2) * Math.tan(tilt), over = 0.55, half = (w / 2 + over) / Math.cos(tilt), turf = !shore && G.wrap(c[3] * 733, 1) < 0.3;
        if (shore) for (const x of [-1, 0, 1]) for (const z of [-1, -0.33, 0.33, 1]) posts.push([c, x * w * 0.46, -2.6, z * d * 0.48, 0.28, 5.2, 0.28]); else stone.push([c, 0, -0.35, 0, w + 0.2, 1.5, d + 0.2]);
        const y0 = shore ? 0 : 0.4; walls.push([c, 0, y0 + h1 / 2, 0, w, h1, d]); ends.push([c, 0, y0 + h1, 0, w, rise, d]);
        const top = y0 + h1;
        for (const s of [-1, 1]) {
          const mx = s * (w / 2 + over) / 2, my = top + rise - Math.tan(tilt) * (w / 2 + over) / 2;
          (turf ? grass : slate).push([c, mx, my + 0.12, 0, half, turf ? 0.3 : 0.12, d + 0.9, -s * tilt]);
          for (const z of [-1, 1]) trim.push([c, mx, my + 0.02, z * (d / 2 + 0.47), half, 0.26, 0.07, -s * tilt]); // barge boards
          for (const z of [-1, 1]) trim.push([c, s * w / 2, y0 + h1 / 2, z * d / 2, 0.2, h1, 0.2]);
          const pane = (x, y, z, ww, hh, side) => { // a window on a gable end, or on a long side
            const lit = G.wrap(c[3] * 53 + x * 1.7 + y * 3.1 + z * 0.9, 1) < 0.5, L = lit ? glow : dark;
            if (side) { trim.push([c, x, y, z, 0.1, hh + 0.26, ww + 0.26]); L.push([c, x + s * 0.03, y, z, 0.1, hh, ww]); trim.push([c, x + s * 0.06, y, z, 0.08, hh, 0.07], [c, x + s * 0.06, y + hh * 0.12, z, 0.08, 0.06, ww]); }
            else { trim.push([c, x, y, z, ww + 0.26, hh + 0.26, 0.1]); L.push([c, x, y, z + s * 0.03, ww, hh, 0.1]); trim.push([c, x, y, z + s * 0.06, 0.07, hh, 0.08], [c, x, y + hh * 0.12, z + s * 0.06, ww, 0.06, 0.08]); }
          };
          const ez = s * (d / 2 + 0.03);
          if (shore) { dark.push([c, 0, y0 + 1.15, ez, w * 0.5, 2.3, 0.08]); trim.push([c, 0, y0 + 2.38, ez, w * 0.5 + 0.3, 0.16, 0.12]); pane(0, top + rise * 0.3, ez, 0.75, 0.75); }
          else { for (const x of [-0.27, 0.27]) { pane(x * w, y0 + 1.5, ez, 0.95, 1.2); if (h1 > 3.6) pane(x * w, y0 + 3.7, ez, 0.95, 1.1); } pane(0, top + rise * 0.28, ez, 0.8, 0.8); }
          const n = Math.max(2, Math.round(d / 3)); for (let k = 0; k < n; k++) { const z = ((k + 0.5) / n - 0.5) * d; if (!shore && s > 0 && k === (n >> 1)) { trim.push([c, w / 2 + 0.03, y0 + 1.05, z, 0.1, 2.3, 1.25]); dark.push([c, w / 2 + 0.06, y0 + 1.0, z, 0.1, 2.05, 0.95]); } else { pane(s * (w / 2 + 0.03), y0 + 1.5, z, 0.9, 1.15, true); } if (h1 > 3.6) pane(s * (w / 2 + 0.03), y0 + 3.7, z, 0.9, 1.05, true); }
        }
        if (!shore) stone.push([c, w * 0.12, top + rise + 0.1, d * 0.2, 0.75, 1.7, 0.75]);
      };
      for (const c of ch) house(c, { w: 6.2 + c[3] * 1.6, d: 8 + G.wrap(c[3] * 17, 1) * 4, h1: G.wrap(c[3] * 211, 1) < 0.4 ? 5 : 2.9, tilt: 0.72 });
      // along the water: walk out from the road to where the sea is deep enough
      const berths = [];
      for (let k = 0; k < 40; k++) {
        const p = tr.sample(G.wrap(-560 + k * 32, tr.length), {}); let lat = -(WO + 9); const at = (l) => hAt(p.x + p.rx * l, p.z + p.rz * l);
        while (lat > -190 && at(lat) > -1.9) lat -= 1;
        if (lat <= -190 || at(lat - 9) > -3) continue;
        const x = p.x + p.rx * (lat - 1), z = p.z + p.rz * (lat - 1), h = G.wrap(k * 0.618 + 0.13, 1);
        if (!notChasm(x, z) || distAt(x, z) < WO + 12 || ch.some((c) => Math.hypot(c[0] - x, c[2] - z) < 13)) continue;
        if (k % 3 < 2) { const c = [x, -0.35, z, h, yawOf(p) + Math.PI / 2]; house(c, { w: 5.4 + h, d: 8.5, h1: 2.9, tilt: 0.75, shore: true });
          for (let j = 0; j < 2; j++) posts.push([c, 3.9, -2.4, -3 + j * 6, 0.24, 5, 0.24]);
          posts.push([c, 3.6, -0.1, 0, 1.9, 0.16, 11]); } // the jetty beside it
        berths.push([p.x + p.rx * (lat - 15 - h * 12), p.z + p.rz * (lat - 15 - h * 12), yawOf(p) + (h - 0.5) * 2.4, h]);
      }
      const box = new T.BoxGeometry(1, 1, 1), F = (name, o2) => G.pbrFace(surf, name, o2), boards = [[red, gR, 0x9c2a1c], [ochre, gO, 0xc98a2c], [pale, gP, 0xf2efe6]];
      const tri = new T.BufferGeometry().setFromPoints([[-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, -0.5]].map((p) => new T.Vector3(...p))); tri.computeVertexNormals();
      const add = (geo, mat, list, shade = true) => { if (list.length) { const m = instance(geo, mat, list, put); if (!shade) m.castShadow = false; return m; } };
      for (const [w, e, tint] of boards) { const m = F('boards', { size: 2.1, tint }); add(box, m, w); add(tri, m, e); }
      add(box, F('stone', { size: 3.4, moss: 0.6 }), stone); add(box, F('slate', { size: 2.6, moss: 0.5 }), slate); add(box, F('heath', { size: 3.2 }), grass); add(box, F('boards', { size: 1.4, tint: 0x6b5a48 }), posts);
      add(box, new T.MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.8 }), trim, false); add(box, new T.MeshStandardMaterial({ color: 0x12181d, roughness: 0.25 }), dark, false);
      W.chaletWin = add(box, new T.MeshBasicMaterial({ color: new T.Color(1.5, 0.9, 0.4), toneMapped: false }), glow, false);
      // the boats rock at their moorings
      const wood = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: T.DoubleSide }), fleet = [0xf0ece2, 0x2f6a8a, 0xa8301f].map((hull, n) => [G.fishingBoat(hull), berths.filter((b, k) => k % 3 === n)]).filter((f) => f[1].length);
      const eu2 = new T.Euler(), sway = fleet.map(([geo, list]) => { const m = instance(geo, wood, list, (b, mm) => mm.makeTranslation(b[0], -1.6, b[1])); return [m, list]; });
      anim.push((dt, t) => { for (const [m, list] of sway) { list.forEach((b, k) => { const f = b[3] * 9; m4.compose(ps.set(b[0], -1.62 + 0.09 * Math.sin(t * 1.1 + f), b[1]), qq.setFromEuler(eu2.set(0.025 * Math.sin(t * 0.9 + f), b[2] + 0.05 * Math.sin(t * 0.23 + f), 0.05 * Math.sin(t * 1.3 + f * 2))), sc.set(1, 1, 1)); m.setMatrixAt(k, m4); }); m.instanceMatrix.needsUpdate = true; } });
    }

    // waterfalls down the walls of the fjord: each one follows the steepest way down from high ground to the sea
    function threads() {
      const runs = [], r = G.rng(3177);
      for (let k = 0; k < 2600 && runs.length < (Q.level >= 4 ? 13 : 8); k++) {
        let x = tr.minX - 760 + r() * (tr.maxX - tr.minX + 1520), z = tr.minZ - 760 + r() * (tr.maxZ - tr.minZ + 1520), y = hAt(x, z); const y0 = y;
        if (y < 170 || y > 330 || slopeAt(x, z) < 0.8 || runs.some((q) => Math.hypot(q[0][0] - x, q[0][2] - z) < 230)) continue;
        const line = [[x, y, z]]; let ok = true, len = 0;
        for (let i = 0; i < 160; i++) {
          let gx = hAt(x + 7, z) - hAt(x - 7, z), gz = hAt(x, z + 7) - hAt(x, z - 7); const l = Math.hypot(gx, gz); if (l < 1.2) break;
          x -= (gx / l) * 6; z -= (gz / l) * 6; const ny = Math.min(hAt(x, z), y); len += 6; y = ny; line.push([x, y, z]);
          if (distAt(x, z) < WO + 45) { ok = false; break; } if (y < -1.7) break;
        }
        if (ok && y0 - y > 110 && (y0 - y) / len > 0.75) runs.push(line);
      }
      const mist = new T.SpriteMaterial({ map: G.softSprite(), color: 0xe8f2f8, transparent: true, depthWrite: false, opacity: 0.3 }); W.threads = runs.length;
      runs.forEach((line, n) => {
        const pos = [], uv = [], idx = [], top = 2.2 + 3 * G.wrap(n * 0.618, 1); let dn = 0;
        line.forEach(([x, y, z], i) => {
          const a = line[Math.max(0, i - 2)], b = line[Math.min(line.length - 1, i + 2)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; if (i) dn += Math.hypot(x - line[i - 1][0], y - line[i - 1][1], z - line[i - 1][2]);
          const w = top * (1 + 1.5 * (i / line.length)) * (0.8 + 0.4 * vnoise(i * 0.35, n * 7)), out = 1.6; for (const s of [-1, 1]) { pos.push(x + (dx / l) * out - (dz / l) * w * s, y + out, z + (dz / l) * out + (dx / l) * w * s); uv.push(s * 0.5 + 0.5, dn); }
          if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); }
        });
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
        const m = new T.Mesh(g, G.pbrFalls(surf, { wide: top * 4, time: W.waterTime, sky: city.skyU, thick: 1.25, speed: 0.8 })); m.renderOrder = 2; scene.add(m);
        const e = line[line.length - 1]; for (let j = 0; j < 2; j++) { const s = new T.Sprite(mist); s.position.set(e[0], e[1] + 4 + j * 5, e[2]); s.scale.set(34 + j * 14, 18 + j * 8, 1); scene.add(s); }
      });
      // low cloud hanging on the walls
      const cm = new T.SpriteMaterial({ map: Object.assign(surf.c('cloud'), { wrapS: T.ClampToEdgeWrapping, wrapT: T.ClampToEdgeWrapping }), color: 0xffffff, transparent: true, depthWrite: false, opacity: 0.5, fog: true }), puffs = [];
      for (let k = 0; k < 900 && puffs.length < (Q.level >= 4 ? 26 : 12); k++) {
        const x = tr.minX - 700 + r() * (tr.maxX - tr.minX + 1400), z = tr.minZ - 700 + r() * (tr.maxZ - tr.minZ + 1400), h = hAt(x, z); if (h < 170 || h > 420 || distAt(x, z) < 190 || puffs.some((p) => Math.hypot(p[1] - x, p[3] - z) < 170)) continue;
        const s = new T.Sprite(cm), w = 230 + r() * 230, cy = h * (0.62 + 0.25 * r()); let px = x, pz = z; // out of the slope, to float in front of it
        for (let i = 0; i < 60 && hAt(px, pz) > cy - 25; i++) { const gx = hAt(px + 9, pz) - hAt(px - 9, pz), gz = hAt(px, pz + 9) - hAt(px, pz - 9), l = Math.hypot(gx, gz) || 1; px -= (gx / l) * 9; pz -= (gz / l) * 9; }
        if (distAt(px, pz) < 150) continue;
        s.scale.set(w, w * (0.2 + 0.12 * r()), 1); scene.add(s); puffs.push([s, px, cy, pz, r() * 6.3]);
      }
      anim.push((dt, t) => { const h = city.skyU.uHor.value; cm.color.copy(h).multiplyScalar(1.28); mist.color.copy(h).multiplyScalar(1.3); for (const [s, x, y, z, f] of puffs) s.position.set(x + 26 * Math.sin(t * 0.021 + f), y + 5 * Math.sin(t * 0.04 + f * 2), z + 26 * Math.cos(t * 0.017 + f)); });
    }

    // Alpine's chalets: plastered ground floor, dark timber above, a wide roof under deep snow, shutters, balcony, chimney
    function chalets(ch) {
      const wood = [], plaster = [], glow = [], frame = [], snow = [], q2 = new T.Quaternion(), ax = new T.Vector3(0, 0, 1), o = new T.Vector3();
      const put = ([c, x, y, z, w, h, d, roll = 0], m) => m.compose(o.set(x, y, z).applyAxisAngle(up, c[4]).add(ps.set(c[0], c[1], c[2])), qq.setFromAxisAngle(up, c[4]).multiply(q2.setFromAxisAngle(ax, roll)), sc.set(w, h, d));
      const gables = [];
      for (const c of ch) {
        const w = 9 + c[3] * 4, d = 8.5 + c[3] * 4, h1 = 2.7, h2 = 2.5 + c[3] * 1.2, top = h1 + h2, tilt = 0.42, rise = (w / 2) * Math.tan(tilt), over = 1.5, half = (w / 2 + over) / Math.cos(tilt);
        plaster.push([c, 0, h1 / 2 - 0.6, 0, w, h1 + 1.2, d]); wood.push([c, 0, h1 + h2 / 2, 0, w + 0.24, h2, d + 0.24]); gables.push([c, 0, top, 0, w + 0.24, rise, d + 0.24]);
        for (const s of [-1, 1]) {
          const mx = s * (w / 2 + over) / 2, my = top + rise - Math.tan(tilt) * (w / 2 + over) / 2;
          wood.push([c, mx, my + 0.1, 0, half, 0.2, d + 3, -s * tilt]); snow.push([c, mx, my + 0.42, 0, half + 0.06, 0.5, d + 3.1, -s * tilt]);
          const z = s * (d / 2 + 0.14), one = (x, y, ww, hh, lit) => { // a window: frame, pane, shutters
            frame.push([c, x, y, z, ww + 0.24, hh + 0.24, 0.12]); (lit ? glow : wood).push([c, x, y, z + s * 0.05, ww, hh, 0.1]); frame.push([c, x, y, z + s * 0.11, 0.08, hh, 0.04]);
            for (const t of [-1, 1]) wood.push([c, x + t * (ww * 0.78 + 0.12), y, z + s * 0.02, ww * 0.42, hh + 0.2, 0.1]);
          };
          for (let k = 0; k < 3; k++) { const x = (k - 1) * w * 0.3; one(x, 1.45, 1.05, 1.15, (c[3] * 37 + k + s) % 1 < 0.75); one(x, h1 + 1.5, 1.05, 1.3, (c[3] * 53 + k * 0.37 + (s > 0 ? 0.2 : 0)) % 1 < 0.7); }
          one(0, top + rise * 0.36, 0.95, 0.95, c[3] > 0.4);
          wood.push([c, 0, h1 + 0.05, s * (d / 2 + 0.75), w * 0.94, 0.16, 1.3], [c, 0, h1 + 0.95, s * (d / 2 + 1.36), w * 0.94, 0.12, 0.1], [c, 0, h1 + 0.5, s * (d / 2 + 1.36), w * 0.94, 0.42, 0.06]); snow.push([c, 0, h1 + 1.06, s * (d / 2 + 1.36), w * 0.94, 0.12, 0.2]);
          for (const t of [-1, 1]) wood.push([c, t * w * 0.46, h1 + 0.5, s * (d / 2 + 1.36), 0.14, 1, 0.14]);
        }
        plaster.push([c, w * 0.22, top + rise + 0.2, d * 0.18, 0.9, 2.4, 0.9]); snow.push([c, w * 0.22, top + rise + 1.5, d * 0.18, 1.05, 0.3, 1.05]);
      }
      const box = new T.BoxGeometry(1, 1, 1), timber = G.pbrBuilt(surf, 'wood', { size: 2.1, snow: 0.55 });
      const tri = new T.BufferGeometry().setFromPoints([[-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, -0.5]].map((p) => new T.Vector3(...p))); tri.computeVertexNormals(); // the two gable ends
      instance(box, timber, wood, put); instance(tri, timber, gables, put); instance(box, G.pbrWall(surf, { color: 0xd8d2c6, roughness: 0.95 }), plaster, put); instance(box, new T.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.9 }), frame, put).castShadow = false; instance(box, G.pbrBuilt(surf, 'snow', { size: 6, snow: 0 }), snow, put);
      W.chaletWin = instance(box, new T.MeshBasicMaterial({ color: new T.Color(1.5, 0.85, 0.34), toneMapped: false }), glow, put); W.chaletWin.castShadow = false;
    }

    if (isle && surf) island(); else if (isle) {
      // palms: a bent trunk and a crown of drooping fronds (alpha-cut leaflets)
      const frondTex = G.canvasTexture(128, 256, (ctx, Wd, Ht) => {
        ctx.clearRect(0, 0, Wd, Ht); const r = G.rng(31);
        ctx.strokeStyle = '#5a7a2a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(Wd / 2, 0); ctx.lineTo(Wd / 2, Ht); ctx.stroke();
        for (let y = 6; y < Ht - 4; y += 5) {
          const w = (Wd / 2 - 4) * Math.sin((y / Ht) * Math.PI * 0.9 + 0.2), g = 90 + r() * 70 | 0;
          ctx.strokeStyle = `rgb(${g * 0.35 | 0},${g},${g * 0.3 | 0})`; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(Wd / 2, y); ctx.lineTo(Wd / 2 - w, y + 14); ctx.moveTo(Wd / 2, y); ctx.lineTo(Wd / 2 + w, y + 14); ctx.stroke();
        }
      });
      const frondMat = new T.MeshStandardMaterial({ map: frondTex, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.8 });
      const trunkMat = new T.MeshStandardMaterial({ color: 0x7a6248, roughness: 1 });
      const TH = 11, bend = (y) => 1.6 * (y / TH) * (y / TH);
      const trunkG = new T.CylinderGeometry(0.22, 0.34, TH, 7, 8).translate(0, TH / 2, 0);
      { const pa = trunkG.attributes.position; for (let v = 0; v < pa.count; v++) pa.setX(v, pa.getX(v) + bend(pa.getY(v))); trunkG.computeVertexNormals(); }
      const fronds = [];
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2, fg = new T.PlaneGeometry(1.6, 5.5, 1, 6).translate(0, -2.75, 0), pa = fg.attributes.position;
        for (let v = 0; v < pa.count; v++) { const l = -pa.getY(v); pa.setXYZ(v, pa.getX(v), 0.6 - 0.09 * l * l, l); } // arch out and droop
        fg.rotateY(a); fg.translate(bend(TH), TH, 0); fronds.push(fg);
      }
      const crownG = ADDONS.mergeGeometries(fronds); crownG.computeVertexNormals();
      const palms = placeScatter(Math.round(900 * dens), (x, z, d, y) => offRoad(d, 4) && d < 420 && y > -0.6 && y < 60 && slopeAt(x, z) < 0.5 && notChasm(x, z));
      const placeP = (c, m) => { const k = 0.8 + c[3] * 0.6; m.compose(ps.set(c[0], c[1] - 0.3, c[2]), qq.setFromAxisAngle(up, c[3] * 47), sc.set(k, k * (0.85 + c[3] * 0.4), k)); };
      instance(trunkG, trunkMat, palms, placeP);
      instance(crownG, frondMat, palms, placeP);
      // the jungle: broadleaf canopy trees and bushes up the volcano's flanks
      const leaf = new T.MeshStandardMaterial({ color: 0x2f6a2a, roughness: 0.9, flatShading: true });
      const jungle = placeScatter(Math.round(1400 * dens), (x, z, d, y) => offRoad(d, 5) && d < 650 && y > 3 && y < 120 && slopeAt(x, z) < 0.8 && notChasm(x, z));
      const jm = instance(new T.IcosahedronGeometry(1, 1), leaf, jungle, (c, m) => { const k = 2.5 + c[3] * 5; m.compose(ps.set(c[0], c[1] + k * 0.55, c[2]), qq.setFromAxisAngle(up, c[3] * 13), sc.set(k * 1.2, k * 0.8, k * 1.1)); });
      const tc = new T.Color();
      jungle.forEach((c, j) => jm.setColorAt(j, tc.setRGB(0.7 + G.wrap(c[3] * 17, 1) * 0.5, 0.8 + G.wrap(c[3] * 29, 1) * 0.4, 0.6 + G.wrap(c[3] * 7, 1) * 0.4)));
      jm.instanceColor.needsUpdate = true;
      instance(new T.CylinderGeometry(0.3, 0.45, 1, 5).translate(0, 0.5, 0), trunkMat, jungle.filter((c) => c[3] > 0.5), (c, m) => { const k = 2.5 + c[3] * 5; m.compose(ps.set(c[0], c[1] - 0.3, c[2]), qq.identity(), sc.set(1, k * 0.7, 1)); });
      // basalt boulders and lava rocks
      const rocks = placeScatter(Math.round(360 * dens), (x, z, d, y) => offRoad(d, 3) && d < 600 && y > -4);
      instance(new T.DodecahedronGeometry(1, 0), rockMat, rocks, (c, m) => {
        const k = 0.8 + c[3] * c[3] * 4.5; m.compose(ps.set(c[0], c[1] + k * 0.25, c[2]), qq.setFromEuler(eu.set(c[3] * 3, c[3] * 9, c[3] * 5)), sc.set(k * 1.3, k, k * 1.1));
      });
      // a beach village of stilt huts round the start / finish
      const huts = [];
      for (let k = 0; k < 400 && huts.length < Math.round(22 * dens); k++) {
        const s = G.wrap(-400 + R() * 900, tr.length), sg = R() < 0.5 ? -1 : 1, lat = sg * (WO + 10 + R() * 70), p = tr.sample(s, {});
        const x = p.x + p.rx * lat, z = p.z + p.rz * lat;
        if (distAt(x, z) < WO + 8 || slopeAt(x, z) > 0.3 || !notChasm(x, z) || huts.some((c) => Math.hypot(c[0] - x, c[2] - z) < 14)) continue;
        huts.push([x, Math.max(hAt(x, z), -1.6), z, R(), yawOf(p)]);
      }
      const hutWood = new T.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.95 }), thatch = new T.MeshStandardMaterial({ color: 0xb89a5a, roughness: 1 });
      instance(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), hutWood, huts, (c, m) => m.compose(ps.set(c[0], c[1] + 2.2, c[2]), qq.setFromAxisAngle(up, c[4]), sc.set(6 + c[3] * 2, 3.2, 5 + c[3] * 2)));
      instance(new T.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), thatch, huts, (c, m) => m.compose(ps.set(c[0], c[1] + 5.3, c[2]), qq.setFromAxisAngle(up, c[4]), sc.set(6.2 + c[3] * 2, 4.5, 5.6 + c[3] * 2)));
      instance(new T.CylinderGeometry(0.2, 0.2, 1, 5).translate(0, 0.5, 0), hutWood, huts, (c, m) => m.compose(ps.set(c[0], c[1] - 1, c[2]), qq.identity(), sc.set(6, 3.3, 6)));
      // the crater: a lava lake, its glow and a smoke plume you can see from all round the island
      const V = W.volcano;
      const lakeMat = lavaMaterial(1.3); lakeMat.map.repeat.set(6, 6);
      const lake = new T.Mesh(new T.CircleGeometry(78, 32), lakeMat); lake.rotation.x = -Math.PI / 2; lake.position.set(V.x, V.y + 4, V.z); scene.add(lake);
      const cg = new T.Sprite(new T.SpriteMaterial({ map: G.softSprite(), color: new T.Color(1, 0.35, 0.08), blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
      cg.position.set(V.x, V.y + 30, V.z); cg.scale.set(320, 120, 1); scene.add(cg);
      const smokeMat = new T.SpriteMaterial({ map: G.softSprite(), color: 0x5a5450, transparent: true, depthWrite: false, opacity: 0.5 });
      const puffs = [];
      for (let k = 0; k < 26; k++) { const sp1 = new T.Sprite(smokeMat.clone()); scene.add(sp1); puffs.push([sp1, k / 26, R()]); }
      anim.push((dt, t) => {
        cg.material.opacity = 0.75 + 0.25 * Math.sin(t * 1.7);
        for (const [p1, ph, rr] of puffs) {
          const u = G.wrap(t / 40 + ph, 1), sz = 60 + u * 340;
          p1.position.set(V.x + u * 520 + Math.sin(rr * 9 + u * 4) * 40 * u, V.y + 20 + u * 700, V.z - u * 260 + Math.cos(rr * 7) * 30 * u);
          p1.scale.set(sz, sz, 1); p1.material.opacity = 0.55 * Math.min(1, u * 8) * (1 - u);
        }
      });
    } else if (!alps && !fjord && !atit) {
      // saguaros
      const sag = [new T.CylinderGeometry(0.38, 0.45, 6.5, 8).translate(0, 3.25, 0), new T.SphereGeometry(0.38, 8, 5).translate(0, 6.5, 0)];
      for (const [sx, y0, h] of [[1, 2.6, 2.2], [-1, 3.4, 1.6]]) {
        sag.push(new T.CylinderGeometry(0.26, 0.26, 1.3, 7).rotateZ(Math.PI / 2).translate(sx * 0.75, y0, 0));
        sag.push(new T.CylinderGeometry(0.26, 0.28, h, 7).translate(sx * 1.35, y0 + h / 2, 0));
        sag.push(new T.SphereGeometry(0.26, 7, 4).translate(sx * 1.35, y0 + h, 0));
      }
      const cactus = placeScatter(Math.round(520 * dens), (x, z, d, y) => offRoad(d, 5) && d < 520 && y > -1 && slopeAt(x, z) < 0.25);
      const cm = instance(ADDONS.mergeGeometries(sag), new T.MeshStandardMaterial({ color: 0x40663a, roughness: 0.85 }), cactus, (c, m) => {
        const k = 0.7 + c[3] * 0.7; m.compose(ps.set(c[0], c[1] - 0.2, c[2]), qq.setFromAxisAngle(up, c[3] * 20), sc.set(k, k, k));
      });
      sculpted('saguaro', cactus, (c, m) => { const k = 0.7 + c[3] * 0.7; m.compose(ps.set(c[0], c[1] - 0.1, c[2]), qq.setFromAxisAngle(up, c[3] * 20), sc.set(k, k * (0.85 + 0.3 * G.wrap(c[3] * 7, 1)), k)); }, [cm]);
      // boulders
      const rocks = placeScatter(Math.round(420 * dens), (x, z, d, y) => offRoad(d, 3) && d < 600);
      instance(new T.DodecahedronGeometry(1, 0), rockMat, rocks, (c, m) => {
        const k = 0.8 + c[3] * c[3] * 4.5; m.compose(ps.set(c[0], c[1] + k * 0.25, c[2]), qq.setFromEuler(eu.set(c[3] * 3, c[3] * 9, c[3] * 5)), sc.set(k * 1.3, k, k * 1.1));
      });
      if (surf && surf.detail) {
        const old = scene.children[scene.children.length - 1], put = (c, m) => { const k = (0.8 + c[3] * c[3] * 4.5) * 1.2; m.compose(ps.set(c[0], c[1] + k * 0.2, c[2]), qq.setFromEuler(eu.set((c[3] * 31 % 1 - 0.5) * 0.7, c[3] * 90, (c[3] * 57 % 1 - 0.5) * 0.7)), sc.set(k * 1.25, k * 0.95, k * 1.1)); };
        sculpted('boulder1', rocks.filter((c, k) => k & 1), put, [old]); sculpted('boulder2', rocks.filter((c, k) => !(k & 1)), put);
      }
      // hoodoos: stacked rock towers crowding the S-bends and lining the run to the river
      const hoods = placeScatter(Math.round(110 * dens), (x, z, d, y) => offRoad(d, 5) && d < 70 && y > -2 && y < 6 && notChasm(x, z));
      const hg = [new T.CylinderGeometry(1.6, 2.6, 1, 8).translate(0, 0.5, 0)];
      const hm = rockMat;
      instance(ADDONS.mergeGeometries(hg), hm, hoods, (c, m) => { const hgt = 9 + c[3] * 22; m.compose(ps.set(c[0], c[1] - 1, c[2]), qq.setFromAxisAngle(up, c[3] * 7), sc.set(1 + c[3], hgt, 1 + c[3])); });
      instance(new T.DodecahedronGeometry(1, 0), rockMat, hoods, (c, m) => { const hgt = 9 + c[3] * 22, k = 2.6 + c[3] * 1.4; m.compose(ps.set(c[0], c[1] - 1 + hgt + k * 0.4, c[2]), qq.setFromAxisAngle(up, c[3] * 11), sc.set(k * 1.2, k * 0.7, k)); });
      if (surf) {
        const old = scene.children.slice(-2), put = (c, m) => { const k = 1 + c[3] * 0.9; m.compose(ps.set(c[0], c[1] - 0.6, c[2]), qq.setFromAxisAngle(up, c[3] * 70), sc.set(k, (9.6 + c[3] * 22) / 10, k)); };
        sculpted('hoodoo1', hoods.filter((c, k) => k & 1), put, old); sculpted('hoodoo2', hoods.filter((c, k) => !(k & 1)), put);
      }
      if (surf) {
        // dry grass and sagebrush along the road, thinning out into the desert
        const spots = (count, far) => {
          const out = [];
          for (let k = 0; k < count * 3 && out.length < count; k++) {
            const p = tr.sample(R() * tr.length, {}), lat = (R() < 0.5 ? -1 : 1) * (WO + 1.6 + R() * R() * far), x = p.x + p.rx * lat, z = p.z + p.rz * lat;
            if (distAt(x, z) > WO + 1 && slopeAt(x, z) < 0.45) out.push([x, hAt(x, z), z, R()]);
          }
          return out;
        };
        const tint = new T.Color();
        for (const [name, count, far, w, h] of [['tuft', 3600, 90, 1.1, 0.8], ['sage', 2400, 170, 1.7, 1.15]]) {
          const list = spots(Math.round(count * dens * (Q.level >= 4 ? 1 : 0.45)), far);
          const m = instance(G.plantCards(3, w, h), G.pbrPlant(surf, name), list, (c, mm) => { const k = 0.6 + c[3] * 0.9; mm.compose(ps.set(c[0], c[1] - 0.05, c[2]), qq.setFromAxisAngle(up, c[3] * 50), sc.set(k, k * (0.8 + 0.4 * G.wrap(c[3] * 13, 1)), k)); });
          list.forEach((c, k) => m.setColorAt(k, tint.setRGB(0.8 + 0.4 * G.wrap(c[3] * 19, 1), 0.8 + 0.35 * G.wrap(c[3] * 19 + 0.05, 1), 0.75 + 0.35 * G.wrap(c[3] * 7, 1))));
          m.castShadow = Q.level >= 5;
        }
      }
    } else {
      // conifers on the slopes: spruces and firs built from tiers of drooping branches with feathery needle tips, bark
      // on the trunk, and snow that settles on whatever faces the sky (shader, world space) rather than painted on
      const seg = Q.level >= 4 ? 16 : Q.level >= 3 ? 12 : 8;
      const needleTex = G.canvasTexture(256, 256, (ctx, Wd, Ht) => {
        // u runs round the tree, v from the trunk (0) out to the branch tips (1); the outer band is cut into needle
        // fringes by alpha so the silhouette isn't a clean cone edge
        const r = G.rng(91);
        const gr = ctx.createLinearGradient(0, 0, 0, Ht);
        gr.addColorStop(0, '#102418'); gr.addColorStop(0.55, '#23442a'); gr.addColorStop(1, '#335a33');
        ctx.fillStyle = gr; ctx.fillRect(0, 0, Wd, Ht * 0.8);
        // needle sprays pointing outwards
        for (let k = 0; k < 2600; k++) {
          const x = r() * Wd, y = r() * Ht * 0.95, l = 6 + r() * 16, a = (r() - 0.5) * 0.9, g = 50 + r() * 75;
          ctx.strokeStyle = `rgba(${(g * 0.45) | 0},${g | 0},${(g * 0.5) | 0},${0.5 + r() * 0.5})`;
          ctx.lineWidth = 1 + r() * 1.5;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(a) * l, y + Math.cos(a) * l); ctx.stroke();
        }
        // darker gaps between branch clumps
        for (let k = 0; k < 220; k++) { ctx.fillStyle = `rgba(4,10,6,${0.25 + r() * 0.35})`; ctx.beginPath(); ctx.ellipse(r() * Wd, r() * Ht * 0.85, 3 + r() * 6, 8 + r() * 16, 0, 0, 7); ctx.fill(); }
      }, { repeat: true });
      // the alpha mask (fringe at the tips)
      {
        const img = needleTex.image, ctx = img.getContext('2d'), Wd = img.width, Ht = img.height, d = ctx.getImageData(0, 0, Wd, Ht), r = G.rng(17);
        const edge = new Float32Array(Wd);
        for (let x = 0; x < Wd; x++) edge[x] = 0.8 + 0.14 * Math.abs(Math.sin(x / Wd * Math.PI * 23 + 0.7)) + r() * 0.06;
        for (let y = 0; y < Ht; y++) for (let x = 0; x < Wd; x++) {
          const k = (y * Wd + x) * 4, v = y / Ht;
          let a = v < edge[x] - 0.22 ? 1 : v > edge[x] ? 0 : (r() < (edge[x] - v) / 0.22 ? 1 : 0);
          if (a && v > edge[x] - 0.22) { d.data[k] = 30 + r() * 25; d.data[k + 1] = 60 + r() * 40; d.data[k + 2] = 34 + r() * 20; }
          d.data[k + 3] = a ? 255 : 0;
        }
        ctx.putImageData(d, 0, 0); needleTex.needsUpdate = true;
      }
      const barkTex = G.canvasTexture(64, 256, (ctx, Wd, Ht) => {
        const r = G.rng(5); ctx.fillStyle = '#3b2a1e'; ctx.fillRect(0, 0, Wd, Ht);
        for (let k = 0; k < 160; k++) { const g = 20 + r() * 50; ctx.fillStyle = `rgba(${g + 20},${g},${g * 0.7},0.7)`; ctx.fillRect(r() * Wd, r() * Ht, 1 + r() * 3, 10 + r() * 40); }
        for (let k = 0; k < 60; k++) { ctx.fillStyle = 'rgba(10,6,4,0.6)'; ctx.fillRect(r() * Wd, r() * Ht, 2 + r() * 6, 2); }
      }, { repeat: true });
      barkTex.repeat.set(2, 3);
      const snowy = (mat, amount) => {
        mat.onBeforeCompile = (sh) => {
          sh.vertexShader = 'varying vec3 vSP; varying vec3 vSN;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
            mat4 sIM = mat4(1.0);
            #ifdef USE_INSTANCING
              sIM = instanceMatrix;
            #endif
            vSP = (modelMatrix * sIM * vec4(position, 1.0)).xyz; vSN = normalize(mat3(modelMatrix * sIM) * normal);`);
          sh.fragmentShader = 'varying vec3 vSP; varying vec3 vSN;\nfloat sh1(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' +
            'float sn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(sh1(i), sh1(i+vec3(1,0,0)), f.x), mix(sh1(i+vec3(0,1,0)), sh1(i+vec3(1,1,0)), f.x), f.y), mix(mix(sh1(i+vec3(0,0,1)), sh1(i+vec3(1,0,1)), f.x), mix(sh1(i+vec3(0,1,1)), sh1(i+vec3(1,1,1)), f.x), f.y), f.z); }\n' +
            sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
            {
              float nz = sn3(vSP * 2.3) * 0.5 + sn3(vSP * 0.9) * 0.3 + sn3(vSP * 0.35) * 0.2;
              float up = (gl_FrontFacing ? 1.0 : -1.0) * normalize(vSN).y;
              // snow clumps on the upper side of the boughs only, broken up so the green shows through
              float s = smoothstep(0.42, 0.66, up + (nz - 0.5) * 0.6) * smoothstep(0.3, 0.55, nz) * ${amount.toFixed(2)};
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.97) * (0.9 + 0.1 * nz), s);
            }`);
        };
        return mat;
      };
      const needleMat = snowy(new T.MeshStandardMaterial({ map: needleTex, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.95, metalness: 0 }), atit ? 0 : fjord ? 0.3 : 0.92);
      const barkMat = new T.MeshStandardMaterial({ map: barkTex, roughness: 1, metalness: 0 });
      // one tier: a cone of branches whose rim is a ring of drooping tips (every other vertex pulled in and lifted)
      const tier = (y0, R, Hh, phase, rr) => {
        const pos = [], uv = [], idx = [], n = seg * 2;
        pos.push(0, y0 + Hh, 0); uv.push(0.5, 0);
        for (let j = 0; j <= n; j++) {
          const a = (j / n) * Math.PI * 2 + phase, tip = j % 2 === 0, rad = R * (tip ? 1 : 0.82) * (0.86 + 0.28 * rr());
          const droop = tip ? -R * (0.2 + 0.14 * rr()) : -R * 0.04;
          pos.push(Math.cos(a) * rad, y0 + droop, Math.sin(a) * rad); uv.push((j / n) * 3, 1);
        }
        for (let j = 1; j <= n; j++) idx.push(0, j + 1, j);
        // a mid ring so the branches sag (a convex cone reads as a party hat)
        const base = pos.length / 3;
        for (let j = 0; j <= n; j++) {
          const p0 = 1 + j, x = pos[p0 * 3], z = pos[p0 * 3 + 2], y = pos[p0 * 3 + 1];
          pos.push(x * 0.55, y0 + Hh * 0.5 + (y - y0) * 0.2, z * 0.55); uv.push((j / n) * 3, 0.55);
        }
        // re-stitch: apex -> mid ring -> rim
        idx.length = 0;
        for (let j = 0; j < n; j++) { const m0 = base + j, m1 = base + j + 1, r0 = 1 + j, r1 = 2 + j; idx.push(0, m1, m0, m0, m1, r1, m0, r1, r0); }
        // underside, a shallow dark cone back to the trunk
        const uc = pos.length / 3; pos.push(0, y0 + Hh * 0.18, 0); uv.push(0.5, 0.05);
        for (let j = 0; j < n; j++) idx.push(uc, 1 + j, 2 + j);
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
        g.computeVertexNormals(); // smooth across the tier: soft boughs, not facets
        return g;
      };
      const species = [
        { tiers: 6, R: 3.0, Ht: 13, trunk: 1.6, seed: 3 },   // tall Norway spruce
        { tiers: 5, R: 3.4, Ht: 9.5, trunk: 1.2, seed: 8 },  // broad fir
        { tiers: 4, R: 1.8, Ht: 5, trunk: 0.7, seed: 12 },   // young tree
      ];
      const sGeo = species.map((sp) => {
        const rr = G.rng(sp.seed), parts = [];
        for (let k = 0; k < sp.tiers; k++) {
          const f = k / (sp.tiers - 1), y0 = sp.trunk + f * (sp.Ht - sp.trunk) * 0.86, R = sp.R * (1 - f * 0.82) * (0.92 + 0.16 * rr());
          parts.push(tier(y0, R, R * 0.95 + 0.6, rr() * 6.3, rr));
        }
        const fol = ADDONS.mergeGeometries(parts);
        // bend the normals outwards a little: the tree shades like a soft volume instead of a stack of plates
        const pa = fol.attributes.position, na = fol.attributes.normal;
        for (let v = 0; v < pa.count; v++) {
          const x = pa.getX(v), z = pa.getZ(v), l = Math.hypot(x, z) || 1;
          const nx = na.getX(v) * 0.65 + (x / l) * 0.35, ny = na.getY(v) * 0.65, nz = na.getZ(v) * 0.65 + (z / l) * 0.35, nl = Math.hypot(nx, ny, nz);
          na.setXYZ(v, nx / nl, ny / nl, nz / nl);
        }
        const trunk = new T.CylinderGeometry(0.07 * sp.R, 0.13 * sp.R, sp.Ht * 0.92, 7, 1).translate(0, sp.Ht * 0.46 - 0.3, 0);
        return { fol, trunk };
      });
      const pines = placeScatter(Math.round((atit ? 2600 : 1900) * dens), (x, z, d, y) => offRoad(d, 4) && d < 700 && y < (atit ? 520 : fjord ? 220 : 260) && y > (fjord || atit ? 0.5 : -2) && slopeAt(x, z) < 0.75 && notChasm(x, z));
      // groves: thin out the trees that ended up alone in open snow, keep the clumps
      const groves = []; for (let k = 0; k < 90; k++) groves.push([tr.minX - 700 + R() * (tr.maxX - tr.minX + 1400), tr.minZ - 700 + R() * (tr.maxZ - tr.minZ + 1400), 60 + R() * 140]);
      const kept = pines.filter((c) => c[3] < 0.12 || groves.some(([gx, gz, gr]) => Math.hypot(c[0] - gx, c[2] - gz) < gr) || distAt(c[0], c[2]) < 60);
      const bySp = species.map(() => []);
      for (const c of kept) bySp[c[3] < 0.5 ? 0 : c[3] < 0.82 ? 1 : 2].push(c);
      const tc = new T.Color();
      species.forEach((sp, k) => {
        const list = bySp[k];
        if (!list.length || surf) return; // with realistic surfaces: highland() below
        const place = (c, m) => {
          const h = G.wrap(c[3] * 7919, 1), sc0 = (k === 2 ? 0.7 : 0.75) + h * 0.7;
          m.compose(ps.set(c[0], c[1] - 0.4, c[2]), qq.setFromAxisAngle(up, h * 40), sc.set(sc0, sc0 * (0.9 + G.wrap(h * 13, 1) * 0.3), sc0));
        };
        const fm = instance(sGeo[k].fol, needleMat, list, place);
        list.forEach((c, j) => { const h = G.wrap(c[3] * 3571, 1); fm.setColorAt(j, tc.setRGB(0.82 + h * 0.3, 0.86 + h * 0.24, 0.8 + h * 0.2)); });
        fm.instanceColor.needsUpdate = true;
        instance(sGeo[k].trunk, barkMat, list, place).castShadow = false;
      });
      W.pines = kept;
      // highland pueblo houses (Panajachel, San Juan, Santiago): painted cinder-block walls with a darker band along the
      // bottom, a wooden door and barred windows; tin shed roofs, clay-tile roofs, or a second storey of bare block
      // under a flat slab with the rebar still sticking up for the next floor and a black water tank on top
      const wall = (o, much) => (surf ? G.pbrWall(surf, o, much) : new T.MeshStandardMaterial(o));
      const pueblo = (ch) => {
        const rough = (ctx, W, H, a, n) => { for (let k = 0; k < n; k++) { ctx.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${a * R()})`; ctx.fillRect(R() * W, R() * H, 2 + R() * 5, 2 + R() * 5); } };
        const win = (ctx, x, y, w, h) => {
          ctx.fillStyle = '#ece8e0'; ctx.fillRect(x - 6, y - 6, w + 12, h + 12);           // plaster surround
          ctx.fillStyle = '#1b2128'; ctx.fillRect(x, y, w, h);                              // dark glass
          ctx.fillStyle = 'rgba(150,175,190,0.35)'; ctx.fillRect(x + 4, y + 4, w * 0.4, h - 8);
          ctx.fillStyle = '#2a2a2a'; for (let k = 1; k < 5; k++) ctx.fillRect(x + (w * k) / 5 - 2, y, 4, h); // iron bars
          ctx.fillRect(x, y + h / 2 - 2, w, 4);
        };
        // ground floor: 3.6 m of wall (the bottom 0.6 m is sunk in the slope), 1024 px wide for one face
        const facade = G.canvasTexture(1024, 512, (ctx, W, H) => {
          const m = (y) => H - ((y + 0.6) / 3.6) * H; // metres above ground -> canvas y
          ctx.fillStyle = '#f4f1ea'; ctx.fillRect(0, 0, W, H);
          rough(ctx, W, H, 0.08, 2500);
          ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fillRect(0, m(1.0), W, H - m(1.0));      // the darker band (zócalo)
          ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, m(1.0), W, 6);
          const gr = ctx.createLinearGradient(0, m(0.5), 0, H); gr.addColorStop(0, 'rgba(60,40,20,0)'); gr.addColorStop(1, 'rgba(60,40,20,0.5)');
          ctx.fillStyle = gr; ctx.fillRect(0, m(0.5), W, H);                                // splashed mud
          ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, 0, W, m(2.85));               // shadow under the eaves
          // the door: planked wood, a little off centre
          const dx = W * 0.44, dw = W * 0.13, dt = m(2.1);
          ctx.fillStyle = '#ece8e0'; ctx.fillRect(dx - 8, dt - 8, dw + 16, m(0) - dt + 8);
          ctx.fillStyle = '#5a3a22'; ctx.fillRect(dx, dt, dw, m(0) - dt);
          ctx.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 1; k < 5; k++) ctx.fillRect(dx + (dw * k) / 5, dt, 3, m(0) - dt);
          ctx.fillStyle = '#c9a45a'; ctx.fillRect(dx + dw * 0.8, m(1.0), 8, 8);
          win(ctx, W * 0.12, m(2.2), W * 0.18, m(1.0) - m(2.2));
          win(ctx, W * 0.68, m(2.2), W * 0.18, m(1.0) - m(2.2));
        });
        // upper storey of bare grey block: mortar courses and two openings
        const block = G.canvasTexture(1024, 512, (ctx, W, H) => {
          ctx.fillStyle = '#9d9a94'; ctx.fillRect(0, 0, W, H);
          const ch2 = H / 15, cw = W / 18;
          for (let r = 0; r < 15; r++) for (let k = -1; k < 19; k++) {
            const v = 140 + Math.floor(R() * 30); ctx.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
            ctx.fillRect(k * cw + (r % 2) * cw / 2 + 2, r * ch2 + 2, cw - 4, ch2 - 4);
          }
          rough(ctx, W, H, 0.12, 1500);
          win(ctx, W * 0.15, H * 0.25, W * 0.2, H * 0.38);
          win(ctx, W * 0.62, H * 0.25, W * 0.2, H * 0.38);
        });
        const corr = G.canvasTexture(256, 256, (ctx, W, H) => {
          for (let x = 0; x < W; x++) { const v = 150 + 55 * Math.sin((x / W) * Math.PI * 2 * 16); ctx.fillStyle = `rgb(${v},${v},${v + 4})`; ctx.fillRect(x, 0, 1, H); }
          for (let k = 0; k < 40; k++) { ctx.fillStyle = `rgba(${120 + R() * 40},${55 + R() * 20},20,${0.2 + R() * 0.35})`; const x = R() * W; ctx.fillRect(x, R() * H, 3 + R() * 14, 20 + R() * 120); } // rust runs
        });
        const tiles = G.canvasTexture(256, 256, (ctx, W, H) => {
          ctx.fillStyle = '#8e3e22'; ctx.fillRect(0, 0, W, H);
          for (let r = 0; r < 12; r++) for (let k = 0; k < 10; k++) {
            const x = k * W / 10 + (r % 2) * W / 20, y = r * H / 12, v = R();
            ctx.fillStyle = `rgb(${150 + v * 40},${66 + v * 22},${36 + v * 12})`; ctx.fillRect(x + 1, y + 1, W / 10 - 2, H / 12 - 3);
            ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, y + H / 12 - 4, W / 10, 3);
          }
          rough(ctx, W, H, 0.15, 400);
        });
        corr.wrapS = corr.wrapT = tiles.wrapS = tiles.wrapT = T.RepeatWrapping;
        const pal = [0xd9b84a, 0x3d7fbf, 0xc8553d, 0x4e9a64, 0xe8e0cc, 0xc25a8a, 0x7d63b5, 0xd98a3a, 0x3aa39a, 0xb59a76, 0xdcd8cf, 0x6fb0d8];
        const H1 = 3.0;
        const info = ch.map((c) => {
          const h1 = G.wrap(c[3] * 97, 1), h2 = G.wrap(c[3] * 331, 1), h3 = G.wrap(c[3] * 733, 1);
          return { type: h2 < 0.42 ? 'tin' : h2 < 0.72 ? 'two' : 'tile', w: 6 + h3 * 3.5, d: 5.5 + h1 * 2.5, col: pal[Math.floor(h1 * 7919 % pal.length)], up: h3 < 0.5 };
        });
        const tcol = new T.Color();
        const place = (c, m, x, y, z, sx, sy, sz, tilt = 0) => {
          qq.setFromAxisAngle(up, c[4]); if (tilt) qq.multiply(_qt.setFromAxisAngle(_ax.set(1, 0, 0), tilt));
          m.compose(ps.set(x, y, z).applyAxisAngle(up, c[4]).add(_o.set(c[0], c[1], c[2])), qq, sc.set(sx, sy, sz));
        };
        const _qt = new T.Quaternion(), _ax = new T.Vector3(), _o = new T.Vector3();
        const box = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
        // ground floor walls, painted
        const wm = instance(box, wall({ map: facade, roughness: 0.92 }), ch, (c, m, k) => { const f = info[k]; place(c, m, 0, -0.6, 0, f.w, H1 + 0.6, f.d); });
        ch.forEach((c, k) => wm.setColorAt(k, tcol.set(info[k].col))); wm.instanceColor.needsUpdate = true;
        // second storeys: bare block, or painted to match on the better-off houses
        const two = ch.filter((c, k) => info[k].type === 'two'), ti = two.map((c) => info[ch.indexOf(c)]);
        if (two.length) {
          const um = instance(box, wall({ map: block, roughness: 0.95 }), two, (c, m, k) => { const f = ti[k]; place(c, m, 0, H1, 0, f.w, 2.8, f.d); });
          two.forEach((c, k) => um.setColorAt(k, tcol.set(ti[k].up ? 0xffffff : ti[k].col).lerp(tcol.clone().set(0xffffff), ti[k].up ? 0 : 0.35))); um.instanceColor.needsUpdate = true;
          const slab = wall({ color: 0x8f8b84, roughness: 0.95 });
          instance(box, slab, two, (c, m, k) => { const f = ti[k]; place(c, m, 0, H1 + 2.8, 0, f.w + 0.4, 0.22, f.d + 0.4); });
          instance(box, slab, two, (c, m, k) => { const f = ti[k]; place(c, m, 0, H1 - 0.1, 0, f.w + 0.3, 0.2, f.d + 0.3); }); // the floor slab edge
          // rebar at the corners for the next floor, and a black water tank
          const bars = []; two.forEach((c, k) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) bars.push([c, ti[k], sx, sz]); });
          instance(new T.BoxGeometry(0.07, 1, 0.07).translate(0, 0.5, 0), new T.MeshStandardMaterial({ color: 0x4a3426, roughness: 0.7, metalness: 0.4 }), bars,
            (b, m) => { const [c, f, sx, sz] = b; place(c, m, sx * (f.w / 2 - 0.15), H1 + 3.0, sz * (f.d / 2 - 0.15), 1, 1.1, 1); });
          instance(new T.CylinderGeometry(0.62, 0.55, 1.2, 14).translate(0, 0.6, 0), new T.MeshStandardMaterial({ color: 0x151515, roughness: 0.5 }), two,
            (c, m, k) => { const f = ti[k]; place(c, m, f.w * 0.22, H1 + 3.0, -f.d * 0.18, 1, 1, 1); });
        }
        // tin shed roofs, sloping back, on the one-storey houses
        const tin = ch.filter((c, k) => info[k].type === 'tin'), tn = tin.map((c) => info[ch.indexOf(c)]);
        if (tin.length) {
          const rm = instance(new T.BoxGeometry(1, 1, 1), wall({ map: corr, roughness: 0.55, metalness: 0.45 }, 0.4), tin,
            (c, m, k) => { const f = tn[k]; place(c, m, 0, H1 + 0.25, 0, f.w + 0.9, 0.07, f.d + 1.1, 0.16); });
          tin.forEach((c, k) => rm.setColorAt(k, tcol.setRGB(0.75 + 0.25 * G.wrap(c[3] * 53, 1), 0.72 + 0.2 * G.wrap(c[3] * 53, 1), 0.7 + 0.2 * G.wrap(c[3] * 53, 1)))); rm.instanceColor.needsUpdate = true;
          instance(box, new T.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 }), tin, (c, m, k) => { const f = tn[k]; place(c, m, 0, H1, 0, f.w, 0.35, f.d); }); // timber wall plate
        }
        // clay-tile gable roofs
        const tl = ch.filter((c, k) => info[k].type === 'tile'), tt = tl.map((c) => info[ch.indexOf(c)]);
        if (tl.length) {
          // a triangular prism, ridge along the width, apex up, base 1.73 wide and 0.5 below the centre
          const g = new T.CylinderGeometry(1, 1, 1, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
          instance(g, wall({ map: tiles, roughness: 0.85 }, 0.4), tl, (c, m, k) => { const f = tt[k]; place(c, m, 0, H1 - 0.05 + f.d * 0.11, 0, f.w + 0.8, f.d * 0.22, (f.d + 1.0) / 1.73); });
        }
      };
      // a village of chalets round the start
      const ch = [];
      for (let k = 0; k < 900 && ch.length < Math.round((atit ? 90 : 34) * dens); k++) {
        const s = atit ? G.wrap([150, 2680, 3500][k % 3] + (R() - 0.5) * 420, tr.length) : G.wrap(-500 + R() * 1200, tr.length), sg = R() < 0.5 ? -1 : 1, lat = sg * (WO + 9 + R() * 90), p = tr.sample(s, {});
        const x = p.x + p.rx * lat, z = p.z + p.rz * lat;
        if (distAt(x, z) < WO + 7 || slopeAt(x, z) > 0.2 || ((fjord || atit) && hAt(x, z) < 0.3) || !notChasm(x, z) || ch.some((c) => Math.hypot(c[0] - x, c[2] - z) < 16)) continue;
        ch.push([x, hAt(x, z), z, R(), yawOf(p)]);
      }
      if (atit) pueblo(ch); else if (surf && fjord) { rorbuer(ch); threads(); } else if (surf) chalets(ch); else {
        const walls = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
        const roofG = new T.CylinderGeometry(0.62, 0.62, 1, 3, 1).rotateZ(Math.PI / 2).rotateX(Math.PI / 6 + Math.PI); roofG.scale(1, 0.62, 1.15);
        const sizes = ch.map((c) => [9 + c[3] * 6, 5 + c[3] * 3, 8 + c[3] * 4]);
        instance(walls, new T.MeshStandardMaterial({ color: fjord ? 0x9a2620 : 0x7a4e2e, roughness: 0.85 }), ch, (c, m, k) => { const [w, h, d2] = sizes[k]; m.compose(ps.set(c[0], c[1] - 0.6, c[2]), qq.setFromAxisAngle(up, c[4]), sc.set(w, h + 0.6, d2)); });
        instance(roofG, new T.MeshStandardMaterial({ color: fjord ? 0x2b2d30 : 0xf2f5f8, roughness: 0.8 }), ch, (c, m, k) => { const [w, h, d2] = sizes[k]; m.compose(ps.set(c[0], c[1] + h - 0.1, c[2]), qq.setFromAxisAngle(up, c[4]), sc.set(w * 1.18, w * 0.62, d2 * 1.2)); });
        // warm windows
        const winM = new T.MeshBasicMaterial({ color: new T.Color(3.2, 1.9, 0.8), toneMapped: false });
        W.chaletWin = instance(new T.BoxGeometry(1, 1, 1), winM, ch, (c, m, k) => { const [w, h, d2] = sizes[k]; m.compose(ps.set(c[0], c[1] + h * 0.45, c[2]), qq.setFromAxisAngle(up, c[4]), sc.set(w * 0.7, 1.1, d2 + 0.08)); });
      }
      const rocks = placeScatter(Math.round(260 * dens), (x, z, d, y) => offRoad(d, 3) && d < 500 && (!fjord || y > -1));
      if (surf) highland(kept, ch, rocks); else instance(new T.DodecahedronGeometry(1, 0), rockMat, rocks, (c, m) => {
        const k = 1 + c[3] * c[3] * 5; m.compose(ps.set(c[0], c[1] + k * 0.2, c[2]), qq.setFromEuler(eu.set(c[3] * 3, c[3] * 9, c[3] * 5)), sc.set(k * 1.3, k, k * 1.1));
      });
    }

    if (atit) {
      // lanchas: wooden launches crossing the lake between the pueblos, a white wake behind each
      const hull = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), trim = new T.MeshStandardMaterial({ color: 0x1d5fbf, roughness: 0.6 });
      const roofM = new T.MeshStandardMaterial({ color: 0x2f8f4a, roughness: 0.7 });
      const wakeM = new T.SpriteMaterial({ map: G.softSprite(), color: 0xf4fbff, transparent: true, depthWrite: false, opacity: 0.55 });
      const cx = (tr.minX + tr.maxX) / 2, cz = (tr.minZ + tr.maxZ) / 2, span = Math.max(tr.maxX - tr.minX, tr.maxZ - tr.minZ) / 2;
      const deep = (x, z) => hAt(x, z) < -6;
      const boats = [];
      for (let k = 0, tries = 0; k < 9 && tries < 400; tries++) {
        const ox = cx + (R() - 0.5) * span * 1.4, oz = cz + (R() - 0.5) * span * 1.4, rad = 60 + R() * 160;
        let ok = true; for (let a = 0; a < 6.3 && ok; a += 0.5) ok = deep(ox + Math.cos(a) * rad, oz + Math.sin(a) * rad);
        if (!ok) continue;
        const b = new T.Group();
        const h1 = new T.Mesh(new T.BoxGeometry(2.4, 1.1, 9).translate(0, 0.3, 0), hull); b.add(h1);
        const bow = new T.Mesh(new T.ConeGeometry(1.2, 2.6, 4).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4).translate(0, 0.3, -5.8), hull); bow.scale.set(1.4, 0.65, 1); b.add(bow);
        const st = new T.Mesh(new T.BoxGeometry(2.5, 0.25, 9.1).translate(0, 0.75, 0), trim); b.add(st);
        const rf = new T.Mesh(new T.BoxGeometry(2.2, 0.12, 5).translate(0, 2.4, 0.6), roofM); b.add(rf);
        for (const px of [-1, 1]) for (const pz of [-1.6, 2.8]) { const post = new T.Mesh(new T.BoxGeometry(0.1, 1.6, 0.1).translate(px, 1.6, pz), trim); b.add(post); }
        scene.add(b);
        const wk = []; for (let j = 0; j < 4; j++) { const w = new T.Sprite(wakeM); scene.add(w); wk.push(w); }
        boats.push({ b, wk, ox, oz, rad, ph: R() * 6.3, w: (R() < 0.5 ? -1 : 1) * (9 + R() * 5) / rad });
        k++;
      }
      anim.push((dt, t) => {
        for (const o of boats) {
          const a = o.ph + t * o.w, x = o.ox + Math.cos(a) * o.rad, z = o.oz + Math.sin(a) * o.rad;
          const tx = -Math.sin(a) * Math.sign(o.w), tz = Math.cos(a) * Math.sign(o.w);
          o.b.position.set(x, -1.75 + Math.sin(t * 2 + o.ph) * 0.12, z); o.b.rotation.set(Math.sin(t * 1.6 + o.ph) * 0.03, Math.atan2(-tx, -tz), 0);
          o.wk.forEach((w, j) => { const d = 6 + j * 5; w.position.set(x - tx * d, -1.3, z - tz * d); const sz = 3 + j * 2.2; w.scale.set(sz, sz * 0.35, 1); });
        }
      });
      // clouds that cling to the volcano summits
      const cloudM = new T.SpriteMaterial({ map: surf ? Object.assign(surf.c('cloud'), { wrapS: T.ClampToEdgeWrapping, wrapT: T.ClampToEdgeWrapping }) : G.softSprite(), color: 0xffffff, transparent: true, depthWrite: false, opacity: surf ? 0.85 : 0.75, fog: false });
      const clouds = [];
      for (const v of VOLC) for (let j = 0; j < 7; j++) {
        const c = new T.Sprite(cloudM); scene.add(c);
        clouds.push([c, v, R() * 6.3, 0.7 + R() * 0.25, 140 + R() * 160, hAt(v.x, v.z)]);
      }
      const lit = () => { const h = city.skyU.uHor.value, L = Math.max(h.r, h.g, h.b), k = (v) => Math.min(1, (L + v) * 0.62); cloudM.color.setRGB(k(h.r), k(h.g), k(h.b)); }; // as bright as the time of day
      anim.push((dt, t) => {
        if (surf) lit();
        for (const [c, v, ph, hf, sz, top] of clouds) {
          const a = ph + t * 0.01;
          c.position.set(v.x + Math.cos(a) * v.r * 0.35, top * hf + Math.sin(t * 0.05 + ph) * 15, v.z + Math.sin(a) * v.r * 0.35);
          c.scale.set(surf ? sz * 1.7 : sz, sz * (surf ? 0.95 : 0.4), 1);
        }
      });
    }

    // ================= live =================
    W.update = (dt, t) => { for (const f of anim) f(dt, t); };
    W.setTod = () => {};
    W.anim = anim;
    W.update(0, 0);
    return W;
  };

  // canvas sign: a big headline and an optional second line
  function signMaterial(text, col, bg, sub) {
    const tex = G.canvasTexture(512, sub ? 256 : 96, (ctx, Wd, Ht) => {
      ctx.fillStyle = bg; ctx.fillRect(0, 0, Wd, Ht);
      ctx.strokeStyle = col; ctx.lineWidth = 8; ctx.strokeRect(6, 6, Wd - 12, Ht - 12);
      ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `bold ${sub ? 64 : 56}px Orbitron, Arial`;
      ctx.fillText(text, Wd / 2, sub ? Ht * 0.36 : Ht / 2 + 2, Wd - 40);
      if (sub) { ctx.fillStyle = '#ffffff'; ctx.font = 'bold 40px Orbitron, Arial'; ctx.fillText(sub, Wd / 2, Ht * 0.72, Wd - 40); }
    });
    return new T.MeshBasicMaterial({ map: tex, color: new T.Color(1.5, 1.5, 1.5), toneMapped: false, side: T.DoubleSide });
  }

  // the land: sandstone strata by height on steep faces and sand on the flats (RED ROCK), or snow on the flats and
  // grey rock on the steep (ALPINE). Works on instanced rock too, so boulders and spires match the cliffs
  function landMaterial(theme) {
    const alps = theme === 'alps', isle = theme === 'isle', fjord = theme === 'fjord', atit = theme === 'atitlan';
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, side: T.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying vec3 vLWP; varying vec3 vLWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 lIM = mat4(1.0);
        #ifdef USE_INSTANCING
          lIM = instanceMatrix;
        #endif
        vLWP = (modelMatrix * lIM * vec4(position, 1.0)).xyz;
        vLWN = normalize(mat3(modelMatrix * lIM) * normal);`);
      sh.fragmentShader = 'varying vec3 vLWP; varying vec3 vLWN;\n' +
        `float lh(vec2 p){ p = fract(p*vec2(127.1, 311.7)); p += dot(p, p+19.19); return fract(p.x*p.y); }
         float ln(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(lh(i), lh(i+vec2(1,0)), f.x), mix(lh(i+vec2(0,1)), lh(i+vec2(1,1)), f.x), f.y); }
        ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 n = normalize(vLWN); float fl = abs(n.y), y = vLWP.y;
          float gn = ln(vLWP.xz * 0.07) * 0.6 + ln(vLWP.xz * 0.6) * 0.4;
          ${isle ? `
          // sea floor turquoise sand, a white beach, jungle green climbing to black ash, steep faces basalt
          vec3 sea = mix(vec3(0.55, 0.78, 0.7), vec3(0.85, 0.82, 0.62), smoothstep(-6.0, -1.8, y));
          vec3 sand = vec3(0.9, 0.82, 0.62) * (0.9 + 0.1 * gn);
          vec3 green = mix(vec3(0.12, 0.3, 0.08), vec3(0.24, 0.42, 0.12), gn);
          green = mix(green, vec3(0.32, 0.36, 0.14), smoothstep(0.72, 0.85, ln(vLWP.xz * 0.2)) * 0.5);
          vec3 ash = mix(vec3(0.09, 0.08, 0.08), vec3(0.26, 0.15, 0.11), ln(vLWP.xz * 0.03));
          vec3 basalt = mix(vec3(0.07, 0.065, 0.07), vec3(0.18, 0.15, 0.14), ln(vec2(y * 0.5, vLWP.x * 0.07 + vLWP.z * 0.07)));
          float yy = y + (gn - 0.5) * 10.0;
          vec3 c = mix(sand, green, smoothstep(1.0, 3.5, yy));
          c = mix(c, ash, smoothstep(90.0, 140.0, yy));
          c = mix(sea, c, smoothstep(-2.4, -1.2, y));
          diffuseColor.rgb = mix(basalt, c, smoothstep(0.55, 0.75, fl));
          ` : atit ? `
          // black volcanic sand at the water, lush green highlands with patches of milpa, brown earth on the steep,
          // the volcanoes' upper slopes dark cloud forest then bare grey-brown ash at the top
          vec3 sandA = vec3(0.16, 0.15, 0.14) * (0.85 + 0.3 * gn);
          // grass toned down from lime to a highland olive green, with finer clumps and patches broken up underneath
          float fine = ln(vLWP.xz * 0.6) * 0.6 + ln(vLWP.xz * 2.3) * 0.4;
          vec3 green = mix(vec3(0.09, 0.175, 0.07), vec3(0.18, 0.26, 0.105), gn) * (0.82 + 0.3 * fine);
          green = mix(green, vec3(0.25, 0.24, 0.13), smoothstep(0.62, 0.9, fine) * 0.35); // dry grass tufts
          green = mix(green, vec3(0.37, 0.33, 0.18), smoothstep(0.7, 0.82, ln(vLWP.xz * 0.045)) * 0.7); // dry milpa fields
          green = mix(green, vec3(0.09, 0.2, 0.07), smoothstep(0.6, 0.75, ln(vLWP.xz * 0.02 + 3.0)) * 0.7); // coffee & forest
          vec3 earth = mix(vec3(0.3, 0.2, 0.12), vec3(0.44, 0.31, 0.19), ln(vec2(y * 0.3, vLWP.x * 0.05 + vLWP.z * 0.05)));
          vec3 cloud = mix(vec3(0.06, 0.15, 0.07), vec3(0.12, 0.22, 0.1), gn);
          vec3 ash = mix(vec3(0.2, 0.18, 0.17), vec3(0.36, 0.31, 0.27), ln(vLWP.xz * 0.04));
          float yy = y + (gn - 0.5) * 50.0;
          vec3 c = mix(green, cloud, smoothstep(280.0, 380.0, yy));
          c = mix(c, ash, smoothstep(500.0, 600.0, yy));
          c = mix(earth, c, smoothstep(0.55, 0.78, fl + gn * 0.1));
          c = mix(sandA, c, smoothstep(0.5, 3.5, y + gn * 2.0));
          diffuseColor.rgb = mix(vec3(0.05, 0.14, 0.16), c, smoothstep(-4.0, -1.5, y));
          ` : fjord ? `
          // black wet rock at the waterline, moss and heather on anything flat, snow on the high flats, grey granite walls
          vec3 snow = vec3(0.86, 0.9, 0.96) * (0.92 + 0.08 * gn);
          vec3 moss = mix(vec3(0.13, 0.2, 0.08), vec3(0.27, 0.32, 0.15), gn);
          moss = mix(moss, vec3(0.3, 0.22, 0.2), smoothstep(0.74, 0.86, ln(vLWP.xz * 0.15)) * 0.5);
          vec3 rock = mix(vec3(0.14, 0.145, 0.155), vec3(0.32, 0.31, 0.3), ln(vec2(y * 0.3, vLWP.x * 0.04 + vLWP.z * 0.04)));
          rock = mix(rock, vec3(0.08, 0.09, 0.1), smoothstep(0.75, 0.95, ln(vec2(vLWP.x * 0.02 + vLWP.z * 0.02, y * 0.08))) * 0.6); // streaks
          float yy = y + (gn - 0.5) * 40.0;
          vec3 top = mix(moss, snow, smoothstep(200.0, 280.0, yy));
          vec3 c = mix(rock, top, smoothstep(0.62, 0.8, fl + gn * 0.12));
          c = mix(vec3(0.04, 0.045, 0.05), c, smoothstep(-0.5, 3.0, y));
          diffuseColor.rgb = mix(vec3(0.07, 0.14, 0.15), c, smoothstep(-3.0, -1.4, y));
          ` : alps ? `
          vec3 snow = vec3(0.86, 0.9, 0.96) * (0.92 + 0.08 * gn);
          vec3 rock = mix(vec3(0.12, 0.12, 0.13), vec3(0.24, 0.23, 0.22), ln(vec2(y * 0.4, vLWP.x * 0.05 + vLWP.z * 0.05)));
          float s = smoothstep(0.62, 0.8, fl + gn * 0.12);
          diffuseColor.rgb = mix(rock, snow, s);
          ` : `
          float b = y * 0.42 + ln(vLWP.xz * 0.012) * 3.5;
          vec3 rock = mix(vec3(0.42, 0.11, 0.045), vec3(0.6, 0.2, 0.08), 0.5 + 0.5 * sin(b * 1.9));
          rock = mix(rock, vec3(0.7, 0.45, 0.28), smoothstep(0.82, 0.98, sin(b * 0.55 + 1.3)));
          rock = mix(rock, vec3(0.2, 0.07, 0.04), smoothstep(0.9, 1.0, sin(b * 3.1)) * 0.6);
          vec3 sand = mix(vec3(0.62, 0.32, 0.15), vec3(0.72, 0.44, 0.24), gn);
          sand = mix(sand, vec3(0.3, 0.33, 0.17), smoothstep(0.78, 0.86, ln(vLWP.xz * 0.35)) * 0.55); // sage brush
          float s = smoothstep(0.72, 0.88, fl);
          diffuseColor.rgb = mix(rock * (0.85 + 0.3 * gn), sand, s);
          `}
        }`);
    };
    return m;
  }
})();
