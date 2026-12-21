// node --import ./tests/register.mjs tests/fleet.mjs : every registered aircraft can start up, hold the centreline, rotate and climb away from its runway (or the bay) with a scripted pilot flying through the real input path.
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
import { TestPilot } from './pilot.mjs';
const { e, frame, errors } = await boot();
const pilot = new TestPilot().attach(e);
for (const id of e.aircraft.registry.ids()) {
  const water = !!e.aircraft.registry.get(id).flight.floats, apId = water ? 'bay' : 'main', A = e.world.cfg.airports.find(a => a.id === apId);
  e.aircraft.player.airport = apId; e.aircraft.respawn(id, 0); frame(30);
  const ac = e.aircraft.player, f = ac.def.flight, y0 = ac.pos.y, hdg = A.heading ?? A.hdg ?? 0; let maxV = 0, maxOff = 0, tAir = null, t = 0;
  const dirx = Math.sin(hdg * Math.PI / 180), dirz = -Math.cos(hdg * Math.PI / 180); // runway direction in world space (heading 0 = -Z, 90 = +X)
  for (let i = 0; i < 70 * 60 && !ac.destroyed; i++) {
    const rx = ac.pos.x - A.x, rz = ac.pos.z - A.z, cross = rx * -dirz + rz * dirx; // metres to the right of the centreline
    pilot.hold(ac, hdg, cross); pilot.takeoff(ac, f.vRef * 0.9); frame(1, 16.7); t += 1 / 60;
    maxV = Math.max(maxV, ac.vel.length()); if (ac.onGround) maxOff = Math.max(maxOff, Math.abs(cross)); if (!ac.onGround && tAir == null) tAir = t;
    if (ac.pos.y - y0 > 80) break;
  }
  const gain = ac.pos.y - y0; console.log(id.padEnd(11), 'maxV', maxV.toFixed(0), 'alt gain', gain.toFixed(0), 'airborne at', tAir?.toFixed(0) + 's', 'ground track off centreline', maxOff.toFixed(0) + 'm', 'destroyed', ac.destroyed);
  assert(!ac.destroyed, id + ' survives the take-off run'); assert(maxV > 22, id + ' accelerates down the runway'); assert(maxOff < (water ? 60 : A.width / 2), id + ' stays on the runway during the ground roll (' + maxOff.toFixed(0) + ' m off)'); assert(gain > 25, id + ' lifts off and climbs (gained ' + gain.toFixed(0) + ' m)');
  pilot.thr = 0; pilot.pitch = 0; pilot.yaw = 0; pilot.roll = 0;
}
assert.equal(errors.length, 0, 'no page errors'); console.log('ALL FLEET CHECKS PASSED');
