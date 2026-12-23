import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2 } from '../world/noise.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const CAR_COLS = [0xc23b32, 0x2f5f9e, 0xe8e8e4, 0x1c1c1e, 0x8d9296, 0xd9a521, 0x3d7a4c, 0x6b3f8c];
const CONT = [0xc0502e, 0x2e6aa1, 0xd9a521, 0x4f8a4b, 0xb8b8b0, 0x7a3b6e];

/** Paint a geometry with one vertex colour (merged traffic models keep a single draw call per kind). */
function paint(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
const slab = (w, h, l, x, y, z, hex) => paint(new THREE.BoxGeometry(w, h, l).translate(x, y + h / 2, z), hex);

function carGeo() {
  return mergeGeometries([slab(1.8, 0.7, 4.2, 0, 0.35, 0, 0xffffff), slab(1.55, 0.55, 2.0, 0, 1.05, 0.15, 0x2a3138), slab(1.82, 0.12, 0.3, 0, 0.55, -2.0, 0xffe9a8)]);
}
/** Hull outline in the XZ plane (bow at -Z), extruded `h` upward from y = -draft. */
function hullGeo(W, L, h, draft, hex) {
  const s = new THREE.Shape([new THREE.Vector2(-W / 2, -L / 2), new THREE.Vector2(W / 2, -L / 2), new THREE.Vector2(W / 2, L * 0.25), new THREE.Vector2(0, L / 2), new THREE.Vector2(-W / 2, L * 0.25)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, -draft, 0);
  g.clearGroups(); return paint(g, hex);
}
function cargoGeo() {
  const L = 120, W = 18, parts = [hullGeo(W, L, 8, 2, 0x8c2f2a), slab(W - 1, 0.4, L * 0.8, 0, 6, -L * 0.05, 0x55585c), slab(13, 14, 12, 0, 6, L / 2 - 12, 0xe8e8e4), slab(4, 5, 4, 0, 20, L / 2 - 8, 0x2e2f33)];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) parts.push(slab(7.2, 2.6 * (1 + (i + j) % 2), 15, (j - 0.5) * 7.8, 6.4, -L * 0.36 + i * 16.5, CONT[(i * 2 + j) % CONT.length]));
  return mergeGeometries(parts);
}
function boatGeo() {
  const L = 26, W = 7;
  return mergeGeometries([hullGeo(W, L, 3, 1, 0xf0f0ec), slab(5, 3, 8, 0, 2, 3, 0xffffff), slab(5.2, 1.2, 4, 0, 4.2, 4, 0x2a3138), slab(0.4, 7, 0.4, 0, 5, 7, 0x777777)]);
}
function wakeGeo() { // a flat V behind the ship: apex at the stern, widening toward +Z
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.55, 0, 1, 0.55, 0, 1], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 2, 1]); return g;
}

/**
 * Ambient traffic. Cars drive the town and inter-town road polylines in their lane, turning around at dead ends and hiding where
 * the road ribbon is not drawn (water, runways). Ships and boats cruise on open water, steer away from shores and are re-seeded
 * near the player so the endless world has some too.
 */
export class Traffic {
  constructor(opts = {}) { this.maxCars = opts.maxCars ?? 140; this.nShips = opts.ships ?? 10; this.cars = []; this.ships = []; this.roads = []; this.t = 0; }
  init(e) {
    this.e = e;
    const w = e.world, T = w.terrain || w;
    this.T = T; this.group = new THREE.Group(); e.scene.add(this.group);
    this.buildCars(w.scenery?.roads || []);
    this.buildShips();
    this.matC = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.sc = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    this.update(0, e, true);
  }
  mat(color = 0xffffff, extra = {}) { return new THREE.MeshStandardMaterial({ vertexColors: true, color, roughness: 0.6, metalness: 0.25, ...extra }); }

  buildCars(roads) {
    const smooth = pts => { for (let it = 0; it < 2; it++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; o.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 }); } o.push(pts[pts.length - 1]); pts = o; } return pts; };
    let total = 0;
    for (const r of roads) {
      if (!r.pts || r.pts.length < 2) continue;
      const pts = smooth(r.pts), len = []; let L = 0;
      for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z); len.push(l); L += l; }
      if (L < 60) continue;
      this.roads.push({ pts, len, L, speed: r.town ? 8 : 16, w: r.w }); total += L;
    }
    const n = Math.min(this.maxCars, Math.floor(total / 280));
    this.geoCar = carGeo(); this.carMat = this.mat();
    this.carMesh = new THREE.InstancedMesh(this.geoCar, this.carMat, Math.max(n, 1)); this.carMesh.frustumCulled = false; this.carMesh.castShadow = true; this.carMesh.count = n; this.group.add(this.carMesh);
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let pick = hash2(i, 3, 91) * total, ri = 0; for (; ri < this.roads.length - 1 && pick > this.roads[ri].L; ri++) pick -= this.roads[ri].L;
      const rd = this.roads[ri], dir = hash2(i, 4, 92) > 0.5 ? 1 : -1;
      this.cars.push({ rd, dir, s: pick, seg: 0, x: 0, z: 0, ok: false });
      this.carMesh.setColorAt(i, col.set(CAR_COLS[Math.floor(hash2(i, 5, 93) * CAR_COLS.length)]));
    }
    if (n && this.carMesh.instanceColor) this.carMesh.instanceColor.needsUpdate = true;
  }
  /** Position and heading at arclength s along a road. */
  sample(rd, s, out) {
    s = clamp(s, 0, rd.L - 1e-3); let i = 0; while (i < rd.len.length - 1 && s > rd.len[i]) { s -= rd.len[i]; i++; }
    const a = rd.pts[i], b = rd.pts[i + 1], f = s / (rd.len[i] || 1);
    out.x = a.x + (b.x - a.x) * f; out.z = a.z + (b.z - a.z) * f; out.dx = (b.x - a.x) / (rd.len[i] || 1); out.dz = (b.z - a.z) / (rd.len[i] || 1); return out;
  }
  inAirport(x, z, h) { return this.T.cfg.airports.some(ap => Math.hypot(ap.x - x, ap.z - z) < ap.length * 0.5 + 120 && Math.abs(h - ap.elev) > 2); }

  buildShips() {
    const cargo = new THREE.InstancedMesh(cargoGeo(), this.mat(), Math.ceil(this.nShips / 2)), boat = new THREE.InstancedMesh(boatGeo(), this.mat(), this.nShips);
    cargo.count = 0; boat.count = 0; for (const m of [cargo, boat]) { m.frustumCulled = false; m.castShadow = true; this.group.add(m); }
    const wake = new THREE.InstancedMesh(wakeGeo(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }), this.nShips);
    wake.frustumCulled = false; wake.count = 0; this.group.add(wake);
    this.cargoMesh = cargo; this.boatMesh = boat; this.wakeMesh = wake;
    for (let i = 0; i < this.nShips; i++) {
      const big = i % 2 === 0, L = big ? 120 : 26;
      this.ships.push({ big, L, x: 0, z: 0, h: hash2(i, 1, 51) * 6.28, speed: big ? 7 + hash2(i, 2, 52) * 3 : 10 + hash2(i, 3, 53) * 4, rate: big ? 0.05 : 0.18, tgt: 0, look: 80 + L * 2.5, timer: hash2(i, 4, 54), placed: false, idx: 0 });
    }
    // each ship gets a slot in the mesh for its kind
    let bi = 0, ci = 0; for (const s of this.ships) s.idx = s.big ? ci++ : bi++;
    cargo.count = ci; boat.count = bi; wake.count = this.ships.length;
  }
  deep(x, z) { return this.T.heightAt(x, z) < -3.5 && this.T.isWater(x, z); }
  /** Place a ship on open water 2–6 km from the player (or around the origin when none exists yet). */
  place(s, around, salt) {
    for (let k = 0; k < 40; k++) {
      const a = hash2(Math.floor(this.t * 7) + k, salt, 61) * 6.283, d = 1500 + hash2(k, salt, 62) * 4500, x = around.x + Math.cos(a) * d, z = around.z + Math.sin(a) * d;
      if (this.deep(x, z) && this.deep(x + Math.sin(s.h) * s.look, z - Math.cos(s.h) * s.look)) { s.x = x; s.z = z; s.placed = true; return true; }
    }
    return false;
  }
  stepShip(s, dt, cam) {
    if (!s.placed || Math.hypot(s.x - cam.x, s.z - cam.z) > 9000) { if (!this.place(s, cam, this.ships.indexOf(s))) return; }
    s.timer -= dt;
    if (s.timer <= 0) { // re-plan twice a second: keep going if clear, otherwise take the smallest turn that finds open water
      s.timer = 0.5; const ok = a => this.deep(s.x + Math.sin(a) * s.look, s.z - Math.cos(a) * s.look);
      if (ok(s.h)) s.tgt = s.h; else for (const d of [0.4, 0.8, 1.3, 1.9, 2.6]) { const sg = hash2(Math.floor(s.x), Math.floor(s.z), 63) > 0.5 ? 1 : -1; if (ok(s.h + sg * d)) { s.tgt = s.h + sg * d; break; } if (ok(s.h - sg * d)) { s.tgt = s.h - sg * d; break; } }
    }
    s.h = wrap(s.h + clamp(wrap(s.tgt - s.h), -s.rate * dt, s.rate * dt));
    s.x += Math.sin(s.h) * s.speed * dt; s.z -= Math.cos(s.h) * s.speed * dt;
  }

  update(dt, e, force) {
    if (!force && dt <= 0) return;
    this.t += dt; const cam = e.camera.position, T = this.T, { matC: M, q, p, sc, up } = this;
    // cars: always advance (cheap), draw only the ones near the camera
    this.cars.forEach((c, i) => {
      const rd = c.rd; c.s += c.dir * rd.speed * dt; if (c.s > rd.L) { c.s = rd.L; c.dir = -1; } else if (c.s < 0) { c.s = 0; c.dir = 1; }
      this.sample(rd, c.s, _s); const far = Math.abs(_s.x - cam.x) > 4000 || Math.abs(_s.z - cam.z) > 4000;
      let show = !far, y = 0;
      if (show) { const h = T.heightAt(_s.x, _s.z); if (h < 1.5 || T.isWater(_s.x, _s.z) || this.inAirport(_s.x, _s.z, h)) show = false; else y = h + 0.35; }
      if (!show) { sc.set(0, 0, 0); p.set(_s.x, -50, _s.z); q.identity(); } else {
        const fx = _s.dx * c.dir, fz = _s.dz * c.dir, lane = 1.9; // right-hand traffic: offset to the right of travel
        p.set(_s.x - fz * lane, y, _s.z + fx * lane); q.setFromAxisAngle(up, Math.atan2(-fx, -fz)); sc.set(1, 1, 1);
      }
      c.ok = show; M.compose(p, q, sc); this.carMesh.setMatrixAt(i, M);
    });
    this.carMesh.instanceMatrix.needsUpdate = true;
    // ships
    const wsc = new THREE.Vector3(); let any = false;
    this.ships.forEach((s, i) => {
      this.stepShip(s, dt, cam); const mesh = s.big ? this.cargoMesh : this.boatMesh;
      if (!s.placed) { sc.set(0, 0, 0); p.set(0, -500, 0); q.identity(); M.compose(p, q, sc); mesh.setMatrixAt(s.idx, M); this.wakeMesh.setMatrixAt(i, M); return; }
      const y = this.e.world.groundHeight(s.x, s.z); any = true;
      p.set(s.x, y, s.z); q.setFromAxisAngle(up, -s.h); sc.set(1, 1, 1); M.compose(p, q, sc); mesh.setMatrixAt(s.idx, M);
      const wl = s.L * 1.8; // the stern is half a hull length behind the centre
      p.set(s.x - Math.sin(s.h) * s.L * 0.5, y + 0.25, s.z + Math.cos(s.h) * s.L * 0.5); wsc.set(s.L * 0.32, 1, wl); sc.copy(wsc); M.compose(p, q, sc); this.wakeMesh.setMatrixAt(i, M);
    });
    for (const m of [this.cargoMesh, this.boatMesh, this.wakeMesh]) m.instanceMatrix.needsUpdate = true;
    this.shipsVisible = any;
  }
  dispose() { this.group.parent?.remove(this.group); for (const m of [this.carMesh, this.cargoMesh, this.boatMesh, this.wakeMesh]) { m.geometry.dispose(); m.material.dispose(); m.dispose(); } }
}
const _s = { x: 0, z: 0, dx: 0, dz: 1 };
