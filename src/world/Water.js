import * as THREE from 'three';
import { hash2 } from './noise.js';

/* One world-space water shader shared by sea, lakes and rivers. Depth is measured from each surface down to the bed height stored in a
   camera-following mask, so shorelines match the real terrain anywhere in the endless world. */
const WATER_VS = `attribute float aLevel; uniform float uLevel; varying vec3 vWorld; varying float vWaterY;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vWaterY = uLevel + aLevel; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const WATER_FS = `uniform sampler2D uWave, uMask;
uniform vec3 uCam, uSunDir, uSunCol, uSky, uSkyTop, uFog, uShallow, uDeep, uFoam;
uniform vec2 uWind, uMaskOrigin; uniform float uTime, uFogFar, uOpacity, uMaskSize, uWindSpeed, uSunUp;
varying vec3 vWorld; varying float vWaterY;
void main(){
  vec2 p = vWorld.xz, muv = (p - uMaskOrigin) / uMaskSize;
  bool inMask = muv.x > 0.0 && muv.y > 0.0 && muv.x < 1.0 && muv.y < 1.0;
  vec4 mask = texture2D(uMask, clamp(muv, 0.001, 0.999));
  float bed = inMask ? mask.b * 200.0 - 100.0 : -100.0;
  float below = max(vWaterY - bed, 0.0), rough = inMask ? mask.r : 0.8;
  float dist = length(uCam - vWorld);
  vec3 viewDir = (uCam - vWorld) / max(dist, 0.01);
  // three wave layers at different scales and headings; the choppiness follows the wind
  vec4 w1 = texture2D(uWave, p / 71.0 + uWind * uTime * 0.0050), w2 = texture2D(uWave, p / 29.0 - uWind.yx * uTime * 0.0034), w3 = texture2D(uWave, p / 11.0 + vec2(uWind.y, -uWind.x) * uTime * 0.0060);
  float chop = 0.35 + clamp(uWindSpeed / 14.0, 0.0, 1.0) * 0.9;
  vec2 slope = ((w1.xy - 0.5) * 2.0 + (w2.xy - 0.5) * 1.4 * chop + (w3.xy - 0.5) * 0.6 * chop);
  float far = smoothstep(250.0, 3500.0, dist);
  slope *= (1.0 - 0.8 * far) * (below < 0.6 ? 0.4 + below * 1.0 : 1.0);   // fine ripples fade with distance, and die out in the swash zone
  vec3 N = normalize(vec3(slope.x * 0.55, 1.0, slope.y * 0.55));
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, viewDir), 0.0), 5.0);
  // Beer-Lambert absorption: red goes first, so shallows are clear turquoise and depth is deep blue
  vec3 absorb = exp(-vec3(0.34, 0.075, 0.042) * below * 0.55);
  vec3 body = mix(uDeep, uShallow, absorb.g) * mix(vec3(1.0), absorb * 1.15 + 0.1, 0.25) * uSunUp;
  vec3 R = reflect(-viewDir, N); float ry = max(R.y, 0.0);
  vec3 sky = mix(uSky, uSkyTop, pow(ry, 0.55));
  vec3 col = mix(body, sky, fres * 0.92);
  vec3 H = normalize(uSunDir + viewDir); float nh = max(dot(N, H), 0.0);
  col += uSunCol * (pow(nh, 220.0) * 2.4 + pow(nh, 24.0) * 0.07) * (1.0 - 0.7 * far);              // sun glitter and glow path
  // foam: breaking line at the shore that pulses with the swell, plus wind-driven whitecaps on tall crests in deep water
  float swell = 0.5 + 0.5 * sin(uTime * 0.9 - below * 0.55 + p.x * 0.011 + p.y * 0.007);
  float shore = (1.0 - smoothstep(0.0, 2.2 + 2.6 * swell, below)) * (0.45 + 0.55 * rough);
  float crest = smoothstep(0.72 - 0.25 * clamp(uWindSpeed / 16.0, 0.0, 1.0), 0.95, w1.a * 0.55 + w2.a * 0.45) * smoothstep(3.0, 9.0, below) * clamp((uWindSpeed - 4.0) / 8.0, 0.0, 1.0) * (1.0 - far);
  float foam = clamp(shore * (0.55 + 0.45 * w3.a) + crest * 0.8, 0.0, 1.0);
  col = mix(col, uFoam * (0.35 + 0.65 * uSunUp), foam * 0.85);
  col = mix(col, uFog, clamp(dist / uFogFar, 0.0, 1.0) * 0.8);
  // shallow water shows the sea bed: opacity grows with depth, but never below a floor so the surface stays visible
  float a = clamp(uOpacity * (0.2 + 0.8 * (1.0 - exp(-below * 0.22))) + fres * 0.35 + foam * 0.6, 0.0, 1.0);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Tileable wave normal map; alpha carries wave height (sharpened crests) for whitecaps. */
function waveTexture(size = 256) {
  const waves = [[3, 1, 0.50], [-2, 3, 0.34], [5, 2, 0.22], [1, -6, 0.16], [7, 5, 0.1], [-9, 4, 0.07], [11, -8, 0.05]].map(([kx, kz, a], i) => ({ kx, kz, a, ph: hash2(kx, kz, 3 + i) * 6.283 }));
  const h = new Float32Array(size * size), d = new Uint8Array(size * size * 4), W = i => (i + size) % size;
  let lo = 1e9, hi = -1e9;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0; for (const w of waves) { const s = Math.sin((x * w.kx + y * w.kz) / size * 6.2832 + w.ph); v += w.a * (Math.exp(s * 1.1) - 1.3); } // smooth but peaky crests, broad troughs
    h[y * size + x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = h[y * size + W(x + 1)] - h[y * size + W(x - 1)], dy = h[W(y + 1) * size + x] - h[W(y - 1) * size + x], o = (y * size + x) * 4, k = size / 64;
    d[o] = 128 + 127 * Math.max(-1, Math.min(1, -dx * k * 0.5)); d[o + 1] = 128 + 127 * Math.max(-1, Math.min(1, -dy * k * 0.5)); d[o + 2] = 255; d[o + 3] = 255 * (h[y * size + x] - lo) / (hi - lo);
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/**
 * Bed-height mask that follows the camera: R = shoreline roughness, B = ground height (-100..100 m). Re-baked a few rows per frame into a
 * back buffer whenever the camera leaves the middle of the current window, then swapped in.
 */
export class WaterMask {
  constructor(T, { res = 512, span = 16000 } = {}) {
    this.T = T; this.res = res; this.span = span; this.origin = new THREE.Vector2(1e9, 1e9);
    this.data = new Uint8Array(res * res * 4); this.back = new Uint8Array(res * res * 4); this.job = null;
    this.tex = new THREE.DataTexture(this.data, res, res, THREE.RGBAFormat); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false;
  }
  start(cx, cz) { const s = this.span; this.job = { ox: Math.round((cx - s / 2) / 250) * 250, oz: Math.round((cz - s / 2) / 250) * 250, row: 0 }; }
  /** Bake `rows` more rows of the pending window; returns true when a new window was swapped in. */
  step(rows) {
    const j = this.job; if (!j) return false; const { res, span, T, back } = this, st = span / (res - 1);
    for (let n = 0; n < rows && j.row < res; n++, j.row++) for (let i = 0; i < res; i++) {
      const h = T.heightAt(j.ox + i * st, j.oz + j.row * st), o = (j.row * res + i) * 4;
      back[o] = (0.65 + 0.35 * hash2(i * 0.37 + j.ox, j.row * 0.37 + j.oz, 11)) * 255; back[o + 1] = 0; back[o + 2] = (Math.min(100, Math.max(-100, h)) + 100) / 200 * 255; back[o + 3] = 255;
    }
    if (j.row < res) return false;
    this.data.set(back); this.tex.needsUpdate = true; this.origin.set(j.ox, j.oz); this.job = null; return true;
  }
  /** Keep the window centred on the camera. The first window is baked synchronously (`prime`). */
  follow(cam, rows = 12, prime = false) {
    const cx = this.origin.x + this.span / 2, cz = this.origin.y + this.span / 2;
    if (!this.job && (Math.abs(cam.x - cx) > this.span * 0.16 || Math.abs(cam.z - cz) > this.span * 0.16)) this.start(cam.x, cam.z);
    return this.step(prime ? this.res : rows);
  }
}

export class Water {
  constructor(T, group) {
    this.T = T; this.group = group; this.mats = []; this.wave = waveTexture(); this.mask = new WaterMask(T);
    this.mask.start(0, 0); this.mask.step(this.mask.res); // starts centred on the core map; follows the camera once flying
    this.sea = this.makeSea(); this.buildLakes(); this.buildRivers();
  }
  material(opacity, shallow, deep, level = 0) {
    const m = new THREE.ShaderMaterial({ vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      uniforms: { uWave: { value: this.wave }, uMask: { value: this.mask.tex }, uMaskOrigin: { value: this.mask.origin }, uMaskSize: { value: this.mask.span }, uLevel: { value: level }, uCam: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color(0x8cbcf0) }, uSkyTop: { value: new THREE.Color(0x3a78c8) }, uFog: { value: new THREE.Color(0x8cbcf0) },
        uShallow: { value: new THREE.Color(shallow) }, uDeep: { value: new THREE.Color(deep) }, uFoam: { value: new THREE.Color(0xf2fbff) }, uSunUp: { value: 1 },
        uWind: { value: new THREE.Vector2(1, 0) }, uWindSpeed: { value: 4 }, uTime: { value: 0 }, uFogFar: { value: 30000 }, uOpacity: { value: opacity } } });
    this.mats.push(m); return m;
  }
  withLevel(geo, level) { geo.setAttribute('aLevel', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(level), 1)); return geo; }
  makeSea() {
    this.seaMat = this.material(0.95, 0x39b6c4, 0x0a3b62);
    const sea = new THREE.Mesh(this.withLevel(new THREE.PlaneGeometry(90000, 90000, 1, 1).rotateX(-Math.PI / 2), 0), this.seaMat); sea.renderOrder = 1; sea.frustumCulled = false; this.group.add(sea);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a3050 })); this.floor.position.y = -77.5; this.floor.frustumCulled = false; this.group.add(this.floor);
    return sea;
  }
  buildLakes() {
    this.lakeMat = this.material(0.97, 0x2fa8b4, 0x0b4c70);
    for (const l of this.T.lakes) { const m = new THREE.Mesh(this.withLevel(new THREE.CircleGeometry(l.r * 1.3, 40).rotateX(-Math.PI / 2), l.level), this.lakeMat); m.position.set(l.x, l.level, l.z); m.renderOrder = 1; this.group.add(m); }
  }
  buildRivers() {
    this.riverMat = this.material(0.97, 0x4fb2b8, 0x105776);
    for (const pts of this.T.rivers) {
      const pos = [], levels = [], idx = [];
      pts.forEach((p, i) => { const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)], tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1, px = -tz / l, pz = tx / l, w = p.w * 0.95;
        pos.push(p.x + px * w, p.y + 0.05, p.z + pz * w, p.x - px * w, p.y + 0.05, p.z - pz * w); levels.push(p.y + 0.05, p.y + 0.05);
        if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aLevel', new THREE.Float32BufferAttribute(levels, 1)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.riverMat); m.renderOrder = 1; this.group.add(m);
    }
  }
  /** Feed sun, sky, fog, camera and wind to every water material; keep the sea plane under the camera. */
  update(dt, e) {
    const env = e?.env, cam = e?.camera?.position;
    if (cam) { this.sea.position.set(cam.x, 0, cam.z); this.floor.position.x = cam.x; this.floor.position.z = cam.z; this.mask.follow(cam); }
    for (const m of this.mats) {
      const u = m.uniforms; u.uTime.value += dt;
      if (cam) u.uCam.value.copy(cam);
      if (env) {
        u.uSunDir.value.copy(env.sunDir); u.uSunCol.value.copy(env.sunColor); u.uSky.value.copy(env.sky); u.uSkyTop.value.copy(env.skyMat.uniforms.uTop.value);
        u.uSunUp.value = Math.min(1, Math.max(0.06, env.sunDir.y * 2 + 0.15)) * (1 - 0.5 * env.night);
        if (e.scene?.fog) { u.uFog.value.copy(e.scene.fog.color); u.uFogFar.value = e.scene.fog.far; }
        const r = env.wind.from * Math.PI / 180; u.uWind.value.set(Math.sin(r), -Math.cos(r)); u.uWindSpeed.value = env.wind.speed + (env.weather === 'overcast' ? 3 : env.weather === 'cloudy' ? 1.5 : 0);
      }
    }
  }
  dispose() { for (const m of this.mats) m.dispose(); this.wave.dispose(); this.mask.tex.dispose(); }
}
