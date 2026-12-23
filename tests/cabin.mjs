// node --import ./tests/register.mjs tests/cabin.mjs : seated pilot avatar + leaving the seat in flight.
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
const { e, frame, hold, errors } = await boot();
const w = e.walk, say = []; e.bus.on('hud:message', m => say.push(m));
const fly = (id, agl = 1500) => { // airborne, level, 80 m/s, over Main Island's runway
  e.aircraft.respawn(id, 0); frame(5); const p = e.aircraft.player, a = e.world.cfg.airports[0];
  p.pos.set(a.x, e.world.groundHeight(a.x, a.z) + agl, a.z); p.vel.set(0, 0, -80); p.quat.identity(); p.onGround = false; e.input.state.throttle = 0.6; frame(60); return p;
};
// ---- seated pilot avatar
let p = fly('b738'); assert(p.def.interior, 'b738 has a walkable cabin');
e.cameras.set('chase'); frame(3); let av = p._pilots?.pilot; assert(av, 'pilot avatar built'); assert(av.visible, 'visible from an external camera'); assert(av.parent === p.mesh, 'rides in the aircraft');
const s = p.def.cockpit.seats[0]; assert(Math.abs(av.position.x - s.x) < 1e-6 && Math.abs(av.position.z - s.z) < 1e-6, 'sits on the pilot seat');
const hand0 = av.userData.hands[1].position.clone(); p.controls.roll = 1; p.controls.pitch = -1; av.userData.update(p.controls); assert(av.userData.hands[1].position.distanceTo(hand0) > 0.05, 'hands follow the yoke');
e.cameras.set('cockpit'); frame(3); assert(!av.visible, 'hidden from the cockpit view');
// ---- leaving the seat needs the autopilot
say.length = 0; e.bus.emit('action', 'interact'); assert.equal(w.mode, 'aircraft', 'refused without autopilot'); assert(say.some(m => /autopilot/i.test(m)), say.join('|'));
e.bus.emit('action', 'autopilot'); frame(30); assert(e.autopilot.on, 'autopilot on');
const alt0 = p.pos.y; e.bus.emit('action', 'interact'); frame(2);
assert.equal(w.mode, 'foot'); assert(w.carried === p, 'carried'); assert(e.autopilot.on, 'autopilot keeps flying with the seat empty');
// walk to the cabin and ride along for 12 s
const z0 = w.local.z; hold('KeyW', 90);
assert(Math.abs(w.local.z - z0) > 1.0, 'walked ' + (w.local.z - z0).toFixed(1) + ' m down the cabin');
for (let i = 0; i < 12 * 60; i++) frame(1);
const off = w.pos.clone().sub(p.pos).length(); assert(off < 20, 'still inside the aircraft: ' + off.toFixed(1)); assert(e.camera.position.distanceTo(p.pos) < 20, 'camera rides with the aircraft');
assert(Math.abs(p.pos.y - alt0) < 60, 'autopilot held altitude: ' + (p.pos.y - alt0).toFixed(1)); assert(w.carried === p);
// sit back down by prompt
w.local.set(s.x, p.def.interior.floorY, s.z + 0.8); frame(2); assert(w.prompt && /pilot seat/i.test(w.prompt.text), 'seat prompt: ' + w.prompt?.text); w.prompt.run(); frame(2);
assert.equal(w.mode, 'aircraft'); assert(!w.carried, 'seated again'); assert(e.autopilot.on, 'autopilot still on');
// ---- safety returns
e.bus.emit('action', 'interact'); frame(2); assert(w.carried, 'out again'); e.autopilot.off(true); frame(2); assert.equal(w.mode, 'aircraft', 'autopilot drop puts you back in the seat');
e.bus.emit('action', 'autopilot'); frame(10); e.bus.emit('action', 'interact'); frame(2); assert(w.carried, 'out a third time');
p.pos.y = e.world.groundHeight(p.pos.x, p.pos.z) + 100; frame(3); assert.equal(w.mode, 'aircraft', 'low altitude puts you back in the seat');
// ---- too low / no cabin
p.pos.y = e.world.groundHeight(p.pos.x, p.pos.z) + 200; frame(3); say.length = 0; e.bus.emit('action', 'interact'); assert.equal(w.mode, 'aircraft'); assert(say.some(m => /too low/i.test(m)), say.join('|'));
p = fly('light-prop', 1500); e.bus.emit('action', 'autopilot'); frame(10); say.length = 0; e.bus.emit('action', 'interact'); assert.equal(w.mode, 'aircraft'); assert(say.some(m => /no walkable cabin/i.test(m)), say.join('|'));
assert.equal(errors.length, 0, errors.join('\n')); console.log('ALL CABIN CHECKS PASSED');
