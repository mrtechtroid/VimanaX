import * as THREE from 'three';
import { SPECIES, makeMaterials } from './species.js';
import { plantSteps } from './placement.js';
import { foliage } from '../materials.js';

const NEAR = 450, FAR_LOD1_STRIDE = 3, CELLS = 4;
const _M = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
const AUTUMN = new THREE.Color(1.5, 0.95, 0.5);

/**
 * Vegetation for streamed terrain chunks. A chunk's plants are binned into square cells; each cell has, per species, one shared instance
 * buffer drawn by a detailed `near` mesh or a cheap `far` mesh depending on camera distance (frustum culling works per cell).
 * LOD0 chunks get all plants plus solid trunks; LOD1 chunks get a sparser, larger far-only forest so the tree line does not stop at 2 km.
 */
export class Forest {
  constructor(T, group, { colliders = null, clock, exclude = () => false } = {}) {
    this.T = T; this.group = group; this.col = colliders; this.exclude = exclude; this.mats = makeMaterials(); this.cache = {}; this.cells = new Set(); this.t = 0; this.level = 1;
    for (const m of [this.mats.bark, this.mats.leaf, this.mats.far]) foliage(m, clock);
  }
  species(id) { return this.cache[id] ??= SPECIES[id](); }
  /** Begin placing a chunk's plants; advance() spreads the work over frames and builds the meshes when placement is done. */
  start(chunk, lod) { return { chunk, lod, gen: plantSteps(this.T, chunk.cx, chunk.cz, lod === 0 ? (this.level < 1 ? 2 : 1) : FAR_LOD1_STRIDE, this.exclude) }; }
  /** Run a job for about `ms` milliseconds. Returns true when finished (built, or no longer wanted: `alive(chunk, lod)` false). */
  advance(job, ms, alive) {
    const t0 = performance.now();
    for (;;) {
      if (!alive(job.chunk, job.lod)) return true;
      const r = job.gen.next(); if (r.done) { this.build(job.chunk, job.lod, r.value); return true; }
      if (performance.now() - t0 > ms) return false;
    }
  }
  /** Build the meshes for a chunk's plants. Records everything it adds on `chunk.veg` so drop() can remove it. */
  build(chunk, lod, plants) {
    const T = this.T, size = 64 * T.cell, x0 = -T.half + chunk.cx * size, z0 = -T.half + chunk.cz * size, cs = size / CELLS;
    const veg = chunk.veg = { cells: [], solids: [] };
    for (const [id, a] of Object.entries(plants)) {
      const sp = this.species(id), bins = new Map(), cnt = a.length / 7;
      for (let i = 0; i < cnt; i++) { const k = Math.min(CELLS - 1, Math.floor((a[i * 7 + 2] - z0) / cs)) * CELLS + Math.min(CELLS - 1, Math.floor((a[i * 7] - x0) / cs)); (bins.get(k) || bins.set(k, []).get(k)).push(i); }
      for (const [k, list] of bins) {
        const n = list.length, nearMat = sp.opaque ? this.mats.solid : [this.mats.bark, this.mats.leaf], farMat = sp.opaque ? this.mats.solid : this.mats.far;
        const far = new THREE.InstancedMesh(sp.far, farMat, n), near = lod === 0 ? new THREE.InstancedMesh(sp.near, nearMat, n) : null;
        list.forEach((pi, i) => {
          const o = pi * 7, x = a[o], y = a[o + 1], z = a[o + 2], s = a[o + 3], yaw = a[o + 4], t1 = a[o + 5], t2 = a[o + 6];
          _q.setFromAxisAngle(UP, yaw); _s.set(s, s * (0.88 + t1 * 0.25), s); _p.set(x, y, z); _M.compose(_p, _q, _s); far.setMatrixAt(i, _M);
          if (id === 'rock') _c.setRGB(0.55 + 0.35 * t1, 0.52 + 0.3 * t1, 0.47 + 0.25 * t1);
          else if (id === 'cactus') _c.setRGB(0.9 + 0.2 * t1, 1, 0.9);
          else { _c.setRGB(0.9 + 0.2 * t1, 0.94 + 0.12 * t2, 0.82 + 0.16 * t2); if ((id === 'oak' || id === 'birch') && t1 > 0.965) _c.multiply(AUTUMN); }
          far.setColorAt(i, _c);
          if (lod === 0 && this.col && sp.r > 0) veg.solids.push(this.col.addCyl({ x, z, r: sp.r * s, y0: y, y1: y + sp.h * s * 0.9, kind: 'tree', mesh: near, idx: i }));
        });
        for (const m of near ? [far, near] : [far]) m.castShadow = m.receiveShadow = false;
        if (near) { near.instanceMatrix = far.instanceMatrix; near.instanceColor = far.instanceColor; near.visible = false; near.frustumCulled = true; this.group.add(near); }
        for (const m of near ? [far, near] : [far]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
        this.group.add(far);
        const cell = { near, far, x: x0 + ((k % CELLS) + 0.5) * cs, z: z0 + (Math.floor(k / CELLS) + 0.5) * cs, r: cs * 0.75, wantNear: false };
        if (near && this.cam) { cell.wantNear = Math.hypot(cell.x - this.cam.x, cell.z - this.cam.z) - cell.r < NEAR; near.visible = cell.wantNear; far.visible = !cell.wantNear; } // right LOD from the first frame
        veg.cells.push(cell); this.cells.add(cell);
      }
    }
  }
  drop(chunk) {
    const v = chunk.veg; if (!v) return;
    for (const c of v.cells) { for (const m of [c.near, c.far]) if (m) { this.group.remove(m); m.dispose(); } this.cells.delete(c); }
    if (this.col && v.solids.length) this.col.removeAll(v.solids);
    chunk.veg = null;
  }
  /** Switch cells between detailed and cheap meshes (throttled; hysteresis stops flicker at the boundary). */
  update(dt, cam) {
    this.cam = cam;
    if ((this.t -= dt) > 0) return; this.t = 0.35;
    for (const c of this.cells) {
      if (!c.near) continue;
      const d = Math.hypot(c.x - cam.x, c.z - cam.z) - c.r, near = d < NEAR * (c.wantNear ? 1.12 : 1);
      if (near !== c.wantNear) { c.wantNear = near; c.near.visible = near; c.far.visible = !near; }
    }
  }
  dispose() { for (const m of this.mats.all) m.dispose(); this.mats.map.dispose(); for (const k in this.cache) { this.cache[k].near.dispose(); if (this.cache[k].far !== this.cache[k].near) this.cache[k].far.dispose(); } }
}
