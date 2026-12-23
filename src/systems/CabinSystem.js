import * as THREE from 'three';
import { buildSeatedPilot } from '../aircraft/PilotAvatar.js';
const clamp = THREE.MathUtils.clamp, _a = new THREE.Vector3(), RETURN_AGL = 150; // metres above the wheels: below this the pilot is put back in the seat to land

/**
 * Runs after the aircraft physics step (walk.update runs before it, which would leave a walker 4 m behind a 250 m/s aircraft):
 *  1. a pilot who left the seat in flight is carried in the aircraft's frame and can walk the cabin;
 *  2. a seated pilot avatar sits in the aircraft's seat whenever you look at it from outside.
 */
export class CabinSystem {
  init(e) { this.e = e; this.step = 0; }
  update(dt, e) { this.carry(dt, e, e.walk); this.seated(e, e.walk); }

  carry(dt, e, w) {
    const ac = w.carried; if (!ac) return;
    if (ac !== e.aircraft.player || w.mode !== 'foot') { w.carried = null; return; }
    if (ac.destroyed || ac.onGround) { w.release(ac); w.say(ac.destroyed ? 'The aircraft is lost' : 'Touchdown'); return; }
    const ap = e.autopilot, agl = ac.pos.y - ac.def.flight.gearHeight - e.world.groundHeight(ac.pos.x, ac.pos.z);
    if (!ap?.on) return w.seatNow('Autopilot disengaged: back in the pilot seat');
    if (agl < RETURN_AGL) return w.seatNow('Descending: back in the pilot seat');
    if (!e.paused) {
      const s = e.input.state, D = ac.def.interior, hz = ac.mesh.userData.parts.rampAngles?.hingeZ, sprint = w.keys.has('ShiftLeft') || w.keys.has('ShiftRight') || !!w.touchSprint;
      let fwd = -s.pitch, str = s.roll; const l = Math.hypot(fwd, str); if (l > 1) { fwd /= l; str /= l; }
      const top = sprint ? 3 : 1.6, sy = Math.sin(w.yaw), cy = Math.cos(w.yaw);
      _a.set((-sy * fwd + cy * str) * top, 0, (-cy * fwd - sy * str) * top); w.vel.lerp(_a, Math.min(1, dt * 9)); w.speed = w.vel.length();
      const W = D.halfW - 0.3; // the cabin only: the ramp, doors and everything outside stay out of reach at altitude
      w.local.x = clamp(w.local.x + w.vel.x * dt, -W, W); w.local.z = clamp(w.local.z + w.vel.z * dt, D.z0 + 0.3, hz != null ? hz - 0.2 : D.z1 - 0.3); w.local.y = D.floorY;
      if (w.speed > 0.5 && (w.stepT -= dt) <= 0) { w.stepT = sprint ? 0.3 : 0.5; e.bus.emit('sfx', 'step_hard'); }
    }
    w.syncCarried(); w.prompt = w.findPrompt();
  }

  /** The pilot you can see: shown in the seat you occupy from any external camera (windows are glass), hidden from the cockpit view. */
  seated(e, w) {
    const ac = e.aircraft.player; if (!ac || !ac.def.cockpit?.seats) return;
    const set = ac._pilots ??= {};
    for (const which of ['pilot', 'copilot']) {
      let a = set[which];
      const want = w.mode === 'aircraft' && w.seat === which && !ac.destroyed && !e.cameras?.inside;
      if (want && !a) { a = set[which] = buildSeatedPilot(ac.def.cockpit, which); ac.mesh.add(a); }
      if (!a) continue;
      if (a.parent !== ac.mesh) ac.mesh.add(a);
      a.visible = want; if (want) a.userData.update(ac.controls);
    }
  }
}
