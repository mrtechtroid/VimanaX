import * as THREE from 'three';
import { UNITS } from '../config/units.js';
const _v = new THREE.Vector3(), D2R = Math.PI / 180;
const C = { sea1: '#1b5d80', sea2: '#0d3a56', sand: '#cdbf8c', land: '#4a7a3e', hill: '#355a31', txt: '#e8f2f0', mag: '#ff62d2', cyan: '#58d6ff', line: 'rgba(200,230,240,.16)' };
const TILE = 6000, TRES = 64, ROWS = 8;       // outer-world map tiles: 94 m per pixel, filled 8 rows per tick
const FONT = (px, w = 400) => `${w} ${px}px "B612", system-ui, sans-serif`;

/** Heading-up circular minimap (tap to expand) + north-up full map: tap to add route waypoints (snaps to airports). Corner X closes. Route advances automatically. */
export class MapUI {
  constructor() { this.route = []; this.idx = 0; this.big = false; this.tiles = new Map(); this.view = { x: 0, z: 0 }; }
  init(e) {
    this.e = e; const c = this.c = document.createElement('canvas'); c.id = 'map'; document.getElementById('hud').appendChild(c); this.g = c.getContext('2d'); this.layout();
    addEventListener('resize', () => this.layout());
    e.bus.on('action', a => { if (a === 'map') { this.big = !this.big; this.layout(); } else if (a === 'clearRoute') { this.route = []; this.idx = 0; e.bus.emit('hud:message', 'Route cleared'); } });
    c.addEventListener('pointerdown', ev => {
      if (!this.big) { this.big = true; return this.layout(); }
      const r = c.getBoundingClientRect(), ox = (ev.clientX - r.left) * c.width / r.width, oy = (ev.clientY - r.top) * c.height / r.height, s = c.width, k = s / this.bigSpan();
      if (ox < 44 && oy < 44) { this.big = false; return this.layout(); }
      let w = { x: this.view.x + (ox - s / 2) / k, z: this.view.z + (oy - s / 2) / k }; const ap = this.airports(w.x, w.z, 600).find(p => Math.hypot(p.x - w.x, p.z - w.z) < 500); if (ap) w = { x: ap.x, z: ap.z };
      this.route.push(w); e.bus.emit('hud:message', `Waypoint ${this.route.length}${ap ? ' - ' + ap.name : ''}`);
    });
  }
  /** Width of the full map in metres: the whole core map, or the same-sized window around the aircraft once it has left it. */
  bigSpan() { return this.e.world.cfg.size; }
  /** Loaded airports plus the generated ones that are known but not streamed in yet, within r metres of (x, z). */
  airports(x, z, r) {
    const list = this.e.world.cfg.airports.filter(p => Math.hypot(p.x - x, p.z - z) < r + p.length), wild = this.e.world.terrain.wild;
    if (wild) for (const a of wild.sites.near('airstrip', x, z, r)) if (!list.some(p => p.id === a.id)) list.push(a);
    return list;
  }
  /** Fill the outer-world map tiles around (x, z) that the current view needs, nearest first, one slice per call. */
  pumpTiles(x, z, reach) {
    const T = this.e.world.terrain; if (!T.wild || typeof ImageData === 'undefined') return;
    const tx0 = Math.floor((x - reach) / TILE), tx1 = Math.floor((x + reach) / TILE), tz0 = Math.floor((z - reach) / TILE), tz1 = Math.floor((z + reach) / TILE), need = [];
    for (let tz = tz0; tz <= tz1; tz++) for (let tx = tx0; tx <= tx1; tx++) {
      if (Math.abs((tx + 0.5) * TILE) + TILE / 2 <= T.half && Math.abs((tz + 0.5) * TILE) + TILE / 2 <= T.half) continue; // wholly inside the hand-made core: the 768 px raster covers it
      const key = tx + ',' + tz, t = this.tiles.get(key); if (!t || t.rows < TRES) need.push({ tx, tz, key, d: Math.hypot((tx + 0.5) * TILE - x, (tz + 0.5) * TILE - z), t });
    }
    if (!need.length) return;
    need.sort((a, b) => a.d - b.d); const n = need[0]; let t = n.t;
    if (!t) { t = { data: new Uint8ClampedArray(TRES * TRES * 4), rows: 0, cv: null, tx: n.tx, tz: n.tz }; this.tiles.set(n.key, t); }
    const j1 = Math.min(TRES, t.rows + ROWS); T.mapRaster(TRES, n.tx * TILE, n.tz * TILE, TILE, t.rows, j1, t.data); t.rows = j1;
    if (t.rows >= TRES) { const cv = document.createElement('canvas'); cv.width = cv.height = TRES; cv.getContext('2d').putImageData(new ImageData(t.data, TRES, TRES), 0, 0); t.cv = cv; }
    if (this.tiles.size > 48) { let far = null, fd = -1; for (const [k2, v] of this.tiles) { const d = Math.hypot((v.tx + 0.5) * TILE - x, (v.tz + 0.5) * TILE - z); if (d > fd) { fd = d; far = k2; } } this.tiles.delete(far); }
  }
  layout() { const compact = document.body.classList.contains('compact') || innerWidth < 900, s = this.big ? Math.floor(Math.min(innerWidth, innerHeight) * 0.88) : compact ? 96 : 156; this.c.width = this.c.height = s; this.c.style.width = this.c.style.height = s + 'px'; this.c.className = this.big ? 'big' : ''; }
  /** Active waypoint guidance for the HUD / PFD, or null without a route. */
  guidance(a) {
    if (!this.route.length) return null; const w = this.route[this.idx], dx = w.x - a.pos.x, dz = w.z - a.pos.z;
    return { idx: this.idx + 1, n: this.route.length, dist: Math.hypot(dx, dz), brg: (Math.atan2(dx, -dz) / D2R + 360) % 360 };
  }
  /** One-off canvas of the world raster (bathymetry, relief, rivers) so the map matches the real terrain. */
  terrainImage(w) {
    if (this._img !== undefined) return this._img; this._img = null;
    try { const r = w.mapRaster(768), cv = document.createElement('canvas'); cv.width = r.width; cv.height = r.height; const x = cv.getContext('2d'); if (x && typeof ImageData !== 'undefined') { x.putImageData(new ImageData(r.data, r.width, r.height), 0, 0); this._img = cv; } } catch { /* headless */ }
    return this._img;
  }
  update(dt = 1 / 60) {
    const e = this.e, a = e.walk.focus, g = this.g, s = this.c.width, big = this.big; if (!a) return;
    this.acc = (this.acc || 0) + dt; if (this.acc < (big ? 0.1 : 0.05)) return; this.acc = 0; // 20 Hz minimap / 10 Hz full map: a 768px raster redraw every frame is wasted work
    if (!this.layoutOk && document.body.classList.contains('compact')) { this.layoutOk = true; this.layout(); }
    if (this.route.length) { const w = this.route[this.idx]; if (Math.hypot(w.x - a.pos.x, w.z - a.pos.z) < 250 && this.idx < this.route.length - 1) this.idx++; }
    _v.set(0, 0, -1).applyQuaternion(a.quat); const h = Math.atan2(_v.x, -_v.z), span = this.bigSpan(), k = big ? s / span : s / 5000, core = Math.abs(a.pos.x) < span / 2 && Math.abs(a.pos.z) < span / 2;
    if (big) { // north-up window: the core map stays put while we are over it, otherwise it follows the aircraft
      const vx = core ? 0 : Math.round(a.pos.x / 500) * 500, vz = core ? 0 : Math.round(a.pos.z / 500) * 500; this.view.x = vx; this.view.z = vz;
    } else { this.view.x = a.pos.x; this.view.z = a.pos.z; }
    const cx = this.view.x, cz = this.view.z, reach = big ? span * 0.75 : 4200; this.pumpTiles(cx, cz, reach);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, s, s); g.save();
    if (!big) { g.beginPath(); g.arc(s / 2, s / 2, s / 2, 0, 7); g.clip(); }
    const sea = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.75); sea.addColorStop(0, C.sea1); sea.addColorStop(1, C.sea2); g.fillStyle = sea; g.fillRect(0, 0, s, s);
    g.translate(s / 2, s / 2); if (!big) g.rotate(-h); g.translate(-cx * k, -cz * k); // world metres -> canvas: x = X*k, y = Z*k
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    for (const t of this.tiles.values()) if (t.cv) g.drawImage(t.cv, t.tx * TILE * k, t.tz * TILE * k, TILE * k + 0.6, TILE * k + 0.6); // generated world
    const img = this.terrainImage(e.world); if (img) { const sz = e.world.cfg.size * k; g.drawImage(img, -sz / 2, -sz / 2, sz, sz); }
    if (big) { g.strokeStyle = C.line; g.lineWidth = 1; const r = span * 0.6, x0 = Math.floor((cx - r) / 1000) * 1000, z0 = Math.floor((cz - r) / 1000) * 1000; for (let m = x0; m <= cx + r; m += 1000) { g.beginPath(); g.moveTo(m * k, (cz - r) * k); g.lineTo(m * k, (cz + r) * k); g.stroke(); } for (let m = z0; m <= cz + r; m += 1000) { g.beginPath(); g.moveTo((cx - r) * k, m * k); g.lineTo((cx + r) * k, m * k); g.stroke(); } }
    if (big) {
      g.font = FONT(10); g.textAlign = 'center'; const towns = [...e.world.terrain.towns]; if (e.world.terrain.wild) towns.push(...e.world.terrain.wild.sites.near('village', cx, cz, span * 0.75));
      for (const t of towns) { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(t.x * k, t.z * k, 3, 0, 7); g.fill(); g.fillStyle = C.txt; g.fillText(t.name, t.x * k, t.z * k + 13); }
    }
    g.font = FONT(big ? 12 : 9); g.textBaseline = 'middle';
    for (const p of this.airports(cx, cz, big ? span * 0.75 : 4200)) {
      const r = p.heading * D2R, dx = Math.sin(r) * p.length / 2 * k, dz = -Math.cos(r) * p.length / 2 * k;
      g.strokeStyle = C.txt; g.lineCap = 'round'; g.lineWidth = Math.max(big ? 3 : 2, p.width * k * 3); g.beginPath(); g.moveTo(p.x * k - dx, p.z * k - dz); g.lineTo(p.x * k + dx, p.z * k + dz); g.stroke();
      if (big) { g.save(); g.translate(p.x * k, p.z * k); g.fillStyle = C.txt; g.textAlign = 'left'; g.fillText(p.name, 10, -14); g.restore(); }
    }
    if (this.route.length) {
      g.strokeStyle = C.mag; g.fillStyle = C.mag; g.lineWidth = 2; g.setLineDash([7, 5]); g.beginPath(); g.moveTo(a.pos.x * k, a.pos.z * k); this.route.slice(this.idx).forEach(w => g.lineTo(w.x * k, w.z * k)); g.stroke(); g.setLineDash([]);
      this.route.forEach((w, i) => { g.beginPath(); g.arc(w.x * k, w.z * k, i === this.idx ? 5 : 3.5, 0, 7); g.fill(); if (big) { g.fillStyle = C.txt; g.textAlign = 'left'; g.fillText(i + 1, w.x * k + 8, w.z * k - 8); g.fillStyle = C.mag; } });
    }
    g.restore(); g.save();
    // own aircraft (always at the centre of the minimap)
    g.translate(s / 2 + (big ? (a.pos.x - cx) * k : 0), s / 2 + (big ? (a.pos.z - cz) * k : 0)); g.rotate(big ? h : 0); g.fillStyle = C.cyan; g.strokeStyle = '#04141c'; g.lineWidth = 1.5; const u = big ? 9 : 7;
    g.beginPath(); g.moveTo(0, -u); g.lineTo(u * 0.7, u * 0.8); g.lineTo(0, u * 0.4); g.lineTo(-u * 0.7, u * 0.8); g.closePath(); g.stroke(); g.fill(); g.restore();
    if (!big) { // range rings + north marker
      g.strokeStyle = C.line; g.lineWidth = 1; for (const f of [0.33, 0.66]) { g.beginPath(); g.arc(s / 2, s / 2, s / 2 * f, 0, 7); g.stroke(); }
      g.fillStyle = C.txt; g.font = FONT(10, 700); g.textAlign = 'center'; g.fillText('N', s / 2 - Math.sin(h) * (s / 2 - 9), s / 2 - Math.cos(h) * (s / 2 - 9));
    } else {
      g.fillStyle = 'rgba(9,24,33,.8)'; g.beginPath(); g.roundRect(10, 10, 30, 30, 9); g.fill(); g.strokeStyle = C.txt; g.lineWidth = 2; g.beginPath(); g.moveTo(19, 19); g.lineTo(31, 31); g.moveTo(31, 19); g.lineTo(19, 31); g.stroke();
      g.fillStyle = C.txt; g.font = FONT(12); g.textAlign = 'center'; g.fillText('Tap to add a waypoint. Airports snap. Clear the route with 2.', s / 2, s - 16);
      g.font = FONT(12, 700); g.fillText('N', s - 22, 24); g.beginPath(); g.moveTo(s - 22, 36); g.lineTo(s - 22, 52); g.strokeStyle = C.txt; g.stroke();
      const km = 1000 * k; g.strokeStyle = C.txt; g.lineWidth = 2; g.beginPath(); g.moveTo(16, s - 40); g.lineTo(16 + km, s - 40); g.stroke(); g.textAlign = 'left'; g.fillText('1 km', 22 + km, s - 40);
    }
  }
}
