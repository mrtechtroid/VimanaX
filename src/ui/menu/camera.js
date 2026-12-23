import { CAMERA_MODES } from '../../camera/CameraManager.js';

/** Menu tab, mixed into Menu (see ../Menu.js). */
export class CameraTab {
  // ---- Camera
  r_camera() {
    const cm = this.e.cameras, s = this.e.settings;
    return `<h2>Camera</h2><p class="lead">${CAMERA_MODES[cm.i].hint}</p>${this.seg(CAMERA_MODES.map(m => [m.id, m.label]), cm.mode, 'cam')}
      <h3>Look around</h3>${this.field('f-sens', 'Look sensitivity', 0.3, 2.5, 0.1, s.get('cameraSensitivity'), s.get('cameraSensitivity').toFixed(1) + 'x')}${this.field('f-fov', 'Field of view', 40, 95, 1, s.get('fov'), s.get('fov') + '\u00b0')}
      ${this.sw('camRecenter', 'Return to centre', 'Chase, cockpit and wing views ease back after you let go')}
      <p class="note">Drag anywhere on the view to look around or orbit, scroll or pinch to zoom, double-click to reset. Keys: , . look left/right, ; / look up/down, - = zoom, 5 reset. Gamepad: D-pad to look, right stick click to reset.</p>`;
  }
  w_camera() {
    this.body.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => { this.e.cameras.set(b.dataset.cam); this.render(); });
    this.slider('f-sens', 'cameraSensitivity', v => v, v => v.toFixed(1) + 'x'); this.slider('f-fov', 'fov', v => v, v => v + '\u00b0'); this.wireSwitches();
  }
}
