import { MISSIONS } from '../../missions/definitions.js';
import { unlocked } from '../../missions/scoring.js';

export class MissionsTab {
  r_missions() {
    const stars = this.e.settings.get('missionStars') || {};
    return `<h2>Missions</h2><div class="pause-list">${MISSIONS.map((m, i) => `<button type="button" data-mission="${m.id}" ${unlocked(MISSIONS, i, stars) ? '' : 'disabled'}><b>${m.name}</b> ${'★'.repeat(stars[m.id] || 0)}<small>${unlocked(MISSIONS, i, stars) ? m.brief : 'Finish the mission above first'}</small></button>`).join('')}</div>`;
  }
  w_missions() {
    this.body.querySelectorAll('[data-mission]').forEach(b => b.onclick = () => { this.toggle(false); this.e.missions.start(b.dataset.mission); this.e.splash?.go(); });
  }
}
