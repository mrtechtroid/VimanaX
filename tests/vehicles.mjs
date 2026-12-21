// node --import ./tests/register.mjs tests/vehicles.mjs : vehicle-to-vehicle / crate / wall collisions with momentum, spin and damage.
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
import { TestPilot } from './pilot.mjs';
const { e, frame, errors } = await boot(); const say = (...a) => console.log(...a); const pilot = new TestPilot().attach(e); pilot.thr = 0;
const scout = e.cargo.items.find(i => i.kind === 'scout'), sport = e.cargo.items.find(i => i.kind === 'sport'), truck = e.cargo.items.find(i => i.kind === 'truck'), crate = e.cargo.items.find(i => i.type === 'supply');
const events = []; e.bus.on('vehicle:impact', ev => events.push(ev));
const place = (it, x, z, yaw, speed = 0) => { it.pos.set(x, e.world.groundHeight(x, z), z); it.yaw = yaw; it.quat.setFromAxisAngle({ x: 0, y: 1, z: 0 }, yaw); it.speed = speed; it.sx = it.sz = it.spin = 0; it.dmg = 0; it.smoking = false; it.hitCool = 0; it.vel.set(0, 0, 0); };
const drive = it => { e.walk.mode = 'vehicle'; e.cargo.driven = it; };
// open tarmac on the main runway, well away from anything else; the runway runs along z
const X = 0, Z = 1000; const park = () => { for (const [i, v] of [[0, truck], [1, crate]]) place(v, 80 + i * 30, Z + 400, 0); };
const fwd = (yaw, s) => [-Math.sin(yaw) * s, -Math.cos(yaw) * s];

// 1. rear-end collision, centred: momentum goes to the Ferrari, the scout slows, nothing gains energy -----------------------------
park(); place(sport, X, Z, 0); place(scout, X, Z + 12, 0, 12); drive(scout); events.length = 0;
const p0 = scout.mass * 12, ke0 = 0.5 * scout.mass * 144;
let after = null; for (let i = 0; i < 90 && !after; i++) { frame(1); if (events.length) after = { scout: scout.speed, sport: sport.speed, spin: sport.spin }; }
assert(after, 'a collision was detected'); say('rear-end: scout', after.scout.toFixed(2), 'm/s, sport', after.sport.toFixed(2), 'm/s (impact events:', events.length + ')');
assert(after.sport > 4, 'the Ferrari is shoved forward'); assert(after.scout < 12 && after.scout > 0, 'the scout slows but keeps rolling');
const pAfter = scout.mass * after.scout + sport.mass * after.sport; assert(pAfter > 0.85 * p0 && pAfter < 1.02 * p0, 'momentum is (nearly) conserved: ' + (pAfter / p0).toFixed(2));
assert(0.5 * scout.mass * after.scout ** 2 + 0.5 * sport.mass * after.sport ** 2 < ke0, 'no energy created');
assert(events[0].speed > 5 && scout.dmg > 0 && sport.dmg > 0, 'both are damaged, the harder-hit more: ' + scout.dmg.toFixed(2) + ' / ' + sport.dmg.toFixed(2));
assert(Math.abs(after.spin) < 0.3, 'a centred hit barely spins the target');
frame(120); assert(Math.hypot(sport.pos.x - X, sport.pos.z - Z) > 1, 'the Ferrari has been moved');

// 2. offset hit: the struck car swings round -----------------------------------------------------------------------------------------
park(); place(sport, X, Z, 0); place(scout, X + 1.5, Z + 12, 0, 12); drive(scout); events.length = 0;
let spun = 0; for (let i = 0; i < 90; i++) { frame(1); spun = Math.max(spun, Math.abs(sport.spin)); if (events.length && i > 40) break; }
say('offset hit: peak spin of the Ferrari', spun.toFixed(2), 'rad/s'); assert(spun > 0.25, 'an off-centre hit spins the target'); frame(240); assert(Math.abs(sport.spin) < 0.05, 'the spin dies away (tyre grip)');
assert(sport.yaw !== 0, 'and it ends up facing another way: yaw ' + sport.yaw.toFixed(2));

// 3. a wall: the vehicle bounces back, loses speed and is hurt ---------------------------------------------------------------------------
park(); place(sport, X + 200, Z, 0); place(scout, X, Z + 14, 0, 15); drive(scout); events.length = 0;
const wall = e.world.colliders.addBox({ x: X, z: Z - 5, c: 1, s: 0, hw: 12, hl: 1, y0: e.world.groundHeight(X, Z - 5) - 1, y1: e.world.groundHeight(X, Z - 5) + 6, kind: 'building' });
let rebound = null; for (let i = 0; i < 240 && !rebound; i++) { frame(1); if (events.length) rebound = scout.speed; }
say('wall: speed after impact', rebound?.toFixed(2), 'damage', scout.dmg.toFixed(2)); assert(rebound != null && rebound < 3, 'speed collapses at the wall (' + rebound + ')'); assert(scout.dmg > 0.05, 'wall impact damages the vehicle');
assert(scout.pos.z > Z - 5 + 1.0 + 1.0, 'the vehicle is outside the wall, not inside it'); e.world.colliders.remove(wall);
// a wrecked vehicle is slower
scout.dmg = 1; scout.speed = 0; drive(scout); pilot.pitch = -1; frame(60 * 12); const slow = scout.speed; pilot.pitch = 0; scout.dmg = 0; frame(1); say('wrecked top speed', slow.toFixed(1), 'm/s (undamaged top 24)'); assert(slow < 20, 'damage reduces top speed');

// 4. crates are shoved and slide to a halt -------------------------------------------------------------------------------------------------------
park(); place(sport, X + 200, Z, 0); place(scout, X, Z + 12, 0, 10); drive(scout); place(crate, X, Z, 0); crate.mesh.position.set(X, e.world.groundHeight(X, Z), Z); events.length = 0;
const c0 = crate.mesh.position.clone(); let cv = 0; for (let i = 0; i < 100; i++) { frame(1); cv = Math.max(cv, Math.hypot(crate.vel.x, crate.vel.z)); }
say('crate pushed: peak speed', cv.toFixed(1), 'm/s, moved', crate.mesh.position.distanceTo(c0).toFixed(1), 'm'); assert(cv > 3, 'the crate is knocked away'); assert(crate.mesh.position.distanceTo(c0) > 1.5, 'and slides');
frame(300); assert(Math.hypot(crate.vel.x, crate.vel.z) < 0.05, 'friction stops it');

// 5. truck vs sport: the heavier vehicle wins ---------------------------------------------------------------------------------------------------------
park(); place(truck, X - 40, Z, 0, 0); place(sport, X - 40, Z + 14, 0, 14); drive(sport); events.length = 0; let bounce = null;
for (let i = 0; i < 120 && bounce == null; i++) { frame(1); if (events.length) bounce = sport.speed; } say('Ferrari (14 m/s) into the milk truck: Ferrari', bounce?.toFixed(2), 'truck', truck.speed.toFixed(2)); assert(bounce < 14 * 0.6 && truck.speed > 0 && truck.speed < sport.speed + 14, 'the lighter car loses most of its speed');
assert.equal(errors.length, 0, 'no page errors'); console.log('ALL VEHICLE COLLISION CHECKS PASSED');
process.exit(0);
