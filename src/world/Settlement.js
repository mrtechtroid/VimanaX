import * as THREE from 'three';
import { hash2 } from './noise.js';

const WALLS = [0xf1ece0, 0xe6d9c0, 0xd9c7a8, 0xf4f1ea, 0xcfd8dc, 0xe8c9a0, 0xb8c4cc, 0xeadfce], ROOFS = [0xa5503a, 0x8f4631, 0x5e6269, 0x7a3f2e, 0x3f4a55, 0xb8603e];
const prismGeo = (w, h, l) => { const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), g = new THREE.ExtrudeGeometry(s, { depth: l, bevelEnabled: false }); g.translate(0, 0, -l / 2); return g; };
const unitBox = () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

/* Facades are drawn in the shader from the instance's own scale, so every house and tower gets windows, sills, doors and
   storey lines at real-world size without a texture per building. `kind` 0 = house wall, 1 = glass tower, 2 = roof tiles. */
function facade(mat, kind) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFc; varying vec3 vFn; varying vec3 vFw;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 isc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vFc = position * isc; vFn = normal; vFw = vec3(instanceMatrix[3].x, 0.0, instanceMatrix[3].z);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFc; varying vec3 vFn; varying vec3 vFw;\nfloat fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
        #if ${kind} == 2
          float row = fract(vFc.y * 2.6 + vFc.z * 0.9), tl = smoothstep(0.0, 0.08, row) * (0.88 + 0.12 * fh(floor(vec2(vFc.x * 2.2, (vFc.y + vFc.z) * 2.6))));
          diffuseColor.rgb *= 0.72 + 0.28 * tl;
        #else
          if (abs(vFn.y) < 0.5) {
            bool alongX = abs(vFn.z) > 0.5; float u = alongX ? vFc.x : vFc.z, v = vFc.y;
            #if ${kind} == 1
              vec2 cell = vec2(2.4, 3.5), g = vec2(u, v) / cell, f = fract(g), id = floor(g);
              float win = step(0.1, f.x) * step(f.x, 0.9) * step(0.14, f.y) * step(f.y, 0.86);
              vec3 glass = mix(vec3(0.07, 0.11, 0.16), vec3(0.32, 0.42, 0.52), fh(id) * 0.6 + f.y * 0.25);
              diffuseColor.rgb = mix(diffuseColor.rgb * 0.8, glass, win);
            #else
              vec2 cell = vec2(3.1, 3.0), g = vec2(u + vFw.x * 0.13, v - 0.35) / cell, f = fract(g), id = floor(g);
              float inUpper = step(0.0, g.y), pane = step(0.3, f.x) * step(f.x, 0.72) * step(0.3, f.y) * step(f.y, 0.78) * inUpper * (1.0 - step(0.74, fh(id + vFw.xz)));
              float frame = step(0.26, f.x) * step(f.x, 0.76) * step(0.26, f.y) * step(f.y, 0.82) * inUpper * (1.0 - pane) * (1.0 - step(0.74, fh(id + vFw.xz)));
              vec3 glass = mix(vec3(0.10, 0.14, 0.19), vec3(0.38, 0.5, 0.6), f.y);
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, frame);
              diffuseColor.rgb = mix(diffuseColor.rgb, glass, pane);
              float door = step(abs(u - 1.2), 0.5) * step(v, 2.0) * step(0.5, fh(vec2(vFw.x, vFw.z))) * (alongX ? 1.0 : 0.0);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.16, 0.1), door);
              diffuseColor.rgb *= 0.9 + 0.1 * smoothstep(0.0, 1.6, v);
            #endif
          }
        #endif`);
  };
  return mat;
}

/**
 * Houses, towers, lit-window panels and street polylines for one or more towns. Pure construction: the caller decides where
 * the group lives and calls dispose() when streaming it out. `ok(x, z)` says whether a spot may hold a building.
 */
export function buildSettlement(T, towns, { colliders = null, ok }) {
  const houses = [], blocks = [], roads = [], solids = [], group = new THREE.Group();
  for (const t of towns) {
    const ang = hash2(Math.round(t.x), Math.round(t.z), 1) * 1.2 - 0.6, ca = Math.cos(ang), sa = Math.sin(ang), pitch = 34, R = t.r * (0.6 + 0.6 * t.size);
    for (let u = -R; u <= R; u += pitch) for (let v = -R; v <= R; v += pitch) {
      const d = Math.hypot(u, v) / R; if (d > 1) continue; const cu = Math.floor(u / pitch), cv = Math.floor(v / pitch), r0 = hash2(cu, cv, Math.round(t.x));
      if (r0 > 0.82 - d * 0.45) continue; // thinner toward the edge
      const x = t.x + u * ca - v * sa, z = t.z + u * sa + v * ca; if (!ok(x, z)) continue;
      const core = d < 0.28 && t.size > 0.55, w = core ? 14 + hash2(cu, cv, 3) * 12 : 8 + hash2(cu, cv, 4) * 6, l = core ? 14 + hash2(cu, cv, 5) * 12 : 8 + hash2(cu, cv, 6) * 7, y = T.heightAt(x, z);
      if (core && hash2(cu, cv, 8) > 0.4) blocks.push({ x, y, z, w, l, h: 14 + hash2(cu, cv, 7) * 28, a: ang });
      else houses.push({ x, y, z, w, l, h: 3.6 + hash2(cu, cv, 2) * 3, a: ang + (hash2(cu, cv, 10) > 0.5 ? Math.PI / 2 : 0), ci: Math.floor(hash2(cu, cv, 11) * WALLS.length), ri: Math.floor(hash2(cu, cv, 12) * ROOFS.length) });
    }
    for (const horiz of [0, 1]) { const pts = []; for (let s = -R * 1.05; s <= R * 1.05; s += 22) pts.push({ x: t.x + (horiz ? s * ca : -s * sa), z: t.z + (horiz ? s * sa : s * ca) }); roads.push({ pts, w: 8, town: true }); } // main street cross
  }
  if (colliders) { // solid footprints; houses include half of the roof's height
    for (const b of houses) solids.push(colliders.addBox({ x: b.x, z: b.z, c: Math.cos(b.a), s: Math.sin(b.a), hw: b.w / 2, hl: b.l / 2, y0: b.y - 0.3, y1: b.y - 0.3 + b.h + (2 + b.w * 0.18) * 0.5, kind: 'building' }));
    for (const b of blocks) solids.push(colliders.addBox({ x: b.x, z: b.z, c: Math.cos(b.a), s: Math.sin(b.a), hw: b.w / 2, hl: b.l / 2, y0: b.y - 0.3, y1: b.y - 0.3 + b.h, kind: 'building' }));
  }
  const wallM = facade(new THREE.MeshStandardMaterial({ roughness: 0.9 }), 0), roofM = facade(new THREE.MeshStandardMaterial({ roughness: 0.8 }), 2), glassM = facade(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.25 }), 1);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), mats = [wallM, roofM, glassM], geos = [];
  const mk = (geo, mat, n) => { geos.push(geo); return new THREE.InstancedMesh(geo, mat, Math.max(n, 1)); };
  if (houses.length) {
    const wm = mk(unitBox(), wallM, houses.length), rm = mk(prismGeo(1, 1, 1), roofM, houses.length);
    houses.forEach((b, i) => { q.setFromAxisAngle(up, -b.a); p.set(b.x, b.y - 0.3, b.z); s.set(b.w, b.h, b.l); M.compose(p, q, s); wm.setMatrixAt(i, M); wm.setColorAt(i, c.set(WALLS[b.ci])); p.y = b.y - 0.3 + b.h; s.set(b.w + 1, 2 + b.w * 0.18, b.l + 0.8); M.compose(p, q, s); rm.setMatrixAt(i, M); rm.setColorAt(i, c.set(ROOFS[b.ri])); });
    wm.castShadow = rm.castShadow = wm.receiveShadow = rm.receiveShadow = true; group.add(wm, rm);
  }
  if (blocks.length) {
    const bm = mk(unitBox(), glassM, blocks.length);
    blocks.forEach((b, i) => { q.setFromAxisAngle(up, -b.a); p.set(b.x, b.y - 0.3, b.z); s.set(b.w, b.h, b.l); M.compose(p, q, s); bm.setMatrixAt(i, M); bm.setColorAt(i, c.setHSL(0.55 + hash2(i, 1, 2) * 0.1, 0.1, 0.72 + hash2(i, 2, 2) * 0.2)); });
    bm.castShadow = bm.receiveShadow = true; group.add(bm);
  }
  // Lit windows for night: thin emissive panels on the building faces, one instanced mesh, invisible by day. Environment drives setDark().
  const W = [], put = (b, lx, ly, lz, sx) => { const ca = Math.cos(b.a), sa = Math.sin(b.a); q.setFromAxisAngle(up, -b.a); p.set(b.x + lx * ca - lz * sa, b.y - 0.3 + ly, b.z + lx * sa + lz * ca); s.set(sx, 0.9, 0.1); M.compose(p, q, s); W.push(M.clone()); };
  houses.forEach((b, i) => { if (hash2(i, 5, 31) < 0.3) return; for (const f of [-1, 1]) if (hash2(i, f + 2, 32) > 0.45) put(b, (hash2(i, f + 2, 33) - 0.5) * b.w * 0.5, 1.6, f * (b.l / 2 + 0.06), 1.5); });
  blocks.forEach((b, i) => { const rows = Math.floor(b.h / 3.6), cols = Math.max(2, Math.floor(b.w / 3.4)); for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) for (const f of [-1, 1]) if (hash2(i * 97 + r, k * 7 + f + 2, 34) > 0.62 && W.length < 14000) put(b, (k - (cols - 1) / 2) * 3.4, 2.2 + r * 3.6, f * (b.l / 2 + 0.06), 1.6); });
  let win = null;
  if (W.length) {
    const pal = [0xffd98a, 0xffe6b0, 0xffc870, 0xcfe0ff], cs = new THREE.Color();
    win = mk(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }), W.length); mats.push(win.material);
    W.forEach((m, i) => { win.setMatrixAt(i, m); win.setColorAt(i, cs.setHex(pal[Math.floor(hash2(i, 9, 35) * 4) % 4])); });
    win.visible = false; win.frustumCulled = false; group.add(win);
  }
  const dispose = () => { colliders?.removeAll(solids); group.parent?.remove(group); for (const g of geos) g.dispose(); for (const m of mats) m.dispose(); };
  return { group, roads, win, solids, dispose, houses: houses.length, blocks: blocks.length };
}

/** Drape street polylines on the terrain as one asphalt ribbon mesh. `skip(x, z, h)` marks stretches that must not be drawn (water, runways). */
export function buildRoadMesh(T, roads, skip = () => false) {
  const pos = [], idx = [], col = [], asph = new THREE.Color(0x44464a); let base = 0;
  for (const rd of roads) {
    let pts = rd.pts; for (let it = 0; it < 2; it++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; o.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 }); } o.push(pts[pts.length - 1]); pts = o; } // chaikin smoothing
    let started = false;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)], tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1, px = -tz / l * rd.w / 2, pz = tx / l * rd.w / 2, h = T.heightAt(p.x, p.z);
      if (h < 1.5 || T.isWater(p.x, p.z) || skip(p.x, p.z, h)) { started = false; continue; }
      const y = h + 0.35; pos.push(p.x + px, y, p.z + pz, p.x - px, y, p.z - pz); col.push(asph.r, asph.g, asph.b, asph.r, asph.g, asph.b);
      if (started) idx.push(base - 2, base, base - 1, base - 1, base, base + 1); started = true; base += 2;
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.receiveShadow = true; m.frustumCulled = false; return m;
}

/** 0 = daylight .. 1 = dark: fades lit windows in after sunset. */
export function setWindowGlow(win, d) { if (!win) return; const o = THREE.MathUtils.clamp((d - 0.15) / 0.45, 0, 1); win.visible = o > 0.01; win.material.opacity = o; }
