// node --import ./tests/register.mjs tests/jetgear.mjs : the FR24 jets get procedural landing gear that touches the physics ground, retracts and survives the glTF skin swap.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { boot } from './harness.mjs';
import { skinAircraft } from '../src/aircraft/GltfSkin.js';
const { e, frame, errors } = await boot();
for (const id of ['citation', 'b738']) {
  e.aircraft.respawn(id, 0); frame(5); const ac = e.aircraft.player, P = ac.mesh.userData.parts, gh = ac.def.flight.gearHeight;
  assert.equal(P.gear.length, 3, id + ': nose + two mains');
  ac.mesh.updateMatrixWorld(true); ac.mesh.quaternion.identity(); ac.mesh.position.set(0, 0, 0); ac.mesh.updateMatrixWorld(true);
  const box = new THREE.Box3(); for (const g of P.gear) box.expandByObject(g);
  assert(Math.abs(box.min.y + gh) < 0.03, `${id}: tyres touch the ground plane (${box.min.y.toFixed(2)} vs -${gh})`);
  // retract / extend
  ac.controls.gearDown = false; for (let i = 0; i < 6 * 60; i++) ac.animate(1 / 60, i / 60, null, false);
  assert(P.gear.every(g => !g.visible), id + ': stowed gear is hidden behind the closed doors');
  ac.controls.gearDown = true; for (let i = 0; i < 2 * 60; i++) ac.animate(1 / 60, i / 60, null, false);
  assert(P.gear.every(g => g.visible) && P.gear.some(g => Math.abs(g.rotation.z) > 0.1 || Math.abs(g.rotation.x) > 0.1), id + ': gear coming down');
  for (let i = 0; i < 3 * 60; i++) ac.animate(1 / 60, i / 60, null, false);
  assert(P.gear.every(g => Math.abs(g.rotation.z) < 1e-6 && Math.abs(g.rotation.x) < 1e-6), id + ': locked down');
  // skin swap with an empty stand-in model must not drop the gear
  const fake = { assets: { instance: () => ({ scene: new THREE.Group() }), load() {} }, bus: e.bus };
  skinAircraft(ac, fake); assert(ac._skinned, id + ': skinned');
  assert.equal(ac.mesh.userData.parts.gear.length, 3, id + ': gear survived skinning'); assert(P.gear.every(g => g.visible && g.parent === ac.mesh), id + ': gear still shown on the skinned aircraft');
  console.log(`${id}: gearHeight ${gh}, tyre bottom ${box.min.y.toFixed(2)}`);
}
assert.equal(errors.length, 0); console.log('ALL JET GEAR CHECKS PASSED');
