/**
 * Sampled height tiles for the outer world, on the same lattice as the core grid. Physics interpolates the very
 * samples the meshes are built from, so wheels meet the ground that is drawn. Least recently used tiles are dropped.
 */
export class TileCache {
  constructor(height, { cells = 64, cell, origin, limit = 480 }) {
    Object.assign(this, { height, cells, cell, origin, limit }); this.tiles = new Map(); this.lastKey = NaN; this.last = null;
  }
  tile(tx, tz) {
    const key = tx * 65536 + tz; // numeric key: this is called for every height query outside the core, so no string building
    if (key === this.lastKey) return this.last;
    let t = this.tiles.get(key);
    if (t) this.tiles.delete(key); // re-insert: Map order is the LRU order
    else {
      const V = this.cells + 1; t = new Float32Array(V * V);
      for (let j = 0; j < V; j++) for (let i = 0; i < V; i++)
        t[j * V + i] = this.height(this.origin + (tx * this.cells + i) * this.cell, this.origin + (tz * this.cells + j) * this.cell);
    }
    this.tiles.set(key, t);
    if (this.tiles.size > this.limit) this.tiles.delete(this.tiles.keys().next().value);
    this.lastKey = key; this.last = t; return t;
  }
  /** Height at integer lattice point (gi, gj): from a cached tile if there is one, else computed directly (cheap for coarse LODs). */
  point(gi, gj) {
    const n = this.cells, tx = Math.floor(gi / n), tz = Math.floor(gj / n), t = this.tiles.get(tx * 65536 + tz);
    return t ? t[(gj - tz * n) * (n + 1) + gi - tx * n] : this.height(this.origin + gi * this.cell, this.origin + gj * this.cell);
  }
  /** Bilinear height at a world position, building the tile if needed. */
  sample(x, z) {
    const n = this.cells, fx = (x - this.origin) / this.cell, fz = (z - this.origin) / this.cell, ix = Math.floor(fx), iz = Math.floor(fz), tx = Math.floor(ix / n), tz = Math.floor(iz / n);
    const t = this.tile(tx, tz), V = n + 1, i = (iz - tz * n) * V + ix - tx * n, u = fx - ix, v = fz - iz;
    return (t[i] * (1 - u) + t[i + 1] * u) * (1 - v) + (t[i + V] * (1 - u) + t[i + V + 1] * u) * v;
  }
}
