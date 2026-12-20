import * as THREE from 'three';
import { hash2, mulberry32, smooth } from '../noise.js';

const SPACING = 1.7, RADIUS = 58, MAX = 4200, ACTIVE_AGL = 80, MOVE = 10;
const _M = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);

/** Alpha-cut blade texture: a fan of blades in grey, tinted per instance. */
function bladeTexture(w = 32, h = 64) {
  const d = new Uint8Array(w * h * 4), rnd = mulberry32(5);
  for (let b = 0; b < 9; b++) {
    const x0 = (b + 0.5) / 9 * w + (rnd() - 0.5) * 3, lean = (rnd() - 0.5) * 0.7, len = h * (0.55 + rnd() * 0.45), tone = 150 + rnd() * 105;
    for (let y = 0; y < len; y++) {
      const t = y / len, cx = x0 + lean * t * t * w * 0.5, half = (1 - t) * 1.6 + 0.2;
      for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) if (x >= 0 && x < w && Math.abs(x - cx) <= half) { const o = ((h - 1 - y) * w + x) * 4; d[o] = d[o + 1] = d[o + 2] = tone * (0.55 + 0.45 * t); d[o + 3] = 255; }
    }
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/**
 * Grass tufts scattered on a world-anchored lattice around the camera, only while the viewer is low (landing, taxiing, on foot).
 * The lattice is hashed in world coordinates, so tufts stay put as the window slides; the window re-centres every MOVE metres.
 */
export class GroundCover {
  constructor(T, group, clock) {
    this.T = T; this.clock = clock; this.cx = 1e9; this.cz = 1e9; this.t = 0; this.map = bladeTexture();
    const g = new THREE.BufferGeometry(), quad = (a) => { const c = Math.cos(a), s = Math.sin(a), w = 0.55; return [[-w * c, 0, -w * s, 0, 1], [w * c, 0, w * s, 1, 1], [w * c, 0.7, w * s, 1, 0], [-w * c, 0.7, -w * s, 0, 0]]; };
    const v = [...quad(0), ...quad(Math.PI / 2), ...quad(Math.PI / 4)], pos = [], uv = [], nor = [], idx = [];
    v.forEach((p, i) => { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); nor.push(0, 1, 0); if (i % 4 === 3) { const b = i - 3; idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2); } }); // up-pointing normals: lit like the ground, no hard faces
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({ map: this.map, alphaTest: 0.5, roughness: 1 }); // both windings are in the geometry, so front-face culling keeps the upward normals correct
    mat.onBeforeCompile = (s) => { // gentle wind sway, phase from each tuft's position
      s.uniforms.uTime = clock; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.9; transformed.x += sin(uTime * 2.1 + ph) * 0.09 * position.y; transformed.z += cos(uTime * 1.7 + ph * 1.3) * 0.06 * position.y;`);
    };
    this.mesh = new THREE.InstancedMesh(g, mat, MAX); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.receiveShadow = true; group.add(this.mesh);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  }
  /** Re-scatter the lattice window around (cx, cz). Returns the number of tufts. */
  scatter(cx, cz) {
    const T = this.T, m = this.mesh; let n = 0;
    const i0 = Math.floor((cx - RADIUS) / SPACING), i1 = Math.floor((cx + RADIUS) / SPACING), j0 = Math.floor((cz - RADIUS) / SPACING), j1 = Math.floor((cz + RADIUS) / SPACING);
    for (let j = j0; j <= j1 && n < MAX; j++) for (let i = i0; i <= i1 && n < MAX; i++) {
      const r1 = hash2(i, j, 91), r2 = hash2(i, j, 92), r3 = hash2(i, j, 93), x = (i + r1) * SPACING, z = (j + r2) * SPACING, d = Math.hypot(x - cx, z - cz);
      if (d > RADIUS) continue; const fade = 1 - smooth(RADIUS * 0.6, RADIUS, d); if (r3 > 0.55 + 0.4 * fade) continue; // thins out with distance
      const h = T.heightAt(x, z); if (h < 2.6 || T.cleared(x, z)) continue;
      const sl = T.slopeAt(x, z); if (sl > 0.55 || h > 700) continue;
      const c = T.climateAt(x, z, h), dry = Math.min(1, c.arid * 1.2 + smooth(450, 700, h) * 0.5), patch = 0.5 + 0.5 * T.noise.n2(x * 0.05, z * 0.05);
      if (T.nearRiver(x, z) && h < 5) continue; if (c.arid > 0.75 && r3 > 0.12) continue; // deserts keep only a few scrubby tufts
      const s = (0.55 + 0.9 * patch) * (0.6 + 0.8 * r3) * (0.4 + 0.6 * fade) * (1 + 0.4 * c.tropic);
      _q.setFromAxisAngle(UP, r1 * 6.283); _s.set(s * 1.1, s * (0.8 + 0.6 * r2), s * 1.1); _p.set(x, h - 0.05, z); _M.compose(_p, _q, _s); m.setMatrixAt(n, _M);
      _c.setRGB(0.26 + 0.45 * dry + 0.1 * r1, 0.46 - 0.06 * dry + 0.1 * r2 - 0.1 * c.cold, 0.14 + 0.08 * dry); m.setColorAt(n, _c); n++;
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; this.cx = cx; this.cz = cz; return n;
  }
  update(dt, cam) {
    const agl = cam.y - this.T.heightAt(cam.x, cam.z), on = agl < ACTIVE_AGL;
    if (this.mesh.visible !== on) this.mesh.visible = on;
    if (!on || (this.t -= dt) > 0) return; this.t = 0.25;
    if (Math.hypot(cam.x - this.cx, cam.z - this.cz) > MOVE) this.scatter(cam.x, cam.z);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.map.dispose(); this.mesh.parent?.remove(this.mesh); }
}
