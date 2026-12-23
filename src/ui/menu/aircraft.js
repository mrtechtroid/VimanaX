import { AIRCRAFT_INFO } from './aircraftInfo.js';
import { UNITS } from '../../config/units.js';
import { flapSpeeds } from '../../aircraft/FlapLogic.js';
const ROLE = { 'civil-light': 'Light civil', 'military-transport': 'Military transport' };
const hex = n => '#' + n.toString(16).padStart(6, '0');

/** Menu tab, mixed into Menu (see ../Menu.js). */
export class AircraftTab {
  // ---- Aircraft
  r_aircraft() {
    const e = this.e, reg = e.aircraft.registry, p = e.aircraft.player, [sl, sk] = UNITS[e.settings.get('units')].speed;
    const plane = (d, l) => { const w = 0.35 + 0.6 * Math.min(1, Math.sqrt(d.flight.wingArea) / 12.6), b = hex(l.body), a = hex(l.accent);
      return `<svg viewBox="0 0 160 80" aria-hidden="true"><ellipse cx="80" cy="40" rx="${8 + w * 4}" ry="34" fill="${b}"/><rect x="${80 - 70 * w}" y="30" width="${140 * w}" height="12" rx="3" fill="${b}"/><rect x="${80 - 70 * w}" y="40" width="${140 * w}" height="3" fill="${a}"/><rect x="66" y="64" width="28" height="6" rx="2" fill="${b}"/><rect x="77" y="52" width="6" height="22" rx="2" fill="${a}"/></svg>`; };
    return `<h2>Choose an aircraft</h2><p class="lead">Switching aircraft puts you back on the main runway.</p><div class="cards">${reg.ids().map(id => {
      const d = reg.get(id), sel = p.def.id === id, l = d.liveries[sel ? p.livery : 0], s = flapSpeeds(d);
      return `<div class="card ${sel ? 'sel' : ''}" data-ac="${id}" tabindex="0" role="button">${plane(d, l)}<h4>${d.name.split(' (')[0]}</h4><p>${ROLE[d.role] || d.role}</p><p class="fit">${(AIRCRAFT_INFO[id] || []).join(': ')}</p>
        <dl><div><dt>Stall speed</dt><dd>${Math.round(s.vs0 * sk)} ${sl}</dd></div><div><dt>Weight</dt><dd>${(d.flight.mass / 1000).toFixed(1)} t</dd></div><div><dt>Payload</dt><dd>${d.cargo ? (d.cargo.maxMass / 1000).toFixed(0) + ' t' : 'none'}</dd></div></dl>
        <div class="liv">${d.liveries.map((v, i) => `<button data-ac="${id}" data-liv="${i}" class="${sel && p.livery === i ? 'sel' : ''}"><i style="background:${hex(v.body)};border-color:${hex(v.accent)}"></i>${v.name}</button>`).join('')}</div></div>`; }).join('')}</div>`;
  }
  w_aircraft() {
    const go = (id, liv) => { const p = this.e.aircraft.player; this.e.aircraft.respawn(id, liv ?? (id === p.def.id ? p.livery : 0)); this.render(); };
    this.body.querySelectorAll('[data-liv]').forEach(b => b.onclick = ev => { ev.stopPropagation(); go(b.dataset.ac, +b.dataset.liv); });
    this.body.querySelectorAll('.card').forEach(c => { c.onclick = () => go(c.dataset.ac); c.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(c.dataset.ac); } }; });
  }
}
