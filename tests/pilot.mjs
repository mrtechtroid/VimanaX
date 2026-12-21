// A tiny scripted pilot for headless tests. Feeds the real InputManager through an IInputSource, so PlayerController/Autopilot see exactly what a player would send.
import * as THREE from 'three';
const _f = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), wrap = a => ((a + 540) % 360) - 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class TestPilot {
  constructor() { this.pitch = 0; this.roll = 0; this.yaw = 0; this.thr = 1; this.brake = 0; }
  poll() { return { pitch: this.pitch, roll: this.roll, yaw: this.yaw, brake: this.brake, throttleSet: this.thr }; }
  attach(e) { e.input.addSource(this); return this; }
  /** Heading in degrees clockwise from north, and pitch attitude in degrees, of an aircraft. */
  static attitude(ac) { _f.set(0, 0, -1).applyQuaternion(ac.quat); _e.setFromQuaternion(ac.quat); return { hdg: (Math.atan2(_f.x, -_f.z) * 180 / Math.PI + 360) % 360, pitch: _e.x * 180 / Math.PI, roll: -_e.z * 180 / Math.PI }; }
  /** Hold a heading with rudder on the ground (and ailerons in the air). `cross` is metres right of the desired track (positive = right) and bends the target heading back toward it. */
  hold(ac, hdg, cross = 0) {
    const a = TestPilot.attitude(ac), want = hdg - clamp(cross * 0.25, -8, 8), err = wrap(want - a.hdg);
    this.yaw = clamp(err * 0.12, -1, 1);
    this.roll = ac.onGround ? 0 : clamp(err * 0.05 - a.roll * 0.04, -0.6, 0.6);
  }
  /** Take-off script: full power, rotate at `vr`, then hold `climb` degrees of pitch. */
  takeoff(ac, vr, climb = 9) {
    const a = TestPilot.attitude(ac), V = ac.vel.length();
    this.thr = 1; this.pitch = V > vr || !ac.onGround ? clamp((climb - a.pitch) * 0.08, -0.5, 0.6) : 0;
  }
}
