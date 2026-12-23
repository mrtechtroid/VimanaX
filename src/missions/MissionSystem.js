import * as THREE from 'three';
import { MISSIONS } from './definitions.js';
import { timeStars, aimStars, onRunway } from './scoring.js';
import { gradeLanding } from '../ui/landing.js';

/** Runs one mission: setup, objective marker, completion, stars and saved progress. Free flight = no active mission. */
export class MissionSystem {
  constructor() { this.m = null; this.rings = []; }
  init(e) {
    this.e = e;
    document.getElementById('hud').insertAdjacentHTML('beforeend', `<div id="obj" class="glass" hidden><i>▲</i><span></span></div>
      <div id="result" class="glass" role="dialog" aria-label="Mission result" hidden><i></i><h2></h2><p></p><div><button data-r="retry">Retry</button><button data-r="next">Next mission</button><button data-r="free">Free flight</button></div></div>`);
    this.obj = document.getElementById('obj'); this.card = document.getElementById('result');
    this.card.onclick = ev => {
      const r = ev.target.closest('[data-r]')?.dataset.r; if (!r) return; const i = MISSIONS.indexOf(this.m);
      if (r === 'retry') this.start(this.m.id); else if (r === 'next') this.start(MISSIONS[i + 1].id); else this.stop();
    };
    e.bus.on('aircraft:spawn', ac => { if (!this.m) return; if (ac.def.id !== 'light-prop') this.stop(); else this.setup(ac); });
    e.bus.on('aircraft:touchdown', ({ ac, sink }) => {
      if (this.m?.goal.land && ac === e.aircraft.player && !ac.destroyed && onRunway(ac.pos.x, ac.pos.z, this.runway())) this.touch = { sink, x: ac.pos.x, z: ac.pos.z };
      else this.touch = null;
    });
  }
  runway() { return this.e.world.cfg.airports.find(a => a.id === this.m.goal.land); }
  start(id) {
    this.stop(); this.m = MISSIONS.find(m => m.id === id);
    const env = this.e.env; this.wind = { ...env.wind };
    if (this.m.wind) { Object.assign(env.wind, this.m.wind); env.apply(); }
    this.e.aircraft.player.airport = 'main'; this.e.aircraft.respawn('light-prop', 0); // the spawn event runs setup()
    this.e.bus.emit('hud:message', this.m.brief);
  }
  setup(ac) {
    this.clear(); this.t = 0; this.next = 0; this.done = false; this.touch = null; const { air, goal } = this.m;
    if (air) { ac.place(air.x, air.y, air.z, 0); ac.vel.set(0, -2, -air.speed); this.e.input.state.throttle = air.throttle; }
    for (const [x, y, z] of goal.rings || []) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(30, 2, 8, 32), new THREE.MeshBasicMaterial({ color: 0xff62d2 }));
      ring.position.set(x, y, z); this.e.scene.add(ring); this.rings.push(ring);
    }
    this.rings.forEach((r, i) => { const n = this.rings[i + 1] || this.rings[i - 1]; if (n) r.lookAt(n.position); });
  }
  clear() { for (const r of this.rings) { this.e.scene.remove(r); r.geometry.dispose(); r.material.dispose(); } this.rings = []; this.card.hidden = true; this.obj.hidden = true; this.e.hold('result', false); }
  stop() {
    if (!this.m) return; this.clear(); this.m = null;
    Object.assign(this.e.env.wind, this.wind); this.e.env.apply();
  }
  finish(stars) {
    this.done = true; this.obj.hidden = true;
    const S = this.e.settings, best = S.get('missionStars') || {}, id = this.m.id;
    S.set('missionStars', { ...best, [id]: Math.max(stars, best[id] || 0) }, true);
    const [i, h, p] = this.card.children;
    i.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars); h.textContent = `${this.m.name} complete`; p.textContent = `Time ${Math.round(this.t)} s`;
    this.card.querySelector('[data-r="next"]').hidden = this.m === MISSIONS.at(-1);
    this.card.hidden = false; this.e.hold('result');
  }
  update(dt) {
    const a = this.e.aircraft.player, m = this.m; if (!m || this.done || a.destroyed) { this.obj.hidden = true; return; }
    this.t += dt; const g = m.goal; let target = null, text = '';
    if (g.climb) {
      const agl = a.pos.y - this.e.world.groundHeight(a.pos.x, a.pos.z);
      if (agl >= g.climb) return this.finish(timeStars(this.t, m.par));
      text = `Climb to ${g.climb} m: ${Math.max(0, Math.round(agl))} m`;
    } else if (g.rings) {
      const ring = this.rings[this.next];
      if (a.pos.distanceTo(ring.position) < 34) { ring.visible = false; this.e.bus.emit('sfx', 'click'); if (++this.next === this.rings.length) return this.finish(timeStars(this.t, m.par)); }
      target = this.rings[this.next].position; text = `Ring ${this.next + 1} of ${this.rings.length}, altitude ${Math.round(target.y)} m`;
    } else {
      const r = this.runway(), [x, z] = g.aim || [r.x, r.z];
      if (this.touch && a.onGround && a.vel.length() < 15) {
        const landing = gradeLanding(this.touch.sink, a.def.flight.crashSink).stars;
        return this.finish(g.aim ? Math.min(landing, aimStars(Math.hypot(this.touch.x - x, this.touch.z - z))) : landing);
      }
      target = { x, z }; text = `Land at ${r.name}`;
    }
    const arrow = this.obj.firstChild; arrow.hidden = !target;
    if (target) {
      const dx = target.x - a.pos.x, dz = target.z - a.pos.z, brg = Math.atan2(dx, -dz) * 180 / Math.PI;
      arrow.style.transform = `rotate(${Math.round(brg - (this.e.hud.S?.hdg || 0))}deg)`; text += ` (${(Math.hypot(dx, dz) / 1000).toFixed(1)} km)`;
    }
    this.obj.lastChild.textContent = text; this.obj.hidden = false;
  }
}
