import { UNITS } from '../config/units.js';
import { gradeLanding } from './landing.js';

/** End-of-flight feedback: a passing card after a landing, a dialog with next steps after a crash. */
export class FlightReport {
  init(e) {
    this.e = e; this.wait = 0;
    const root = document.getElementById('hud');
    root.insertAdjacentHTML('beforeend', `<div id="landCard" class="glass" role="status" hidden><i></i><b></b><span></span></div>
      <div id="crashCard" class="glass" role="alertdialog" aria-labelledby="crashTitle" hidden><h2 id="crashTitle">You crashed</h2><p></p>
      <div><button type="button" data-do="reset">Try again</button><button type="button" data-do="aircraft">Change aircraft</button></div></div>`);
    this.land = root.querySelector('#landCard'); this.crash = root.querySelector('#crashCard');
    this.crash.onclick = ev => {
      const what = ev.target.closest('[data-do]')?.dataset.do; if (!what) return;
      if (what === 'reset') e.bus.emit('action', 'reset'); else { e.menu.show('aircraft'); e.menu.toggle(true); }
    };
    e.bus.on('aircraft:impact', ({ ac, speed }) => { if (ac === e.aircraft.player && !ac.destroyed) this.hit = speed; });
    e.bus.on('aircraft:touchdown', ({ ac, sink }) => { if (ac === e.aircraft.player && !ac.destroyed) this.showLanding(sink, ac.def.flight.crashSink); });
    e.bus.on('aircraft:spawn', () => { this.hit = 0; this.land.hidden = true; });
  }
  showLanding(sink, limit) {
    const [unit, k] = UNITS[this.e.settings.get('units')].vs, g = gradeLanding(sink, limit), [stars, title, detail] = this.land.children;
    stars.textContent = '★'.repeat(g.stars) + '☆'.repeat(3 - g.stars); title.textContent = g.label;
    detail.textContent = `Touched down at ${(sink * k).toFixed(k > 10 ? 0 : 1)} ${unit}`;
    this.land.hidden = false; clearTimeout(this.timer); this.timer = setTimeout(() => { this.land.hidden = true; }, 4500);
  }
  update(dt) {
    const a = this.e.aircraft.player, down = !!a?.destroyed;
    this.wait = down ? this.wait + dt : 0;
    const show = down && this.wait > 1.2 && !this.e.menu?.isOpen;
    if (show === !this.crash.hidden) return;
    this.crash.hidden = !show; document.body.classList.toggle('crashed', show);
    if (!show) return;
    this.land.hidden = true;
    this.crash.querySelector('p').textContent = this.hit ? `Impact at ${Math.round(this.hit * 3.6)} km/h.` : 'The aircraft is beyond repair.';
    this.crash.querySelector('button').focus({ preventScroll: true });
  }
}
