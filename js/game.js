// game.js — boot, renderer & post FX, game states, camera, effects, scoring, UI wiring
(function () {
  const T = THREE;
  const { EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass } = ADDONS;
  const $ = (id) => document.getElementById(id);

  const QUALITY = {
    ultra: { level: 5, pr: 2, shadows: true, shadowSize: 2048, bloom: true, blur: true, particles: 6500, cityRange: 560, cityDensity: 1, lightCones: true, wetRoad: true, aa: true, lights: true },
    high: { level: 4, pr: 1.5, shadows: true, shadowSize: 2048, bloom: true, blur: true, particles: 4500, cityRange: 440, cityDensity: 0.95, lightCones: true, wetRoad: true, aa: true, lights: true },
    medium: { level: 3, pr: 1.25, shadows: true, shadowSize: 1024, bloom: true, blur: false, particles: 2800, cityRange: 330, cityDensity: 0.85, lightCones: false, wetRoad: true, aa: true, lights: true },
    low: { level: 2, pr: 1, shadows: false, shadowSize: 512, bloom: false, blur: false, particles: 1500, cityRange: 240, cityDensity: 0.7, lightCones: false, wetRoad: false, aa: false, lights: false },
    potato: { level: 1, pr: 0.7, shadows: false, shadowSize: 512, bloom: false, blur: false, particles: 700, cityRange: 160, cityDensity: 0.5, lightCones: false, wetRoad: false, aa: false, lights: false },
  };

  const DEFAULTS = {
    quality: G.isMobile ? 'medium' : 'high', tod: 'auto', traffic: 'medium', laps: 2, courseLaps: 1, rivals: 5, difficulty: 'normal', track: 'city',
    camera: 0, autoAccel: G.isTouch, tilt: false, sens: 1, showFps: false, touchUI: 'auto', vol: 0.7, shake: true,
    thrInvert: true, ghosts: 'on', keyPreset: 1, car: 'thruster', paint: 0xd9dcdf, keysBy: {}, // keysBy: { preset: { action: [code, code] } }, missing = that layout's defaults
  };

  const RadialShader = {
    uniforms: { tDiffuse: { value: null }, uAmount: { value: 0 }, uCenter: { value: new T.Vector2(0.5, 0.5) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uAmount; uniform vec2 uCenter; varying vec2 vUv;
      void main(){
        vec2 dir = vUv - uCenter; vec4 c = vec4(0.0); float tot = 0.0;
        float a = uAmount * smoothstep(0.08, 0.5, length(dir));
        for (int i = 0; i < 8; i++) { float t = float(i) / 7.0; float w = 1.0 - t * 0.6; c += texture2D(tDiffuse, vUv - dir * a * t) * w; tot += w; }
        c /= tot;
        float v = smoothstep(1.05, 0.3, length(dir * vec2(1.0, 0.85)));
        c.rgb *= mix(0.6, 1.0, v);
        gl_FragColor = c;
      }`,
  };

  // ---------------- effects (steam, smoke, sparks) ----------------
  class FX {
    constructor(game) {
      const Q = game.Q, tod = G.todOf(game.settings);
      this.game = game;
      const puff = G.puffTexture();
      this.steam = new G.Particles(game.scene, Q.particles, { texture: puff, color: new T.Color(0.86, 0.9, 0.98).multiplyScalar(tod.steam) });
      this.smoke = new G.Particles(game.scene, Math.round(Q.particles * 0.35), { texture: puff, color: new T.Color(0.32, 0.32, 0.34).multiplyScalar(tod.steam) });
      this.sparks = new G.Particles(game.scene, 500, { texture: G.softSprite(), additive: true, color: new T.Color(5, 2.2, 0.6) });
      this.leaves = new G.Particles(game.scene, 300, { texture: G.softSprite(), color: new T.Color(0.22, 0.36, 0.1).multiplyScalar(tod.steam) });
      this.rate = Q.particles / 4500;
      this.acc = new Map();
      this.v = new T.Vector3(); this.d = new T.Vector3(); this.u = new T.Vector3(); this.f = new T.Vector3();
    }
    _n(key, rate, dt) { const a = (this.acc.get(key) || 0) + rate * dt; const n = Math.floor(a); this.acc.set(key, a - n); return n; }
    // under jets: nozzles FL, FR, RL, RR
    steamUnder(group, L, R, alt, dt, vel) {
      const m = group.matrixWorld;
      this.u.set(m.elements[4], m.elements[5], m.elements[6]).normalize();
      const intens = [L, R, L, R], xs = [-0.62, 0.62, -0.62, 0.62], zs = [-0.95, -0.95, 1.0, 1.0];
      for (let i = 0; i < 4; i++) {
        if (intens[i] < 0.05) continue;
        const n = this._n(group.id * 10 + i, 70 * this.rate * intens[i], dt);
        for (let k = 0; k < n; k++) {
          this.v.set(xs[i] + (Math.random() - 0.5) * 0.2, 0.0, zs[i] + (Math.random() - 0.5) * 0.2).applyMatrix4(m);
          const sp = 20 + Math.random() * 10;
          let vx = -this.u.x * sp + (Math.random() - 0.5) * 4, vy = -this.u.y * sp, vz = -this.u.z * sp + (Math.random() - 0.5) * 4;
          if (vel) { vx += vel.x * 0.55; vy += vel.y * 0.3; vz += vel.z * 0.55; }
          this.steam.emit(this.v.x, this.v.y, this.v.z, vx, vy, vz, 1.8 + Math.random() * 1.8, 0.5, 5 + Math.random() * 4, 0.42, { drag: 1.7, buoy: 0.9 });
        }
      }
    }
    steamRear(group, B, dt, speedOrVel) {
      const m = group.matrixWorld;
      this.f.set(m.elements[8], m.elements[9], m.elements[10]).normalize(); // local +Z (backwards)
      const n = this._n(group.id * 10 + 7, 160 * this.rate * B, dt);
      for (let k = 0; k < n; k++) {
        const x = [-0.6, -0.2, 0.2, 0.6][(Math.random() * 4) | 0];
        this.v.set(x, 0.5, 2.5).applyMatrix4(m);
        let cvx, cvy = 0, cvz;
        if (typeof speedOrVel === 'number') { cvx = -this.f.x * speedOrVel; cvz = -this.f.z * speedOrVel; }
        else { cvx = speedOrVel.x; cvy = speedOrVel.y; cvz = speedOrVel.z; }
        const sp = 34 + Math.random() * 10;
        this.steam.emit(this.v.x, this.v.y, this.v.z,
          cvx * 0.8 + this.f.x * sp + (Math.random() - 0.5) * 3, cvy * 0.5 + this.f.y * sp + Math.random() * 1.5, cvz * 0.8 + this.f.z * sp + (Math.random() - 0.5) * 3,
          1.4 + Math.random() * 1.4, 0.35, 4 + Math.random() * 3, 0.36, { drag: 2.4, buoy: 1.0, spread: 1 });
      }
    }
    tyreSmoke(x, z, amount, dt, vx, vz) {
      const n = this._n('ty' + Math.round(x * 3), 14 * this.rate * amount, dt);
      for (let k = 0; k < n; k++) this.smoke.emit(x, 0.25, z, vx * 0.3 + (Math.random() - 0.5) * 1.5, 0.3 + Math.random() * 0.5, vz * 0.3 + (Math.random() - 0.5) * 1.5, 0.9 + Math.random() * 0.6, 0.4, 2.2, 0.12, { drag: 2, buoy: 0.3 });
    }
    burst(x, y, z, n, vx = 0, vy = 0, vz = 0, power = 8) {
      for (let k = 0; k < n; k++) {
        this.sparks.emit(x, y, z, vx * 0.4 + (Math.random() - 0.5) * power, vy + Math.random() * power * 0.7, vz * 0.4 + (Math.random() - 0.5) * power,
          0.3 + Math.random() * 0.5, 0.18, 0.05, 1, { drag: 0.8, buoy: 0, grav: 14, spread: 2, spin: 0 });
      }
    }
    update(dt) { this.steam.update(dt); this.smoke.update(dt); this.sparks.update(dt); this.leaves.update(dt); }
  }

  // ---------------- game ----------------
  class Game {
    constructor() {
      this.settings = Object.assign({}, DEFAULTS, G.store.get('settings', {}));
      if (!this.settings.todAuto) { this.settings.tod = 'auto'; this.settings.todAuto = 1; } // once: older saves pinned NIGHT, now each track has its own
      // v2 laps: street races default to 2 laps and courses to 1 (the official lengths); 3 is the long option
      if (!G.GARAGE_CARS.includes(this.settings.car) || !G.carUnlocked(this.settings.car)) this.settings.car = 'thruster';
      // a free player joining someone's room gets the host's circuit for as long as they are in that room
      try { this.mpGuest = (JSON.parse(sessionStorage.getItem('rt-mp') || 'null') || {}).act === 'join'; } catch (e) { this.mpGuest = false; }
      if (!this.mpGuest && !G.trackOpen(this.settings.track) && !(G.tourState() && G.isFull())) this.settings.track = 'city'; // the free web demo's circuits only
      if (this.settings.lapsV !== 2) { Object.assign(this.settings, { laps: 2, courseLaps: 1, lapsV: 2 }); G.store.set('settings', this.settings); }
      this.perf = new G.Perf(this); // slow-device watch: may build the track with a lower setting than the one chosen (js/perf.js)
      this.Q = QUALITY[this.perf.built];
      this.state = 'loading';
      this.mode = 'race';
      this.timeScale = 1;
      this.score = 0; this.combo = 1; this.comboT = 0;
      this.raceTime = 0; this.bestKey = this.settings.track === 'city' ? 'bestLap' : 'bestLap_' + this.settings.track; // lap records are per circuit
      this.bestLap = G.store.get(this.bestKey, 1e9);
      this.pickups = [];
      this.camMode = this.settings.camera | 0;
      this.camYaw = 0; this.camFocusY = 0; this.shake = 0;
      this.place = 1; this.racers = 1; this.lap = 1; this.laps = 3;
      this.t = 0;
    }

    async boot() {
      const S = this.settings, Q = this.Q;
      $('load-text').textContent = 'Building the city…';
      await new Promise((r) => setTimeout(r, 30));
      // renderer
      const canvas = $('c');
      const renderer = (this.renderer = new T.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance' }));
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pr));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = G.todOf(S).exposure;
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.shadowMap.enabled = Q.shadows;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      G.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 3500);

      // track & world
      G.setTrack(S.track);
      const track = (this.track = new G.Track());
      const L = track.length;
      const rampAt = G.TRACK.ramps || [0.12, 0.25, 0.37, 0.5, 0.63, 0.77, 0.9];
      rampAt.forEach((f, i) => {
        // find a low-curvature spot near f
        let best = f * L, bk = 1e9;
        for (let d = -150; d <= 150; d += 10) {
          const s = f * L + d, k = track.curvatureAt(s);
          // on the decks: only where the road is level and nothing passes overhead or underneath
          if (track.elev && (Math.abs(track.gradeAt(s)) > 0.008 || Math.abs(track.gradeAt(s + 40)) > 0.008 || !track.clearAt(s, 40))) continue;
          if (k < bk) { bk = k; best = s; }
        }
        if (track.wild && !track.clearAt(best, 40)) return; // no straight clear of the gaps and tunnels here
        const F = G.LANES_FWD; // wide roads: scatter them across the lanes
        track.addRamp(best, F[(i * (F.length > 3 ? 3 : 1)) % F.length], 15, 7, i % 3 === 2 ? 3.4 : 2.7);
      });
      for (const sp of G.TRACK.spans || []) track.addSpan(sp); // arches, trestles, cable cars over the road
      if (G.TRACK.bridges) {
        // footbridges: fine at road speed, a wall to anyone who jumps or thrusts into them
        const spots = track.ramps.filter((r, i) => i % 2 === 0).map((r) => r.s + 52);
        for (const f of [0.19, 0.44, 0.7, 0.96]) spots.push(f * L);
        for (const s of spots) if (track.clearAt(s, 24)) track.addBridge(s);
      }
      track.crossings = G.placeCrossings(track); // cross streets with traffic lights (the city keeps them clear)
      track.buildMeshes(this.scene, Q);
      $('load-text').textContent = 'Lighting the streets…';
      await new Promise((r) => setTimeout(r, 10));
      this.city = G.buildCity(this);
      this.wild = this.city.wild || null; // wild circuits: terrain, tunnels, trains and cable cars (js/wild.js)
      this.xings = new G.Crossings(this);

      // player
      $('load-text').textContent = 'Warming up the car…';
      await G.loadCar(S.car);
      this.headlights = []; this.headTargets = [];
      if (Q.lights) {
        for (const sx of [-0.62, 0.62]) {
          const sl = new T.SpotLight(0xf2f5ff, G.todOf(S).stars ? 480 : 220, 140, 0.42, 0.7, 1.6);
          sl.position.set(sx, 0.55, -2.2);
          const tg = new T.Object3D(); tg.position.set(sx * 2.5, -1.5, -30);
          sl.target = tg; this.headlights.push(sl); this.headTargets.push(tg);
        }
        this.jetLight = new T.PointLight(0x7fd0ff, 0, 18, 1.6);
        this.jetLight.position.set(0, -0.3, 0);
      }
      // live reflections on the player's paint and glass (high/ultra): a low-res cube camera riding with the car
      if (Q.level >= 4) {
        this.reflRT = new T.WebGLCubeRenderTarget(Q.level >= 5 ? 256 : 128, { type: T.HalfFloatType });
        this.reflCam = new T.CubeCamera(0.5, 450, this.reflRT);
        this.scene.add(this.reflCam);
        this.reflN = 0;
      }
      this.setPlayerCar(S.car, S.paint);
      this.player = new G.Player(this, this.playerModel);
      this.fx = new FX(this);
      this.buildPickups();

      // post
      this.setupPost();

      this.hud = new G.HUD(this);
      this.checkUnlocks(1500); // goals met before the unlock rules existed count too
      this.input = new G.Input();
      this.input.autoAccel = S.autoAccel; this.input.sens = S.sens; this.input.thrInvert = S.thrInvert;
      // settings from before the layouts existed kept their custom keys in S.keys: those were made on layout 2
      if (S.keys) { S.keysBy = Object.assign({}, S.keysBy, { 2: S.keys }); delete S.keys; G.store.set('settings', S); }
      // v2 keys: drift moved to Ctrl on the arrows layout. A layout saved with the old drift keys (X / R-Ctrl) gets the new
      // ones, unless left Ctrl was already given to something else
      if (S.keysV !== 2) {
        const b1 = (S.keysBy || {})[1];
        if (b1 && String(b1.hand) === 'KeyX,ControlRight' && !Object.values(b1).some((c) => (c || []).includes('ControlLeft'))) b1.hand = ['ControlLeft', 'ControlRight'];
        S.keysV = 2; G.store.set('settings', S);
      }
      this.input.setBinds(Object.assign(G.defaultKeys(S.keyPreset), (S.keysBy || {})[S.keyPreset]));
      if (S.tilt && G.isTouch) this.input.enableTilt(true);
      const useTouch = S.touchUI === 'on' || (S.touchUI === 'auto' && G.isTouch);
      if (useTouch) { document.body.classList.add('touch'); this.input.buildTouch($('touch')); }
      $('fps').classList.toggle('hidden', !S.showFps);

      this.wireUI();
      this.editor = new G.Editor(this);
      window.addEventListener('resize', () => this.resize());
      document.addEventListener('visibilitychange', () => { if (document.hidden && (this.state === 'race' || this.state === 'countdown')) this.pause(true); });

      // park on the grid for the menu
      this.player.place(L - 18, 5.4, 0);
      this.traffic = new G.Traffic(this, S.traffic);
      this.rivals = null;
      this.perf.apply(); this.perf.wire();
      if (G.surfaces(G.TRACK.theme, Q)) { $('load-text').textContent = { canyon: 'Laying down the desert…', atitlan: 'Filling the lake…', alps: 'Waiting for the snow…', fjord: 'Letting the rain fall…', city: 'Switching on the city lights…', isle: 'Waking the volcano…', highway: 'Opening all eight lanes…', skyway: 'Tightening the cables…' }[G.TRACK.theme] || 'Painting the scenery…'; await G.warmSurfaces(this); }
      this.toMenu();
      let auto = null;
      try { auto = sessionStorage.getItem('rt-autostart'); sessionStorage.removeItem('rt-autostart'); } catch (e) { /* ignore */ }
      if (auto === 'race' || auto === 'free' || auto === 'course') this.startRace(auto);
      else if (auto === 'tour' && G.isFull()) this.tourGo();
      if (G.sandbox) G.sandbox.start(this); // index.html?sandbox: the physics sandbox (js/sandbox.js)
      // a course opened on the other circuit reloads the page and lands here (editor.js)
      let cAuto = null;
      try { cAuto = JSON.parse(sessionStorage.getItem('rt-course') || 'null'); sessionStorage.removeItem('rt-course'); } catch (e) { /* ignore */ }
      if (cAuto && G.isFull()) this.editor.resume(cAuto);
      this.syncOfficial();
      let mpAuto = null;
      try { mpAuto = JSON.parse(sessionStorage.getItem('rt-mp') || 'null'); sessionStorage.removeItem('rt-mp'); } catch (e) { /* ignore */ }
      if (mpAuto) { this.showPanel('mp'); if (mpAuto.act === 'host') this.mpHost(); else this.mpJoin(mpAuto.code, true); }
      $('loading').classList.add('hidden');
      this.last = performance.now();
      renderer.setAnimationLoop((t) => this.frame(t));
    }

    setupPost() {
      const Q = this.Q, r = this.renderer;
      this.composer = null;
      if (!Q.bloom) return;
      const c = (this.composer = new EffectComposer(r));
      c.setPixelRatio(r.getPixelRatio());
      c.setSize(window.innerWidth, window.innerHeight);
      c.addPass(new RenderPass(this.scene, this.camera));
      const air = G.airFor(G.TRACK.theme, Q); // contact shadows and haze (js/air.js)
      if (air) { this.airPass = new G.AirPass(this, air); c.addPass(this.airPass); }
      // glow only from things that emit light (lamps, neon, headlights, jets): the threshold sits above anything a
      // lit surface or a wet-road reflection reaches, and the halo is kept small and soft
      this.bloom = new UnrealBloomPass(new T.Vector2(window.innerWidth, window.innerHeight), 0.22, 0.18, 1.35);
      c.addPass(this.bloom);
      if (Q.blur) { this.radial = new ShaderPass(RadialShader); c.addPass(this.radial); }
      c.addPass(new OutputPass());
    }

    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      if (w === this._w && h === this._h) return;
      this._w = w; this._h = h;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      if (this.composer) this.composer.setSize(w, h);
    }

    buildPickups() {
      const tr = this.track;
      const geo = new T.CylinderGeometry(0.42, 0.42, 1.3, 16);
      const mat = new T.MeshStandardMaterial({ color: 0x9fdcff, emissive: 0x2a9cff, emissiveIntensity: 2.2, metalness: 0.6, roughness: 0.25 });
      const ringMat = new T.MeshBasicMaterial({ color: new T.Color(0.5, 2.5, 5), toneMapped: false });
      const ringGeo = new T.TorusGeometry(0.9, 0.06, 8, 32);
      const spots = [];
      for (let s = 200; s < tr.length - 100; s += 280) if (!tr.gapAt(s)) spots.push({ s, lat: G.pick(G.LANES_FWD), y: 1.3 });
      for (const r of tr.ramps) if (!r.full) spots.push({ s: r.s + 30, lat: r.lat, y: 7 }); // reward the air
      // over a gap: a refill on the line that makes it, so the fliers can keep the thrusters lit
      for (const g of tr.gaps || []) for (const [u, lat] of [[0.45, -3.6], [0.55, 3.6]]) {
        const s = g.s0 + g.len * u;
        spots.push({ s, lat, abs: tr.gapLift(s) + (g.kick ? 1.4 : 2.2) });
      }
      for (const sp of spots) {
        const g = new T.Group();
        const can = new T.Mesh(geo, mat); g.add(can);
        const cap = new T.Mesh(new T.CylinderGeometry(0.2, 0.42, 0.25, 16), mat); cap.position.y = 0.77; g.add(cap);
        const ring = new T.Mesh(ringGeo, ringMat); ring.rotation.x = Math.PI / 2; g.add(ring);
        const p = tr.pointAt(sp.s, sp.lat, {});
        const y = sp.abs != null ? sp.abs : sp.y + tr.heightAt(sp.s);
        g.position.set(p.x, y, p.z);
        this.scene.add(g);
        this.pickups.push({ g, ring, x: p.x, y, z: p.z, active: true, t: 0 });
      }
    }

    // ---------------- UI ----------------
    // main screen: hold a mouse button (or a finger on empty space) and drag to orbit the car, the wheel zooms, like the showroom
    wireMenuDrag() {
      this.menuA = 0; this.menuLift = 0; this.menuZoom = 1; this.menuHold = 0;
      const free = (e) => this.state === 'menu' && (e.target === $('c') || e.target === $('menu') || !!e.target.closest('.logo'));
      let drag = null;
      window.addEventListener('pointerdown', (e) => {
        if (!free(e) || (e.pointerType === 'mouse' && e.button > 2)) return;
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.menuHold = 1e9;
      });
      window.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
        this.menuA -= dx * 0.008;
        this.menuLift = G.clamp(this.menuLift + dy * 0.012, -1.5, 4.5);
      });
      const up = (e) => { if (drag && e.pointerId === drag.id) { drag = null; this.menuHold = 4; } }; // the slow spin picks up again after 4 s
      window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      window.addEventListener('wheel', (e) => {
        if (!free(e)) return;
        this.menuZoom = G.clamp(this.menuZoom * Math.exp(e.deltaY * 0.001), 0.55, 1.8);
      }, { passive: true });
      $('menu').addEventListener('contextmenu', (e) => { if (e.target === $('menu')) e.preventDefault(); });
    }

    wireUI() {
      const S = this.settings;
      this.wireMenuDrag();
      const click = (id, fn) => $(id).addEventListener('click', (e) => { G.audio.init(); G.audio.tone(700, 0.05, 0.08, 'triangle'); fn(e); });
      click('btn-play', () => this.showPanel('play'));
      click('btn-chal', () => { this.buildChalPanel(); this.showPanel('chal'); });
      click('btn-tour', () => { if (this.needFull('WORLD TOUR')) return; this.buildTourPanel(); this.showPanel('tour'); });
      click('btn-tgo', () => { if (!this.needFull('WORLD TOUR')) this.tourGo(); });
      click('btn-tquit', () => { if (!window.confirm('Abandon this World Tour? Its points are lost.')) return; G.tourEnd(); this.buildTourPanel(); });
            click('btn-race', () => this.showPanel('setup', 'race'));
      click('btn-free', () => this.showPanel('setup', 'free'));
      click('btn-course', () => this.showPanel('setup', 'course'));
      click('btn-settings', () => this.showPanel('settings'));
      click('btn-controls', () => this.showPanel('controls'));
      click('btn-garage', () => { this.buildGarage(); this.showPanel('garage'); });
      document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => this.backPanel()));
      click('btn-go', () => {
        if (!G.trackOpen(S.track)) { this.needFull((G.TRACKS[S.track] || {}).name || 'This track'); return; }
        // another circuit means rebuilding the world: reload straight into the race
        if (S.track !== G.TRACK_ID) { try { sessionStorage.setItem('rt-autostart', this.pendingMode); } catch (e) { /* ignore */ } location.reload(); return; }
        this.startRace(this.pendingMode);
      });
      click('btn-pause', () => this.pause(true));
      click('btn-resume', () => this.pause(false));
      click('btn-restart', () => { this.pause(false, true); this.startRace(this.mode, this.mode === 'challenge' ? this.chalOpt : { tour: !!this.tour }); });
      click('btn-quit', () => { this.pause(false, true); if (this.mpGrid) this.mpLeave(); else this.toMenu(); });
      click('btn-psettings', () => this.showPanel('settings'));
      click('btn-pcontrols', () => this.showPanel('controls'));
      click('btn-again', () => (this.net ? this.mpEnter() : this.mpGrid ? this.mpLeave() : this.tourAgain ? this.tourGo() : this.startRace(this.mode, this.mode === 'challenge' ? this.chalOpt : {})));
      click('btn-rmenu', () => (this.mpGrid ? this.mpLeave() : this.toMenu()));
      click('btn-pedit', () => { this.pause(false, true); this.editor.back(); });
      click('btn-redit', () => this.editor.back());
      click('btn-editor', () => { if (!this.needFull('The COURSE EDITOR')) this.editor.home(); });
      click('btn-cam', () => this.cycleCam());
      click('btn-full', () => this.fullscreen());
      click('rot-ok', () => $('rotate').classList.add('dismissed'));
      click('kh-go', () => this.closeKeyHelp());
      // tester shortcut: Ctrl+Shift+U unlocks every Garage car (press again to lock them back).
      // On a phone: tap the GARAGE heading 7 times within 3 seconds.
      window.addEventListener('keydown', (e) => {
        if (!(e.ctrlKey && e.shiftKey && e.code === 'KeyU')) return;
        e.preventDefault();
        toggleUnlockAll();
      });
      let taps = [];
      document.querySelector('#garage h2').addEventListener('pointerdown', () => {
        const now = performance.now();
        taps = taps.filter((t) => now - t < 3000); taps.push(now);
        if (taps.length >= 7) { taps = []; toggleUnlockAll(); }
      });
      const toggleUnlockAll = () => {
        if (!G.isFull()) { this.toast('UNLOCK-ALL NEEDS THE FULL GAME OR TESTER MODE'); return; }
        const on = !G.store.get('unlockAll', false);
        G.store.set('unlockAll', on);
        if (on && this.previewId) { S.car = this.previewId; G.store.set('settings', S); this.previewId = null; const id = S.car; G.loadCar(id).then(() => { if (S.car === id) this.setPlayerCar(id, S.paint); }); }
        this.endPreview();
        if (!on && !G.carUnlocked(S.car)) {
          S.car = 'thruster'; G.store.set('settings', S);
          G.loadCar('thruster').then(() => { if (S.car === 'thruster') this.setPlayerCar('thruster', S.paint); });
        }
        if (this.garageRefresh) this.garageRefresh();
        this.toast(on ? 'ALL CARS UNLOCKED' : 'CARS LOCKED AGAIN');
      };
      window.addEventListener('keydown', (e) => { if (this.introHold && (e.code === 'Enter' || e.code === 'NumpadEnter') && this.state === 'countdown') { e.preventDefault(); this.closeKeyHelp(); } });

      // track pickers: built from G.TRACKS, so a new circuit shows up everywhere on its own (a grid that wraps)
      const trackCards = Object.entries(G.TRACKS).map(([id, t]) => `<button data-v="${id}"><b>${t.name}</b>${t.tag ? `<small>${t.tag}</small>` : ''}</button>`).join('');
      for (const id of ['s-track', 'b-track', 's-mptrack']) { const el = $(id); if (el) { el.innerHTML = trackCards; el.classList.add('tracks'); } }

      // the free web demo: other circuits show locked, and picking one opens the FULL GAME panel instead
      for (const id of ['s-track', 's-mptrack']) {
        const el = $(id);
        if (el) el.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (!b || G.trackOpen(b.dataset.v)) return;
          e.stopImmediatePropagation(); e.preventDefault();
          this.needFull(G.TRACKS[b.dataset.v].name);
        }, true);
      }

      // segmented controls
      const seg = (id, key, conv = (v) => v) => {
        const el = $(id);
        if (!el) return; // an older cached index.html may not have this control yet
        const set = (v) => el.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === String(v)));
        set(S[key]);
        const sets = (segSets[key] = segSets[key] || []);
        sets.push(set);
        el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { S[key] = conv(b.dataset.v); sets.forEach((f) => f(S[key])); this.saveSettings(key); this.updateOfficial(); }));
      };
      const segSets = {};
      seg('s-traffic', 'traffic'); seg('s-laps', 'laps', Number); seg('s-claps', 'courseLaps', Number); seg('s-rivals', 'rivals', Number); seg('s-diff', 'difficulty'); seg('s-tod', 'tod'); seg('s-track', 'track');
      seg('s-quality', 'quality'); seg('s-camera', 'camera', Number); seg('s-touch', 'touchUI');
      seg('s-mptrack', 'track'); seg('t-diff', 'difficulty'); seg('t-traffic', 'traffic'); seg('t-tod', 'tod');
      // the wild circuits say what's waiting on them
      const desc = () => { const el = $('s-trackdesc'), d = (G.TRACKS[S.track] || {}).desc; if (el) { el.textContent = d || ''; el.classList.toggle('hidden', !d); } };
      if ($('s-track')) $('s-track').addEventListener('click', desc);
      desc(); seg('s-mplaps', 'laps', Number); seg('s-ghosts', 'ghosts');
      // each circuit has its own time of day (AUTO); picking another one overrides it on every track
      const TODN = { dawn: 'DAWN', day: 'DAY', overcast: 'CLOUDY', sunset: 'SUNSET', dusk: 'DUSK', night: 'NIGHT' };
      const todHint = () => {
        const def = TODN[G.todName('auto', S.track)], auto = !G.TOD[S.tod];
        if ($('s-todhint')) $('s-todhint').textContent = auto ? `AUTO: ${def}, this track's own time of day.` : `This track's own time of day is ${def}. AUTO goes back to it.`;
        if ($('t-todhint')) $('t-todhint').textContent = auto ? 'AUTO: every track of the tour brings its own time of day.' : `${TODN[S.tod]} on every track of the tour.`;
      };
      for (const id of ['s-track', 's-tod', 't-tod']) if ($(id)) $(id).addEventListener('click', todHint);
      todHint();
      if (!S.mpTraffic) S.mpTraffic = 'medium';
      if (S.mpAI === undefined) S.mpAI = 0;
      seg('s-mptraffic', 'mpTraffic'); seg('s-mpai', 'mpAI', Number);
      if (!S.mpMode) S.mpMode = 'race';
      seg('s-mpmode', 'mpMode'); seg('s-mpclaps', 'courseLaps', Number);
      if ($('s-mpmode')) $('s-mpmode').addEventListener('click', () => this.mpGameUI());
      const tog = (id, key, after) => {
        const el = $(id); el.checked = !!S[key];
        el.addEventListener('change', () => { S[key] = el.checked; this.saveSettings(key); if (after) after(el.checked, el); });
      };
      tog('s-auto', 'autoAccel', (v) => (this.input.autoAccel = v));
      seg('s-thr', 'thrInvert', (v) => v === 'true');
      tog('s-fps', 'showFps', (v) => $('fps').classList.toggle('hidden', !v));
      tog('s-shake', 'shake');
      const rng = (id, key, after) => { const el = $(id); el.value = S[key]; el.addEventListener('input', () => { S[key] = Number(el.value); this.saveSettings(key); after && after(S[key]); }); };
      rng('s-vol', 'vol', (v) => G.audio.setVolume(v));
      rng('s-sens', 'sens', (v) => (this.input.sens = v));
      G.audio.setVolume(S.vol);
      this.wireFull();
      this.wireControls();
      this.wireMP(click);
      this.wireBoard(click);
      this.updateBestUI();
    }

    // CONTROLS panel: thruster direction, touch steering (stick / tilt), rebindable keyboard
    wireControls() {
      const S = this.settings, inp = this.input;
      $('ctl-touch').classList.toggle('hidden', !G.isTouch);
      $('ctl-keys').classList.toggle('hidden', G.isMobile);
      const thrHint = () => {
        const k = (a) => (G.isMobile ? '' : G.keyName((inp.binds[a] || [])[0]) + ' / ') + (a === 'thrL' ? 'L' : 'R');
        $('thr-hint').textContent = S.thrInvert
          ? `${k('thrL')} fires the LEFT thruster and pushes you right · ${k('thrR')} fires the right one and pushes you left.`
          : `${k('thrL')} slides you left · ${k('thrR')} slides you right.`;
      };
      thrHint();
      $('s-thr').addEventListener('click', () => { inp.thrInvert = S.thrInvert; thrHint(); });

      // steering: thumb stick or tilt (the tilt permission prompt on iOS needs this click)
      const steerEl = $('s-steer');
      const showSteer = () => {
        steerEl.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === (S.tilt ? 'tilt' : 'stick')));
        $('calib-row').classList.toggle('hidden', !S.tilt);
        if ($('auto-row')) $('auto-row').classList.toggle('hidden', S.tilt); // tilt always drives on the GAS button
        $('steer-hint').textContent = S.tilt
          ? 'Turn the phone like a steering wheel. Hold GAS to accelerate; the buttons move around for two-thumb play.'
          : 'Drag anywhere on the left half of the screen to steer.';
      };
      steerEl.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        const want = b.dataset.v === 'tilt';
        S.tilt = want; this.saveSettings('tilt'); showSteer();
        inp.enableTilt(want).then((ok) => {
          if (ok) { if (want) setTimeout(() => inp.calibrateTilt(), 300); return; }
          S.tilt = false; this.saveSettings('tilt'); showSteer();
          $('steer-hint').textContent = 'Tilt steering needs motion-sensor access, which was blocked on this device.';
        });
      }));
      $('btn-calib').addEventListener('click', () => { inp.calibrateTilt(); G.audio.tone(900, 0.05, 0.08, 'triangle'); });
      showSteer();

      // keyboard rebinding: two slots per action; a key belongs to one action at a time
      const box = $('keybinds');
      let pending = null;
      const save = () => { S.keysBy = Object.assign({}, S.keysBy, { [S.keyPreset]: inp.binds }); G.store.set('settings', S); thrHint(); };
      // layout picker: each layout remembers its own rebinds
      const presetEl = $('s-keyset');
      presetEl.innerHTML = Object.entries(G.KEY_PRESETS).map(([n, p]) => `<button data-v="${n}">${n} · ${p.name}</button>`).join('');
      const showPreset = () => presetEl.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', +b.dataset.v === S.keyPreset));
      presetEl.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-v]');
        if (!b) return;
        S.keyPreset = +b.dataset.v;
        inp.setBinds(Object.assign(G.defaultKeys(S.keyPreset), (S.keysBy || {})[S.keyPreset]));
        G.store.set('settings', S); stop(); showPreset(); thrHint();
      });
      showPreset();
      // Ctrl held with W / T / N is a browser shortcut no page can block (close tab, new tab, new window)
      const ctrlWarn = () => {
        const all = Object.values(inp.binds).flat();
        const bad = all.some((c) => c === 'ControlLeft' || c === 'ControlRight') && ['KeyW', 'KeyT', 'KeyN'].filter((c) => all.includes(c));
        const el = $('keys-warn');
        if (el) { el.classList.toggle('hidden', !(bad && bad.length)); if (bad && bad.length) el.textContent = `Careful: Ctrl is bound and so is ${bad.map(G.keyName).join(' / ')}. Ctrl+${G.keyName(bad[0])} is a browser shortcut (${bad[0] === 'KeyW' ? 'it closes the tab' : bad[0] === 'KeyT' ? 'new tab' : 'new window'}) that the game can't block. Move drift off Ctrl or that key elsewhere.`; }
      };
      const render = () => {
        ctrlWarn();
        box.innerHTML = G.KEY_ACTIONS.map(([id, label]) => `<div class="bind"><span>${label}</span>` +
          [0, 1].map((slot) => `<button data-a="${id}" data-s="${slot}" class="${pending && pending.id === id && pending.slot === slot ? 'wait' : ''}">` +
            (pending && pending.id === id && pending.slot === slot ? 'PRESS A KEY' : G.keyName((inp.binds[id] || [])[slot])) + '</button>').join('') + '</div>').join('');
      };
      const stop = () => { pending = null; inp.capture = null; render(); };
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-a]');
        if (!b) return;
        pending = { id: b.dataset.a, slot: +b.dataset.s };
        render();
        inp.capture = (code) => {
          const binds = inp.binds, { id, slot } = pending;
          if (code === 'Escape') return stop();
          const list = (binds[id] || []).slice();
          if (code === 'Backspace' || code === 'Delete') list[slot] = null;
          else {
            for (const [a, codes] of Object.entries(binds)) binds[a] = (codes || []).map((c) => (c === code ? null : c)); // steal it from wherever it was
            list[slot] = code;
          }
          binds[id] = list;
          inp.setBinds(binds); save(); stop();
        };
      });
      $('btn-keys-reset').addEventListener('click', () => { inp.setBinds(G.defaultKeys(S.keyPreset)); S.keysBy = Object.assign({}, S.keysBy, { [S.keyPreset]: null }); G.store.set('settings', S); stop(); thrHint(); });
      // leaving the panel mid-rebind cancels it
      document.querySelectorAll('#controls [data-back]').forEach((b) => b.addEventListener('click', () => { if (pending) stop(); }));
      render();
    }

    saveSettings(key) {
      G.store.set('settings', this.settings);
      if (key === 'quality') this.perf.reset();
      if (key === 'quality' || key === 'touchUI') { this.reloadFor = true; $('reload-note').classList.remove('hidden'); }
      if (key === 'tod') this.applyTod();
      if (key === 'camera') this.camMode = this.settings.camera;
    }

    // time of day applies live: sky, lights, fog, windows, exposure, headlights, steam tint
    applyTod() {
      const name = G.todName(this.settings.tod), tod = G.TOD[name];
      this.city.setTod(name);
      if (this.chalRun) return; // the challenge level has its own sky; the city picks it up on the way out
      this.renderer.toneMappingExposure = tod.exposure;
      for (const sl of this.headlights) sl.intensity = tod.stars ? 480 : 220;
      this.fx.steam.mat.uniforms.uColor.value.setRGB(0.86, 0.9, 0.98).multiplyScalar(tod.steam);
      this.fx.smoke.mat.uniforms.uColor.value.setRGB(0.32, 0.32, 0.34).multiplyScalar(tod.steam);
    }

    // ---------------- full game ----------------
    // true (and the FULL GAME panel opens) when `what` needs the full game and this player doesn't have it
    needFull(what) {
      if (G.isFull()) return false;
      this.toast(`${what} IS IN THE FULL GAME`.toUpperCase(), 2200);
      G.drawAcct();
      if (!$('acct').classList.contains('open')) this.showPanel('acct');
      return true;
    }
    wireFull() {
      const S = this.settings;
      const draw = () => {
        const full = G.isFull();
        for (const id of ['s-track', 's-mptrack']) { const el = $(id); if (el) el.querySelectorAll('button').forEach((b) => b.classList.toggle('full-lock', !G.trackOpen(b.dataset.v))); }
        for (const id of ['btn-tour', 'btn-editor']) { const el = $(id); if (el) el.classList.toggle('full-lock', !full); }
        if (this.garageRefresh) this.garageRefresh();
        if ($('chal').classList.contains('open')) this.buildChalPanel();
      };
      G.onAcct((full) => {
        draw();
        if (full) return;
        // signed out (or the license was taken back): off any locked car or circuit
        if (!G.carUnlocked(S.car)) { S.car = 'thruster'; G.store.set('settings', S); G.loadCar('thruster').then(() => { if (S.car === 'thruster') this.setPlayerCar('thruster', S.paint); }); }
        if (this.net || this.mpGuest) return; // in a room: the circuit is the host's
        if (!G.trackOpen(S.track)) { S.track = 'city'; this.saveSettings('track'); }
        if (!G.trackOpen(G.TRACK_ID) && !document.body.classList.contains('playing')) location.reload();
      });
      G.wireAcct(this);
      draw();
    }

    showPanel(name, mode) {
      if (mode) { this.pendingMode = mode; $('setup-title').textContent = mode === 'race' ? 'STREET RACE' : mode === 'course' ? G.COURSES.street.name : 'FREE RIDE'; $('setup').classList.toggle('free', mode === 'free'); $('setup').classList.toggle('course', mode === 'course'); this.updateOfficial(); }
      // the obstacle course has no layout on circuits like the Skyway: switch to Downtown
      if (mode === 'course' && G.TRACKS[this.settings.track].noCourse) {
        this.settings.track = 'city'; this.saveSettings('track');
        $('s-track').querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === 'city'));
      }
      this.panelStack = this.panelStack || [];
      const cur = document.querySelector('.panel.open');
      if (cur) { this.panelStack.push(cur.id); cur.classList.remove('open'); }
      $(name).classList.add('open');
    }
    // a short message at the top of the screen
    toast(text, ms = 1800) {
      let el = $('toast');
      if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
      el.textContent = text; el.style.opacity = 1;
      clearTimeout(this.toastT); this.toastT = setTimeout(() => { el.style.opacity = 0; }, ms);
    }

    // ---------------- garage ----------------
    buildGarage() {
      const S = this.settings;
      const hex = (h) => '#' + h.toString(16).padStart(6, '0');
      const cars = $('g-cars'), paints = $('g-paints');
      const refresh = () => {
        const shown = this.previewId || S.car, car = G.carInfo(shown);
        cars.querySelectorAll('button').forEach((b) => {
          b.classList.toggle('sel', b.dataset.id === shown);
          b.classList.toggle('locked', !G.carUnlocked(b.dataset.id));
        });
        $('g-desc').innerHTML = this.previewId ? `<b class="g-lock">LOCKED · ${G.unlockHint(shown)}</b>${car.desc}` : car.desc;
        const p = G.PAINTS.find((x) => x.hex === S.paint);
        $('g-pname').textContent = p ? p.name : 'Custom ' + hex(S.paint);
        paints.querySelectorAll('[data-hex]').forEach((b) => b.classList.toggle('sel', +b.dataset.hex === S.paint));
        $('g-custom').value = hex(S.paint);
      };
      this.garageRefresh = refresh;
      if (!paints.childElementCount) {
        for (const c of G.GARAGE_CARS.map(G.carInfo)) {
          const b = document.createElement('button'); b.dataset.id = c.id; b.textContent = c.name;
          b.addEventListener('click', async () => {
            const locked = !G.carUnlocked(c.id);
            G.audio.tone(locked ? 260 : 700, 0.05, 0.08, locked ? 'sawtooth' : 'triangle');
            // a locked car is only shown, as a hologram: S.car stays on the last car you can drive
            if (locked) this.previewId = c.id;
            else { this.previewId = null; S.car = c.id; G.store.set('settings', S); }
            refresh();
            b.classList.add('busy');
            await G.loadCar(c.id);
            b.classList.remove('busy');
            if ((this.previewId || S.car) !== c.id) return;
            this.setPlayerCar(c.id, S.paint);
            if (locked) G.hologram(this.playerModel);
          });
          cars.appendChild(b);
        }
        const setPaint = (h) => { S.paint = h; G.store.set('settings', S); G.setPaint(this.playerModel, h); refresh(); };
        for (const p of G.PAINTS) {
          const b = document.createElement('button'); b.dataset.hex = p.hex; b.title = p.name; b.style.background = hex(p.hex);
          b.addEventListener('click', () => setPaint(p.hex));
          paints.appendChild(b);
        }
        const inp = document.createElement('input'); inp.type = 'color'; inp.id = 'g-custom'; inp.title = 'Custom colour';
        inp.addEventListener('input', () => setPaint(parseInt(inp.value.slice(1), 16)));
        paints.appendChild(inp);
      }
      refresh();
    }

    // build (or swap) the player's car body; lights ride along, the physics keeps running on the same wheels
    setPlayerCar(id, paint) {
      const old = this.playerModel;
      const m = G.buildCar(id, paint, { shadows: this.Q.shadows });
      if (old) {
        this.scene.remove(old.group);
        m.group.position.copy(old.group.position); m.group.quaternion.copy(old.group.quaternion);
        for (let i = 0; i < 4; i++) m.wheels[i].pivot.position.y = old.wheels[i].pivot.position.y;
      }
      for (const o of [...(this.headlights || []), ...(this.headTargets || [])]) m.group.add(o);
      if (this.jetLight) m.group.add(this.jetLight);
      if (this.reflRT) this.carReflections(m);
      this.scene.add(m.group);
      this.playerModel = m;
      if (this.player) this.player.model = m;
    }

    // the live reflections, or (when optimizing) the scene's fixed ones
    carReflections(m) {
      const live = !this.perf.opt.noRefl, map = live ? this.reflRT.texture : null;
      if (m.paint.envMap === map) return;
      m.paint.envMap = m.glass.envMap = map; m.paint.envMapIntensity = live ? 1.4 : 1;
      m.paint.needsUpdate = m.glass.needsUpdate = true; this.reflN = 0;
    }

    // leave a locked-car preview: back to the car you can drive
    endPreview() {
      if (!this.previewId) return;
      this.previewId = null;
      const id = this.settings.car;
      G.loadCar(id).then(() => { if (!this.previewId && this.settings.car === id) this.setPlayerCar(id, this.settings.paint); });
      if (this.garageRefresh) this.garageRefresh();
    }
    // goals met since the last check: unlock those cars and say so
    checkUnlocks(delay = 2800) {
      const fresh = G.checkUnlocks();
      fresh.forEach((id, i) => setTimeout(() => { this.toast('NEW CAR UNLOCKED: ' + G.carInfo(id).name, 3500); G.audio.tone(880, 0.12, 0.1, 'triangle'); }, delay + i * 3800));
      if (fresh.length && this.garageRefresh) this.garageRefresh();
    }

    backPanel() {
      const cur = document.querySelector('.panel.open');
      if (cur) cur.classList.remove('open');
      if (cur && cur.id === 'garage') this.endPreview();
      if (cur && cur.id === 'settings' && !$('reload-note').classList.contains('hidden')) { location.reload(); return; }
      const prev = (this.panelStack || []).pop();
      if (prev) $(prev).classList.add('open');
    }
    closePanels() { this.endPreview(); document.querySelectorAll('.panel.open').forEach((p) => p.classList.remove('open')); this.panelStack = []; }

    updateBestUI() { $('menu-best').textContent = this.bestLap < 1e8 ? 'Best lap  ' + G.fmtTime(this.bestLap) : ''; }

    fullscreen() {
      const d = document.documentElement;
      if (!document.fullscreenElement && d.requestFullscreen) {
        d.requestFullscreen({ navigationUI: 'hide' }).then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); }).catch(() => {});
      } else if (document.exitFullscreen && document.fullscreenElement) document.exitFullscreen();
    }

    cycleCam() { this.camMode = (this.camMode + 1) % 3; this.settings.camera = this.camMode; G.store.set('settings', this.settings); }

    // ---------------- leaderboard ----------------
    wireBoard(click) {
      this.board = { track: G.TRACK_ID, mode: 'race', req: 0 };
      click('btn-board', () => { this.board.track = G.TRACK_ID; this.showPanel('board'); this.loadBoard(); });
      // from the results: the board for the circuit and mode just driven (BACK returns to the results)
      click('btn-rboard', () => {
        this.board.track = G.TRACK_ID; this.board.mode = this.tourAgain ? 'tour' : this.mode === 'challenge' ? 'chal' : this.mode === 'course' ? 'course' : 'race';
        this.showPanel('board'); this.loadBoard();
      });
      for (const [id, key] of [['b-track', 'track'], ['b-mode', 'mode']]) {
        $(id).addEventListener('click', (e) => {
          const b = e.target.closest('button[data-v]');
          if (b) { this.board[key] = b.dataset.v; this.loadBoard(); }
          if (b && key === 'track' && (this.board.mode === 'chal' || this.board.mode === 'tour')) { this.board.mode = 'race'; this.loadBoard(); }
        });
      }
    }
    async loadBoard() {
      const B = this.board, req = ++B.req, rowsEl = $('b-rows'), mineEl = $('b-mine');
      const chal = B.mode === 'chal', tour = B.mode === 'tour';
      if (chal) B.track = G.CHAL_RUN.courses[0].track; else if (tour) B.track = 'world'; else if (/^stunt|^world$/.test(B.track)) B.track = G.TRACK_ID;
      $('b-track').classList.toggle('hidden', chal || tour);
      for (const [id, key] of [['b-track', 'track'], ['b-mode', 'mode']]) $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === B[key]));
      rowsEl.innerHTML = '<div class="empty">Loading…</div>'; mineEl.textContent = '';
      if (this.submitP) await this.submitP; // a run still being sent: show the board with it on
      if (req !== B.req) return;
      let res;
      try { res = await G.api.top(B.track, B.mode); } catch (e) { if (req === B.req) rowsEl.innerHTML = '<div class="empty">Leaderboard is offline right now.</div>'; return; }
      if (req !== B.req) return;
      const race = B.mode === 'race', esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
      rowsEl.innerHTML = res.rows.length
        ? res.rows.map((r, i) => `<div class="row ${r.me ? 'me' : ''}"><span class="p">${i + 1}</span><span class="n">${esc(r.name)}</span>` +
            (race ? `<span class="t">${G.fmtTime(r.time_ms / 1000)}</span>` : `<span class="when">${G.fmtTime(r.time_ms / 1000)}</span><span class="t">${r.score.toLocaleString()}${tour ? ' PTS' : ''}</span>`) + '</div>').join('')
        : `<div class="empty">${chal ? 'No Stunt Challenge runs yet. Be the first!' : tour ? 'No ranked World Tours yet (heavy traffic, pro rivals). Be the first!' : `No official ${race ? '2-lap races' : 'course runs'} on this track yet. Be the first!`}</div>`;
      const m = res.mine;
      mineEl.textContent = m ? `Your best: #${m.rank} of ${res.total} · ${race ? G.fmtTime(m.time_ms / 1000) : m.score.toLocaleString() + ' pts' + (tour ? ' in ' + G.fmtTime(m.time_ms / 1000) : '')}` : `${res.total} driver${res.total === 1 ? '' : 's'} ranked`;
    }
    // setup panel: say whether this setup will be ranked
    updateOfficial() {
      const te = $('t-official'), tm = G.unofficial('tour', 0, this.settings), tt = G.tourState();
      if (te) {
        te.classList.toggle('ok', !tm.length && !(tt && tt.ranked === false));
        te.textContent = tm.length ? `Practice tour. Ranked tours need ${tm.join(' and ')} in every race.`
          : tt && tt.ranked === false ? 'This tour had a practice race in it: it stays off the leaderboard.' : '★ Official setup: this tour goes on the WORLD TOUR leaderboard.';
      }
      const el = $('s-official'), mode = this.pendingMode;
      if (!el || (mode !== 'race' && mode !== 'course')) return;
      const miss = G.unofficial(mode, mode === 'race' ? this.settings.laps : this.settings.courseLaps, this.settings);
      el.classList.toggle('ok', !miss.length);
      el.textContent = miss.length ? `Practice setup. Ranked runs need ${miss.join(', ')}.` : '★ Official setup: this run goes on the leaderboard.';
    }
    // send an official run to the leaderboard (a course run brings its replay for the ghosts)
    submitRun(mode) {
      const el = $('res-board'), off = G.OFFICIAL_LAPS[mode];
      const miss = G.unofficial(mode, this.laps, this.settings);
      if (miss.length) { el.textContent = `Practice run: ranked runs need ${miss.join(', ')}.`; return; }
      el.textContent = 'Sending to the leaderboard…';
      const where = G.TRACK.name + (mode === 'race' ? ' street race' : ' obstacle course');
      this.submitP = G.api.submit({
        name: this.settings.mpName, track: G.TRACK_ID, mode, laps: this.laps,
        traffic: this.settings.traffic, rivals: this.settings.rivals, difficulty: this.settings.difficulty,
        time_ms: Math.round(this.raceTime * 1000), score: Math.round(this.score),
        ghost: mode === 'course' ? this.ghostRec.data : undefined,
      }).then((r) => {
        el.innerHTML = `${r.best ? 'NEW PERSONAL BEST · ' : ''}<b>#${r.rank}</b> of ${r.total} on the ${where} leaderboard`;
      }).catch((e) => { el.textContent = G.boardError(e); }).finally(() => { this.submitP = null; });
    }

    // the official course can be edited from race control: fetch this circuit's layout, keep a copy for offline
    syncOfficial() {
      if (!G.api.official) return;
      G.api.official(G.TRACK_ID).then((r) => {
        const items = Array.isArray(r.items) ? r.items : null, key = 'official_' + G.TRACK_ID;
        const had = G.store.get(key, null), was = had && Array.isArray(had.items) ? had.items : null;
        if (JSON.stringify(was) === JSON.stringify(items)) return;
        G.store.set(key, { items });
        this.officialDef = null;
      }).catch(() => { /* offline: keep the copy we have */ });
    }

    toMenu() {
      this.exitChallenge();
      this.tour = null; this.tourLabel(false);
      this.state = 'menu';
      this.introHold = false; $('keyhelp').classList.remove('open');
      this.customCourse = null;
      document.body.classList.remove('testing');
      this.closePanels();
      $('menu').classList.add('open');
      $('results').classList.remove('open');
      this.hud.show(false);
      document.body.classList.remove('playing');
      if (this.rivals) { this.rivals.dispose(); this.rivals = null; }
      if (this.remotes) { this.remotes.dispose(); this.remotes = null; }
      if (this.course) { this.course.dispose(); this.course = null; }
      if (this.ghosts) { this.ghosts.dispose(); this.ghosts = null; }
      this.mpGrid = null; this.mpWorld = null;
      this.player.place(this.track.length - 18, 5.4, 0);
      this.player.frozen = true;
      this.timeScale = 1;
      this.updateBestUI();
      this.perf.onMenu();
    }

    // opt.s0: start the run at this point of the lap (the editor's TEST HERE)
    startRace(mode, opt = {}) {
      if (mode === 'challenge') return this.startChallenge(opt);
      this.exitChallenge();
      this.player.infFuel = mode === 'free'; this.player.noRecharge = false; // free ride: unlimited N₂
      const S = this.settings, tr = this.track, L = tr.length;
      const custom = mode === 'course' && !this.net ? this.customCourse : null;
      document.body.classList.toggle('testing', !!(custom && custom.editing));
      this.mode = mode;
      this.tour = mode === 'race' && opt.tour && !this.net ? G.tourState() : null; // WORLD TOUR: 1 lap, 7 rivals, points carried over
      this.tourLabel(false);
      this.closePanels();
      $('results').classList.remove('open');
      G.audio.init();
      if (G.isMobile && !document.fullscreenElement) this.fullscreen();
      // rebuild traffic & rivals
      // multiplayer: every phone builds the same traffic from the host's seed; the AI rivals live on the host only
      const mp = this.net && mode !== 'free' ? this.mpGrid : null, mpo = mp ? this.mpOpts : null;
      if (this.traffic) this.traffic.dispose();
      this.traffic = mp ? (mpo.traffic === 'off' ? null : G.mpSeeded(mpo.seed, () => new G.Traffic(this, mpo.traffic)))
        : S.traffic === 'off' || mode === 'course' ? null : new G.Traffic(this, S.traffic);
      // obstacle course: the set pieces stay built between runs; smashed crates and used repair kits come back
      if (mode === 'course') {
        // multiplayer: the host's layout, and one random stream for anything it leaves open
        const def = mp && mpo.course ? mpo.course : custom || this.officialDef || (this.officialDef = G.officialCourse(tr));
        if (this.course && (mp || this.course.def !== def)) { this.course.dispose(); this.course = null; }
        if (!this.course) this.course = mp ? G.mpSeeded(mpo.seed, () => new G.Course(this, def)) : new G.Course(this, def);
        this.course.reset();
      }
      else if (this.course) { this.course.dispose(); this.course = null; }
      // ghosts: your best course run and the best by someone else, replayed alongside this one
      this.ghostRec = this.ghostRec || new G.GhostRecorder(); this.ghostRec.reset();
      if (mode === 'course' && !custom && !mp && S.ghosts !== 'off') { this.ghosts = this.ghosts || new G.Ghosts(this); this.ghosts.load(G.TRACK_ID); }
      else if (this.ghosts) { this.ghosts.dispose(); this.ghosts = null; }
      $('res-board').textContent = '';
      this.courseKey = custom ? 'courseBest_c_' + (custom.id || 'x') : 'courseBest_' + G.TRACK_ID; this.courseBest = G.store.get(this.courseKey, 0);
      this.player.health = 100; this.destroyed = false;
      if (this.rivals) { this.rivals.dispose(); this.rivals = null; }
      const nR = this.tour ? G.TOUR.rivals : mode === 'race' && !mp ? S.rivals : mp && this.net.isHost ? mpo.ai.length : 0;
      this.racers = mp ? mp.length + mpo.ai.length : nR + 1;
      this.laps = mp ? this.mpLaps : this.tour ? G.TOUR.laps : mode === 'race' ? S.laps : mode === 'course' ? S.courseLaps : 0;
      const slots = [];
      for (let k = 0; k < this.racers; k++) slots.push({ ds: -12 - Math.floor(k / 2) * 10 - (k % 2) * 4, lat: G.TRACK.grid[k % 2] });
      const pSlot = mp ? Math.max(0, mp.findIndex((q) => q.id === this.net.myId)) : mode === 'race' ? Math.min(this.racers - 1, Math.floor(this.racers / 2)) : 0;
      const ps = slots.splice(pSlot, 1)[0];
      if (opt.s0 != null && this.course) { ps.ds = this.course.freeSpot(opt.s0, ps.lat); }
      this.player.place(ps.ds, ps.lat, 0);
      this.player.fuel = 100; this.player.fuelLock = false; this._fuelFull = true; this._fuelLock = false;
      this.player.frozen = true;
      this.progress = ps.ds;
      this.lastS = G.wrap(ps.ds, L);
      if (nR > 0) { this.rivals = new G.Rivals(this, nR); this.rivals.grid(0, mp ? slots.slice(mp.length - 1) : slots); }
      this.lap = 1; this.lapStart = 0; this.lastLapIdx = 0; this.lapTimes = [];
      this.raceTime = 0; this.score = 0; this.combo = 1; this.comboT = 0; this.finished = false; this.mpFinishTime = 0; this.mpWrecked = false; this.mpScore = 0;
      this.airT = 0; this.driftT = 0; this.driftScore = 0;
      for (const p of this.pickups) { p.active = true; p.g.visible = true; }
      this.city.resetTrees();
      this.hud.show(true); this.hud.setMode(mode); this.hud.hull(100);
      $('menu').classList.remove('open');
      document.body.classList.add('playing');
      this.input.calibrateTilt();
      this.state = 'countdown';
      this.cdT = mode !== 'free' ? 3.999 : 1.5;
      this.cdLast = -1;
      this.camIntro = 0;
      // a driver's very first run: show the controls and hold the countdown until they close the card
      // (not in multiplayer, where the start is shared, and not for editor test runs)
      this.introHold = false;
      if (!G.store.get('seenKeys', false) && !this.net && !(custom && custom.editing)) this.showKeyHelp();
      if (this.tour) this.hud.message(`${G.TOUR.name} · RACE ${this.tour.i + 1} OF ${this.tour.order.length} · ${G.TRACK.name}`, 3200);
    }

    // ---------------- stunt challenge ----------------
    startChallenge(opt = {}) {
      this.exitChallenge();
      this.mode = 'challenge';
      this.chalOpt = { level: opt.level != null ? opt.level : null, course: opt.course || 0 };
      this.closePanels();
      $('results').classList.remove('open');
      $('res-board').textContent = '';
      G.audio.init();
      if (G.isMobile && !document.fullscreenElement) this.fullscreen();
      if (this.traffic) { this.traffic.dispose(); this.traffic = null; }
      if (this.rivals) { this.rivals.dispose(); this.rivals = null; }
      if (this.course) { this.course.dispose(); this.course = null; }
      if (this.ghosts) { this.ghosts.dispose(); this.ghosts = null; }
      this.racers = 1; this.laps = 0; this.lap = 1; this.lapTimes = [];
      this.raceTime = 0; this.score = 0; this.combo = 1; this.comboT = 0; this.finished = false; this.destroyed = false;
      this.airT = 0; this.driftT = 0; this.driftScore = 0; this.gapFly = null;
      this.player.infFuel = false;
      this.hud.show(true); this.hud.setMode('challenge'); this.hud.hull(100);
      $('menu').classList.remove('open');
      document.body.classList.add('playing');
      this.input.calibrateTilt();
      this.introHold = false;
      this.chalRun = new G.ChallengeRun(this, this.chalOpt);
      if (!G.store.get('seenKeys', false)) this.showKeyHelp();
    }
    exitChallenge() {
      if (!this.chalRun) return;
      this.chalRun.dispose(); this.chalRun = null;
      this.applyTod();
    }
    // the level list: start a full run, or practise one level (unranked)
    buildChalPanel() {
      const el = $('chal-levels'); if (!el) return;
      const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
      const RUN = G.CHAL_RUN;
      el.innerHTML = G.CHAL_LEVELS.map((L, i) => {
        const b = G.store.get('chalLvl_' + i, 0), act = RUN.acts.find((a) => a.from === i);
        const lock = !G.isFull() && i >= G.FREE.chalLevels;
        return (act ? `<h4>${esc(G.chalActName(i))}</h4>` : '') + `<button class="lvl${lock ? ' full-lock' : ''}" data-i="${i}"><span class="num">${i + 1}</span><span class="txt"><b>${esc(L.name)}</b><small>${esc(L.brief)}</small></span><span class="best">${b ? b.toLocaleString() : '—'}<small>BEST</small></span></button>`;
      }).join('');
      const runs = $('chal-runs');
      if (runs) {
        runs.innerHTML = RUN.courses.map((c, k) => `<button class="big ${k ? '' : 'primary '}chal-run" data-c="${k}">START ${RUN.courses.length > 1 ? esc(c.name) : 'RUN'}<small>${G.isFull() ? `levels ${c.from + 1}–${c.to + 1}` : `free demo: ACT I, levels 1–${G.FREE.chalLevels}`} · ${RUN.lives} lives · ranked</small></button>`).join('');
        runs.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { G.audio.init(); this.startRace('challenge', { level: null, course: Number(b.dataset.c) }); }));
      }
      el.querySelectorAll('button.lvl').forEach((b) => b.addEventListener('click', () => {
        if (b.classList.contains('full-lock')) { this.needFull('ACTS II AND III'); return; }
        G.audio.init(); this.startRace('challenge', { level: Number(b.dataset.i) });
      }));
      const best = G.store.get('chalBest', 0), bEl = $('chal-best');
      if (bEl) bEl.textContent = best ? `Your best run: ${best.toLocaleString()} pts` : 'No full run yet';
    }

    showKeyHelp() {
      const inp = this.input, k = (a, cls = '') => {
        const c = (inp.binds[a] || []).filter(Boolean);
        return c.length ? c.map((x) => `<span class="kc ${cls}">${G.keyName(x)}</span>`).join('<em>or</em>') : '<span class="kc">—</span>';
      };
      const one = (a, cls = '') => { const c = (inp.binds[a] || []).find(Boolean); return `<span class="kc ${cls}">${G.keyName(c)}</span>`; };
      const touch = document.body.classList.contains('touch');
      $('kh-body').innerHTML = touch ? `<div class="kh-grid">
          <div class="kh-tile wide"><h4>STEER</h4><p>${this.settings.tilt ? 'Tilt the phone like a steering wheel. Hold <b>GAS</b> to go.' : 'Drag anywhere on the left half of the screen. Drag down to brake.'}</p></div>
          <div class="kh-tile"><h4>DRIFT</h4><div class="kh-keys"><span class="kc hot">DRIFT</span></div></div>
          <div class="kh-tile"><h4>JUMP / HOVER</h4><div class="kh-keys"><span class="kc">JUMP</span></div><p>Hold to fly over traffic and gaps</p></div>
          <div class="kh-tile"><h4>SIDE THRUSTERS</h4><div class="kh-keys"><span class="kc">L</span><span class="kc">R</span></div><p>Tap = slide</p></div>
          <div class="kh-tile"><h4>FLIP</h4><div class="kh-keys"><span class="kc">&#x21BA;</span><span class="kc">&#x21BB;</span></div><p>The small buttons above L / R: hold to roll over</p></div>
          <div class="kh-tile"><h4>BOOST</h4><div class="kh-keys"><span class="kc">BOOST</span></div><p>Uses N₂, refill it with tricks</p></div>
        </div>` : `<div class="kh-grid">
          <div class="kh-tile"><h4>DRIVE</h4><div class="kh-t">${one('accel')}${one('left')}${one('brake')}${one('right')}</div><p>Brake again when stopped to reverse</p></div>
          <div class="kh-tile"><h4>DRIFT</h4><div class="kh-keys">${k('hand', 'hot')}</div><p>Hold while turning to slide. Drifts refill N₂</p></div>
          <div class="kh-tile"><h4>BOOST</h4><div class="kh-keys">${k('boost')}</div><p>Rear thruster</p></div>
          <div class="kh-tile"><h4>JUMP / HOVER</h4><div class="kh-keys">${one('jump', 'sp')}</div><p>Under-thrusters: hold to jump traffic and fly the gaps</p></div>
          <div class="kh-tile"><h4>SIDE THRUSTERS</h4><div class="kh-keys">${one('thrL')}${one('thrR')}</div><p>Tap and hold to slide</p></div>
          <div class="kh-tile"><h4>FLIP</h4><div class="kh-keys">${one('flipL')}${one('flipR')}</div><p>Hold to roll over left / right</p></div>
        </div>
        <div class="kh-small"><span>${one('camera')} camera</span><span>${one('reset')} reset car</span><span>${one('pause')} pause</span><span>Gamepad: RT gas · LT brake · A jump · B drift · X boost</span></div>`;
      this.introHold = true;
      $('keyhelp').classList.add('open');
    }
    closeKeyHelp() {
      if (!this.introHold) return;
      this.introHold = false;
      G.store.set('seenKeys', true);
      $('keyhelp').classList.remove('open');
      this.camIntro = 0;
    }

    pause(on, silent) {
      if (on) {
        if (!['race', 'countdown', 'wreck', 'cfail', 'cdone'].includes(this.state)) return;
        this.prevState = this.state; this.state = 'paused';
        $('pause').classList.add('open');
        $('keyhelp').classList.remove('open'); // back when the race resumes
        G.audio.update(null, false);
      } else if (this.state === 'paused') {
        this.state = this.prevState;
        this.closePanels();
        this.last = performance.now();
        if (this.introHold) $('keyhelp').classList.add('open');
      }
      if (silent) { this.closePanels(); this.introHold = false; $('keyhelp').classList.remove('open'); } // restart / quit
    }

    resetPlayer() {
      if (this.chalRun) { this.chalRun.onReset(); return; }
      if (this.state !== 'race' && this.state !== 'countdown') return;
      const n = this.player.near, tr = this.track;
      const lat = G.LANES_FWD.reduce((a, b) => (Math.abs(b - n.lat) < Math.abs(a - n.lat) ? b : a));
      // came off over a gap: back before the run-up, at a speed that can make it
      const rs = tr.respawn(n.s), fell = rs.v != null;
      // find a free spot in that lane
      let s = rs.s;
      if (this.traffic) for (let k = 0; k < 10; k++) {
        const blocked = this.traffic.cars.some((c) => Math.abs(c.lat - lat) < 2.5 && this.traffic.zoneDist(c.s, s) < c.t.len / 2 + 6);
        if (!blocked) break; s += 12;
      }
      if (this.course) s = this.course.freeSpot(s, lat);
      this.player.place(s, lat, fell ? rs.v : Math.min(this.player.speed * 0.6, 30));
      this.player.fuel = Math.max(this.player.fuel, fell ? 70 : 30);
      // a respawn behind the gap takes those metres back off the lap
      this.progress += tr.sd(this.player.near.s, this.lastS); this.lastS = this.player.near.s;
      this.gapFly = null;
      if (fell) { this.hud.popup('FELL SHORT', 'more speed · hold thrust', 'warn'); this.combo = 1; this.comboT = 0; this._warned = null; }
      else this.hud.popup('RESET', '', 'warn');
    }

    wreck() {
      if (this.state !== 'race') return;
      this.state = 'wreck';
      this.wreckT = 0;
      this.hud.message('WRECKED!', 1400);
      this.combo = 1;
      if (navigator.vibrate) try { navigator.vibrate([60, 40, 120]); } catch (e) { /* ignore */ }
    }

    // ---------------- events ----------------
    addScore(pts, n2, text, sub, cls) {
      this.combo = Math.min(10, this.comboT > 0 ? this.combo + 1 : 1);
      this.comboT = 4;
      const total = Math.round(pts * this.combo);
      this.score += total;
      this.player.fuel = Math.min(100, this.player.fuel + n2);
      this.hud.popup(text, (sub ? sub + '  ' : '') + '+' + total + (n2 ? `  ·  N₂ +${n2}` : ''), cls);
      G.audio.stunt();
    }
    onNearMiss(c, edge, oncoming) {
      const close = edge < 0.6;
      this.addScore((oncoming ? 250 : 150) * (close ? 1.5 : 1), oncoming ? 9 : 6, oncoming ? 'ONCOMING NEAR MISS' : close ? 'RAZOR CLOSE' : 'NEAR MISS', c.t.name);
      G.audio.whoosh();
    }
    onJumpOver(c) {
      this.addScore(c.t.bonus, 8 + Math.round(c.t.bonus / 80), `JUMPED A ${c.t.name}!`, '', 'big');
    }
    onTrafficHit(c, vrel, x, y, z) {
      this.fx.burst(x, y, z, Math.min(60, 6 + vrel * 1.5), this.player.vel.x, 2, this.player.vel.z, 6 + vrel * 0.2);
      G.audio.impact(vrel);
      this.addShake(Math.min(1, vrel / 25));
      if (vrel > 6) { this.combo = 1; this.comboT = 0; }
      if (navigator.vibrate && vrel > 5) try { navigator.vibrate(Math.min(120, vrel * 4)); } catch (e) { /* ignore */ }
      if (vrel > 38 && c.t.mass > 1000 && !(G.sandbox && !G.sandbox.opt.wrecks)) this.wreck();
      else if (vrel > 8) this.hud.popup(c.loose ? 'TAKEDOWN' : 'CRASH', c.t.name, 'warn');
    }
    onWallHit(pos, vn, vt) {
      if (this.chalRun) this.chalRun.onHit(vn);
      if (vn > 6) this.damage((vn - 6) * 1.2);
      if (vn < 2.5) return;
      this.fx.burst(pos.x, pos.y + 0.4, pos.z, Math.min(40, vn * 3), this.player.vel.x, 1, this.player.vel.z, 5);
      G.audio.impact(vn);
      this.addShake(Math.min(0.8, vn / 20));
      if (vn > 8) { this.combo = 1; this.comboT = 0; }
    }
    onScrape(p, v) {
      this._scr = (this._scr || 0) + 1;
      if (this._scr % 3 === 0) this.fx.burst(p.x, p.y, p.z, 2, this.player.vel.x, 0.5, this.player.vel.z, 4);
    }
    onRivalHit(r, hit) {
      const d = r.pos.distanceTo(this.player.pos);
      if (d < 80) { this.fx.burst(r.pos.x, r.pos.y + 0.6, r.pos.z, 20, 0, 2, 0, 6); G.audio.impact(hit * Math.max(0.1, 1 - d / 80)); }
    }
    // the player touched another roadster (only the player's body reports here)
    onCarHit(self, other, v, x, y, z) {
      if (v < 2) return;
      G.audio.impact(v); this.fx.burst(x, y, z, Math.min(40, 6 + v * 1.5), self.vel.x, 2, self.vel.z, 5);
      this.addShake(Math.min(0.7, v / 20));
      if (v > 8) { this.combo = 1; this.comboT = 0; }
    }
    // any roadster (player or rival) snapped a street tree: wood chips and leaves; the player also feels it
    onTreeHit(body, tree, v) {
      const d = body.pos.distanceTo(this.player.pos);
      if (d < 90) {
        const fx = this.fx;
        for (let k = 0; k < 26; k++) {
          fx.leaves.emit(tree.x + (Math.random() - 0.5) * 3, 3 + Math.random() * 4, tree.z + (Math.random() - 0.5) * 3,
            body.vel.x * 0.3 + (Math.random() - 0.5) * 6, Math.random() * 3, body.vel.z * 0.3 + (Math.random() - 0.5) * 6,
            1.6 + Math.random() * 1.6, 0.35, 0.25, 1, { drag: 1.6, buoy: 0, grav: 3, spin: 6 });
        }
        fx.burst(tree.x, 0.9, tree.z, 10, body.vel.x, 1.5, body.vel.z, 4);
        G.audio.impact(Math.min(30, v * 0.6) * Math.max(0.15, 1 - d / 90));
      }
      if (body !== this.player) return;
      this.addShake(Math.min(0.7, v / 40));
      if (navigator.vibrate) try { navigator.vibrate(Math.min(90, 20 + v * 1.5)); } catch (e) { /* ignore */ }
      this.combo = 1; this.comboT = 0;
      this.damage(6);
      if (this.state === 'race' || this.state === 'finished') this.hud.popup('TIMBER!', 'tree down', 'warn');
    }

    // ---------------- obstacle course ----------------
    // hull damage only counts in a course run; at zero the car is done
    damage(n) {
      const p = this.player;
      if (!this.course || this.state !== 'race' || this.destroyed || n <= 0) return;
      p.health = Math.max(0, p.health - n);
      this.hud.hull(p.health, n >= 2);
      if (p.health <= 0) this.destroy();
      else if (n > 12) this.hud.popup('HEAVY DAMAGE', `HULL ${Math.round(p.health)}%`, 'warn');
    }
    repair(n) {
      const p = this.player;
      if (this.destroyed) return;
      const was = p.health;
      p.health = Math.min(100, p.health + n);
      this.hud.hull(p.health);
      this.hud.popup('REPAIR KIT', `HULL +${Math.round(p.health - was)}%`, '');
      G.audio.pickup();
    }
    destroy() {
      const p = this.player;
      this.destroyed = true;
      for (let k = 0; k < 4; k++) this.fx.burst(p.pos.x, p.pos.y + 0.8, p.pos.z, 60, p.vel.x * 0.4, 6 + k * 2, p.vel.z * 0.4, 14);
      G.audio.impact(60);
      this.addShake(1);
      p.vel.y += 7; p.w.x += (Math.random() - 0.5) * 6; p.w.z += (Math.random() - 0.5) * 6;
      if (navigator.vibrate) try { navigator.vibrate([120, 60, 220]); } catch (e) { /* ignore */ }
      this.finishCourse(true);
    }
    onObstacleHit(body, o, v, x, y, z) {
      if (body !== this.player || v < 1.5) return;
      this.fx.burst(x, y, z, Math.min(50, 6 + v * 2), body.vel.x * 0.3, 2, body.vel.z * 0.3, 6);
      G.audio.impact(v);
      this.addShake(Math.min(0.9, v / 22));
      if (navigator.vibrate && v > 5) try { navigator.vibrate(Math.min(120, v * 4)); } catch (e) { /* ignore */ }
      if (v > 5) { this.combo = 1; this.comboT = 0; }
      this.damage(Math.min(40, (v - 3) * o.k.dmg)); // a single knock is capped at 40%
    }
    onCrateSmash(body, o, v) {
      if (body !== this.player) return;
      this.fx.burst(o.x, 0.8, o.z, 18, body.vel.x * 0.5, 3, body.vel.z * 0.5, 7);
      G.audio.impact(Math.min(20, v * 0.4));
      this.addShake(0.15);
      if (this.state === 'race' && this.t - (this._crateT || 0) > 0.25) { this._crateT = this.t; this.addScore(o.k.pts || 100, 2, o.k.label || 'CRATE SMASH', ''); }
    }
    onGate(q, tight) {
      const perfect = tight > 0.75;
      this.addScore(Math.round(q.pts * (1 + tight)), 6, q.name, perfect ? 'DEAD CENTRE' : '', perfect ? 'big' : '');
      G.audio.whoosh();
    }
    onLoop() { this.addScore(1500, 15, 'LOOP THE LOOP!', '', 'big'); this.addShake(0.3); }
    onBomb(body, m) {
      for (let k = 0; k < 3; k++) this.fx.burst(m.x, m.y, m.z, 45, 0, 3 + k * 3, 0, 12 + k * 4);
      G.audio.impact(55);
      this.addShake(1);
      if (navigator.vibrate) try { navigator.vibrate([80, 40, 160]); } catch (e) { /* ignore */ }
      this.combo = 1; this.comboT = 0;
      this.hud.popup('BOOM!', 'mine hit', 'warn');
      this.damage(25);
    }
    onHurdle(q) { this.addScore(q.name ? 600 : 300, 6, q.name || 'HURDLE CLEARED', ''); }
    onRooftop(name) { this.addScore(500, 10, name ? name + '!' : 'ROOFTOP!', name ? 'clean landing' : 'container landing', 'big'); }
    onPad(body, q) {
      if (body !== this.player || this.state !== 'race') return;
      if (q.kind === 'boost') { this.hud.popup('BOOST PAD', '', 'blue'); G.audio.whoosh(); this.addShake(0.2); }
      else if (q.kind === 'bounce') { this.hud.popup('BOING!', '', 'blue'); G.audio.tone(260, 0.18, 0.16, 'sine'); }
      else this.hud.popup('OIL SLICK', 'no grip', 'warn');
    }
    // a laser gate: through while it's off (or over it) scores, through the beams hurts
    onLaser(q, hit) {
      if (hit) {
        const p = this.player;
        this.fx.burst(p.pos.x, p.pos.y + 0.8, p.pos.z, 30, 0, 3, 0, 8);
        G.audio.impact(30); this.addShake(0.4);
        this.combo = 1; this.comboT = 0;
        this.hud.popup('ZAPPED!', 'laser gate', 'warn');
        this.damage(18);
      } else { this.addScore(250, 4, 'LASER DODGED', ''); G.audio.whoosh(); }
    }
    onCanister() { const p = this.player; p.fuel = Math.min(100, p.fuel + 35); this.hud.popup('N₂ CANISTER', '+35 THRUST', 'blue'); G.audio.pickup(); }
    onStar() { this.addScore(300, 5, 'STAR', ''); G.audio.pickup(); }
    // rings pay more the longer the unbroken chain; taking a whole set in order pays a bonus on top
    onRing(q, chain, all) {
      if (all) this.addScore(250 * chain + 1500, 12, 'ALL RINGS!', `${q.n} for ${q.n}`, 'big');
      else this.addScore(250 * chain, 4, 'RING', chain > 1 ? `CHAIN ×${chain}` : '');
      G.audio.tone(700 + chain * 120, 0.12, 0.12, 'triangle');
    }
    onFieldGoal(q, over) {
      this.addScore(over > 6 ? 2000 : 1200, 15, 'FIELD GOAL!', over > 6 ? 'HIGH AND THROUGH' : "IT'S GOOD", 'big');
      G.audio.whoosh();
    }
    onFieldGoalMiss(side) { this.hud.popup('NO GOOD', `WIDE ${side}`, 'warn'); }

    finishCourse(destroyed) {
      this.state = 'finished';
      this.finished = true;
      const p = this.player;
      if (this.mpGrid) {
        // the score is locked here: driving around after the flag doesn't change it
        this.mpFinishTime = this.raceTime; this.mpWrecked = destroyed; this.mpScore = this.score;
        if (this.net) this.net.tick(1, p, this.progress, this.mpFinishTime, 0, this.mpExtra()); // tell the room right away
        this.mpResults();
        this.hud.message(destroyed ? 'DESTROYED' : 'COURSE COMPLETE', 2500);
        if (!destroyed) G.progress({ courseDone: true });
        this.mpProgress();
        setTimeout(() => { if (this.state === 'finished') { $('results').classList.add('open'); document.body.classList.remove('playing'); } }, 2600);
        return;
      }
      const done = this.lapTimes.length;
      const best = this.score > this.courseBest;
      if (best) { this.courseBest = this.score; G.store.set(this.courseKey, this.score); }
      this.hud.message(destroyed ? 'DESTROYED' : 'COURSE COMPLETE', 2500);
      $('res-title').textContent = destroyed ? 'DESTROYED' : best ? 'NEW HIGH SCORE' : 'COURSE COMPLETE';
      const rows = this.lapTimes.map((t, i) => `<div class="row"><span class="p">${i + 1}</span><span class="n">LAP ${i + 1}</span><span class="t">${G.fmtTime(t)}</span></div>`);
      if (destroyed) rows.push(`<div class="row gone"><span class="p">${done + 1}</span><span class="n">LAP ${done + 1} · WRECKED</span><span class="t">DNF</span></div>`);
      $('res-rows').innerHTML = rows.join('');
      $('res-stats').innerHTML = `<div><b>${this.score.toLocaleString()}</b><small>SCORE</small></div><div><b>${Math.round(p.health)}%</b><small>HULL LEFT</small></div><div><b>${this.courseBest.toLocaleString()}</b><small>BEST SCORE</small></div>`;
      if (destroyed) $('res-board').textContent = 'Wrecked runs are not ranked.';
      else if (this.customCourse) $('res-board').textContent = this.customCourse.editing ? 'Test run: back to the editor when you are ready.' : `${this.customCourse.name || 'Custom course'}: player courses are not ranked.`;
      else this.submitRun('course');
      if (!destroyed && !this.customCourse) { G.progress({ courseDone: true }); this.checkUnlocks(); }
      setTimeout(() => { if (this.state === 'finished') { $('results').classList.add('open'); document.body.classList.remove('playing'); } }, 2600);
    }
    // N₂ meter cues: one sound as it runs dry, one when it is back to 100%
    fuelCues(p) {
      const full = p.fuel >= 99.5;
      if (p.fuelLock && !this._fuelLock) G.audio.fuelEmpty();
      if (full && this._fuelFull === false) G.audio.fuelFull();
      this._fuelLock = p.fuelLock; this._fuelFull = full;
    }
    addShake(a) { if (this.settings.shake) this.shake = Math.max(this.shake, a); }

    // ---------------- multiplayer ----------------
    wireMP(click) {
      const S = this.settings;
      if (!S.mpName) { S.mpName = 'DRIVER' + ((Math.random() * 90 + 10) | 0); G.store.set('settings', S); }
      // one driver name for multiplayer rooms and the leaderboard, editable in both places
      const nameEls = [$('mp-name'), $('s-name')].filter(Boolean), codeEl = $('mp-code');
      for (const el of nameEls) el.value = S.mpName;
      // typing a name must not drive the car or toggle fullscreen
      for (const el of [...nameEls, codeEl]) el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && el !== codeEl) el.blur(); });
      for (const el of nameEls) el.addEventListener('change', () => { S.mpName = el.value.replace(/[^\w \-.!?]/g, '').trim().slice(0, 12).toUpperCase() || S.mpName; for (const o of nameEls) o.value = S.mpName; G.store.set('settings', S); });
      codeEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.mpJoin(codeEl.value); });
      click('btn-mp', () => { this.mpStatus(''); this.showPanel('mp'); });
      click('btn-host', () => this.mpHost());
      click('btn-join', () => this.mpJoin(codeEl.value));
      click('btn-leave', () => this.mpLeave());
      click('btn-mpstart', () => this.mpStart());
    }
    mpStatus(text, err, id = 'mp-status') { const el = $(id); el.textContent = text || ''; el.classList.toggle('err', !!err); }
    mpEvents() {
      return {
        roster: (pl) => this.mpRoster(pl),
        start: (m) => this.mpOnStart(m),
        state: (id, m) => {
          if (!this.remotes || !this.mpGrid || m.r !== this.mpRace) return;
          const r0 = this.remotes.get(id), had = r0 && r0.fin, sc = r0 && r0.score;
          this.remotes.onState(id, m, this.mpGrid.find((q) => q.id === id) || this.mpOpts.ai.find((q) => q.id === id));
          const r = this.remotes.get(id), ended = m.f && !had;
          if (ended && this.mode === 'course' && r && this.state !== 'menu') {
            this.hud.popup(r.name + (r.wrecked ? ' WRECKED' : ' FINISHED'), r.score.toLocaleString() + ' pts', r.wrecked ? 'warn' : 'blue');
            if (r.wrecked) this.fx.burst(r.pos.x, r.pos.y + 0.8, r.pos.z, 60, 0, 6, 0, 14);
          }
          if (this.finished && (ended || (this.mode === 'course' && m.sc !== sc))) this.mpResults();
        },
        left: (id, name) => {
          const r = this.remotes && this.remotes.get(id);
          if (!r || r.gone) return;
          this.remotes.markGone(id);
          this.racers = 1 + this.remotes.list.filter((q) => !q.gone).length + (this.rivals ? this.rivals.list.length : 0);
          if (this.state !== 'menu') this.hud.popup(name + ' LEFT', '', 'warn');
          if (this.finished) this.mpResults();
        },
        lost: (text) => this.mpLost(text),
        world: (m, from) => { if (this.mpWorld) this.mpWorld.onMsg(m, from); },
      };
    }
    async mpHost() {
      const S = this.settings;
      if (this.net || this._mpBusy) return;
      if (!G.trackOpen(S.track)) { this.needFull((G.TRACKS[S.track] || {}).name || 'This track'); return; }
      // another circuit means rebuilding the world: reload, then open the room
      if (S.track !== G.TRACK_ID) { try { sessionStorage.setItem('rt-mp', JSON.stringify({ act: 'host' })); } catch (e) { /* ignore */ } location.reload(); return; }
      this._mpBusy = true;
      this.mpStatus('Opening a room…');
      const net = new G.Net(this.mpEvents());
      try { await net.host(S.mpName, G.TRACK_ID); this.net = net; this.mpStatus(''); this.mpEnter(); }
      catch (e) { net.leave(); this.mpStatus(e.message, true); }
      this._mpBusy = false;
    }
    async mpJoin(code, retried) {
      const S = this.settings;
      if (this.net || this._mpBusy) return;
      code = String(code || '').toUpperCase().trim();
      $('mp-code').value = code;
      this._mpBusy = true;
      this.mpStatus('Connecting to ' + code + '…');
      const net = new G.Net(this.mpEvents());
      try {
        await net.join(code, S.mpName);
        if (net.track !== G.TRACK_ID) {
          net.leave();
          if (retried) throw new Error('Could not load the host\'s track');
          // the host races another circuit: load it and come straight back
          S.track = net.track; G.store.set('settings', S);
          try { sessionStorage.setItem('rt-mp', JSON.stringify({ act: 'join', code })); } catch (e) { /* ignore */ }
          this.mpStatus('Loading the host\'s track…');
          location.reload(); return;
        }
        this.net = net; this.mpStatus(''); this.mpEnter();
      } catch (e) { net.leave(); this.mpUnguest(); this.mpStatus(e.message, true); }
      this._mpBusy = false;
    }
    // out of a room: a free player who was on the host's full-game circuit goes back to a free one
    mpUnguest() {
      this.mpGuest = false;
      if (G.trackOpen(this.settings.track)) return;
      this.settings.track = 'city'; this.saveSettings('track');
      for (const id of ['s-track', 's-mptrack']) $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === 'city'));
    }
    // into the lobby (also between races): the world goes back to the menu idle, the room stays open
    mpEnter() {
      this.toMenu();
      $('menu').classList.remove('open');
      $('lobby').classList.add('open');
      document.body.classList.add('mp');
      $('btn-again').textContent = 'LOBBY'; $('btn-rmenu').textContent = 'LEAVE';
      this.mpRoster(this.net.players);
    }
    mpRoster(players) {
      const net = this.net;
      if (!net) return;
      const hex = (c) => '#' + c.toString(16).padStart(6, '0');
      $('lb-code').textContent = net.code;
      $('lb-count').textContent = `· ${players.length}/${G.MP_MAX}`;
      $('lb-players').innerHTML = players.map((p, i) => `<div class="row ${p.id === net.myId ? 'me' : ''}"><span class="p">${i + 1}</span><span class="dot" style="background:${hex(p.color)}"></span>` +
        `<span class="n">${p.name}${p.id === net.myId ? ' (YOU)' : ''}</span><span class="t">${p.id === 0 ? 'HOST' : ''}</span></div>`).join('');
      $('lb-host-opts').classList.toggle('hidden', !net.isHost);
      this.mpGameUI();
      $('btn-mpstart').classList.toggle('hidden', !net.isHost);
      $('btn-mpstart').disabled = players.length < 2;
      if (net.isHost) this.mpStatus(players.length < 2 ? `Waiting for drivers: tell them the code ${net.code}` : 'Ready when you are.', false, 'lb-status');
      else this.mpStatus('Waiting for the host to start…', false, 'lb-status');
    }
    // what the host's lobby is set to play (circuits like the Skyway have no course)
    mpGame() { return this.settings.mpMode === 'course' && !G.TRACK.noCourse ? 'course' : 'race'; }
    mpGameUI() {
      const course = this.mpGame() === 'course', el = $('s-mpmode');
      if (!el) return; // an older cached index.html
      el.querySelector('[data-v="course"]').classList.toggle('hidden', !!G.TRACK.noCourse);
      if (G.TRACK.noCourse) el.querySelector('[data-v="race"]').classList.add('sel');
      $('lb-host-opts').classList.toggle('course', course);
      $('btn-mpstart').textContent = course ? 'START RUN' : 'START RACE';
    }
    mpStart() {
      if (!this.net || !this.net.isHost || this.net.players.length < 2) return;
      const S = this.settings;
      if (this.mpGame() === 'course') {
        const def = this.officialDef || (this.officialDef = G.officialCourse(this.track));
        this.mpOnStart(this.net.startRace(S.courseLaps, { mode: 'course', course: def.items }));
      } else this.mpOnStart(this.net.startRace(S.laps, { traffic: S.mpTraffic, ai: S.mpAI }));
    }
    mpOnStart(m) {
      const net = this.net;
      if (!net) return;
      this.mpRace = m.race; this.mpLaps = m.laps;
      this.mpOpts = { traffic: m.traffic || 'off', seed: m.seed || 1, ai: m.ai || [],
        course: m.course ? { id: 'street', name: G.COURSES.street.name, official: true, track: G.TRACK_ID, items: m.course } : null };
      const grid = m.grid.map((id) => net.players.find((q) => q.id === id)).filter(Boolean);
      const mine = grid.find((q) => q.id === net.myId);
      this.mpColor = mine ? mine.color : 0xff2a3c; this.mpName = mine ? mine.name : this.settings.mpName;
      if (this.state === 'paused') this.pause(false, true);
      this.mpGrid = grid;
      this.startRace(m.mode || 'race');
      if (this.remotes) this.remotes.dispose();
      this.remotes = new G.Remotes(this);
      for (const q of this.mpOpts.ai) if (!net.isHost) this.remotes.ensure(q);
      this.mpWorld = new G.MPWorld(this, net, m.race);
      for (const q of grid) if (q.id !== net.myId) this.remotes.ensure(q);
      $('lobby').classList.remove('open');
      // GO lands at the same moment on every phone: the start message took about half a ping to get here
      if (!net.isHost) this.cdT = Math.max(0.5, m.cd - net.rtt / 2000);
    }
    // the race goes on without the room; the results keep whoever was seen finishing
    mpLost(text) {
      const net = this.net;
      this.net = null;
      if (net) net.leave();
      if (this.remotes) for (const r of this.remotes.list) r.gone = true;
      if (this.mpGrid && this.state !== 'menu') {
        this.hud.message(text.toUpperCase(), 2500);
        this.racers = 1;
        if (this.finished) this.mpResults();
        return;
      }
      this.mpLeave();
      this.showPanel('mp');
      this.mpStatus(text, true);
    }
    mpLeave() {
      if (this.net) { this.net.leave(); this.net = null; }
      document.body.classList.remove('mp');
      $('btn-again').textContent = 'RACE AGAIN'; $('btn-rmenu').textContent = 'MENU';
      this.mpUnguest();
      this.toMenu();
    }
    // send our car, move theirs
    mpFrame(dt, driving) {
      if (this.remotes) this.remotes.update(dt, this.t);
      if (this.mpWorld && this.net && driving) this.mpWorld.update(dt, (this.acc || 0) / Math.max(this.timeScale, 0.05));
      if (this.net && this.mpGrid && driving) this.net.tick(dt, this.player, this.progress, this.mpFinishTime, (this.acc || 0) / Math.max(this.timeScale, 0.05), this.mpExtra());
    }
    // course runs also carry the score and how the run ended
    mpExtra() { return this.mode === 'course' ? { sc: this.finished ? this.mpScore : this.score, w: this.mpWrecked ? 1 : 0 } : null; }
    // course results: everyone by score, updated live while the others are still driving
    mpCourseResults() {
      const hex = (c) => '#' + c.toString(16).padStart(6, '0');
      const rows = [{ name: this.mpName, score: this.mpScore, time: this.mpFinishTime, wrecked: this.mpWrecked, me: true, color: this.mpColor }];
      if (this.remotes) for (const r of this.remotes.list) rows.push({ name: r.name, score: r.score, time: r.fin, wrecked: r.wrecked, gone: r.gone && !r.fin, color: r.color });
      rows.sort((a, b) => b.score - a.score);
      const myPlace = rows.findIndex((r) => r.me) + 1, left = rows.filter((r) => !r.time && !r.gone).length;
      $('res-title').textContent = left ? (this.mpWrecked ? 'DESTROYED' : 'COURSE COMPLETE') : myPlace === 1 ? 'VICTORY' : `P${myPlace} OF ${rows.length}`;
      $('res-rows').innerHTML = rows.map((r, i) => `<div class="row ${r.me ? 'me' : ''} ${r.gone ? 'gone' : ''}"><span class="p">${i + 1}</span><span class="dot" style="background:${hex(r.color)}"></span>` +
        `<span class="n">${r.name}${r.me ? ' (YOU)' : ''}<small>${r.gone ? 'LEFT THE ROOM' : !r.time ? 'STILL DRIVING…' : (r.wrecked ? 'WRECKED AT ' : 'FINISHED IN ') + G.fmtTime(r.time)}</small></span><span class="t">${r.score.toLocaleString()}</span></div>`).join('');
      $('res-stats').innerHTML = `<div><b>${this.mpScore.toLocaleString()}</b><small>SCORE</small></div><div><b>${Math.round(this.player.health)}%</b><small>HULL LEFT</small></div><div><b>${G.fmtTime(this.mpFinishTime)}</b><small>TIME</small></div>`;
      $('res-board').textContent = left ? `Still driving: ${left}` : 'Highest score wins. Multiplayer runs stay off the leaderboard.';
      this.place = myPlace;
      return myPlace;
    }
    // results board: finished drivers by time, then those still racing by distance, then drop-outs
    // a multiplayer race with at least one other person in it counts for the BASTION unlock
    mpProgress() {
      if (this.mpGrid && this.mpGrid.length > 1) G.progress({ mpRaced: true });
      this.checkUnlocks();
    }
    mpResults() {
      if (this.mode === 'course') return this.mpCourseResults();
      const hex = (c) => '#' + c.toString(16).padStart(6, '0');
      const rows = [{ name: this.mpName, time: this.mpFinishTime, me: true, color: this.mpColor }];
      if (this.rivals) for (const r of this.rivals.list) rows.push({ name: r.name, time: r.finished ? r.finishTime : 0, s: r.s, color: r.color });
      if (this.remotes) for (const r of this.remotes.list) rows.push({ name: r.name, time: r.fin || 0, s: r.s, gone: r.gone && !r.fin, color: r.color });
      const rank = (r) => (r.time ? 0 : r.gone ? 2 : 1);
      rows.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? a.time - b.time : b.s - a.s));
      const myPlace = rows.findIndex((r) => r.me) + 1;
      $('res-title').textContent = myPlace === 1 ? 'VICTORY' : `P${myPlace} OF ${rows.length}`;
      $('res-rows').innerHTML = rows.map((r, i) => `<div class="row ${r.me ? 'me' : ''} ${r.gone ? 'gone' : ''}"><span class="p">${r.time ? i + 1 : '–'}</span><span class="dot" style="background:${hex(r.color)}"></span>` +
        `<span class="n">${r.name}${r.me ? ' (YOU)' : ''}</span><span class="t">${r.time ? G.fmtTime(r.time) : r.gone ? 'DNF' : 'RACING…'}</span></div>`).join('');
      $('res-stats').innerHTML = `<div><b>${this.score.toLocaleString()}</b><small>STUNT SCORE</small></div><div><b>${G.fmtTime(Math.min(...this.lapTimes))}</b><small>BEST LAP</small></div><div><b>${G.fmtTime(this.bestLap)}</b><small>ALL-TIME BEST</small></div>`;
      this.place = myPlace;
      return myPlace;
    }

    // ---------------- loop ----------------
    frame(now) {
      if (window.innerWidth !== this._w || window.innerHeight !== this._h) this.resize();
      this.perf.tick(now);
      let dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
      this.last = now;
      G.HOLO.uniforms.t.value = now / 1000;
      if (this.state === 'paused') { this.consumeEvents(); this.mpFrame(dt, true); this.render(0); return; }
      if (this.state === 'editor') { this.input.consume(); this.t += dt; this.editor.frame(dt); this.render(0); return; }
      dt *= this.timeScale;
      this.t += dt;
      const p = this.player;
      const inp = this.input.update(dt, !p.grounded && p.altitude > 0.8);
      this.consumeEvents();

      const st = this.state;
      if (st === 'countdown') this.updateCountdown(dt);
      if (st === 'wreck') {
        this.wreckT += dt / Math.max(this.timeScale, 0.01);
        this.timeScale = this.wreckT < 1.0 && !this.mpGrid ? 0.3 : 1; // no slow-mo online: the host runs everyone's AI and traffic
        if (this.wreckT > 1.6) { this.timeScale = 1; this.state = 'race'; this.resetPlayer(); }
      }
      const chal = this.chalRun;
      const driving = st === 'race' || st === 'countdown' || st === 'finished' || st === 'wreck' || st === 'cfail' || st === 'cdone';
      const ctrl = (st === 'race' || st === 'finished' || (chal && st === 'cdone')) && !this.destroyed ? inp : NO_INPUT;
      if (st === 'countdown') { p.frozen = true; }
      else if (st !== 'menu') p.frozen = false;

      // physics substeps
      const h = 1 / 120;
      this.acc = (this.acc || 0) + dt;
      let steps = 0;
      while (this.acc >= h && steps < 8) {
        p.step(h, ctrl);
        if (this.traffic) this.traffic.collidePlayer(p);
        if (this.rivals) this.rivals.step(h); // same physics, traffic and car-vs-car rules as the player
        if (G.sandbox && G.sandbox.game) G.sandbox.sub(h);
        this.acc -= h; steps++;
      }
      if (steps === 8) this.acc = 0;
      p.syncModel();
      p.yawVis = Math.atan2(-(new T.Vector3(0, 0, -1).applyQuaternion(p.q).x), -(new T.Vector3(0, 0, -1).applyQuaternion(p.q).z));

      // progress
      const L = this.track.length;
      let ds = p.near.s - this.lastS;
      if (ds > L / 2) ds -= L; else if (ds < -L / 2) ds += L;
      this.lastS = p.near.s;
      if (Math.abs(ds) < 40) this.progress += ds;

      if (!chal) {
        this.xings.update(dt); // the lights keep cycling wherever you are
        this.track.updateSpans(this.t); this.wild && this.wild.update(dt, this.t); // cable cars, trains
      }
      if (this.traffic && st !== 'countdown') {
        this.traffic.update(dt, p, p.near.s);
        if (st === 'race' || st === 'finished') this.traffic.detectStunts(p);
      }
      if (this.rivals) this.rivals.update(dt, st === 'race' || st === 'finished' || st === 'wreck', p, this.progress);
      if (G.sandbox && G.sandbox.root) G.sandbox.frame(dt);
      this.mpFrame(dt, driving);

      if (this.course) this.course.update(dt, st === 'race');
      if (this.ghosts) this.ghosts.update(st === 'countdown' ? 0 : this.raceTime, dt);
      if (chal) chal.update(dt, st);
      else {
        if (st === 'race') this.updateRace(dt);
        if (driving) this.updateStunts(dt, ctrl);
        this.updatePickups(dt);
      }
      this.updatePlayerFX(dt, ctrl);
      this.fx.update(dt);
      this.updateCamera(dt);
      if (!chal) this.city.update(dt, this.camera.position, p.pos);
      if (driving) this.hud.update(dt, this);
      if (driving) this.fuelCues(p);
      p.throttle = ctrl.throttle;
      p.ambThrust = 0;
      if (this.rivals) for (const r of this.rivals.list) { const d = r.pos.distanceTo(p.pos); if (d < 60) p.ambThrust += (r.th.L + r.th.B) * (1 - d / 60) * 0.3; }
      if (this.remotes) for (const r of this.remotes.list) { const d = r.pos.distanceTo(p.pos); if (d < 60 && r.alpha > 0.5) p.ambThrust += (r.th.L + r.th.B) * (1 - d / 60) * 0.3; }
      G.audio.update(p, driving && st !== 'paused');
      this.render(dt);
    }

    consumeEvents() {
      for (const e of this.input.consume()) {
        if (this.introHold && (e === 'pause' || e === 'reset' || e === 'camera')) continue; // the controls card is up
        if (e === 'pause') { if (this.state === 'paused') this.pause(false); else this.pause(true); }
        else if (e === 'camera') this.cycleCam();
        else if (e === 'reset') this.resetPlayer();
        else if (e === 'mute') this.hud.message(G.audio.toggleMute() ? 'MUTED' : 'SOUND ON', 900);
        else if (e === 'fullscreen') this.fullscreen();
        else if (e === 'hud') document.body.classList.toggle('nohud');
      }
    }

    updateCountdown(dt) {
      if (this.introHold) return; // the controls card is up: the lights wait for it
      this.cdT -= dt;
      this.camIntro = Math.min(1, this.camIntro + dt / 2.6);
      const n = Math.ceil(this.cdT);
      if (this.mode !== 'free' && n !== this.cdLast && n >= 1 && n <= 3) { this.hud.countdown(String(n)); G.audio.beep(false); }
      this.cdLast = n;
      if (this.cdT <= 0) {
        this.state = 'race';
        this.goAt = performance.now();
        this.hud.countdown('GO!', true);
        G.audio.beep(true);
        this.camIntro = 1;
        if (this.input.state.throttle > 0.5) { // launch boost
          const f = new T.Vector3(0, 0, -1).applyQuaternion(this.player.q);
          this.player.vel.addScaledVector(f, 9);
          this.hud.popup('LAUNCH!', '', '');
        }
      }
    }

    updateRace(dt) {
      if (this.mpGrid) this.raceTime = (performance.now() - this.goAt) / 1000; else this.raceTime += dt;
      if (this.mode === 'course') this.ghostRec.sample(this.raceTime, this.player);
      const L = this.track.length;
      if (this.mode !== 'free') {
        const lapIdx = Math.floor(this.progress / L);
        if (lapIdx > this.lastLapIdx && this.progress > 0) {
          this.lastLapIdx = lapIdx;
          const lt = this.raceTime - this.lapStart;
          this.lapStart = this.raceTime;
          this.lapTimes.push(lt);
          const course = this.mode === 'course';
          const isBest = !course && lt < this.bestLap && lt > 25;
          if (isBest) { this.bestLap = lt; G.store.set(this.bestKey, lt); }
          if (course) this.addScore(1000 + Math.round(this.player.health) * 10, 20, 'LAP CLEAR', `HULL ${Math.round(this.player.health)}%`, 'big');
          if (lapIdx >= this.laps) { if (course) this.finishCourse(false); else this.finish(); return; }
          this.hud.message(lapIdx === this.laps - 1 ? 'FINAL LAP' : `LAP ${lapIdx + 1}`, 1600);
          this.hud.popup('LAP ' + G.fmtTime(lt), isBest ? 'NEW BEST' : '', isBest ? 'big' : '');
        }
        this.lap = Math.max(1, lapIdx + 1);
        // a heads-up a few seconds before each gap (and in a tunnel, before the floor goes)
        const ga = this.track.gaps.length ? this.track.gapAhead(this.player.near.s, 420) : null;
        if (ga && ga.warn && ga._d > 120 && ga !== this._warned) { this._warned = ga; this.hud.message('⚠ ' + ga.warn, 2200); G.audio.tone(520, 0.12, 0.1, 'square'); }
        if (!ga) this._warned = null;
        let place = 1;
        if (this.remotes) for (const r of this.remotes.list) if (!r.gone && (r.fin || r.s > this.progress)) place++;
        if (this.rivals) for (const r of this.rivals.list) {
          if (r.finished) { place++; continue; }
          if (r.s > this.progress) place++;
          if (r.s >= this.laps * L && !r.finished) { r.finished = true; r.finishTime = this.raceTime; }
        }
        this.place = place;
      }
    }

    finish() {
      this.state = 'finished';
      this.finished = true;
      if (this.mpGrid) {
        this.mpFinishTime = this.raceTime;
        if (this.net) this.net.tick(1, this.player, this.progress, this.mpFinishTime); // tell the room right away
        const myPlace = this.mpResults();
        this.hud.message(myPlace === 1 ? 'YOU WIN!' : `FINISHED P${myPlace}`, 2500);
        this.mpProgress();
        setTimeout(() => { if (this.state === 'finished') { $('results').classList.add('open'); document.body.classList.remove('playing'); } }, 2600);
        return;
      }
      const L = this.track.length;
      const rows = [{ name: 'YOU', time: this.raceTime, me: true }];
      if (this.rivals) for (const r of this.rivals.list) {
        const t = r.finished ? r.finishTime : this.raceTime + (this.laps * L - r.s) / Math.max(r.v, 35);
        rows.push({ name: r.name, time: t, color: r.color });
      }
      rows.sort((a, b) => a.time - b.time);
      const myPlace = rows.findIndex((r) => r.me) + 1;
      this.hud.message(myPlace === 1 ? 'YOU WIN!' : `FINISHED P${myPlace}`, 2500);
      if (!this.tour) this.submitRun('race'); // tour races are 1 lap: never ranked
      // unlock progress: a finished street race on this track, and a win in an official one
      const pr = G.store.get('progress', {}), tracks = pr.tracks || [];
      if (!tracks.includes(G.TRACK_ID)) tracks.push(G.TRACK_ID);
      G.progress({ tracks, officialWin: pr.officialWin || (myPlace === 1 && !G.unofficial('race', this.laps, this.settings).length), fjordWin: pr.fjordWin || (myPlace === 1 && G.TRACK_ID === 'fjord'), atitlanWin: pr.atitlanWin || (myPlace === 1 && G.TRACK_ID === 'atitlan') });
      this.checkUnlocks();
      $('res-title').textContent = myPlace === 1 ? 'VICTORY' : `P${myPlace} OF ${rows.length}`;
      $('res-rows').innerHTML = rows.map((r, i) => `<div class="row ${r.me ? 'me' : ''}"><span class="p">${i + 1}</span><span class="dot" style="background:${r.me ? '#ff2a3c' : '#' + r.color.toString(16).padStart(6, '0')}"></span><span class="n">${r.name}</span><span class="t">${G.fmtTime(r.time)}</span></div>`).join('');
      $('res-stats').innerHTML = `<div><b>${this.score.toLocaleString()}</b><small>STUNT SCORE</small></div><div><b>${G.fmtTime(Math.min(...this.lapTimes))}</b><small>BEST LAP</small></div><div><b>${G.fmtTime(this.bestLap)}</b><small>ALL-TIME BEST</small></div>`;
      if (this.tour) this.tourFinish(rows);
      setTimeout(() => { if (this.state === 'finished') { $('results').classList.add('open'); document.body.classList.remove('playing'); } }, 2600);
    }

    // ---------------- world tour ----------------
    // start (or carry on with) the tour: its next circuit, reloading into it when the world has to be rebuilt
    tourGo() {
      const S = this.settings;
      let t = G.tourState();
      if (!t) { t = G.tourNew(); G.tourSave(t); }
      const id = t.order[t.i];
      if (!G.TRACKS[id]) { G.tourEnd(); this.toMenu(); return; } // a circuit that no longer exists
      if (id !== G.TRACK_ID) {
        S.track = id; this.saveSettings('track');
        try { sessionStorage.setItem('rt-autostart', 'tour'); } catch (e) { /* ignore */ }
        location.reload(); return;
      }
      this.startRace('race', { tour: true });
    }
    // the results button reads NEXT RACE / NEW TOUR during a tour
    tourLabel(text) {
      this.tourAgain = !!text;
      if (text) { $('btn-again').textContent = text; this._tourLbl = true; }
      else if (this._tourLbl) { $('btn-again').textContent = 'RACE AGAIN'; this._tourLbl = false; }
    }
    // a tour race is over: points in, standings (or the final chart) on the results card
    tourFinish(rows) {
      const t = G.tourState();
      if (!t || t.order[t.i] !== G.TRACK_ID) return;
      t.time = (t.time || 0) + this.raceTime; // the whole tour's driving time: the leaderboard's tie-break
      t.ranked = t.ranked !== false && !G.unofficial('tour', 0, this.settings).length; // every race on the official setup
      G.tourScore(t, rows);
      const last = t.races[t.races.length - 1], n = t.order.length, done = t.i >= n;
      const st = G.tourStandings(t), myPos = st.findIndex((r) => r.me) + 1, me = st[myPos - 1];
      const myRace = last.rows.find((r) => r.me);
      if (done) {
        G.store.set('tourLast', { pos: myPos, pts: me.pts, of: st.length, when: Date.now() });
        G.tourEnd();
        if (myPos === 1) G.progress({ tourWin: true });
        this.checkUnlocks(3200);
        $('res-title').textContent = myPos === 1 ? 'WORLD CHAMPION' : `P${myPos} IN THE WORLD TOUR`;
        $('res-rows').innerHTML = G.tourChartHTML(t);
        $('res-stats').innerHTML = `<div><b>${me.pts}</b><small>TOUR POINTS</small></div><div><b>${me.wins}</b><small>RACE WINS</small></div><div><b>P${myPos}</b><small>FINAL STANDING</small></div>`;
        $('res-board').textContent = myPos === 1 ? 'Champion of the world. Nobody can take this one off you.' : `${st[0].name} takes the tour. Run it again?`;
        this.submitTour(t, me);
        this.tourLabel('NEW TOUR');
        this.tour = null;
      } else {
        G.tourSave(t);
        $('res-title').textContent = `RACE ${t.i} OF ${n} · ${myRace.place === 1 ? 'VICTORY' : 'P' + myRace.place}`;
        $('res-rows').innerHTML = G.tourRowsHTML(t, last);
        $('res-stats').innerHTML = `<div><b>+${myRace.pts}</b><small>THIS RACE</small></div><div><b>${me.pts}</b><small>TOUR POINTS</small></div><div><b>P${myPos}</b><small>STANDING</small></div>`;
        $('res-board').textContent = `Next up: ${(G.TRACKS[t.order[t.i]] || {}).name}${t.i === n - 1 ? ', the final round' : ''}.`;
        this.tourLabel('NEXT RACE');
      }
    }
    // a finished tour on the official setup goes on the WORLD TOUR board: points, then the total time
    submitTour(t, me) {
      const el = $('res-board'), said = el.textContent;
      if (t.ranked === false) { el.textContent = said + ' Practice tour: ranked tours need HEAVY traffic and PRO rivals in every race.'; return; }
      el.textContent = said + ' Sending to the leaderboard…';
      this.submitP = G.api.submit({
        name: this.settings.mpName, track: 'world', mode: 'tour', laps: t.order.length,
        traffic: this.settings.traffic, difficulty: this.settings.difficulty, rivals: G.TOUR.rivals,
        time_ms: Math.round((t.time || 0) * 1000), score: me.pts,
      }).then((r) => {
        el.innerHTML = `${r.best ? 'NEW PERSONAL BEST · ' : ''}<b>#${r.rank}</b> of ${r.total} on the WORLD TOUR leaderboard`;
      }).catch((e) => { el.textContent = said + ' ' + G.boardError(e); }).finally(() => { this.submitP = null; });
    }
    // the tour panel: stops, standings so far, and whether this starts or continues one
    buildTourPanel() {
      const t = G.tourState();
      $('tour-stops').innerHTML = G.tourStopsHTML(t);
      const going = t && t.races.length;
      $('tour-stand-wrap').classList.toggle('hidden', !going);
      $('tour-stand').innerHTML = going ? G.tourRowsHTML(t, null) : '';
      const lt = G.store.get('tourLast', null);
      $('tour-last').textContent = !t && lt ? (lt.pos === 1 ? `Last tour: WORLD CHAMPION with ${lt.pts} points.` : `Last tour: P${lt.pos} of ${lt.of} with ${lt.pts} points.`) : '';
      $('btn-tgo').textContent = going ? `RACE ${t.i + 1}: ${(G.TRACKS[t.order[t.i]] || {}).name}` : 'START TOUR';
      $('btn-tquit').classList.toggle('hidden', !going);
      this.updateOfficial();
    }

    updateStunts(dt) {
      const p = this.player;
      if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 1; }
      // airtime & tricks
      const air = !p.grounded && p.altitude > 0.9;
      if (air) { this.airT += dt; }
      else if (this.airT > 0) {
        const at = this.airT;
        const rolls = Math.floor(Math.abs(p.rollAcc) / (Math.PI * 2) + 0.2);
        const flips = Math.floor(Math.abs(p.pitchAcc) / (Math.PI * 2) + 0.2);
        const upright = new T.Vector3(0, 1, 0).applyQuaternion(p.q).y > 0.6;
        if (upright && this.state !== 'wreck') {
          if (rolls > 0) this.addScore(1200 * rolls, 15 * rolls, rolls > 1 ? `${rolls}x BARREL ROLL` : 'BARREL ROLL', '', 'big');
          if (flips > 0) this.addScore(1500 * flips, 18 * flips, flips > 1 ? `${flips}x FLIP` : 'FLIP', '', 'big');
          if (at > 1.0) this.addScore(Math.round(at * 220), Math.round(at * 4), 'AIR ' + at.toFixed(1) + 's', '');
        }
        if (at > 0.5) { G.audio.land(Math.abs(p.vel.y) + at * 3); this.addShake(Math.min(0.5, at * 0.15)); }
        this.airT = 0;
      }
      if (p.grounded) { p.rollAcc = 0; p.pitchAcc = 0; }
      if (this.track.gaps.length) this.gapStunts(p);
      // drift
      const drifting = p.grounded && Math.abs(p.sideSlip) > 0.28 && p.speed > 14;
      if (drifting) { this.driftT += dt; this.driftScore += dt * p.speed * 2.5; }
      else if (this.driftT > 0) {
        if (this.driftT > 1.0) this.addScore(Math.round(this.driftScore), Math.round(this.driftT * 3), 'DRIFT ' + this.driftT.toFixed(1) + 's', '');
        this.driftT = 0; this.driftScore = 0;
      }
    }

    // wild circuits: a gap flown over pays out on landing; flying under an arch, a trestle or the cable cars too
    gapStunts(p) {
      const tr = this.track, s = p.near.s, scoring = this.state === 'race' || this.state === 'finished';
      const g = tr.gapAt(s);
      if (g && !p.grounded) this.gapFly = g;
      else if (this.gapFly && !g) {
        const past = tr.sd(s, this.gapFly.s1);
        if (past > 0 && p.grounded) {
          const gp = this.gapFly; this.gapFly = null;
          if (scoring) this.addScore(400 + gp.len * 12, 10 + Math.round(gp.len / 8), gp.name + '!', `${Math.round(gp.len)} m CLEARED`, 'big');
        } else if (past < -5 || past > 80) this.gapFly = null;
      }
      const last = this._spanS == null ? s : this._spanS;
      this._spanS = s;
      for (const sp of tr.spans || []) {
        if (!sp.bonus || !(tr.sd(sp.s, last) > 0 && tr.sd(s, sp.s) >= 0 && tr.sd(s, last) < 30)) continue;
        if (!p.grounded && p.altitude > 2.5 && p.pos.y + 1.2 < sp.y0 && scoring) this.addScore(700, 8, sp.bonus, '', 'big');
      }
    }

    updatePickups(dt) {
      const p = this.player.pos;
      for (const k of this.pickups) {
        if (!k.active) { k.t -= dt; if (k.t <= 0) { k.active = true; k.g.visible = true; } continue; }
        k.g.rotation.y += dt * 2;
        k.g.position.y = k.y + Math.sin(this.t * 3 + k.x) * 0.25;
        k.ring.scale.setScalar(1 + 0.12 * Math.sin(this.t * 6));
        const dx = p.x - k.x, dy = p.y + 0.6 - k.g.position.y, dz = p.z - k.z;
        if (dx * dx + dy * dy + dz * dz < 9 && (this.state === 'race' || this.state === 'finished')) {
          k.active = false; k.g.visible = false; k.t = 14;
          this.player.fuel = Math.min(100, this.player.fuel + 35);
          this.hud.popup('N₂ CANISTER', '+35 N₂', 'blue');
          G.audio.pickup();
        }
      }
    }

    updatePlayerFX(dt, inp) {
      const p = this.player, m = this.playerModel;
      G.updateRoadsterFX(m, p.th, this.t, p.braking);
      m.group.updateMatrixWorld();
      if (p.th.L > 0.05 || p.th.R > 0.05) this.fx.steamUnder(m.group, p.th.L, p.th.R, p.altitude, dt, p.vel);
      if (p.th.B > 0.05) this.fx.steamRear(m.group, p.th.B, dt, p.vel);
      if (this.jetLight) this.jetLight.intensity = (p.th.L + p.th.R) * 40 + p.th.B * 25 + (p.th.SL + p.th.SR) * 20;
      // faint tyre haze only in real slides (drifts) — the white clouds come from the thrusters alone
      if (p.grounded && Math.abs(p.sideSlip) > 0.35 && p.speed > 12) {
        const amt = Math.min(1, Math.abs(p.sideSlip) - 0.3);
        for (const i of [2, 3]) {
          const w = p.wheels[i];
          if (!w.contact) continue;
          const v = new T.Vector3(w.x, 0.2, w.z).applyQuaternion(p.q).add(p.pos);
          this.fx.tyreSmoke(v.x, v.z, amt, dt, p.vel.x, p.vel.z);
        }
      }
    }

    updateCamera(dt) {
      const cam = this.camera, p = this.player;
      const realDt = dt / Math.max(this.timeScale, 0.05);
      const f = new T.Vector3(0, 0, -1).applyQuaternion(p.q);
      let fx = f.x, fz = f.z;
      const fl = Math.hypot(fx, fz);
      if (fl < 0.3 && p.speed > 3) { fx = p.vel.x; fz = p.vel.z; }
      const targetYaw = p.ride ? Math.atan2(-p.ride.lp.tx, -p.ride.lp.tz) : Math.atan2(-fx, -fz); // on a loop: keep looking down the street
      this.camFocusY = G.damp(this.camFocusY, p.pos.y, p.grounded ? 12 : 5, realDt);
      this.camFocusY = G.clamp(this.camFocusY, p.pos.y - 4, p.pos.y + 4); // a long fall must not leave the car below the frame

      if (this.state === 'menu') {
        // in the garage the camera closes in and slides the car left, clear of the panel
        const gar = $('garage').classList.contains('open');
        this.garK = G.damp(this.garK || 0, gar ? 1 : 0, 3, realDt);
        const k = this.garK;
        if ((this.menuHold = Math.max(0, (this.menuHold || 0) - realDt)) <= 0) this.menuA = (this.menuA || 0) + realDt * (0.18 - k * 0.08);
        const a = this.menuA || 0, r = (7.5 - k * 1.6) * (this.menuZoom || 1);
        cam.position.set(p.pos.x + Math.sin(a) * r, p.pos.y + 1.9 - k * 0.5 + Math.sin(this.t * 0.3) * 0.4 * (1 - k) + (this.menuLift || 0) * (r / 7.5), p.pos.z + Math.cos(a) * r);
        const sh = k * (window.innerWidth > 700 ? 1.7 : 0); // look past the car's right so it sits left of centre
        cam.lookAt(p.pos.x + Math.cos(a) * sh, p.pos.y + 0.7 - k * 0.1, p.pos.z - Math.sin(a) * sh);
        cam.fov = 50; cam.updateProjectionMatrix();
        this.camYaw = targetYaw;
        if (this.radial) this.radial.uniforms.uAmount.value = 0;
        return;
      }

      this.camYaw = G.dampAngle(this.camYaw, targetYaw, p.grounded ? 6 : 2.5, realDt);
      const spdF = G.clamp(p.speed / 100, 0, 1.4);
      const mode = this.camMode;
      if (mode === 2) {
        const eye = G.cockpitEye(p.model); // per car, from its shape, so the bonnet never hides the road
        const v = new T.Vector3(0, eye.y, eye.z).applyQuaternion(p.q).add(p.pos);
        cam.position.copy(v);
        cam.quaternion.copy(p.q).multiply(this._camTilt || (this._camTilt = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -0.06)));
      } else {
        // raised chase cam, tilted down a touch so the road ahead stays in view over the car
        const dist = (mode === 0 ? 7.0 : 11.0) + spdF * 1.6;
        const hgt = (mode === 0 ? 3.0 : 4.6) - spdF * 0.25;
        const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
        let cx = p.pos.x + sy * dist, cz = p.pos.z + cy * dist;
        // keep camera inside the street canyon
        const n = this.track.nearest(cx, cz, p.near.i, this._cn || (this._cn = {}));
        const roof = this.track.roof ? this.track.roofAt(n.s) : 0, lim = roof ? G.WALK_OUT - 1.4 : 15; // inside a tunnel: stay inside it
        if (Math.abs(n.lat) > lim) { const k = Math.abs(n.lat) - lim; cx -= n.rx * Math.sign(n.lat) * k; cz -= n.rz * Math.sign(n.lat) * k; }
        let cyPos = this.camFocusY + hgt;
        if (roof) cyPos = Math.min(cyPos, this.track.heightAt(n.s) + roof - 0.9);
        if (this.state === 'countdown' && this.mode !== 'free') {
          // intro swoop from the side
          const k = 1 - Math.pow(1 - this.camIntro, 3);
          const a = this.camYaw + (1 - k) * 2.2;
          cx = G.lerp(p.pos.x + Math.sin(a) * 11, cx, k); cz = G.lerp(p.pos.z + Math.cos(a) * 11, cz, k);
          cyPos = G.lerp(p.pos.y + 3.4, cyPos, k);
        }
        const hold = this.chalRun && this.chalRun.camHold;
        if (hold) { cam.position.copy(hold); cam.lookAt(p.pos.x, p.pos.y + 0.6, p.pos.z); }
        else {
          if (this.chalRun) cyPos = this.chalRun.camClamp(cx, cyPos, cz);
          cam.position.set(cx, cyPos, cz);
          cam.lookAt(p.pos.x - sy * 6, this.camFocusY + 0.9, p.pos.z - cy * 6);
        }
      }
      // shake
      const thr = p.th.B * 0.6 + (p.th.L + p.th.R) * 0.2;
      const sh = (this.settings.shake ? thr * 0.05 : 0) + this.shake * 0.35;
      if (sh > 0.001) { cam.position.x += (Math.random() - 0.5) * sh; cam.position.y += (Math.random() - 0.5) * sh; cam.position.z += (Math.random() - 0.5) * sh; }
      this.shake = Math.max(0, this.shake - realDt * 2.5);
      const fov = (mode === 2 ? 72 : 60) + Math.min(28, p.speed * 0.17) + p.th.B * 6;
      cam.fov = G.damp(cam.fov, fov, 4, realDt);
      cam.updateProjectionMatrix();
      if (this.radial) this.radial.uniforms.uAmount.value = G.clamp((p.speed - 45) / 90, 0, 1) * 0.045 + p.th.B * 0.03;
    }

    render() {
      // one of the six sides per frame, all six from the same spot: all at once is as much work as a whole frame
      if (this.reflCam && !this.perf.opt.noRefl) {
        const r = this.renderer, grp = this.playerModel.group, sm = r.shadowMap, au = sm.autoUpdate, k = this.reflN++ % 6;
        grp.visible = false; sm.autoUpdate = false;
        if (k === 0) { this.reflCam.position.copy(grp.position).y += 0.9; this.reflCam.updateMatrixWorld(); }
        if (this.reflN === 1) this.reflCam.update(r, this.scene);
        else {
          const was = r.getRenderTarget(); r.setRenderTarget(this.reflRT, k); r.render(this.scene, this.reflCam.children[k]); r.setRenderTarget(was);
          if (k === 5) this.reflRT.texture.needsPMREMUpdate = true; // the set is complete: show it
        }
        grp.visible = true; sm.autoUpdate = au;
      }
      if (this.airPass) this.airPass.enabled = !this.perf.look.noAir && !this.chalRun;
      if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    }
  }

  const NO_INPUT = { steer: 0, throttle: 0, brake: 0, handbrake: false, jump: false, thrL: false, thrR: false, boost: false, pitch: 0, rollAir: 0 };

  G.boot = function () {
    const game = (G.game = new Game());
    game.boot().catch((e) => { console.error(e); $('load-text').textContent = 'Error: ' + e.message; });
  };
})();
