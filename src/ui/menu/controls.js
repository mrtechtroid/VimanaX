import { isPortal } from '../../config/platform.js';

/** Menu tab, mixed into Menu (see ../Menu.js). */
export class ControlsTab {
  // ---- Controls
  r_controls() {
    const s = this.e.settings;
    return `<h2>Controls</h2><p class="lead">Keyboard, gamepad and touch work together.</p>${this.field('f-cs', 'Control sensitivity', 0.4, 1.6, 0.1, s.get('controlSensitivity'), s.get('controlSensitivity').toFixed(1) + 'x')}
      ${this.field('f-shake', 'Camera shake', 0, 2, 0.1, s.get('cameraShake'), s.get('cameraShake').toFixed(1) + 'x')}
      ${this.sw('sound', 'Sound')}${this.sw('coach', 'Flight tips', 'A short hint at each stage: power, rotate, gear up')}${this.sw('autoDoors', 'Close doors automatically', 'After you climb into the seat')}${this.sw('cockpitHud', 'Show flight display in cockpit view', 'Off: use the instruments in the panel')}${this.sw('pauseOnMenu', 'Pause while menu is open')}
      ${this.touchSection()}
      <h3>Devices</h3><div class="tiles"><button class="tile" data-act="tilt"><b>Tilt steering</b><span>Phones and tablets</span></button><button class="tile" data-act="tiltInvert"><b>Invert tilt pitch</b><span>If it feels backwards</span></button>${isPortal() ? '' : '<button class="tile" data-act="fullscreen"><b>Fullscreen</b><span>Toggle</span></button>'}</div>
      <p class="note">Gamepad: left stick pitch and roll, right stick yaw and throttle, A brake, X gear, LB / RB flaps, B auto flaps, Y camera, Back map, Start menu.</p>`;
  }
  touchSection() {
    if (!document.body.classList.contains('coarse')) return ''; const s = this.e.settings, pc = v => Math.round(v * 100) + '%';
    return `<h3>Touch controls</h3>${this.sw('touchLeft', 'Left-handed layout', 'Swaps the stick and the power slider')}${this.sw('touchFloat', 'Floating stick', 'The stick appears under your thumb')}${this.sw('haptics', 'Vibration', 'On buttons and impacts (Android only)')}
      ${this.field('f-tscale', 'Control size', 0.7, 1.5, 0.05, s.get('touchScale'), pc(s.get('touchScale')))}${this.field('f-topac', 'Control opacity', 0.4, 1, 0.05, s.get('touchOpacity'), pc(s.get('touchOpacity')))}`;
  }
  w_controls() {
    const pc = v => Math.round(v * 100) + '%'; if (this.body.querySelector('#f-tscale')) { this.slider('f-tscale', 'touchScale', v => v, pc); this.slider('f-topac', 'touchOpacity', v => v, pc); }
    this.slider('f-cs', 'controlSensitivity', v => v, v => v.toFixed(1) + 'x'); this.slider('f-shake', 'cameraShake', v => v, v => v.toFixed(1) + 'x'); this.wireSwitches(); this.body.querySelectorAll('[data-act]').forEach(b => b.onclick = () => this.e.bus.emit('action', b.dataset.act)); }
}
