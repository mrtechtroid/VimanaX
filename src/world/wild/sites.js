/**
 * Deterministic points of interest in the outer world: at most one airstrip per AIR_CELL and one village per
 * TOWN_CELL. Placement margins keep every footprint inside its own cell, so a lookup never needs neighbours.
 */
import { hash2, mulberry32, smooth, mix } from '../noise.js';

export const AIR_CELL = 9000, TOWN_CELL = 4500;
const D2R = Math.PI / 180, BLEND = 320;
const A = ['Ash', 'Bay', 'Cedar', 'Dove', 'Elk', 'Fern', 'Gull', 'Hazel', 'Iron', 'Juniper', 'Kite', 'Larch', 'Maple', 'North', 'Otter', 'Pine', 'Quail', 'Raven', 'Stone', 'Teal', 'Willow', 'Wren'];
const B = ['ford', 'haven', 'field', 'wick', 'mere', 'port', 'brook', 'ridge', 'fall', 'stead', 'cross', 'hollow'];
export const placeName = (r) => A[Math.floor(r() * A.length)] + B[Math.floor(r() * B.length)];

/** Half extents (across, along) of the flat area around a runway; mirrors Terrain.flattenAirports. */
export const gradeExtent = (a) => {
  const paved = (a.surface || 'asphalt') === 'asphalt';
  return [a.width / 2 + (paved ? (a.length >= 1000 ? 210 : 110) : 70), a.length / 2 + (a.length >= 1000 ? 270 : 110)];
};

export function createSites({ seed, natural, climate, ease }) {
  const airCache = new Map(), townCache = new Map(), key = (i, j) => `${i},${j}`;
  const rngFor = (i, j, salt) => mulberry32((hash2(i, j, (seed ^ salt) | 0) * 4294967296) >>> 0);

  function findAirstrip(i, j) {
    const rnd = rngFor(i, j, 0x41b);
    let best = null;
    for (let t = 0; t < 24; t++) {
      const x = (i + 0.24 + rnd() * 0.52) * AIR_CELL, z = (j + 0.24 + rnd() * 0.52) * AIR_CELL, heading = Math.floor(rnd() * 36) * 10, length = 560 + Math.floor(rnd() * 60) * 10;
      if (ease(x, z) < 0.999) continue;
      const sn = Math.sin(heading * D2R), cs = Math.cos(heading * D2R);
      let lo = 1e9, hi = -1e9, sum = 0, n = 0;
      for (let s = -1; s <= 1.001 && lo > 2.5; s += 0.25) for (const off of [-90, 0, 90]) {
        const h = natural(x + sn * s * length * 0.6 + cs * off, z - cs * s * length * 0.6 + sn * off);
        lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; n++;
      }
      if (lo <= 2.5 || hi - lo > 55) continue;
      if (!best || hi - lo < best.rough) best = { rough: hi - lo, x, z, heading, length, elev: Math.max(4, Math.round(sum / n)) };
    }
    if (!best) return null;
    const big = best.length >= 1000, arid = climate(best.x, best.z).arid > 0.4, surface = big || (best.length > 850 && rnd() > 0.4) ? 'asphalt' : arid ? 'dirt' : 'grass';
    const { rough, ...site } = best;
    return { ...site, id: `wild:${i}:${j}`, name: `${placeName(rnd)} ${big ? 'Airport' : surface === 'asphalt' ? 'Airfield' : 'Strip'}`, width: big ? 45 : surface === 'asphalt' ? 28 : 22, surface, wild: true };
  }
  function airstrip(i, j) {
    const k = key(i, j);
    if (!airCache.has(k)) airCache.set(k, findAirstrip(i, j));
    return airCache.get(k);
  }

  function findVillage(i, j) {
    const rnd = rngFor(i, j, 0x7099);
    if (rnd() > 0.7) return null;
    for (let t = 0; t < 10; t++) {
      const x = (i + 0.2 + rnd() * 0.6) * TOWN_CELL, z = (j + 0.2 + rnd() * 0.6) * TOWN_CELL, size = 0.4 + rnd() * 0.55, r = 180 + size * 180;
      if (ease(x, z) < 0.999) continue;
      const hs = [natural(x, z)];
      for (let q = 0; q < 8; q++) hs.push(natural(x + Math.cos(q * 0.785) * r * 0.8, z + Math.sin(q * 0.785) * r * 0.8));
      const lo = Math.min(...hs), hi = Math.max(...hs);
      if (lo < 3 || hi > 110 || hi - lo > 32) continue;
      const a = airstrip(Math.floor(x / AIR_CELL), Math.floor(z / AIR_CELL));
      if (a && Math.hypot(a.x - x, a.z - z) < a.length * 0.5 + 450 + r) continue;
      return { id: `town:${i}:${j}`, name: placeName(rnd), x, z, r, size, y: hs[0] };
    }
    return null;
  }
  function village(i, j) {
    const k = key(i, j);
    if (!townCache.has(k)) townCache.set(k, findVillage(i, j));
    return townCache.get(k);
  }

  /** Blend the landform into the airstrip elevation of the cell containing (x, z). */
  function grade(x, z, h) {
    const a = airstrip(Math.floor(x / AIR_CELL), Math.floor(z / AIR_CELL));
    if (!a) return h;
    const dx = x - a.x, dz = z - a.z, sn = Math.sin(a.heading * D2R), cs = Math.cos(a.heading * D2R), [w, l] = gradeExtent(a);
    const d = Math.hypot(Math.max(Math.abs(dx * cs + dz * sn) - w, 0), Math.max(Math.abs(dx * sn - dz * cs) - l, 0));
    return d >= BLEND ? h : mix(h, a.elev, smooth(0, 1, 1 - d / BLEND));
  }

  /** All sites of one kind whose centre lies within `radius` of (x, z). */
  function near(kind, x, z, radius) {
    if (!Number.isFinite(x + z + radius)) return []; // a NaN or Infinity position would otherwise loop forever
    const size = kind === 'airstrip' ? AIR_CELL : TOWN_CELL, get = kind === 'airstrip' ? airstrip : village, out = [];
    for (let j = Math.floor((z - radius) / size); j <= Math.floor((z + radius) / size); j++)
      for (let i = Math.floor((x - radius) / size); i <= Math.floor((x + radius) / size); i++) {
        const s = get(i, j);
        if (s && Math.hypot(s.x - x, s.z - z) <= radius) out.push(s);
      }
    return out;
  }
  /** The one site whose cell contains (x, z): footprints never leave their cell, so this is all a point query needs. */
  const airstripAt = (x, z) => airstrip(Math.floor(x / AIR_CELL), Math.floor(z / AIR_CELL)), villageAt = (x, z) => village(Math.floor(x / TOWN_CELL), Math.floor(z / TOWN_CELL));
  return { airstrip, village, airstripAt, villageAt, grade, near };
}
