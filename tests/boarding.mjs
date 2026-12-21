// node --import ./tests/register.mjs tests/boarding.mjs : every aircraft - stand up, open the door, step out, board again, sit in both seats.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { boot } from './harness.mjs';
import { loadModels } from './models.mjs';
const { e, frame, errors } = await boot(); const walk = e.walk, say = (...a) => console.log(...a);
await loadModels(e);
const ac = () => e.aircraft.player, local = p => p.clone().sub(ac().pos).applyQuaternion(ac().quat.clone().invert());
const at = (x, z) => { const a = ac(), y = a.def.interior ? a.pos.y + a.def.interior.floorY : e.world.groundHeight(a.pos.x, a.pos.z); const p = new THREE.Vector3(x, 0, z).applyQuaternion(a.quat).add(a.pos); walk.pos.set(p.x, y, p.z); };
for (const id of ['light-prop', 'citation', 'atr42', 'b738']) {
  e.aircraft.respawn(id, 0); frame(40); const a = ac(), P = a.mesh.userData.parts; assert(a._skinned, id + ' glTF skin applied'); const doors = P.doors;
  say('\n' + id, 'doors:', doors.map(d => d.id + (d.enter ? '(' + d.enter + ')' : '')).join(', '));
  assert(doors.length > 0, id + ' has door nodes'); a.vel.set(0, 0, 0); frame(2);
  e.bus.emit('action', 'interact'); frame(3); assert.equal(walk.mode, 'foot', id + ': Enter stands you up');
  const boardDoor = doors.find(d => d.enter === 'cabin' || d.enter === 'pilot'); assert(boardDoor, id + ' has a boarding door');
  if (a.def.interior) { // ---- jets: you stand inside the cabin; walk to a door, open it, leave, come back in
    assert.equal(walk.inside, a, id + ': stood up inside');
    const d = doors.find(x => x.in && x.enter === 'cabin'); at(d.in.x, d.in.z); frame(3); say(' prompt at door (inside):', walk.prompt?.text); assert(/open|exit/i.test(walk.prompt?.text), id + ' door prompt inside');
    e.bus.emit('action', 'interact'); frame(120); assert(d.pos > 0.9, id + ' door opens'); frame(3); assert(/exit/i.test(walk.prompt?.text), id + ' exit prompt once open: ' + walk.prompt?.text);
    e.bus.emit('action', 'interact'); frame(3); assert(!walk.inside, id + ' stepped outside'); const lp = local(walk.pos); say(' outside at local', lp.x.toFixed(1), lp.z.toFixed(1)); assert(Math.abs(lp.x) > 1.2, id + ' standing outside the hull');
    frame(3); say(' prompt outside:', walk.prompt?.text); assert(/board/i.test(walk.prompt?.text), id + ' offers to board');
    e.bus.emit('action', 'interact'); frame(3); assert.equal(walk.inside, a, id + ' boarded the cabin');
    // seats
    const s1 = a.def.cockpit.seats[1]; at(s1.x, s1.z); frame(3); assert(/co-pilot/i.test(walk.prompt?.text), id + ' co-pilot seat prompt: ' + walk.prompt?.text); e.bus.emit('action', 'interact'); frame(3);
    assert.equal(walk.mode, 'aircraft'); assert.equal(walk.seat, 'copilot'); assert.equal(e.cameras.mode, 'copilot', id + ' co-pilot camera');
    const eye = e.camera.position.clone().sub(a.pos).applyQuaternion(a.quat.clone().invert()); say(' co-pilot eye local', eye.x.toFixed(2), eye.y.toFixed(2), eye.z.toFixed(2)); assert(eye.x > 0.2, id + ' co-pilot sits on the right');
    e.bus.emit('action', 'interact'); frame(3); const s0 = a.def.cockpit.seats[0]; at(s0.x, s0.z); frame(3); assert(/pilot seat/i.test(walk.prompt?.text)); e.bus.emit('action', 'interact'); frame(3); assert.equal(walk.seat, 'pilot'); assert(e.cameras.inside, id + ' back in the pilot seat');
    // door can be closed from the seat
    e.bus.emit('action', 'door'); frame(120); assert(d.pos < 0.05, id + ' door closes from the seat (' + d.pos.toFixed(2) + ')');
  } else { // ---- Skylark: no interior; both doors work, both seats
    for (const [doorId, seat] of [['doorL', 'pilot'], ['doorR', 'copilot']]) {
      const d = doors.find(x => x.id === doorId); assert(d, id + ' has ' + doorId); if (walk.mode !== 'foot') { e.bus.emit('action', 'interact'); frame(3); }
      d.target = 1; frame(100); assert(d.pos > 0.9); const w = new THREE.Vector3(d.at.x, 0, d.at.z).applyQuaternion(a.quat).add(a.pos); walk.pos.set(w.x, e.world.groundHeight(w.x, w.z), w.z); frame(3);
      say(' ' + doorId + ' prompt:', walk.prompt?.text); assert(/climb in/i.test(walk.prompt?.text), doorId + ' prompt'); e.bus.emit('action', 'interact'); frame(3); assert.equal(walk.mode, 'aircraft'); assert.equal(walk.seat, seat, doorId + ' seats you as ' + seat);
      frame(200); assert(d.pos < 0.05, doorId + ' closes itself');
      // the mirrored pilot door must sit on the left of the fuselage, the original on the right
      const wp = new THREE.Box3().setFromObject(d.pivot).getCenter(new THREE.Vector3()); const lx = local(wp).x; say(' ' + doorId + ' panel at local x', lx.toFixed(2)); assert(doorId === 'doorL' ? lx < -0.4 : lx > 0.4, doorId + ' panel on the correct side');
      e.bus.emit('action', 'interact'); frame(3);
    }
    e.bus.emit('action', 'reset'); frame(5);
  }
  e.bus.emit('action', 'reset'); frame(10);
}
assert.equal(errors.length, 0, 'no page errors: ' + errors.map(String).join(';')); console.log('ALL BOARDING CHECKS PASSED'); process.exit(0);
