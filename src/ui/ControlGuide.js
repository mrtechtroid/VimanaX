import { keyLabel } from '../input/layout.js';

const KEYBOARD = [['Steer', [['KeyW'], ['KeyA', 'KeyS', 'KeyD']]], ['Rudder', [['KeyQ', 'KeyE']]], ['Power', [['KeyZ'], ['KeyX']]], ['Brake', [['Space']]]];
const TOUCH = [['Steer', '◎'], ['Power', '↕'], ['Rudder', '◀ ▶'], ['Look', 'Drag']];

/** Picture of the controls. `lit` lists key codes to highlight (keyboard only). */
export function controlGuide(touch, lit = []) {
  if (touch) return `<div class="guide">${TOUCH.map(([name, icon]) => `<figure><kbd>${icon}</kbd><figcaption>${name}</figcaption></figure>`).join('')}</div>`;
  const cap = c => `<kbd class="${lit.includes(c) ? 'lit' : ''}">${keyLabel(c)}</kbd>`;
  return `<div class="guide">${KEYBOARD.map(([name, rows]) => `<figure>${rows.map(r => `<div>${r.map(cap).join('')}</div>`).join('')}<figcaption>${name}</figcaption></figure>`).join('')}</div>`;
}
