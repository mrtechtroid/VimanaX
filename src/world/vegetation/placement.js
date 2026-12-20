import { smooth, mulberry32, hash2 } from '../noise.js';

export const TREE_SPACING = 17;   // metres between candidate sites at full detail
/** Species weights for a point, from biome weights (arid / cold / tropic), elevation and a local patch noise. Returns [id, weight][]. */
export function mixAt(c, h, patch) {
  const m = {}, temperate = Math.max(0, 1 - c.arid - c.cold - c.tropic);
  const add = (id, w) => { if (w > 0.001) m[id] = (m[id] || 0) + w; };
  const high = smooth(180, 420, h);
  add('oak', temperate * (1 - high) * (0.4 + 0.6 * (1 - patch))); add('birch', temperate * (0.3 + 0.4 * patch)); add('pine', temperate * (0.3 + high * 0.8) * (0.4 + 0.6 * patch)); add('spruce', temperate * high * 1.1 + c.cold * 1.6);
  add('birch', c.cold * 0.35); add('palm', c.tropic * 1.4 * (1 - smooth(60, 160, h))); add('oak', c.tropic * 0.7); add('shrub', c.arid * 0.8 + c.tropic * 0.1);
  add('cactus', c.arid * 0.5 * (1 - c.cold));
  return Object.entries(m);
}

/**
 * Deterministic vegetation for one terrain chunk. `stride` 1 = every candidate site (full detail), 2 = every second site in each axis (the
 * same positions, so nothing shifts between detail levels, just sparser and larger). `exclude(x, z)` blocks sites (runways, towns).
 * Returns { [speciesId]: Float32Array of 7 numbers per plant: x, y, z, scale, yaw, tintA, tintB }.
 */
export function plantsForChunk(T, cx, cz, stride, exclude, cellsPerChunk = 64) {
  const it = plantSteps(T, cx, cz, stride, exclude, cellsPerChunk); for (;;) { const r = it.next(); if (r.done) return r.value; }
}
/** The same computation as a generator that yields every few rows, so streaming can spread it over frames. Returns the plant table. */
export function* plantSteps(T, cx, cz, stride, exclude, cellsPerChunk = 64) {
  const size = cellsPerChunk * T.cell, x0 = -T.half + cx * size, z0 = -T.half + cz * size, sp = TREE_SPACING, out = {}, n = Math.floor(size / sp);
  const push = (id, x, y, z, s, a, t1, t2) => (out[id] ??= []).push(x, y, z, s, a, t1, t2);
  const big = stride > 1 ? 1 + 0.3 * stride : 1, rock = stride === 1;
  for (let iz = 0; iz < n; iz += 1) { if (iz % 3 === 2) yield; for (let ix = 0; ix < n; ix += 1) {
    const rnd = mulberry32((hash2(cx * 64 + ix, cz * 64 + iz, 1) * 4294967296) >>> 0), jx = rnd(), jz = rnd(), pick = rnd(), r1 = rnd(), r2 = rnd(), r3 = rnd();
    if (stride > 1 && ((ix % stride) | (iz % stride))) continue;
    const x = x0 + (ix + jx) * sp, z = z0 + (iz + jz) * sp, h = T.heightAt(x, z);
    if (h < 2.2 || exclude(x, z)) continue; // nothing grows on runways or in towns
    const sl = T.slopeAt(x, z), f = T.forestAt(x, z, h, sl), c = T.climateAt(x, z, h);
    // woods where forestAt says so; sparse trees and shrubs elsewhere; boulders on steep, high or rocky ground
    const open = T.fieldAt(x, z, h, sl) > 0.1 ? 0 : 0.035 * (1 - smooth(300, 600, h)) * (h > 6 ? 1 : 0), p = f > 0.05 ? Math.min(1, f * 1.15) : open;
    if (rock && sl > 0.32 && sl < 0.9 && pick < 0.06 ) { push('rock', x, h - 0.2, z, 0.7 + r1 * r1 * 2.4, r2 * 6.28, r3, 0.5); continue; }
    if (rock && f < 0.05 && h > 2.2 && h < 7 && pick < 0.03) { push('rock', x, h - 0.15, z, 0.5 + r1 * 1.2, r2 * 6.28, r3, 0.5); continue; }
    if (r1 > p) { if (rock && f < 0.05 && sl < 0.3 && c.arid < 0.5 && r2 < 0.02 * (1 - smooth(500, 800, h))) push('shrub', x, h - 0.1, z, 0.8 + r3 * 0.7, r1 * 6.28, r3, r2); continue; }
    const patch = 0.5 + 0.5 * T.noise.n2(x * 0.004 + 3, z * 0.004 - 5), mix = mixAt(c, h, patch); if (!mix.length) continue;
    let tot = 0; for (const [, w] of mix) tot += w; let q = pick * tot, id = mix[0][0]; for (const [k, w] of mix) { if ((q -= w) <= 0) { id = k; break; } }
    // trees thin out toward the edge of a wood and under the tree line
    if (id !== 'shrub' && id !== 'cactus' && r2 > 0.35 + f * 0.8) continue;
    push(id, x, h - 0.4, z, (0.75 + r3 * 0.75) * (id === 'shrub' ? 0.8 : 1) * big, r2 * 6.28, r1, r3);
  } }
  for (const k in out) out[k] = Float32Array.from(out[k]);
  return out;
}
