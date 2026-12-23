import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _m = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Vector3();
const std = (c, r = 0.85, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

/** A cylinder of unit height that `limb()` stretches between two points. */
function limbMesh(r, mat) { const g = new THREE.CylinderGeometry(r, r * 0.85, 1, 8); const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; }
function limb(mesh, a, b) { _d.subVectors(b, a); const l = _d.length() || 1e-4; mesh.position.copy(a).addScaledVector(_d, 0.5); mesh.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / l)); mesh.scale.set(1, l, 1); }

/**
 * A seated pilot, sized from the aircraft's own cockpit data (seat cushion, eye point, floor) so it works for every airframe.
 * The group is positioned at the seat in aircraft space; `update(controls)` moves both hands with the yoke (pitch pulls the hands
 * toward the chest, roll tilts them), so you can watch the autopilot fly. Pure geometry: no assets, ~25 meshes.
 *   parent it to the aircraft mesh, flag `userData.keepSkinned`, show it only while the pilot is in that seat in an external view.
 */
export function buildSeatedPilot(cockpit, which = 'pilot') {
  const idx = which === 'copilot' ? 1 : 0, seat = cockpit.seats[idx] ?? cockpit.seats[0], eye = cockpit.eyes?.[which] ?? cockpit.eyes?.pilot ?? { x: seat.x, y: seat.y + 0.75, z: seat.z - 0.3 };
  const skin = std(0xd2a07a), shirt = std(0xeef0f2), trouser = std(0x1d2330), shoe = std(0x101010, 0.6), dark = std(0x17191d, 0.5), gold = std(0xc9a227, 0.35, 0.6), cap = std(0x1b2a4a), glassM = std(0x0b0b0e, 0.15, 0.4);
  const g = new THREE.Group(); g.position.set(seat.x, seat.y, seat.z); g.userData.keepSkinned = true; g.name = 'seatedPilot';
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const headY = Math.max(0.55, eye.y - seat.y), T = Math.max(0.34, headY - 0.3); // torso length from the pelvis to the neck
  const floorDrop = Math.max(0.3, seat.y + 0.1 - (cockpit.floorY ?? seat.y - 0.45)) - 0.07;

  // pelvis + legs: thighs forward along the cushion, shins down to the floor, feet toward the pedals
  add(new THREE.BoxGeometry(0.4, 0.16, 0.28), trouser, 0, 0.1, 0.02);
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.15, 0.15, 0.44), trouser, sx * 0.1, 0.1, -0.22);
    add(new THREE.BoxGeometry(0.12, floorDrop, 0.13), trouser, sx * 0.1, 0.1 - floorDrop / 2, -0.43);
    add(new THREE.BoxGeometry(0.11, 0.07, 0.27), shoe, sx * 0.1, 0.1 - floorDrop - 0.01, -0.5);
  }
  // torso leaning back a touch, with epaulettes, tie and collar
  const torso = new THREE.Group(); torso.position.set(0, 0.16, 0.05); torso.rotation.x = 0.07; g.add(torso);
  add(new THREE.BoxGeometry(0.43, T, 0.24), shirt, 0, T / 2, 0, torso);
  add(new THREE.BoxGeometry(0.05, T * 0.62, 0.012), dark, 0, T * 0.62, -0.126, torso);
  for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(0.11, 0.015, 0.06), dark, sx * 0.2, T - 0.01, 0, torso); add(new THREE.BoxGeometry(0.1, 0.017, 0.012), gold, sx * 0.2, T - 0.008, -0.01, torso); add(new THREE.BoxGeometry(0.1, 0.017, 0.012), gold, sx * 0.2, T - 0.008, 0.01, torso); }
  // head: face, cap with a peak, sunglasses, headset with a boom mic
  const head = new THREE.Group(); head.position.set(eye.x - seat.x, Math.max(0.5, eye.y - seat.y - 0.01), eye.z - seat.z + 0.02); g.add(head);
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 10), skin, 0, -0.12, 0.02, head);
  add(new THREE.SphereGeometry(0.105, 16, 12), skin, 0, 0, 0, head);
  const capTop = add(new THREE.SphereGeometry(0.112, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), cap, 0, 0.012, 0.004, head); capTop.rotation.x = -0.12;
  add(new THREE.BoxGeometry(0.19, 0.012, 0.09), cap, 0, 0.035, -0.115, head).rotation.x = 0.12;
  add(new THREE.BoxGeometry(0.2, 0.036, 0.02), glassM, 0, 0.012, -0.098, head);
  for (const sx of [-1, 1]) { const cup = add(new THREE.CylinderGeometry(0.037, 0.037, 0.03, 12), dark, sx * 0.108, 0.0, 0.01, head); cup.rotation.z = Math.PI / 2; }
  add(new THREE.TorusGeometry(0.115, 0.007, 6, 18, Math.PI), dark, 0, 0.0, 0.01, head).rotation.z = 0;
  const boom = add(new THREE.CylinderGeometry(0.004, 0.004, 0.11, 5), dark, -0.095, -0.04, -0.07, head); boom.rotation.set(Math.PI / 2 - 0.3, 0, 0.9);

  // arms: two-bone IK from each shoulder to a hand on the yoke
  const sh = sx => new THREE.Vector3(sx * 0.235, 0.16 + T - 0.07, 0.05), upper = [], fore = [], hands = [];
  for (const sx of [-1, 1]) {
    const u = limbMesh(0.045, shirt), f = limbMesh(0.038, shirt), h = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), skin); h.castShadow = true; g.add(u, f, h); upper.push(u); fore.push(f); hands.push(h);
  }
  const rest = [new THREE.Vector3(-0.17, 0.16 + T - 0.3, -0.47), new THREE.Vector3(0.17, 0.16 + T - 0.3, -0.47)], S = [sh(-1), sh(1)], L1 = 0.29, L2 = 0.27;
  g.userData.hands = hands;
  g.userData.update = (c) => {
    const pitch = c?.pitch || 0, roll = c?.roll || 0;
    for (let i = 0; i < 2; i++) {
      const sx = i === 0 ? -1 : 1, H = _p.copy(rest[i]); H.z += pitch * 0.12; H.x += roll * 0.08; H.y += -sx * roll * 0.07;
      const s = S[i], dv = _d.subVectors(H, s), dist = Math.min(dv.length(), L1 + L2 - 0.01), dir = dv.normalize(); H.copy(s).addScaledVector(dir, dist); // arm cannot stretch
      const along = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), hgt = Math.sqrt(Math.max(0, L1 * L1 - along * along));
      _m.set(sx * 0.6, -0.8, 0.15); _m.addScaledVector(dir, -_m.dot(dir)).normalize(); // elbow points outward and down
      _e.copy(s).addScaledVector(dir, along).addScaledVector(_m, hgt);
      limb(upper[i], s, _e); limb(fore[i], _e, H); hands[i].position.copy(H);
    }
  };
  g.userData.update(null);
  return g;
}
