
/** Menu tab, mixed into Menu (see ../Menu.js). */
export class FlightTab {
  // ---- Flight
  r_flight() {
    const e = this.e, p = e.aircraft.player, c = p.controls, auto = e.settings.get('autoFlaps'), n = p.def.flaps.length;
    const T = [['gear', 'Landing gear', c.gearDown ? 'Down' : 'Up', c.gearDown, p.gearDamaged], ['spoiler', 'Spoilers', c.spoiler ? 'Out' : 'In', c.spoiler], ['reverse', 'Thrust reverse', c.reverse ? 'Armed' : 'Off', c.reverse],
      ['autobrake', 'Autobrake', c.autobrake ? 'Armed' : 'Off', c.autobrake], ['lights', 'Strobes', c.lights ? 'On' : 'Off', c.lights]];
    if (p.def.flight.jato) T.push(['jato', 'JATO', p.jatoLeft > 0 ? 'Firing' : 'Ready', p.jatoLeft > 0]);
    if (p.def.cargo) T.push(['ramp', 'Cargo ramp', c.rampOpen ? 'Open' : 'Closed', c.rampOpen], ['cargo', 'Load / airdrop', `${p.bay.length} in bay`, false]);
    const doors = p.mesh.userData.parts.doors; T.push(['door', 'Doors', doors.some(d => d.target) ? 'Open' : 'Closed', doors.some(d => d.target), doors.some(d => d.target) && (p.controls.throttle > 0.4 || !p.onGround)]);
    T.push(['interact', e.walk.mode === 'aircraft' ? 'Leave seat' : 'Get back in', e.walk.mode === 'aircraft' ? 'Needs a stopped aircraft' : 'Walk to a door and press E', false]);
    T.push(['reset', 'Reset flight', 'Back to the runway', false]);
    return `<h2>Flight</h2><p class="lead">Auto flaps picks a setting from your airspeed, gear and power, and retracts them if you go too fast. Choosing a flap setting yourself switches to manual.</p>
      <h3>Flaps</h3>${this.seg([['auto', 'Auto'], ...p.def.flaps.map((_, i) => [i, i])], auto ? 'auto' : c.flapIndex, 'flap', auto ? 'auto' : '')}
      <h3>Systems</h3><div class="tiles">${T.map(([a, l, s, on, w]) => `<button class="tile ${w ? 'warn' : on ? 'on' : ''}" data-act="${a}"><b>${l}</b><span>${w ? 'Damaged' : s}</span></button>`).join('')}</div>`;
  }
  w_flight() {
    this.body.querySelectorAll('[data-flap]').forEach(b => b.onclick = () => { const v = b.dataset.flap; if (v === 'auto') this.e.settings.set('autoFlaps', true, true), this.e.bus.emit('hud:message', 'Auto flaps on'); else this.e.bus.emit('flaps:set', +v); this.render(); });
    this.body.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { this.e.bus.emit('action', b.dataset.act); });
  }
}
