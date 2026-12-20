import * as THREE from 'three';
import { mulberry32 } from '../noise.js';

/**
 * Procedural plant geometry. Every species has a detailed `near` mesh (trunk group 0, foliage group 1 with an alpha-cut leaf texture)
 * and a cheap `far` mesh (one opaque group). Crowns are clouds of leaf cards with outward "spherical" normals, which shades like soft
 * foliage instead of faceted blobs. Pure construction, no scene state.
 */
const TRUNK = 0, LEAF = 1;
class Mesh {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.idx = [[], []]; this.n = 0; }
  vert(p, n, c, u = 0.5, v = 0.5) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.uv.push(u, v); return this.n++; }
  tri(g, a, b, c) { this.idx[g].push(a, b, c); }
  build(groups = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const all = []; let start = 0;
    for (let k = 0; k < 2; k++) { if (groups && this.idx[k].length) g.addGroup(start, this.idx[k].length, k); start += this.idx[k].length; all.push(...this.idx[k]); }
    g.setIndex(all); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (h) => new THREE.Color(h), _a = V(), _b = V(), _n = V();

/** Tapered, optionally bent trunk. `bend` (x, z) offsets the top; bark colour fades between two tones. */
function trunk(m, { r0, r1, h, segs = 7, rings = 4, bend = [0, 0], c0, c1, group = TRUNK, y0 = 0, seed = 1 }) {
  const rnd = mulberry32(seed), base = m.n;
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, r = r0 + (r1 - r0) * t, cx = bend[0] * t * t, cz = bend[1] * t * t, col = c0.clone().lerp(c1, t);
    for (let i = 0; i <= segs; i++) {
      const a = i / segs * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a), wob = 1 + (rnd() - 0.5) * 0.08, mark = (i % 3 === 0 ? 0.88 : 1) * (0.92 + rnd() * 0.16);
      m.vert(V(cx + nx * r * wob, y0 + h * t, cz + nz * r * wob), V(nx, 0.15, nz).normalize(), col.clone().multiplyScalar(mark), i / segs, t);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = base + j * (segs + 1) + i, b = a + segs + 1; m.tri(group, a, a + 1, b); m.tri(group, a + 1, b + 1, b); }
}

/** Leaf card: a double-sided quad (two windings so the material can stay front-face) with a shared outward normal. */
function card(m, center, size, face, normal, col, rnd, stretch = 1) {
  _n.copy(face).normalize(); _a.set(rnd() - 0.5, rnd() - 0.5 + 0.8, rnd() - 0.5).cross(_n).normalize(); _b.copy(_n).cross(_a).normalize();
  const sa = size * stretch, sb = size, k = [[-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0], [-1, 1, 0, 0]], ids = [];
  for (const [sx, sy, u, v] of k) ids.push(m.vert(V(center.x + _a.x * sx * sa + _b.x * sy * sb, center.y + _a.y * sx * sa + _b.y * sy * sb, center.z + _a.z * sx * sa + _b.z * sy * sb), normal, col, u, v));
  m.tri(LEAF, ids[0], ids[1], ids[2]); m.tri(LEAF, ids[0], ids[2], ids[3]); m.tri(LEAF, ids[0], ids[2], ids[1]); m.tri(LEAF, ids[0], ids[3], ids[2]);
}

/** Cloud of leaf cards filling an ellipsoid. Cards on the lower half are darker (self-shadow); normals point away from the crown centre. */
function crown(m, { cx = 0, cy, cz = 0, rx, ry, rz, n, size, stretch = 1, light, dark, seed, lean = 0.35 }) {
  const rnd = mulberry32(seed), ctr = V(cx, cy, cz), col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    let x, y, z; do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; } while (x * x + y * y + z * z > 1);
    const p = V(cx + x * rx, cy + y * ry, cz + z * rz), out = p.clone().sub(ctr).divide(V(rx, ry, rz)).normalize(), up = (y + 1) / 2;
    col.copy(dark).lerp(light, Math.min(1, up * 0.9 + rnd() * 0.25)).multiplyScalar(0.9 + rnd() * 0.2);
    const face = out.clone().multiplyScalar(1 - lean).add(V(rnd() - 0.5, rnd() * 0.8, rnd() - 0.5).multiplyScalar(lean + 0.4));
    card(m, p, size * (0.75 + rnd() * 0.5), face, out.clone().lerp(V(0, 1, 0), 0.25).normalize(), col, rnd, stretch);
  }
}

/** Stack of ragged, drooping skirts: a spruce / fir. */
function conifer(m, { h, r, tiers, segs = 12, trunkH, dark, light, seed }) {
  const rnd = mulberry32(seed), col = new THREE.Color();
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1), y = trunkH + (h - trunkH) * f * 0.92, rr = r * (1 - f * 0.88) * (0.9 + rnd() * 0.2), th = (h - trunkH) / tiers * 2.1, base = m.n, slope = rr / th;
    m.vert(V(0, y + th, 0), V(0, 1, 0), light, 0.5, 0.5);
    for (let i = 0; i < segs; i++) {
      const a = i / segs * Math.PI * 2 + t * 0.5, jr = rr * (0.8 + rnd() * 0.4) * (i % 2 ? 0.82 : 1), dy = (i % 2 ? 0.12 : -0.05) * th;
      col.copy(dark).lerp(light, f * 0.75 + rnd() * 0.15);
      m.vert(V(Math.cos(a) * jr, y + dy, Math.sin(a) * jr), V(Math.cos(a), slope * 0.7, Math.sin(a)).normalize(), col.clone(), i / segs, 1);
    }
    for (let i = 0; i < segs; i++) { const a = base + 1 + i, b = base + 1 + (i + 1) % segs; m.tri(LEAF, base, b, a); m.tri(LEAF, base, a, b); }
  }
}
const ico = (m, c, r, col, seed, detail = 0, squash = 0.8) => {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position, rnd = mulberry32(seed), base = m.n;
  for (let i = 0; i < p.count; i += 3) { const k = 0.85 + rnd() * 0.3; for (let j = 0; j < 3; j++) { _n.fromBufferAttribute(p, i + j); const nn = _n.clone().normalize(); m.vert(V(c.x + _n.x * k, c.y + _n.y * k * squash, c.z + _n.z * k), nn, col.clone().multiplyScalar(0.85 + 0.3 * (nn.y * 0.5 + 0.5)), 0.5, 0.5); } m.tri(LEAF, base + i, base + i + 1, base + i + 2); }
};

/** Leaf-cluster texture: soft alpha-cut leaves in greys so vertex and instance colours do the tinting. Alpha is hard-edged for alphaTest. */
export function leafTexture(size = 64) {
  const rnd = mulberry32(77), d = new Uint8Array(size * size * 4), a = new Float32Array(size * size);
  for (let k = 0; k < 14; k++) {
    const cx = rnd() * size, cy = rnd() * size, ang = rnd() * Math.PI, rl = size * (0.11 + rnd() * 0.08), rw = rl * 0.36, ca = Math.cos(ang), sa = Math.sin(ang), tone = 0.7 + rnd() * 0.3;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = x - cx, dy = y - cy, u = (dx * ca + dy * sa) / rl, v = (-dx * sa + dy * ca) / rw;
      if (u * u + v * v < 1) { const o = y * size + x; a[o] = Math.max(a[o], 1); const vein = Math.abs(v) < 0.1 ? 0.85 : 1; d[o * 4] = d[o * 4 + 1] = d[o * 4 + 2] = Math.max(d[o * 4], 255 * tone * vein * (0.85 + 0.15 * (1 - Math.abs(u)))); }
    }
  }
  for (let o = 0; o < size * size; o++) d[o * 4 + 3] = a[o] ? 255 : 0;
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const BARK = C(0x4a3626), BARK2 = C(0x6a5238), WHITE = C(0xd8d4c8), PINEBARK = C(0x7a4a30);
/** id -> { near, far, h (nominal height, m), r (trunk collision radius), colliders }. Built lazily and cached by the caller. */
export const SPECIES = {
  oak(rnd) { const m = new Mesh(), f = new Mesh(); trunk(m, { r0: 0.55, r1: 0.28, h: 5.2, bend: [0.4, 0.2], c0: BARK, c1: BARK2, seed: 3 }); crown(m, { cy: 8.4, rx: 5, ry: 3.8, rz: 5, n: 96, size: 1.75, light: C(0x7fa83a), dark: C(0x2f5a22), seed: 11 });
    trunk(f, { r0: 0.5, r1: 0.3, h: 5, segs: 4, rings: 1, c0: BARK, c1: BARK2, group: LEAF }); ico(f, V(0, 8.2, 0), 4.3, C(0x4d7a2e), 5, 0, 0.8); ico(f, V(1.6, 7, 1), 3, C(0x5a8832), 6, 0, 0.8); return { near: m.build(), far: f.build(false), h: 12, r: 1.4 }; },
  birch() { const m = new Mesh(), f = new Mesh(); trunk(m, { r0: 0.28, r1: 0.12, h: 9, bend: [0.5, -0.3], c0: WHITE, c1: C(0xb9b2a0), rings: 6, seed: 4 }); crown(m, { cy: 9.4, rx: 2.8, ry: 4.4, rz: 2.8, n: 52, size: 1.7, light: C(0xa4c04a), dark: C(0x4d7a2a), seed: 12, lean: 0.5 });
    trunk(f, { r0: 0.25, r1: 0.12, h: 8, segs: 4, rings: 1, c0: WHITE, c1: WHITE, group: LEAF }); ico(f, V(0, 10, 0), 3, C(0x7ea03c), 7, 0, 1.5); return { near: m.build(), far: f.build(false), h: 14, r: 0.9 }; },
  pine() { const m = new Mesh(), f = new Mesh(); trunk(m, { r0: 0.4, r1: 0.16, h: 11, bend: [0.8, 0.5], c0: PINEBARK, c1: BARK2, rings: 6, seed: 5 }); crown(m, { cx: 0.5, cy: 12, cz: 0.3, rx: 3.4, ry: 2.6, rz: 3.4, n: 46, size: 2.0, stretch: 1.6, light: C(0x4f7d3a), dark: C(0x24472a), seed: 13, lean: 0.2 });
    trunk(f, { r0: 0.35, r1: 0.16, h: 10, segs: 4, rings: 1, c0: PINEBARK, c1: BARK2, group: LEAF }); ico(f, V(0.5, 12, 0.3), 3.4, C(0x35603a), 8, 0, 0.8); return { near: m.build(), far: f.build(false), h: 15, r: 1.0 }; },
  spruce() { const m = new Mesh(), f = new Mesh(); trunk(m, { r0: 0.45, r1: 0.15, h: 5, c0: BARK, c1: BARK, seed: 6 }); conifer(m, { h: 16, r: 3.6, tiers: 8, trunkH: 2.2, dark: C(0x1b3d2a), light: C(0x3a6b3e), seed: 14 });
    trunk(f, { r0: 0.4, r1: 0.2, h: 3, segs: 4, rings: 1, c0: BARK, c1: BARK, group: LEAF }); conifer(f, { h: 16, r: 3.4, tiers: 3, trunkH: 2.2, segs: 6, dark: C(0x1b3d2a), light: C(0x34643a), seed: 15 }); return { near: m.build(), far: f.build(false), h: 16, r: 1.3 }; },
  palm() { const m = new Mesh(), f = new Mesh(), rnd = mulberry32(21); trunk(m, { r0: 0.34, r1: 0.2, h: 9, bend: [2.4, 1.2], rings: 8, c0: C(0x9a8560), c1: C(0xb09a70), seed: 7 }); const top = V(2.4, 9, 1.2);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + rnd() * 0.3, dx = Math.cos(a), dz = Math.sin(a), len = 5.6 + rnd() * 1.4, prev = [];
      for (let s = 0; s <= 4; s++) { const t = s / 4, p = V(top.x + dx * len * t, top.y + 1.4 * Math.sin(t * 2.2) - 2.6 * t * t * t, top.z + dz * len * t), w = 1.05 * Math.sin(Math.min(1, t * 1.15 + 0.1) * Math.PI) + 0.1, side = V(-dz, 0, dx), n = V(dx * 0.2, 1, dz * 0.2).normalize(), c = C(0x3f7a2c).lerp(C(0x7fae3c), t * 0.6);
        prev.push([m.vert(p.clone().addScaledVector(side, w), n, c, 0, t), m.vert(p.clone().addScaledVector(side, -w), n, c, 1, t)]); }
      for (let s = 0; s < 4; s++) { const [a, b] = prev[s], [c2, d] = prev[s + 1]; m.tri(LEAF, a, b, c2); m.tri(LEAF, b, d, c2); m.tri(LEAF, a, c2, b); m.tri(LEAF, b, c2, d); } }
    trunk(f, { r0: 0.3, r1: 0.18, h: 9, bend: [2.4, 1.2], segs: 4, rings: 2, c0: C(0x9a8560), c1: C(0xb09a70), group: LEAF }); ico(f, V(2.4, 9.6, 1.2), 3.6, C(0x4f8a34), 9, 0, 0.35); return { near: m.build(), far: f.build(false), h: 11, r: 0.6, solidTrunk: true }; },
  cactus() { const m = new Mesh(), g = C(0x5f8a4a), g2 = C(0x7aa35c); trunk(m, { r0: 0.45, r1: 0.4, h: 5.5, segs: 8, rings: 3, c0: g, c1: g2, seed: 8 }); trunk(m, { r0: 0.3, r1: 0.28, h: 2.2, segs: 6, rings: 2, y0: 2.2, bend: [1.5, 0], c0: g, c1: g2, seed: 9 }); trunk(m, { r0: 0.28, r1: 0.26, h: 2, segs: 6, rings: 2, y0: 3.2, bend: [-1.3, 0], c0: g, c1: g2, seed: 10 });
    const near = m.build(false), far = near; return { near, far, h: 5.5, r: 0.6, opaque: true }; },
  shrub() { const m = new Mesh(), f = new Mesh(); crown(m, { cy: 0.9, rx: 1.3, ry: 0.8, rz: 1.3, n: 22, size: 0.9, light: C(0x6f9a3a), dark: C(0x34581f), seed: 16, lean: 0.5 }); ico(f, V(0, 0.8, 0), 1.2, C(0x4e7a2c), 10, 0, 0.7); return { near: m.build(), far: f.build(false), h: 1.8, r: 0 }; },
  rock() { const m = new Mesh(), rnd = mulberry32(31), g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, cache = new Map(), key = v => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    const disp = v => { const k = key(v); if (!cache.has(k)) cache.set(k, 0.72 + rnd() * 0.5); return cache.get(k); };
    for (let i = 0; i < p.count; i += 3) { const a = [0, 1, 2].map(j => _n.fromBufferAttribute(p, i + j).clone()), q = a.map(v => V(v.x * disp(v), v.y * disp(v) * 0.62, v.z * disp(v))), nn = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(), base = m.n;
      for (const v of q) m.vert(v, nn, C(0xffffff).multiplyScalar(0.8 + rnd() * 0.15), 0.5, 0.5); m.tri(LEAF, base, base + 1, base + 2); }
    const g1 = m.build(false); return { near: g1, far: g1, h: 1, r: 1, opaque: true }; },
};
/** Materials shared by all trees. Leaves use an alpha-cut texture; trunks and far meshes are opaque. */
export function makeMaterials() {
  const map = leafTexture();
  const bark = new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true });
  const leaf = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, map, alphaTest: 0.5 });
  const far = new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true });
  const solid = new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true, flatShading: true });
  return { bark, leaf, far, solid, map, all: [bark, leaf, far, solid] };
}
