// node --import ./tests/register.mjs tests/traffic.mjs : ambient road/sea traffic and the autopilot approach mode.
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
const { e, frame, errors } = await boot();
const t = e.traffic; assert(t, 'traffic module registered');
frame(30);
assert(t.cars.length > 10, 'cars spawned on the road network: ' + t.cars.length);
const driving = t.cars.filter(c => c.ok).length;
const x0 = t.cars.map(c => c.s); frame(120);
assert(t.cars.some((c, i) => Math.abs(c.s - x0[i]) > 1), 'cars move along their roads');
for (const c of t.cars) assert(c.s >= 0 && c.s <= c.rd.L, 'car stays on its road');
// ships: stay on deep water for a long run
frame(1);
const placed = t.ships.filter(s => s.placed); assert(placed.length > 0, 'ships found open water: ' + placed.length + '/' + t.ships.length);
for (let i = 0; i < 60 * 120; i++) { frame(1); if (i % 600 === 0) for (const s of t.ships) if (s.placed) assert(e.world.isWater(s.x, s.z), 'ship still afloat at ' + s.x.toFixed(0) + ',' + s.z.toFixed(0)); }
console.log(`traffic: ${t.cars.length} cars (${driving} drawn at start), ${placed.length} ships`);
// approach mode: start 3.5 km out on the extended centreline of each end of Main Island's runway, fly the capture to minimums
const a = e.world.cfg.airports[0], results = [];
for (const flip of [0, 180]) {
  e.aircraft.respawn('light-prop', 0); frame(5); const p = e.aircraft.player, ap = e.autopilot, h = (a.heading + flip) * Math.PI / 180;
  const ex = a.x - Math.sin(h) * a.length / 2, ez = a.z + Math.cos(h) * a.length / 2; // landing threshold for this direction
  p.pos.set(ex - Math.sin(h) * 3500, a.elev + 300, ez + Math.cos(h) * 3500); p.quat.setFromAxisAngle({ x: 0, y: 1, z: 0 }, -h); p.vel.set(Math.sin(h) * 40, 0, -Math.cos(h) * 40); p.onGround = false;
  e.input.state.throttle = 0.6; frame(60); e.bus.emit('action', 'autopilot'); e.bus.emit('action', 'approach');
  if (!ap.app) { results.push(`end ${flip}: refused (terrain on final)`); ap.off(true); continue; }
  assert(ap.on, 'autopilot on'); const msgs = []; e.bus.on('hud:message', m => msgs.push(m)); let worst = 0, i = 0;
  for (; i < 60 * 240 && ap.app && !p.destroyed; i++) { frame(1); if (i % 60 === 0) { const q = ap.track(ap.app, p.pos); if (q.along < -800) worst = Math.max(worst, Math.abs(q.cross)); } }
  const tr = ap.track(ap.app || { h, x: ex, z: ez }, p.pos);
  results.push(`end ${flip}: ${msgs.slice(-1)[0]} | ${(i / 60).toFixed(0)} s | along ${tr.along.toFixed(0)} m cross ${tr.cross.toFixed(0)} m | AGL ${(p.pos.y - a.elev).toFixed(0)} m | max cross >800 m out ${worst.toFixed(0)} m | ${p.vel.length().toFixed(1)} m/s`);
  p.destroyed = false;
}
console.log(results.join('\n')); assert(results.some(r => /Minimums/.test(r)), 'at least one approach flown to minimums'); assert(!results.some(r => /destroyed/.test(r)), 'no approach ended in a crash'); assert(results.some(r => /refused/.test(r)), 'the approach over the hills was refused');
errors.length && console.log(errors); assert.equal(errors.length, 0); console.log('ALL TRAFFIC CHECKS PASSED');
