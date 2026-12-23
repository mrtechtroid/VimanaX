import { UNITS } from '../../config/units.js';
import { TURB_LEVELS } from '../../world/Environment.js';
import { parseSeed } from '../../world/noise.js';
const WEATHER = ['clear', 'cloudy', 'overcast', 'fog'];

/** Menu tab, mixed into Menu (see ../Menu.js). */
export class WorldTab {
  // ---- World
  r_world() {
    const env = this.e.env, [sl, sk] = UNITS[this.e.settings.get('units')].speed;
    return `<h2>World</h2><p class="lead">Time, weather and wind apply instantly.</p>
      ${this.field('f-hour', 'Time of day', 0, 23, 1, Math.floor(env.hour), env.fmtHour())}
      <div class="seg">${[['Dawn', 6], ['Noon', 12], ['Sunset', 18], ['Night', 22]].map(([l, h]) => `<button data-hour="${h}">${l}</button>`).join('')}</div>
      <h3>Clock</h3>${this.seg([[0, 'Paused'], [1, 'Real time'], [60, '1 min = 1 h'], [600, '6 s = 1 h']], this.e.settings.get('timeScale'), 'clock')}<p class="note">With the clock running the sun, sky, clouds and lights change continuously.</p>
      <h3>Weather</h3>${this.seg(WEATHER.map(w => [w, w[0].toUpperCase() + w.slice(1)]), env.weather, 'wx')}
      <h3>Wind</h3>${this.field('f-ws', 'Strength', 0, 25, 1, env.wind.speed, `${Math.round(env.wind.speed * sk)} ${sl}`)}${this.field('f-wd', 'Blowing from', 0, 345, 15, env.wind.from, `${String(env.wind.from).padStart(3, '0')}\u00b0`)}
      <h3>Turbulence</h3>${this.seg(Object.keys(TURB_LEVELS).map(k => [k, k[0].toUpperCase() + k.slice(1)]), env.turbulence, 'turb')}<p class="note">Auto follows the weather, wind, low-level terrain effects and daytime thermals over land.</p>
      <details><summary>Advanced: world generation</summary><p class="note">The home archipelago is hand-made. Beyond it the world continues, generated from a seed: the same seed always gives the same land, rivers, airstrips and villages.</p>
      <div class="field seedrow"><label for="f-seed">Seed</label><input id="f-seed" type="text" maxlength="24" spellcheck="false" autocomplete="off" value="${this.seedText()}"><output></output></div>
      <div class="tiles"><button class="tile" data-wild="apply"><b>Apply seed</b><span>Reloads the world</span></button><button class="tile" data-wild="random"><b>Random seed</b><span>Reloads the world</span></button><button class="tile" data-wild="strip"><b>Nearest airstrip</b><span>Start a flight there</span></button></div>
      ${this.sw('endlessWorld', 'Endless world', 'Off: open ocean beyond the home map. Applies after reload')}${this.sw('treeDetail01', 'Dense forests', 'Off: sparser trees, lighter on slow devices. Applies to newly loaded areas')}
      </details>
      <h3>Picture</h3>${this.sw('toneMapping', 'Cinematic tone mapping', 'Softer highlights and richer colour. Turn off if the picture looks too dark')}
      ${this.sw('adaptiveRes', 'Adaptive resolution', 'Lowers internal render resolution automatically when frames run slowly, and restores it when there is headroom')}
      <h3>Units</h3>${this.seg(Object.keys(UNITS).map(u => [u, u[0].toUpperCase() + u.slice(1)]), this.e.settings.get('units'), 'unit')}`;
  }
  seedText() { const u = new URLSearchParams(location.search).get('seed'); return String(u ?? this.e.settings.get('worldSeed')).replace(/[^\w .-]/g, ''); }
  /** Seed buttons. A seed in the address bar would override the saved one, so it is dropped before reloading. */
  wireWild() {
    const b = this.body, S = this.e.settings, reload = seed => { S.set('worldSeed', seed, true); const u = new URL(location.href); u.searchParams.delete('seed'); location.href = u.toString(); };
    b.querySelectorAll('[data-wild]').forEach(x => x.onclick = () => {
      const k = x.dataset.wild;
      if (k === 'random') reload(Math.floor(Math.random() * 1e9));
      else if (k === 'apply') reload(parseSeed(b.querySelector('#f-seed').value));
      else { const w = this.e.world, p = this.e.aircraft.player, a = w.nearestAirstrip(p.pos.x, p.pos.z); if (!a) return this.e.bus.emit('hud:message', 'No generated airstrip nearby. Turn on Endless world'); p.airport = a.id; this.e.bus.emit('action', 'reset'); this.toggle(false); this.e.bus.emit('hud:message', a.name); }
    });
    const dense = b.querySelector('[data-sw="treeDetail01"]'); if (dense) { dense.setAttribute('aria-checked', S.get('treeDetail') >= 1); dense.onclick = () => { const on = S.get('treeDetail') < 1; S.set('treeDetail', on ? 1 : 0.5, true); dense.setAttribute('aria-checked', on); if (this.e.world.renderer) this.e.world.renderer.forest.level = on ? 1 : 0.5; }; }
  }
  w_world() {
    const env = this.e.env, b = this.body, [sl, sk] = UNITS[this.e.settings.get('units')].speed, $ = s => b.querySelector(s);
    const bind = (id, fn, fmt) => { const i = $('#' + id), o = $('#' + id + '-o'); i.oninput = () => { fn(+i.value); env.apply(); o.textContent = fmt(+i.value); }; };
    bind('f-hour', v => env.hour = v, v => env.fmtHour(v)); bind('f-ws', v => env.wind.speed = v, v => `${Math.round(v * sk)} ${sl}`); bind('f-wd', v => env.wind.from = v, v => `${String(v).padStart(3, '0')}\u00b0`);
    b.querySelectorAll('[data-hour]').forEach(x => x.onclick = () => { env.hour = +x.dataset.hour; env.apply(); this.render(); });
    b.querySelectorAll('[data-clock]').forEach(x => x.onclick = () => { this.e.settings.set('timeScale', +x.dataset.clock, true); this.render(); }); this.wireSwitches();
    b.querySelectorAll('[data-wx]').forEach(x => x.onclick = () => { env.weather = x.dataset.wx; env.apply(); this.render(); });
    b.querySelectorAll('[data-turb]').forEach(x => x.onclick = () => { env.turbulence = x.dataset.turb; this.render(); });
    b.querySelectorAll('[data-unit]').forEach(x => x.onclick = () => { this.e.settings.set('units', x.dataset.unit, true); this.render(); }); this.wireWild();
  }
}
