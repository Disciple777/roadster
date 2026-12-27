/* Keeps the game smooth on slower devices.
   While racing it watches the frame rate. When it stays low, it offers to optimize; the same switch is in SETTINGS.
   With it on, the game goes down LEVELS one at a time until it runs well, and remembers the level for each track.
   The player's GRAPHICS choice is never overwritten: switching it off brings everything back.
   Only looks change, never the traffic, the physics or the leaderboards. Kept on this device, not in the account. */
(function () {
  const G = window.G, $ = (id) => document.getElementById(id);
  const TIERS = ['potato', 'low', 'medium', 'high', 'ultra'], NAMES = { potato: 'POTATO', low: 'LOW', medium: 'MED', high: 'HIGH', ultra: 'ULTRA' };
  // 1 to 3 apply at once; from 4 on the track is built with the next lower GRAPHICS setting, which needs a reload
  const LEVELS = [
    { res: 1, puffs: 1 },
    { res: 0.85, puffs: 0.8, noRefl: true, noAir: true, noBlur: true },
    { res: 0.7, puffs: 0.5, noRefl: true, noAir: true, noBlur: true, noGlow: true },
    { res: 0.55, puffs: 0.35, noRefl: true, noAir: true, noBlur: true, noGlow: true },
    { res: 0.7, puffs: 0.5, noRefl: true, noAir: true, noBlur: true, noGlow: true, down: 1 },
    { res: 0.6, puffs: 0.35, noRefl: true, noAir: true, noBlur: true, noGlow: true, down: 2 },
  ];
  const SLOW = 45, GOOD = 50, WINDOW = 6000, SETTLE = 4000; // frames per second; milliseconds

  G.Perf = class {
    constructor(game) {
      this.game = game;
      this.S = Object.assign({ on: false, by: {}, no: 0 }, G.store.get('perf', {}));
      this.built = this.tier(); // the setting this page load was built with
      this.asked = false; this.base = 0;
      this.clear(0);
    }
    save() { G.store.set('perf', this.S); }
    get track() { return this.game.settings.track; }
    get level() { return this.S.on ? Math.min(this.max, this.S.by[this.track] || 1) : 0; }
    get max() { return Math.min(5, 3 + Math.max(0, TIERS.indexOf(this.game.settings.quality))); }
    get opt() { return LEVELS[this.level]; }
    tier() { const q = this.game.settings.quality, i = TIERS.indexOf(q); return i < 0 ? 'high' : TIERS[Math.max(0, i - (this.opt.down || 0))]; }
    get look() { return this.level > 3 && this.needsReload ? LEVELS[3] : this.opt; } // still on the heavier track: stay at the lowest
    get needsReload() { return this.tier() !== this.built; }

    // ---------------- what a level changes ----------------
    apply() {
      const g = this.game, o = this.look, r = g.renderer; if (!r) return;
      const pr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, g.Q.pr) * o.res);
      if (Math.abs(pr - r.getPixelRatio()) > 0.001) { r.setPixelRatio(pr); if (g.composer) g.composer.setPixelRatio(pr); }
      if (g.bloom) g.bloom.enabled = !o.noGlow;
      if (g.radial) g.radial.enabled = !o.noBlur;
      if (g.fx) g.fx.rate = g.Q.particles / 4500 * o.puffs;
      if (g.reflRT && g.playerModel) g.carReflections(g.playerModel);
      this.draw();
    }
    setOn(on) {
      this.S.on = on; this.S.by = on && this.fps && this.fps < 30 ? { [this.track]: 2 } : {}; this.asked = true; this.base = this.fps || 0;
      if (!on) this.S.no = 2; // switched off by hand: don't bring it up again
      this.save(); this.apply(); this.clear(performance.now()); this.hide();
      $('reload-note').classList.toggle('hidden', !this.needsReload && !this.game.reloadFor);
    }
    // a new GRAPHICS choice starts over
    reset() { this.S.by = {}; this.S.no = 0; this.save(); this.apply(); }

    // ---------------- measuring ----------------
    clear(now) { this.t0 = now + SETTLE; this.n = 0; this.time = 0; this.min = 1e9; this.top = 0; this.bad = 0; }
    tick(now) {
      const g = this.game, dt = now - (this.last || now), racing = g.state === 'race'; this.last = now;
      if (this.offer && !racing && g.state !== 'countdown') this.show(true); // missed it while driving: it waits in the pause and menu screens
      if (!racing) { this.was = false; return; }
      if (!this.was) { this.was = true; this.clear(now); return; }
      if (now < this.t0 || document.hidden || dt <= 0 || dt > 500) return; // starting up, or one long stop (a tab switch)
      this.n++; this.time += dt; this.min = Math.min(this.min, dt); this.top = Math.max(this.top, dt);
      if (this.time < WINDOW) return;
      const fps = this.n * 1000 / this.time, even = this.top - this.min < 6; this.fps = fps;
      this.n = 0; this.time = 0; this.min = 1e9; this.top = 0;
      if (!this.S.on) {
        this.bad = fps < SLOW ? this.bad + 1 : 0;
        if (this.bad >= 2 && !this.asked && this.S.no < 2) { this.asked = true; this.offer = Math.round(fps); this.show(false); }
        return;
      }
      if (fps >= GOOD || this.needsReload) return;
      // a rock-steady 30 that nothing improves is the device holding it there (a battery saver), not the game
      if (this.level === 3 && even && this.base && fps < this.base * 1.1) { this.S.on = false; this.S.no = 2; this.save(); this.apply(); g.toast('OPTIMIZING DID NOT HELP: IS BATTERY SAVER ON?', 5000); return; }
      if (this.level >= this.max) return;
      this.S.by[this.track] = this.level < 2 && fps < 30 ? 3 : this.level + 1; // far off: skip one
      this.save(); this.apply(); this.clear(now); this.t0 = now + 1500;
      if (this.needsReload) g.toast('LIGHTER GRAPHICS LOAD WHEN YOU GO BACK TO THE MENU', 4000);
    }
    // back at the menu: a good moment to load the lighter version
    onMenu() { if (this.game.city && this.needsReload && !this.game.net && !this.game.mpGuest) location.reload(); }

    // ---------------- the offer, and the switch in SETTINGS ----------------
    show(stay) {
      let el = $('perf-offer');
      if (!el) {
        el = document.createElement('div'); el.id = 'perf-offer'; el.className = 'perf-offer';
        el.innerHTML = '<p></p><div><button data-y class="primary">OPTIMIZE</button><button data-n>NOT NOW</button></div>';
        document.body.appendChild(el);
        el.querySelector('[data-y]').addEventListener('click', (e) => { e.currentTarget.blur(); this.setOn(true); this.game.toast('OPTIMIZED. YOU CAN CHANGE THIS IN SETTINGS', 3500); });
        el.querySelector('[data-n]').addEventListener('click', (e) => { e.currentTarget.blur(); this.S.no++; this.save(); this.hide(); });
      }
      if (stay && el.classList.contains('open') && this.stay) return;
      el.querySelector('p').textContent = `The game is running slowly here (${this.offer} frames per second). Lower some visual effects to make it smoother?`;
      el.classList.add('open'); this.stay = stay; clearTimeout(this.hideT);
      if (!stay) this.hideT = setTimeout(() => el.classList.remove('open'), 14000);
    }
    hide() { this.offer = 0; clearTimeout(this.hideT); if ($('perf-offer')) $('perf-offer').classList.remove('open'); }
    wire() { const el = $('s-opt'); if (el) el.addEventListener('change', () => this.setOn(el.checked)); this.draw(); }
    draw() {
      const el = $('s-opt'), h = $('s-opthint'); if (!el || !h) return;
      const o = this.look, q = this.game.settings.quality, f = [];
      el.checked = this.S.on;
      if (this.S.on) {
        f.push('resolution ' + Math.round(o.res * 100) + '%'); if (this.game.reflRT) f.push('no live reflections on the car');
        if (this.game.airPass && o.noAir) f.push('no contact shadows or haze');
        if (this.game.bloom && o.noGlow) f.push('no glow'); if (o.puffs < 1) f.push('less smoke');
        if (this.tier() !== q) f.push(`track detail ${NAMES[this.tier()]} instead of ${NAMES[q]}`);
      }
      h.textContent = this.S.on ? `On this track: ${f.join(', ')}. It lowers more while you race if the game is still slow.` : 'Lowers visual effects step by step until the game runs smoothly. Your GRAPHICS choice comes back when you switch it off.';
    }
  };
})();
