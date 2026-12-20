import * as THREE from 'three';
import { smooth, mix, hash2, mulberry32 } from './noise.js';
import { terrainDetail, foliage, installHeightHaze } from './materials.js';
import { Water } from './Water.js';
import { Forest } from './vegetation/Forest.js';
import { GroundCover } from './vegetation/GroundCover.js';

const CH = 64;                       // grid cells per chunk side (LOD0)
const LOD_DIST = [1900, 4300, 9500]; // chunk-distance thresholds for LOD1..3
const SKIRT = 40;                    // metres; hides cracks between LODs
const ckey = (cx, cz) => (cx + 4096) * 8192 + (cz + 4096); // chunk coordinates are unbounded: the world continues past the core map
const DEEP_SKIP = -68;               // chunks entirely below this are open ocean: the sea floor plane covers them
const col = (h) => new THREE.Color(h);
const P = {
  sandShallow: col(0xe2d3a0), turq: col(0x3bb0b0), mid: col(0x1d78a6), deep: col(0x0a3558), foam: col(0xf4fbff),
  beach: col(0xe3d7a9), wet: col(0xb9aa7c), grassA: col(0x6f9a43), grassB: col(0x8aa851), dry: col(0xa7a85a),
  forestA: col(0x2c5a2b), forestB: col(0x3b6a2f), pine: col(0x1f4a30), rock: col(0x7b7468), scree: col(0x948d82), snow: col(0xf3f6f8), mud: col(0x7c6a4c),
  wheat: col(0xcfb862), green: col(0x80ab48), plow: col(0x8a6a47), pale: col(0xb9c46f),
  sandA: col(0xd2b87a), sandB: col(0xc39a62), tundraA: col(0x7d8764), tundraB: col(0x9a9a7c), lush: col(0x3f8f2c),
};
const FIELD = [P.wheat, P.green, P.plow, P.pale, P.green, P.wheat];
const _c = new THREE.Color();
// Scratch used while filling tree instance buffers (reused across chunks).
const _M = new THREE.Matrix4(), _qT = new THREE.Quaternion(), _sT = new THREE.Vector3(), _pT = new THREE.Vector3(), _cc = new THREE.Color(), _UP = new THREE.Vector3(0, 1, 0);

/** Tileable greyscale detail texture (no canvas needed, so it also works headless). */
function detailTexture(size = 256) {
  const d = new Uint8Array(size * size * 4), v = (x, y, s) => hash2(((x % size) + size) % size, ((y % size) + size) % size, s);
  const val = (x, y, f, s) => { const g = size / f, gx = x / g, gy = y / g, x0 = Math.floor(gx), y0 = Math.floor(gy), tx = gx - x0, ty = gy - y0, w = (a, b) => v(a * 1, b * 1, s); const a = w(x0 % f, y0 % f), b = w((x0 + 1) % f, y0 % f), c = w(x0 % f, (y0 + 1) % f), e = w((x0 + 1) % f, (y0 + 1) % f); const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty); return mix(mix(a, b, sx), mix(c, e, sx), sy); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = val(x, y, 4, 1) * 0.35 + val(x, y, 16, 2) * 0.3 + val(x, y, 64, 3) * 0.2 + hash2(x, y, 4) * 0.15, g = Math.round(255 * (0.72 + 0.28 * n)), o = (y * size + x) * 4;
    d[o] = d[o + 1] = d[o + 2] = g; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function merge(parts) {
  const pos = [], nor = [], idx = []; let base = 0;
  for (const g0 of parts) { const g = g0, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); } if (g.index) for (const i of g.index.array) idx.push(base + i); else for (let i = 0; i < p.count; i++) idx.push(base + i); base += p.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); m.setIndex(idx); return m;
}

/** Streams terrain chunks around the camera with 4 LODs, plus sea, lakes, rivers and instanced forests near the viewer. */
export class TerrainRenderer {
  constructor(T, scene, opts = {}) {
    this.T = T; this.scene = scene; this.col = opts.colliders ?? null; this.group = new THREE.Group(); scene.add(this.group); this.n = Math.round(T.N / CH); this.chunks = new Map(); this.viewChunks = opts.viewChunks ?? 11; this.treeQueue = []; this.job = null; this.tick = 0; this.trees = opts.trees !== false;
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, map: detailTexture() });
    terrainDetail(this.mat); this.clock = { value: 0 };
    installHeightHaze(); this.water = new Water(T, this.group);
    this.forest = new Forest(T, this.group, { colliders: this.col, clock: this.clock, exclude: (x, z) => T.cleared(x, z) });
    this.cover = new GroundCover(T, this.group, this.clock);
  }

  /* ---------- colour ---------- */
  colorAt(x, z, h, slope, out) {
    const T = this.T, nz = T.noise;
    if (h < 0.1) { // seabed seen through the translucent sea surface
      const d = -h;
      if (d < 5) out.copy(P.sandShallow).lerp(P.turq, smooth(0.3, 5, d)); else if (d < 22) out.copy(P.turq).lerp(P.mid, smooth(5, 22, d)); else out.copy(P.mid).lerp(P.deep, smooth(22, 70, d));
      out.lerp(P.foam, (1 - smooth(0.2, 1.4, d)) * 0.8 * (0.6 + 0.4 * nz.n2(x * 0.05, z * 0.05)));
      return out;
    }
    const n = nz.fbm(x * 0.004, z * 0.004, 2) * 0.5 + 0.5, n2 = nz.n2(x * 0.03, z * 0.03) * 0.5 + 0.5, forest = T.forestAt(x, z, h, slope), field = T.fieldAt(x, z, h, slope);
    out.copy(P.grassA).lerp(P.grassB, n); out.lerp(P.dry, smooth(0.55, 0.9, n2) * 0.4 + smooth(120, 420, h) * 0.3);
    const cl = T.climateAt(x, z, h); // generated world: desert, tundra and jungle ground colours (the core map is temperate)
    if (cl.arid > 0.01) out.lerp(_c.copy(P.sandA).lerp(P.sandB, n2), Math.min(1, cl.arid * 1.15) * 0.95);
    if (cl.cold > 0.01) out.lerp(_c.copy(P.tundraA).lerp(P.tundraB, n2), cl.cold * 0.85);
    if (cl.tropic > 0.01) out.lerp(P.lush, cl.tropic * 0.6);
    if (field > 0.05) { const a = 0.35, ca = Math.cos(a), sa = Math.sin(a), u = Math.floor((x * ca - z * sa) / 85), v = Math.floor((x * sa + z * ca) / 110); _c.copy(FIELD[Math.floor(hash2(u, v, 5) * FIELD.length)]);
      const rows = 0.94 + 0.07 * (0.5 + 0.5 * Math.sin((x * sa + z * ca) * 0.36)); _c.multiplyScalar(rows); // faint crop rows break up the flat colour patches
      out.lerp(_c, Math.min(1, field * 1.6) * 0.92); }
    if (forest > 0.02) { _c.copy(h > 260 ? P.pine : P.forestA).lerp(P.forestB, n2); out.lerp(_c, Math.min(1, forest * 1.25) * 0.93); }
    if (T.nearRiver(x, z)) out.lerp(P.mud, 0.6);
    out.lerp(P.rock, smooth(0.38, 0.78, slope)); out.lerp(P.scree, smooth(560, 900, h + 60 * (n - 0.5)) * 0.8);
    if (slope > 0.35) out.multiplyScalar(1 + 0.035 * Math.sin(h * 0.11 + n * 5)); // rock strata banding on steep faces
    out.lerp(P.snow, smooth(820, 980, h + 90 * (n2 - 0.5) + 520 * cl.cold) * (1 - smooth(0.7, 1.15, slope)));
    if (h < 3.4) out.lerp(P.beach, 1 - smooth(1.2, 3.4, h)); if (h < 1) out.lerp(P.wet, 1 - smooth(0.1, 1, h));
    return out;
  }

  /* ---------- chunk meshes ---------- */
  buildChunk(cx, cz, lod) {
    const T = this.T, step = 1 << lod, n = CH / step, V = n + 1, i0 = cx * CH, j0 = cz * CH, cell = T.cell, half = T.half;
    const core = cx >= 0 && cz >= 0 && cx < this.n && cz < this.n, tile = !core && T.tiles ? T.tiles.tile(cx, cz) : null; // outer chunks sample one cached tile
    if (tile) { let top = -1e9; for (let i = 0; i < tile.length; i++) if (tile[i] > top) top = tile[i]; if (top < DEEP_SKIP) return null; }
    const gh = (gi, gj) => T.gridHeight(gi, gj);
    const total = V * V + 4 * V, pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), colr = new Float32Array(total * 3), uv = new Float32Array(total * 2), idx = [];
    for (let b = 0; b < V; b++) for (let a = 0; a < V; a++) {
      const gi = i0 + a * step, gj = j0 + b * step, x = -half + gi * cell, z = -half + gj * cell, h = gh(gi, gj), v = b * V + a;
      const hl = gh(gi - 1, gj), hr = gh(gi + 1, gj), hu = gh(gi, gj - 1), hd = gh(gi, gj + 1);
      const nx = (hl - hr) / (2 * cell), nz2 = (hu - hd) / (2 * cell), nl = Math.hypot(nx, 1, nz2), slope = Math.hypot(nx, nz2);
      // Direct typed-array writes: a LOD0 chunk has 4k vertices, so array literals here meant ~17k short-lived arrays per chunk.
      this.colorAt(x, z, h, slope, _c);
      let o3 = v * 3, o2 = v * 2;
      pos[o3] = x; pos[o3 + 1] = h; pos[o3 + 2] = z;
      nor[o3] = nx / nl; nor[o3 + 1] = 1 / nl; nor[o3 + 2] = nz2 / nl;
      colr[o3] = _c.r; colr[o3 + 1] = _c.g; colr[o3 + 2] = _c.b;
      uv[o2] = x / 70; uv[o2 + 1] = z / 70;
    }
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const p = b * V + a, q = p + V; idx.push(p, q, p + 1, p + 1, q, q + 1); }
    // skirts: duplicate border vertices dropped by SKIRT metres, double-sided so winding never matters
    let s = V * V; const edges = [(t) => t, (t) => (V - 1) * V + t, (t) => t * V, (t) => t * V + V - 1];
    for (const e of edges) {
      const first = s; for (let t = 0; t < V; t++, s++) { const src = e(t), a3 = src * 3, b3 = s * 3, a2 = src * 2, b2 = s * 2;
        pos[b3] = pos[a3]; pos[b3 + 1] = pos[a3 + 1] - SKIRT; pos[b3 + 2] = pos[a3 + 2];
        nor[b3] = nor[a3]; nor[b3 + 1] = nor[a3 + 1]; nor[b3 + 2] = nor[a3 + 2];
        colr[b3] = colr[a3]; colr[b3 + 1] = colr[a3 + 1]; colr[b3 + 2] = colr[a3 + 2];
        uv[b2] = uv[a2]; uv[b2 + 1] = uv[a2 + 1]; }
      for (let t = 0; t < V - 1; t++) { const a = e(t), b = e(t + 1), c = first + t, d = first + t + 1; idx.push(a, b, c, b, d, c, a, c, b, b, c, d); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeBoundingSphere(); g.boundingSphere.radius += 5;
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = lod <= 1; // distant chunks are far outside the shadow frustum: skip the shadow lookup there
    this.group.add(m); return m;
  }
  setChunk(cx, cz, lod) {
    const key = ckey(cx, cz); let c = this.chunks.get(key);
    if (c && c.lod === lod) return;
    if (c) this.dropChunk(key, c);
    const mesh = this.buildChunk(cx, cz, lod); // null for open ocean
    c = { cx, cz, lod, mesh, veg: null }; this.chunks.set(key, c);
    if (mesh && lod <= 1 && this.trees) this.treeQueue.push(c); // plants are generated a chunk or two per frame to avoid hitches
  }
  dropChunk(key, c) { if (c.mesh) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); } this.forest.drop(c); this.chunks.delete(key); }
  /**
   * Stream chunks in a square of `viewChunks` around the viewer (the lattice is unbounded, so this works far outside the core map)
   * and drop the ones that fell out of it. `radius` (chunk widths) limits the start-up prime; `vel` biases LOD toward where the player is heading.
   * Rebuilds at most `budget` chunks per call (everything when forcing the initial prime).
   */
  update(cam, force = false, budget = 2, radius = this.viewChunks, vel = null) {
    this.forest.cam = cam;
    if (!force && (this.tick = (this.tick || 0) - 1) > 0) return; // throttle the chunk scan, but keep streaming even while parked
    if (!force) this.tick = 2;
    const size = CH * this.T.cell, half = this.T.half, want = this.want ??= [], R = Math.min(radius, this.viewChunks), ccx = Math.floor((cam.x + half) / size), ccz = Math.floor((cam.z + half) / size);
    want.length = 0;
    const speed = vel ? Math.hypot(vel.x, vel.z) : 0;
    for (let cz = ccz - R; cz <= ccz + R; cz++) for (let cx = ccx - R; cx <= ccx + R; cx++) {
      const mx = -half + (cx + 0.5) * size, mz = -half + (cz + 0.5) * size, d = Math.max(0, Math.hypot(cam.x - mx, cam.z - mz) - size * 0.55), cur = this.chunks.get(ckey(cx, cz))?.lod;
      if (d > R * size) continue;
      let dd = d;
      if (speed > 1) dd = Math.max(0, d - Math.max(0, ((mx - cam.x) * vel.x + (mz - cam.z) * vel.z) / speed) * 0.75); // look ahead along the velocity vector
      let lod = 3; for (let l = 0; l < 3; l++) { const th = LOD_DIST[l] * (cur !== undefined && cur <= l ? 1.12 : 0.95); if (dd < th) { lod = l; break; } }
      if (cur !== lod) want.push({ cx, cz, lod, d: dd, new: cur === undefined });
    }
    want.sort((a, b) => (b.new - a.new) || (a.d - b.d));
    let built = 0; const tc = performance.now(); for (const w of want) { if (!force && (built >= budget || (built > 0 && performance.now() - tc > 6))) break; this.setChunk(w.cx, w.cz, w.lod); built++; } // at most 2 chunks and ~6 ms a call
    if (!force && !(this.evictT = ((this.evictT || 0) + 1) % 8)) for (const [key, c] of this.chunks) if (Math.max(Math.abs(c.cx - ccx), Math.abs(c.cz - ccz)) > R + 2) this.dropChunk(key, c);
    // plants: placement is time-sliced (about 2.5 ms a frame), everything at once when forcing the start-up prime
    const alive = (c, lod) => this.chunks.get(ckey(c.cx, c.cz)) === c && c.lod === lod && !c.veg, t0 = performance.now();
    while (force || performance.now() - t0 < 3) {
      if (!this.job) { const c = this.treeQueue.shift(); if (!c) break; if (!alive(c, c.lod)) continue; this.job = this.forest.start(c, c.lod); }
      if (this.forest.advance(this.job, force ? Infinity : 2.5, alive)) this.job = null; else break;
    }
  }

  /** Per-frame: weather tint on the land, then the water (sea plane, lakes, rivers) follows the camera. */
  animate(dt, e) {
    const env = e?.env; this.clock.value += dt;
    if (env) { // wet weather darkens and cools the whole landscape, not just the sky
      const wet = { clear: 0, cloudy: 0.35, overcast: 0.7, fog: 0.55 }[env.weather] ?? 0;
      this.mat.color.setRGB(1 - 0.17 * wet, 1 - 0.12 * wet, 1 - 0.07 * wet);
    }
    this.water.update(dt, e); this.forest.update(dt, e.camera.position); this.cover.update(dt, e.camera.position);
  }
}
