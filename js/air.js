/* Contact shadows (ambient occlusion) and haze, for tracks with realistic surfaces on HIGH and ULTRA (see docs/graphics/README.md).
   Both come from the depth of the finished picture, so nothing is drawn twice:
   1. at half size: how closed in each spot is (R), how much sun reaches the eye past the rocks (G), distance (B)
   2. the same, smoothed without crossing edges
   3. full size: darkens the corners, lays dusty air over the distance, thicker near the ground and bright towards the sun */
(function () {
  const G = window.G, T = window.THREE;

  // per track. ground: height of the desert floor; thick: per metre at that height; fall: metres up to a third of it
  const AIR = { canyon: { ground: 0, thick: 0.0011, fall: 38, dust: 0xe2b48c }, atitlan: { ground: 0, thick: 0.00022, fall: 150, dust: 0xb4cde4 }, alps: { ground: 10, thick: 0.0002, fall: 130, dust: 0xc6d4ec }, fjord: { ground: 0, thick: 0.00034, fall: 110, dust: 0xbcc8d0 }, city: { ground: 0, thick: 0.0007, fall: 60, dust: 0xb8b4b0 }, highway: { ground: 0, thick: 0.00055, fall: 70, dust: 0xc8a498 }, skyway: { ground: 0, thick: 0.0005, fall: 60, dust: 0xd8ac8c }, isle: { ground: 0, thick: 0.00034, fall: 120, dust: 0xd9b9a0 } };
  G.airFor = (theme, Q) => (Q.level >= 4 && AIR[theme]) || null;

  const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const DEPTH = `
    uniform sampler2D tDepth; uniform vec2 uNF, uTan; varying vec2 vUv;
    float far(vec2 uv){ float d = texture2D(tDepth, uv).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
    vec3 at(vec2 uv){ vec2 sz = vec2(textureSize(tDepth, 0)); uv = (floor(clamp(uv, 0.0, 0.9999) * sz) + 0.5) / sz; float z = far(uv); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }`;

  const LOOK = `
    uniform vec2 uPx; uniform vec3 uSunUv; uniform float uAo;
    ${DEPTH}
    void main(){
      vec3 p = at(vUv); float z = -p.z, ao = 1.0, ray = 0.0;
      float n0 = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
      if (uAo > 0.0 && z < 170.0) {
        // the surface's direction, from the nearer neighbour on each side so edges stay sharp
        vec3 r = at(vUv + vec2(uPx.x, 0.0)) - p, l = p - at(vUv - vec2(uPx.x, 0.0)), u = at(vUv + vec2(0.0, uPx.y)) - p, d = p - at(vUv - vec2(0.0, uPx.y));
        vec3 n = normalize(cross(vUv.x < uPx.x || (vUv.x < 1.0 - uPx.x && abs(r.z) < abs(l.z)) ? r : l, vUv.y < uPx.y || (vUv.y < 1.0 - uPx.y && abs(u.z) < abs(d.z)) ? u : d));
        float R = mix(1.8, 7.0, smoothstep(8.0, 90.0, z)), span = min(R / (z * uTan.y * 2.0), 0.16), sum = 0.0;
        for (int i = 0; i < 12; i++) {
          float k = (float(i) + 0.5 + n0 * 0.5) / 12.0, a = n0 * 6.2832 + float(i) * 2.39996;
          vec3 v = at(vUv + vec2(cos(a) * uTan.y / uTan.x, sin(a)) * span * pow(k, 1.4)) - p; float q = dot(v, v);
          float f = max(0.0, 1.0 - q / (R * R)); sum += f * max(0.0, dot(v, n) - 0.0015 * z - 0.02) / sqrt(q + 0.0004);
        }
        ao = mix(clamp(1.0 - sum / 12.0 * 3.4, 0.0, 1.0), 1.0, smoothstep(90.0, 170.0, z));
      }
      if (uSunUv.z > 0.0) { // walk towards the sun, counting open sky
        vec2 s = (uSunUv.xy - vUv) / 14.0, q = vUv + s * n0;
        for (int i = 0; i < 14; i++) { if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) ray += step(0.99999, texture2D(tDepth, q).r) * (1.0 - float(i) / 20.0); q += s; }
        ray = ray / 9.4 * uSunUv.z * smoothstep(1.3, 0.1, length((uSunUv.xy - vUv) * vec2(uTan.x / uTan.y, 1.0)));
      }
      gl_FragColor = vec4(ao, ray, min(z, 4000.0), 1.0);
    }`;

  const SMOOTH = `
    uniform sampler2D tA; uniform vec2 uPx; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tA, vUv); vec2 s = vec2(0.0); float w = 0.0;
      for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
        vec4 t = texture2D(tA, vUv + (vec2(float(x), float(y)) - 1.5) * uPx); float k = 1.0 / (0.02 + abs(t.b - c.b) / c.b); s += t.rg * k; w += k; }
      gl_FragColor = vec4(s / w, c.b, 1.0);
    }`;

  const MIX = `
    uniform sampler2D tDiffuse, tA; uniform vec2 uPx; uniform vec3 uDust, uSunCol, uSun, uFog; uniform mat3 uCam; uniform float uEye, uThick, uFall, uAir, uAo;
    ${DEPTH}
    void main(){
      vec4 c = texture2D(tDiffuse, vUv); vec3 p = at(vUv); float z = -p.z;
      vec2 a = vec2(0.0); float w = 0.0; // from half size: only from spots as far away as this one
      for (int i = 0; i < 4; i++) { vec4 t = texture2D(tA, vUv + (vec2(float(i - i / 2 * 2), float(i / 2)) - 0.5) * uPx); float k = 1.0 / (0.01 + abs(t.b - min(z, 4000.0)) / z); a += t.rg * k; w += k; }
      a /= w;
      float lum = dot(c.rgb, vec3(0.3, 0.6, 0.1));
      if (uAo > 0.0) c.rgb *= mix(vec3(1.0), pow(vec3(a.r), vec3(0.92, 1.0, 1.06)), uAo * (1.0 - smoothstep(0.8, 1.6, lum))); // lamps are not darkened
      float len = length(p); vec3 d = uCam * (p / len); len = min(len, 2600.0);
      float h = d.y * len / uFall, t = uThick * exp(-max(uEye, -20.0) / uFall) * len * (abs(h) > 0.001 ? (1.0 - exp(-clamp(h, -6.0, 40.0))) / clamp(h, -6.0, 40.0) : 1.0);
      float k = (1.0 - exp(-max(0.0, t - 0.03))) * uAir, s = max(dot(d, uSun), 0.0);
      vec3 air = mix(uFog, uDust, 0.42) + uSunCol * (0.1 * pow(s, 4.0) + 0.25 * pow(s, 24.0));
      c.rgb = mix(c.rgb, air, min(k, 0.72));
      c.rgb += uSunCol * a.g * 0.22 * uAir;
      gl_FragColor = c;
    }`;

  // sits in the EffectComposer right after the scene. Needs the composer's targets to keep their depth
  G.AirPass = class {
    constructor(game, set) {
      this.game = game; this.set = set; this.enabled = true; this.needsSwap = true; this.clear = false; this.renderToScreen = false; this.air = 1;
      const c = game.composer; for (const rt of [c.renderTarget1, c.renderTarget2]) rt.depthTexture = new T.DepthTexture(rt.width, rt.height);
      const half = () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      this.a = half(); this.b = half();
      const V = () => ({ value: null }), nf = { value: new T.Vector2() }, tan = { value: new T.Vector2() }, px = { value: new T.Vector2() }, depth = V(), ao = { value: 1 };
      const mat = (fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
      this.look = mat(LOOK, { tDepth: depth, uNF: nf, uTan: tan, uPx: px, uAo: ao, uSunUv: { value: new T.Vector3() } });
      this.smooth = mat(SMOOTH, { tA: { value: this.a.texture }, uPx: px });
      this.mix = mat(MIX, { tDepth: depth, uNF: nf, uTan: tan, uPx: px, uAo: ao, tDiffuse: V(), tA: { value: this.b.texture }, uDust: { value: new T.Color() }, uFog: { value: new T.Color() }, uSunCol: { value: new T.Color() },
        uSun: { value: new T.Vector3() }, uCam: { value: new T.Matrix3() }, uEye: { value: 0 }, uThick: { value: set.thick }, uFall: { value: set.fall }, uAir: { value: 1 } });
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.look); this.quad.frustumCulled = false; this.scene = new T.Scene(); this.scene.add(this.quad); this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.v = new T.Vector3(); this.setSize(c.renderTarget1.width, c.renderTarget1.height);
    }
    setSize(w, h) { const x = Math.max(1, w >> 1), y = Math.max(1, h >> 1); this.a.setSize(x, y); this.b.setSize(x, y); this.look.uniforms.uPx.value.set(1 / x, 1 / y); }
    draw(r, m, to) { this.quad.material = m; r.setRenderTarget(to); r.render(this.scene, this.cam); }
    render(r, write, read, dt) {
      const g = this.game, cam = g.camera, M = this.mix.uniforms, L = this.look.uniforms, tr = g.track, sun = g.city.sunDir, light = g.city.sun, v = this.v;
      // no dusty sunlit air inside a tunnel: it clears on the way in
      const inside = g.state !== 'menu' && tr.roof && tr.roofAt(g.player.near.s) > 0 && cam.position.y < tr.heightAt(g.player.near.s) + 9;
      this.air += ((inside ? 0.12 : 1) - this.air) * 0.06;
      L.tDepth.value = read.depthTexture; L.uNF.value.set(cam.near, cam.far); const t = Math.tan(cam.fov * Math.PI / 360); L.uTan.value.set(t * cam.aspect, t);
      v.copy(cam.position).addScaledVector(sun, 1000).project(cam); const ahead = v.z < 1 && Math.max(Math.abs(v.x), Math.abs(v.y)) < 1.8;
      cam.getWorldDirection(this.v2 || (this.v2 = new T.Vector3())); const face = this.v2.dot(sun);
      L.uSunUv.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, ahead && face > 0.2 ? Math.min(1, (face - 0.2) * 3) : 0);
      M.tDiffuse.value = read.texture; M.uCam.value.setFromMatrix4(cam.matrixWorld); M.uEye.value = cam.position.y - this.set.ground; M.uAir.value = this.air;
      M.uSun.value.copy(sun); M.uSunCol.value.copy(light.color).multiplyScalar(Math.min(1.2, light.intensity * 0.35));
      M.uFog.value.copy(g.scene.fog.color); const b = M.uFog.value; M.uDust.value.set(this.set.dust).multiplyScalar(Math.max(b.r, b.g, b.b)); // no brighter than the time of day
      const auto = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false;
      this.draw(r, this.look, this.a); this.draw(r, this.smooth, this.b); this.draw(r, this.mix, this.renderToScreen ? null : write);
      r.autoClear = auto; r.shadowMap.autoUpdate = sh;
    }
    dispose() { this.a.dispose(); this.b.dispose(); for (const m of [this.look, this.smooth, this.mix]) m.dispose(); this.quad.geometry.dispose(); }
  };
})();
