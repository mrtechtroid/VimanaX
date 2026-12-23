import { keyLabel } from '../../input/layout.js';
import { isPortal } from '../../config/platform.js';
import { rebindHTML, wireRebind } from '../Rebind.js';
const TOUCH = [
  ['Flying', [['Left pad', 'Pitch and roll. Pull down to climb, push up to dive'], ['\u25c0 \u25b6', 'Rudder and nose wheel'], ['Right slider', 'Engine power. It stays where you leave it'], ['Brake', 'Wheel brakes while held']]],
  ['Buttons', [['Gear', 'Landing gear up or down'], ['Flaps', 'Auto flaps on or off. Flap \u2212 and + switch to manual'], ['More', 'Spoilers, reverse, strobes, autopilot, map, ramp and cargo'], ['View', 'Next camera']]],
  ['Looking around', [['Drag', 'Look around or orbit'], ['Pinch', 'Zoom'], ['Double tap', 'Reset the view']]],
  ['On foot', [['Left pad', 'Walk'], ['Use', 'Doors, seats, ramp, vehicles'], ['Jump  Run', 'Jump, or hold a sprint'], ['Drag', 'Look']]],
  ['Tilt steering', [['Controls tab', 'Turn on Tilt steering, hold the phone like a wheel. Invert pitch if it feels backwards']]],
];
const KEYS = [
  ['Flying', [['W S', 'Pitch'], ['A D', 'Roll'], ['Q E', 'Yaw / nose wheel'], ['Z X', 'Throttle up / down'], ['Space', 'Brake'], ['R', 'Thrust reverse'], ['O', 'Spoilers'], ['8', 'Autopilot (W/S altitude, A/D heading, Z/X speed)'], ['\\', 'Autopilot approach to a runway']]],
  ['Configuration', [['G', 'Landing gear'], ['4', 'Auto flaps on / off'], ['F V', 'Flaps down / up (manual)'], ['B', 'Autobrake'], ['L', 'Strobes'], ['J', 'JATO'], ['6', 'Open / close nearest door']]],
  ['On foot and vehicles', [['Enter', 'Stand up from seat / leave vehicle'], ['E', 'Interact (doors, seats, vehicles, ramp) on foot'], ['W A S D', 'Walk / drive'], ['Shift', 'Sprint'], ['Space', 'Jump (brake in a vehicle)'], ['Mouse', 'Look (click view to capture)'], ['C', 'First / third person']]],
  ['Cargo', [['I', 'Cargo ramp'], ['K', 'Load / unload / airdrop'], ['Drive up the ramp', 'Secures a vehicle in the bay']]],
  ['Camera', [['C', 'Next camera'], ['Drag', 'Look around / orbit'], ['Wheel', 'Zoom'], ['Double-click or 5', 'Reset view'], [', .', 'Look left / right'], ['; /', 'Look up / down'], ['- =', 'Zoom out / in']]],
  ['World and interface', [['T', 'Time'], ['M', 'Weather'], ['7', 'Turbulence level'], ['[ ]  Y', 'Wind strength / direction'], ['U', 'Units'], ['P', 'Map'], ['2', 'Clear route'], ['9', 'Cycle HUD'], ['0', 'Sound'], ['1', 'Tilt steering'], ...(isPortal() ? [] : [['3', 'Fullscreen']]), ['Esc  `', 'Menu'], ['Backspace', 'Reset aircraft'], ['Tab  N', 'Next aircraft / livery']]],
];

/** Menu tab, mixed into Menu (see ../Menu.js). */
export class HelpTab {
  // ---- Keys
  w_help() { if (!document.body.classList.contains('coarse')) wireRebind(this.body, this.e, () => this.render()); }
  r_help() {
    if (document.body.classList.contains('coarse')) return `<h2>Touch controls</h2><p class="lead">Hold the phone sideways. Everything not on screen is in this menu.</p>${TOUCH.map(([g, rows]) => `<h3>${g}</h3><div class="keys">${rows.map(([k, d]) => `<div><span>${d}</span><kbd>${k}</kbd></div>`).join('')}</div>`).join('')}`;
    return `<h2>Keys</h2><p class="lead">Everything here is also in the Flight, Camera and World tabs.</p>${KEYS.map(([g, rows]) => `<h3>${g}</h3><div class="keys">${rows.map(([k, d]) => `<div><span>${d}</span><kbd>${k.replace(/\b[A-Z]\b/g, c => keyLabel('Key' + c))}</kbd></div>`).join('')}</div>`).join('')}${rebindHTML(this.e.settings)}`; }
}
