
import { AircraftTab } from './menu/aircraft.js';
import { FlightTab } from './menu/flight.js';
import { WorldTab } from './menu/world.js';
import { CameraTab } from './menu/camera.js';
import { ControlsTab } from './menu/controls.js';
import { HelpTab } from './menu/help.js';
import { PauseTab } from './menu/pause.js';
import { MissionsTab } from './menu/missions.js';
const TABS = [['pause', 'Pause'], ['missions', 'Missions'], ['aircraft', 'Aircraft'], ['flight', 'Flight'], ['world', 'World'], ['camera', 'Camera'], ['controls', 'Settings'], ['help', 'Keys']];

/** Tabbed menu overlay. Pauses the simulation (setting `pauseOnMenu`). Esc or the menu button toggles it; 'help' opens the Keys tab. */
export class Menu {
  constructor() { this.alwaysUpdate = true; this.tab = 'aircraft'; this.isOpen = false; }
  init(e) {
    this.e = e; const el = this.el = document.createElement('div'); el.id = 'menu'; el.hidden = true;
    el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Menu"><nav class="rail"><h1>VimanaX<small>Free flight</small></h1>${TABS.map(([id, l]) => `<button class="tab" role="tab" data-tab="${id}">${id === 'help' && document.body.classList.contains('coarse') ? 'Touch' : l}</button>`).join('')}<div class="grow"></div><button class="tab go" data-close>Resume</button></nav><div class="mbody" id="mbody"></div></div>`;
    document.getElementById('hud').appendChild(el); this.body = el.querySelector('#mbody');
    el.addEventListener('click', ev => {
      if (ev.target === el) return this.toggle(false);
      if (ev.target.closest('[data-close]')) { this.toggle(false); if (this.e.splash?.open) this.e.missions.stop(); return this.e.splash?.go(); } // on the title screen the rail button takes off
      const t = ev.target.closest('[data-tab]'); if (t) this.show(t.dataset.tab);
    });
    el.addEventListener('keydown', ev => { // keep Tab inside the dialog while it is open
      if (ev.key !== 'Tab' || !this.isOpen) return; const f = [...el.querySelectorAll('button,input,[tabindex="0"]')].filter(x => x.offsetParent !== null); if (!f.length) return;
      const first = f[0], last = f[f.length - 1]; if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); } else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    });
    e.bus.on('action', a => { if (a === 'menu') { if (e.splash?.open && !this.isOpen) return; if (!this.isOpen) this.tab = 'pause'; this.toggle(); } else if (a === 'help') { this.show('help'); this.toggle(true); }
      else if (['gear', 'flapsDown', 'flapsUp', 'flapsAuto', 'spoiler', 'reverse', 'lights', 'autobrake', 'jato', 'ramp', 'cargo', 'nextAircraft', 'nextLivery', 'reset'].includes(a)) this.refresh(); });
    e.bus.on('settings', ({ key }) => { if (key === 'autoFlaps' || key === 'units') this.refresh(); }); e.bus.on('flaps:set', () => this.refresh());
    e.bus.on('settings', ({ key }) => { if (key === 'pauseOnMenu' && this.isOpen) e.paused = e.settings.get('pauseOnMenu'); });
  }
  toggle(on = !this.isOpen) {
    this.isOpen = on; this.el.hidden = !on; const title = !!this.e.splash?.open;
    this.el.querySelector('[data-close]').textContent = title ? 'Take off' : 'Resume'; this.el.querySelector('[data-tab="pause"]').hidden = title; document.body.classList.toggle('menu-open', on || document.body.classList.contains('splash-open')); this.e.paused = on && this.e.settings.get('pauseOnMenu');
    if (on) { this.show(this.tab); this.el.querySelector('.tab[aria-selected=true]')?.focus?.({ preventScroll: true }); } else document.activeElement?.blur?.();
  }
  show(tab) { this.tab = tab; this.el.querySelectorAll('.tab[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); this.render(); }
  refresh() { if (this.isOpen && (this.tab === 'flight' || this.tab === 'aircraft')) this.render(); } // state-driven tabs only: re-rendering a slider tab mid-drag would break the drag
  render() {
    const st = this.body.scrollTop; this.body.innerHTML = this['r_' + this.tab](); this.body.scrollTop = st; this['w_' + this.tab]?.();
  }
  // ---- helpers
  seg(items, cur, attr, cls = '') { return `<div class="seg">${items.map(([v, l]) => `<button class="${String(v) === String(cur) ? 'sel ' + cls : ''}" data-${attr}="${v}">${l}</button>`).join('')}</div>`; }
  field(id, label, min, max, step, val, out) { return `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}"><output id="${id}-o">${out}</output></div>`; }
  sw(key, label, hint = '') { return `<div class="switch"><span>${label}${hint ? `<small>${hint}</small>` : ''}</span><button role="switch" data-sw="${key}" aria-checked="${key === 'treeDetail01' ? this.e.settings.get('treeDetail') >= 1 : this.e.settings.get(key)}" aria-label="${label}"></button></div>`; }
  slider(id, key, map, fmt) { const i = this.body.querySelector('#' + id), o = this.body.querySelector('#' + id + '-o'); i.oninput = () => { const v = map(+i.value); this.e.settings.set(key, v, true); o.textContent = fmt(v); }; }
  wireSwitches() { this.body.querySelectorAll('[data-sw]:not([data-sw="treeDetail01"])').forEach(b => b.onclick = () => { const k = b.dataset.sw; this.e.settings.set(k, !this.e.settings.get(k), true); b.setAttribute('aria-checked', this.e.settings.get(k)); }); }
}

for (const Tab of [MissionsTab, AircraftTab, FlightTab, WorldTab, CameraTab, ControlsTab, HelpTab, PauseTab]) for (const k of Object.getOwnPropertyNames(Tab.prototype)) if (k !== 'constructor') Menu.prototype[k] = Tab.prototype[k];
