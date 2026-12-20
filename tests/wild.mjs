// Endless seeded world: determinism, seams, physics/mesh agreement, airstrip grading, site placement, vegetation placement, streaming.
import assert from 'node:assert/strict';
import cfg from '../src/config/worldConfig.js';
import { Terrain } from '../src/world/Terrain.js';
import { parseSeed } from '../src/world/noise.js';
import { plantsForChunk } from '../src/world/vegetation/placement.js';
import { gradeExtent, AIR_CELL, TOWN_CELL } from '../src/world/wild/sites.js';

const mk = (seed, extra = {}) => new Terrain({ ...cfg, wildSeed: seed, ...extra, airports: cfg.airports.map(a => ({ ...a })) });
const A = mk(7), B = mk(7), C = mk(8);
const pts = []; for (let i = 0; i < 400; i++) pts.push([(Math.sin(i * 12.9) * 43758 % 1) * 90000 - 45000, (Math.sin(i * 78.2) * 24634 % 1) * 90000 - 45000]);

// determinism: same seed, same world; another seed, another world
let diff = 0; for (const [x, z] of pts) { assert.equal(A.heightAt(x, z), B.heightAt(x, z)); if (Math.abs(A.heightAt(x, z) - C.heightAt(x, z)) > 1) diff++; }
assert.ok(diff > 100, `seed changes the world (${diff}/400 points differ)`); console.log('determinism: ok,', diff, 'of 400 points differ for another seed');

// the core map is untouched by the seed and by the outer world
for (const [x, z] of [[0, 0], [3000, -2000], [-5000, 4000], [11000, 11000]]) assert.equal(A.heightAt(x, z), C.heightAt(x, z), 'core heights do not depend on the seed');
const off = mk(7, { wild: false }); for (const [x, z] of [[0, 0], [3000, -2000], [-5000, 4000]]) assert.equal(A.heightAt(x, z), off.heightAt(x, z)); assert.equal(off.heightAt(20000, 0), -70, 'wild:false keeps the old open ocean');

// continuity across the core boundary (all four sides) and no cliff anywhere nearby
let worst = 0; for (let t = -11990; t < 11990; t += 53) for (const [x, z, dx, dz] of [[12000, t, 1, 0], [-12000, t, -1, 0], [t, 12000, 0, 1], [t, -12000, 0, -1]]) worst = Math.max(worst, Math.abs(A.heightAt(x - dx * 0.2, z - dz * 0.2) - A.heightAt(x + dx * 0.2, z + dz * 0.2)));
assert.ok(worst < 0.05, 'seam step ' + worst); console.log('seam: max step', worst.toFixed(4), 'm');
let steep = 0; for (let x = 11000; x < 15000; x += 23.4375) steep = Math.max(steep, Math.abs(A.heightAt(x + 23.4375, 3000) - A.heightAt(x, 3000)) / 23.4375);
assert.ok(steep < 1.2, 'no cliffs where the outer world fades in: ' + steep);

// physics height == the lattice samples the meshes use (bilinear of the same numbers), inside and outside the core
let maxd = 0; for (const [x, z] of pts.slice(0, 120)) {
  const cell = A.cell, fx = (x + A.half) / cell, fz = (z + A.half) / cell, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, g = (a, b) => A.gridHeight(a, b);
  const want = (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; maxd = Math.max(maxd, Math.abs(want - A.heightAt(x, z)));
}
assert.ok(maxd < 1e-3, 'heightAt matches mesh lattice, max diff ' + maxd); console.log('physics vs mesh lattice: max diff', maxd.toExponential(1));

// generated airstrips: flat under the runway, above water, inside their own cell; villages too, and apart from airstrips
const strips = A.wild.sites.near('airstrip', 0, 0, 60000), towns = A.wild.sites.near('village', 0, 0, 60000);
assert.ok(strips.length > 20 && towns.length > 30, `plenty of sites: ${strips.length} strips, ${towns.length} villages`);
for (const a of strips) {
  const sn = Math.sin(a.heading * Math.PI / 180), cs = Math.cos(a.heading * Math.PI / 180); let lo = 1e9, hi = -1e9;
  for (let s = -0.5; s <= 0.5; s += 0.1) for (const off2 of [-a.width / 2, 0, a.width / 2]) { const h = A.heightAt(a.x + sn * s * a.length + cs * off2, a.z - cs * s * a.length + sn * off2); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  assert.ok(hi - lo < 0.8 && Math.abs((hi + lo) / 2 - a.elev) < 1, `${a.name} runway is flat (${(hi - lo).toFixed(2)} m, elev ${a.elev})`);
  const [w, l] = gradeExtent(a); assert.ok(Math.max(w, l) + 320 < AIR_CELL * 0.26, 'grading stays inside its cell'); assert.ok(a.elev >= 4);
  assert.equal(A.cleared(a.x, a.z), true);
}
for (const t of towns) { assert.ok(A.heightAt(t.x, t.z) > 2); assert.ok(t.r < TOWN_CELL * 0.18); for (const a of strips) assert.ok(Math.hypot(a.x - t.x, a.z - t.z) > a.length * 0.5 + 450, 'village clear of airstrip'); }
assert.deepEqual(A.wild.sites.near('airstrip', NaN, 0, 5000), []); assert.deepEqual(A.wild.sites.near('village', Infinity, 0, 5000), []);
console.log('sites:', strips.length, 'airstrips,', towns.length, 'villages: flat, dry and separated');

// climate: all biomes exist and the core stays temperate
const seen = { arid: 0, cold: 0, tropic: 0 }; for (let x = -60000; x < 60000; x += 600) for (let z = -60000; z < 60000; z += 600) { if (A.inCore(x, z)) continue; const h = A.wild.height(x, z); if (h < 3) continue; const c = A.climateAt(x, z, h); for (const k in seen) if (c[k] > 0.7) seen[k]++; }
for (const k in seen) assert.ok(seen[k] > 30, `${k} biome present (${seen[k]})`); assert.deepEqual({ ...A.climateAt(0, 0, 10) }, { arid: 0, cold: 0, tropic: 0 }); console.log('biomes:', JSON.stringify(seen));

// vegetation placement: deterministic, excluded areas empty, far LOD is a subset of the same sites, species follow biome
const none = () => false; let cx0 = 0, cz0 = 0, best = 0; // a chunk with plenty of woodland
for (let cz = -30; cz < 30; cz++) for (let cx = 12; cx < 40; cx++) { const x = -A.half + (cx + 0.5) * 1500, z = -A.half + (cz + 0.5) * 1500, h = A.heightAt(x, z), f = h > 15 && h < 200 ? A.forestAt(x, z) : 0; if (f > best) { best = f; cx0 = cx; cz0 = cz; } }
assert.ok(best > 0.9, 'found woodland'); const p1 = plantsForChunk(A, cx0, cz0, 1, none), p2 = plantsForChunk(B, cx0, cz0, 1, none);
assert.deepEqual(Object.fromEntries(Object.entries(p1).map(([k, v]) => [k, [...v]])), Object.fromEntries(Object.entries(p2).map(([k, v]) => [k, [...v]]))); assert.ok(Object.keys(p1).length > 0, 'chunk has plants');
const walled = plantsForChunk(A, cx0, cz0, 1, () => true); assert.ok(Object.keys(walled).every(k => k === 'rock'), 'exclusion zones keep trees and shrubs out');
const near = new Set(Object.values(p1).flatMap(v => { const o = []; for (let i = 0; i < v.length; i += 7) o.push(v[i].toFixed(3) + ',' + v[i + 2].toFixed(3)); return o; })), far = plantsForChunk(A, cx0, cz0, 3, none);
for (const v of Object.values(far)) for (let i = 0; i < v.length; i += 7) assert.ok(near.has(v[i].toFixed(3) + ',' + v[i + 2].toFixed(3)), 'far-LOD plants sit at full-detail sites');
const count = o => Object.values(o).reduce((n, v) => n + v.length / 7, 0); assert.ok(count(far) < count(p1) * 0.4, 'far LOD is much sparser');
const desert = [1500, -53500], dp = plantsForChunk(A, Math.floor((desert[0] + A.half) / 1500), Math.floor((desert[1] + A.half) / 1500), 1, none); assert.ok(!dp.spruce && !dp.palm, 'no conifers or palms in the desert'); console.log('vegetation: deterministic; far LOD', count(far), 'vs near', count(p1), 'plants in the chunk');

// seeds from text
assert.equal(parseSeed('42'), 42); assert.equal(parseSeed(' -7 '), -7); assert.equal(parseSeed('mountains'), parseSeed('mountains')); assert.notEqual(parseSeed('mountains'), parseSeed('rivers')); assert.equal(typeof parseSeed(''), 'number');

// integration: boot the app, stream an airstrip in and out, spawn at a generated airport
const { boot } = await import('./harness.mjs'); const { e, frame } = await boot('?touch&seed=123'), W = e.world;
assert.equal(W.terrain.wild.seed, 123, '?seed= in the address selects the world seed'); assert.notEqual(W.cfg.airports, cfg.airports, 'each world owns its airport list');
const base = W.cfg.airports.length, baseCol = W.colliders.count, a = W.nearestAirstrip(0, 0); assert.ok(a, 'nearest generated airstrip found');
assert.equal(W.cfg.airports.length, base, 'finding one does not register it');
W.wildSites.update({ x: a.x, z: a.z }, 0, true); const within = W.terrain.wild.sites.near('airstrip', a.x, a.z, 9000).length; assert.equal(W.cfg.airports.length, base + within, 'every airstrip in range is registered'); assert.ok(W.wildSites.air.has(a.id));
const entry = W.wildSites.air.get(a.id), before = W.colliders.count; assert.ok(before > baseCol, 'airstrip statics add colliders');
W.wildSites.unloadAirstrip(a.id); assert.ok(W.colliders.count < before, 'its colliders are released'); assert.ok(!W.airportGroups.includes(entry.group), 'its group is dropped from the airport list');
W.wildSites.loadAirstrip(a); W.wildSites.update({ x: a.x + 60000, z: a.z }, 0, true); assert.ok(!W.wildSites.air.has(a.id), 'airstrip streams out when the viewer leaves');
assert.ok(W.cfg.airports.some(p => p.id === a.id), 'the record stays so the airport can still be spawned at');
const sp = W.spawnPoint(a.id); assert.ok(Math.abs(sp.pos.x - a.x) < a.length && Math.abs(sp.pos.y - W.groundHeight(sp.pos.x, sp.pos.z)) < 1.5, 'spawns on the generated runway');
const sp2 = W.spawnPoint('wild:5:5'); assert.ok(sp2.pos, 'unknown generated id resolves or falls back');
e.aircraft.player.airport = a.id; e.bus.emit('action', 'reset'); frame(3); const p = e.aircraft.player; assert.ok(Math.hypot(p.pos.x - a.x, p.pos.z - a.z) < a.length, 'reset puts the aircraft at the generated airstrip');
for (let i = 0; i < 90; i++) frame(1); assert.ok(p.onGround && !p.destroyed, 'aircraft rests on the graded generated runway');
const nearTown = W.terrain.wild.sites.near('village', p.pos.x, p.pos.z, 20000)[0]; W.wildSites.update({ x: nearTown.x, z: nearTown.z }, 0, true); assert.ok(W.wildSites.towns.has(nearTown.id) && W.wildSites.towns.get(nearTown.id).s.houses > 10, 'village gets houses');
W.wildSites.update({ x: nearTown.x + 50000, z: nearTown.z }, 0, true); assert.ok(!W.wildSites.towns.has(nearTown.id), 'village streams out');
// chunk streaming: far from the core, chunks load around the viewer and drop behind it
const R = W.renderer; const far1 = { x: 30000, z: 25000, y: 300 }; R.update(far1, true, 99, 4); const n1 = R.chunks.size; assert.ok(n1 > 20); const key = [...R.chunks.values()].some(c => c.mesh && c.cx > 30);
assert.ok(key, 'outer chunks have meshes'); const far2 = { x: -30000, z: -25000, y: 300 }; R.update(far2, true, 99, 4); for (let i = 0; i < 40; i++) R.update(far2, false, 99); // eviction runs on every 8th scan, scans on every 2nd call assert.ok(![...R.chunks.values()].some(c => c.cx > 30), 'old chunks evicted');
console.log('integration: ok'); console.log('ALL WILD WORLD CHECKS PASSED'); process.exit(0);
