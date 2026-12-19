/**
 * Seeded procedural world outside the hand-authored core map. Pure functions of (seed, x, z): no THREE, no state
 * beyond memo caches, so physics, rendering, the map and the tests always agree.
 *
 * The core map ends in deep ocean, so the outer world starts there too and is eased in over EASE metres.
 */
import { makeNoise, mulberry32, hash2, smooth, mix } from '../noise.js';
import { createSites } from './sites.js';

export const DEEP = -76;     // sea-floor depth at the rim of the core map
export const EASE = 6000;    // metres over which the outer world fades in

/** 0 on the core map .. 1 fully wild. Rounded-square distance with a wobble so the transition is not a visible box. */
export function easeAt(noise, half, x, z) {
  const d = Math.hypot(Math.max(Math.abs(x) - half, 0), Math.max(Math.abs(z) - half, 0));
  if (d <= 0) return 0;
  return smooth(0, EASE, d * (1 + 0.45 * noise.fbm(x * 0.00018, z * 0.00018, 3)));
}

export function createWild(seed, half) {
  const noise = makeNoise((seed >>> 0) ^ 0x5eed), { fbm, ridged } = noise;
  const ease = (x, z) => easeAt(noise, half, x, z);

  /** Landform before airstrip grading: continents and islands, ranges, valleys, rivers and lakes. */
  function natural(x, z) {
    const k = ease(x, z);
    if (k <= 0) return DEEP;
    const wx = x + 1700 * fbm(x * 0.00021 + 3.1, z * 0.00021 - 1.7, 3), wz = z + 1700 * fbm(x * 0.00021 - 8.2, z * 0.00021 + 5.3, 3);
    const c = fbm(wx * 0.000075 + 11.3, wz * 0.000075 - 4.9, 4) + 0.1 * fbm(wx * 0.0005, wz * 0.0005, 3) - 0.07;
    let h;
    if (c <= 0) {
      h = -(14 * (1 - Math.exp(c * 14)) + 62 * smooth(0.1, 0.5, -c));
      if (-c < 0.12) h += 2.4 * fbm(x * 0.006, z * 0.006, 2) * (1 + c / 0.12);
    } else {
      const low = smooth(0, 0.07, c), inland = smooth(0.03, 0.3, c);
      const range = smooth(-0.08, 0.3, fbm(x * 0.000095 + 51, z * 0.000095 + 17, 3));
      h = 0.1 + 3 * smooth(0, 0.025, c) + low * (7 + 22 * (0.5 + 0.5 * fbm(x * 0.0011 + 9, z * 0.0011 + 4, 3)));
      if (inland * range > 0.001) h += inland * range * 1500 * Math.pow(ridged(x * 0.00038 + 17, z * 0.00038 - 23, 5), 2.1) * (0.6 + 0.4 * fbm(x * 0.0004, z * 0.0004, 2));
      h += low * (6 + 22 * range) * fbm(x * 0.0036 + 2, z * 0.0036 + 8, 3) + low * 1.8 * fbm(x * 0.018, z * 0.018, 2);
      h = Math.max(h, 0.15);
      // Rivers follow the zero contour of a warped noise field: broad valley first, then the channel itself.
      const r = Math.abs(fbm(wx * 0.00019 - 31, wz * 0.00019 + 23, 3));
      if (r < 0.12) {
        const lowland = 1 - smooth(35, 130, h);
        h = mix(h, Math.min(h, 4 + h * 0.3), (1 - smooth(0.02, 0.12, r)) * 0.8 * lowland);
        h = mix(h, -3.5, (1 - smooth(0.006, 0.022, r)) * lowland * smooth(0.005, 0.03, c));
      }
      const pool = fbm(x * 0.00052 - 77, z * 0.00052 + 61, 3);
      if (pool > 0.3 && h > 0) h = mix(h, -5, smooth(0.3, 0.44, pool) * low * (1 - smooth(28, 70, h)));
    }
    return mix(DEEP, h, k);
  }

  /** Climate weights 0..1 (arid, cold, tropic). Temperate near the core, so the hand-made islands stay consistent. */
  function climate(x, z, h = 0) {
    const k = ease(x, z), t = fbm(x * 0.000045 + 7, z * 0.000045 - 13, 3) * k - Math.max(0, h - 200) / 3000, m = fbm(x * 0.00006 - 3, z * 0.00006 + 29, 3) * k;
    return { arid: smooth(0.07, 0.2, t) * smooth(0.04, -0.1, m), cold: smooth(-0.07, -0.22, t), tropic: smooth(0.08, 0.2, t) * smooth(0, 0.14, m) };
  }

  const sites = createSites({ seed, natural, climate, ease });
  /** Final ground height: the landform, graded flat around procedural airstrips. */
  const height = (x, z) => sites.grade(x, z, natural(x, z));
  return { seed, noise, ease, natural, height, climate, sites, hash: (x, z, s = 0) => hash2(x, z, s ^ seed), rng: (x, z, s = 0) => mulberry32((hash2(x, z, s ^ seed) * 4294967296) >>> 0) };
}
