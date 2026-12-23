import * as THREE from 'three';
import { UNITS } from '../config/units.js';
import CFG from '../config/worldConfig.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), _f = new THREE.Vector3(), _r = new THREE.Vector3();

/**
 * Simple autopilot: altitude hold, heading hold (bank-to-turn) and speed hold. Toggle with 8.
 * While engaged the normal controls nudge the targets instead of flying the aircraft: W/S = altitude, A/D = heading, Z/X (throttle) = speed.
 */
export class Autopilot {
  constructor() { this.on = false; this.alt = 0; this.hdg = 0; this.spd = 0; this.thr = 0; this.last = null; this.st = null; }
  init(e) {
    this.e = e;
    e.bus.on('action', a => { if (a === 'autopilot') this.toggle(); else if (a === 'approach') this.approach(); else if (a === 'reset' || a === 'nextAircraft' || a === 'nextLivery') this.off(true); });
    e.bus.on('aircraft:spawn', () => this.off(true)); e.bus.on('aircraft:impact', () => this.off());
  }
  say(m) { this.e.bus.emit('hud:message', m); }
  off(quiet) { if (this.on && !quiet) this.say('Autopilot off'); this.on = false; this.app = null; this.st = null; }
  toggle() {
    const p = this.e.aircraft.player; if (!p) return;
    if (this.on) return this.off();
    if (p.onGround || p.destroyed) return this.say('Autopilot: get airborne first');
    if (this.e.walk.mode !== 'aircraft') return this.say('Autopilot: sit in the pilot seat');
    const k = this.read(p); this.alt = Math.round(p.pos.y / 10) * 10; this.hdg = k.hdg; this.spd = Math.max(k.V, p.def.flight.vRef * 0.8); this.thr = this.e.input.state.throttle; this.last = this.thr; this.on = true; this.st = null;
    this.say(`Autopilot on: ALT ${this.alt} m, HDG ${Math.round((k.hdg * 180 / Math.PI + 360) % 360)}\u00b0`);
  }
  /** APP: capture the nearest runway end that is ahead of its threshold. */
  approach() {
    if (this.app) { this.app = null; return this.say('Approach off: holding altitude and heading'); }
    if (!this.on) this.toggle();
    if (!this.on) return;
    const p = this.e.aircraft.player, ends = CFG.airports.flatMap(a => [0, 180].map(flip => {
      const h = (a.heading + flip) * Math.PI / 180, x = a.x - Math.sin(h) * a.length / 2, z = a.z + Math.cos(h) * a.length / 2;
      return { name: a.name, h, x, z, elev: a.elev, ...this.track({ h, x, z }, p.pos) };
    })).filter(r => r.along < -500 && r.along > -12000 && Math.abs(r.cross) < -r.along * 0.3).sort((a, b) => b.along - a.along);
    if (!ends.length) { this.off(true); return this.say('Approach: line up further out from a runway'); }
    const open = ends.filter(r => this.clearOnFinal(r, p));
    if (!open.length) { this.off(true); return this.say('Approach: terrain on final, use the other runway end'); }
    this.app = open[0]; this.say(`APP ${this.app.name}: set gear and flaps`);
  }
  /** True when the descent from here to the aim point stays clear of the ground along the extended centreline. */
  clearOnFinal(r, p) {
    const T = this.e.world, s = Math.sin(r.h), c = Math.cos(r.h), t0 = this.track(r, p.pos).along, slope = Math.tan(3 * Math.PI / 180);
    if (t0 < -2500) { // the intercept leg: level flight from here to the centreline 2.5 km out must also be clear
      const ix = r.x - s * 2500, iz = r.z + c * 2500;
      for (let f = 0.05; f <= 1; f += 0.05) if (T.heightAt(p.pos.x + (ix - p.pos.x) * f, p.pos.z + (iz - p.pos.z) * f) + 50 > p.pos.y) return false;
    }
    for (let a = Math.max(t0, -2500); a < -300; a += 80) { // margin shrinks from 52 m far out to 14 m at the runway
      const x = r.x + s * a, z = r.z - c * a, alt = Math.min(p.pos.y, r.elev + p.def.flight.gearHeight + (250 - a) * slope);
      if (T.heightAt(x, z) + 12 + clamp(-a / 1500, 0, 1) * 40 > alt) return false;
    }
    return true;
  }
  track(r, pos) {
    const dx = pos.x - r.x, dz = pos.z - r.z, s = Math.sin(r.h), c = Math.cos(r.h);
    return { along: dx * s - dz * c, cross: dx * c + dz * s };
  }
  guide(p, V) {
    const r = this.app, t = this.track(r, p.pos), slope = Math.tan(3 * Math.PI / 180);
    const path = r.elev + p.def.flight.gearHeight + Math.max(0, 250 - t.along) * slope;
    // steer the ground track, not the nose: the course error is added to the current heading so wind drift is flown out
    const k = this.read(p), trk = Math.hypot(p.vel.x, p.vel.z) > 5 ? Math.atan2(p.vel.x, -p.vel.z) : k.hdg, want = wrap(r.h - clamp(Math.atan(t.cross / 350), -0.7, 0.7));
    this.hdg = wrap(k.hdg + clamp(wrap(want - trk), -0.8, 0.8));
    this.alt = Math.min(this.alt, path); this.spd = p.def.flight.vRef * 1.1;
    return this.alt === path && t.along < 250 ? -V * slope : 0; // descent feed-forward once on the slope
  }
  read(p) {
    _f.set(0, 0, -1).applyQuaternion(p.quat); _r.set(1, 0, 0).applyQuaternion(p.quat);
    const V = p.telemetry?.airspeed || p.vel.length(); // hold airspeed, not ground speed: a headwind must not stall the AP
    return { hdg: Math.atan2(_f.x, -_f.z), pitch: Math.asin(clamp(_f.y, -1, 1)), bank: -Math.asin(clamp(_r.y, -1, 1)), gamma: V > 1 ? Math.asin(clamp(p.vel.y / V, -1, 1)) : 0, V };
  }
  label(units = 'aviation') { const U = UNITS[units] || UNITS.aviation; return `${this.app ? 'APP' : 'AP'} ${Math.round(this.alt * U.alt[1])} ${U.alt[0]} \u00b7 ${Math.round((this.hdg * 180 / Math.PI + 360) % 360)}\u00b0 \u00b7 ${Math.round(this.spd * U.speed[1])} ${U.speed[0]}`; }
  /** Called by PlayerController after it copied the pilot's inputs into controls. */
  apply(p, s, dt) {
    if (!this.on) return;
    if (p.onGround || p.destroyed || (this.e.walk.mode !== 'aircraft' && this.e.walk.carried !== p)) return this.off(); // the pilot may be walking the cabin
    const f = p.def.flight, k = this.read(p), c = p.controls, prev = this.st; dt = Math.max(dt, 1e-3);
    // pilot inputs move the targets (approach mode overrides them)
    const ff = this.app ? this.guide(p, k.V) : 0;
    if (this.app && p.pos.y - this.app.elev < 30) { this.off(true); return this.say('Minimums: you have control'); }
    if (Math.abs(s.pitch) > 0.08) this.alt += s.pitch * (p.mass > 20000 ? 12 : 8) * dt * 2; // pulling back commands a climb
    if (Math.abs(s.roll) > 0.08) this.hdg = wrap(this.hdg + s.roll * 0.3 * dt);
    if (this.last != null && Math.abs(s.throttle - this.last) > 1e-4) this.spd = clamp(this.spd + (s.throttle - this.last) * 90, f.vRef * 0.75, f.vRef * 2.6);
    this.last = s.throttle;
    const rate = prev ? { b: (k.bank - prev.bank) / dt, p: (k.pitch - prev.pitch) / dt } : { b: 0, p: 0 };
    // heading -> bank -> aileron
    const bankT = clamp(wrap(this.hdg - k.hdg) * 1.3, -0.4, 0.4); c.roll = clamp((bankT - k.bank) * 1.8 - rate.b * 0.7, -1, 1);
    // altitude -> climb angle -> elevator (positive = nose up)
    const vmax = Math.min(p.mass > 20000 ? 9 : 6, k.V * 0.12), vsT = clamp(ff + (this.alt - p.pos.y) * 0.12, -vmax, vmax), gT = Math.asin(clamp(vsT / Math.max(k.V, 20), -0.3, 0.3));
    c.pitch = clamp((gT - k.gamma) * 5 - rate.p * 0.8, -0.5, 0.5);
    c.yaw = 0; // no coordinated rudder: yaw is left to the airframe's own stability
    // speed -> throttle (PI-ish)
    this.thr = clamp(this.thr + (this.spd - k.V) * 0.01 * dt * 4, 0, 1); c.throttle = clamp(this.thr + (this.spd - k.V) * 0.02, 0, 1);
    this.st = k;
  }
}
