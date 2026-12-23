/** Pause screen: what a player needs mid-flight. Setup lives in the other tabs. */
export class PauseTab {
  r_pause() {
    const items = [['resume', 'Resume'], ['restart', 'Restart flight'], ['aircraft', 'Change aircraft'], ['controls', 'Settings']];
    if (this.e.splash?.el?.isConnected) items.push(['title', 'Quit to title']);
    return `<h2>Paused</h2><div class="pause-list">${items.map(([id, label]) => `<button type="button" data-pause="${id}">${label}</button>`).join('')}</div>`;
  }
  w_pause() {
    this.body.querySelectorAll('[data-pause]').forEach(b => b.onclick = () => {
      const id = b.dataset.pause; if (id === 'aircraft' || id === 'controls') return this.show(id);
      this.toggle(false);
      if (id === 'restart') this.e.bus.emit('action', 'reset'); else if (id === 'title') this.e.splash.show();
    });
  }
}
