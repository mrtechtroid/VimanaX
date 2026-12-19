import * as THREE from 'three';
import { buildSettlement, buildRoadMesh, setWindowGlow } from './Settlement.js';

export class Scenery {
  constructor(T, scene, colliders = null) { this.T = T; this.scene = scene; this.col = colliders; this.group = new THREE.Group(); scene.add(this.group); this.roads = []; this.buildTowns(); this.buildRoads(); }

  /** Is (x,z) buildable? */
  ok(x, z) { const T = this.T, h = T.heightAt(x, z); return h > 3 && h < 140 && T.slopeAt(x, z) < 0.16 && !T.nearRiver(x, z) && !T.isWater(x, z) && !T.cfg.airports.some(a => Math.hypot(a.x - x, a.z - z) < a.length * 0.5 + 280); }

  buildTowns() {
    this.town = buildSettlement(this.T, this.T.towns, { colliders: this.col, ok: (x, z) => this.ok(x, z) }); this.group.add(this.town.group);
    this.roads.push(...this.town.roads); this.win = this.town.win;
  }
  /** 0 = daylight .. 1 = dark: fades the window lights in after sunset. */
  setDark(d) { setWindowGlow(this.win, d); this.onDark?.(d); }

  /** Greedy route-finder that hugs low-slope dry land; returns polyline or null. */
  route(a, b) {
    const T = this.T, pts = [{ x: a.x, z: a.z }]; let x = a.x, z = a.z, hd = Math.atan2(b.z - a.z, b.x - a.x);
    for (let n = 0; n < 900; n++) {
      const tx = b.x - x, tz = b.z - z; if (Math.hypot(tx, tz) < 45) { pts.push({ x: b.x, z: b.z }); return pts; }
      const want = Math.atan2(tz, tx); let best = null, bs = 1e9;
      for (let k = -6; k <= 6; k++) {
        const ang = want + k * 0.2, nx = x + Math.cos(ang) * 30, nz = z + Math.sin(ang) * 30, h = T.heightAt(nx, nz);
        if (h < 1.8 || T.isWater(nx, nz) || T.nearRiver(nx, nz)) continue;
        const dh = Math.abs(h - T.heightAt(x, z)) / 30, turn = Math.abs(((ang - hd + Math.PI * 3) % (Math.PI * 2)) - Math.PI), sc = dh * 14 + Math.abs(k) * 0.12 + Math.min(turn, 1) * 0.5 + (dh > 0.14 ? 4 : 0);
        if (sc < bs) { bs = sc; best = { nx, nz, ang }; }
      }
      if (!best) return null; x = best.nx; z = best.nz; hd = best.ang; pts.push({ x, z });
    }
    return null;
  }
  buildRoads() {
    const T = this.T, nodes = [...T.towns.map(t => ({ x: t.x, z: t.z, id: t.id })), ...T.cfg.airports.filter(a => (a.surface || 'asphalt') === 'asphalt').map(a => { const r = a.heading * Math.PI / 180, s = (a.side || 1); return { x: a.x + Math.cos(r) * s * (a.width / 2 + (a.length >= 1000 ? 110 : 60)), z: a.z + Math.sin(r) * s * (a.width / 2 + (a.length >= 1000 ? 110 : 60)), id: a.id }; })], done = new Set();
    for (const n of nodes) {
      const near = nodes.filter(m => m !== n).sort((p, q) => Math.hypot(p.x - n.x, p.z - n.z) - Math.hypot(q.x - n.x, q.z - n.z)).slice(0, 2);
      for (const m of near) { const key = [n.id, m.id].sort().join('|'); if (done.has(key) || Math.hypot(m.x - n.x, m.z - n.z) > 6500) continue; done.add(key); const r = this.route(n, m); if (r) this.roads.push({ pts: r, w: 7, town: false }); }
    }
    const m = buildRoadMesh(T, this.roads, (x, z, h) => T.cfg.airports.some(ap => Math.hypot(ap.x - x, ap.z - z) < ap.length * 0.5 + 120 && Math.abs(h - ap.elev) > 2)); if (m) this.group.add(m);
  }
}
