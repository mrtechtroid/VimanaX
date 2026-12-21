// node tests/contacts.mjs : pure unit tests for the plan-view contact + impulse maths (src/physics/Contacts.js)
import assert from 'node:assert/strict';
import { obbObb, obbCircle, impulse, inertiaBox, fwdOf } from '../src/physics/Contacts.js';
const near = (a, b, t, m) => assert(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`), out = {};
const body = (x, z, m, vx = 0, vz = 0, w = 0, hw = 1, hl = 2) => ({ x, z, vx, vz, w, m, I: inertiaBox(m, hw, hl) });
const KE = B => 0.5 * B.m * (B.vx ** 2 + B.vz ** 2) + 0.5 * B.I * B.w ** 2;

// --- overlap detection ---------------------------------------------------------------------------------------------
assert(!obbObb({ x: 0, z: 0, hw: 1, hl: 2, yaw: 0 }, { x: 0, z: -5, hw: 1, hl: 2, yaw: 0 }, out), 'boxes 5 m apart (4 m of half-length) do not touch');
assert(obbObb({ x: 0, z: 0, hw: 1, hl: 2, yaw: 0 }, { x: 0, z: -3.5, hw: 1, hl: 2, yaw: 0 }, out), 'nose to tail overlap by 0.5 m'); near(out.pen, 0.5, 1e-9, 'penetration'); near(out.nz, 1, 1e-9, 'normal points from b (ahead) back to a');
assert(obbObb({ x: 0, z: 0, hw: 1, hl: 2, yaw: 0 }, { x: 1.7, z: 0, hw: 1, hl: 2, yaw: Math.PI / 2 }, out), 'a car broadside to another overlaps'); assert(out.pen > 0);
assert(!obbObb({ x: 0, z: 0, hw: 1, hl: 2, yaw: 0.7 }, { x: 6, z: 0, hw: 1, hl: 2, yaw: -0.3 }, out), 'rotated boxes far apart');
// rotated 90 degrees: facing (-sin, -cos) = (-1, 0) so the "front" is -x
assert(obbObb({ x: 0, z: 0, hw: 1, hl: 2, yaw: Math.PI / 2 }, { x: -3.5, z: 0, hw: 1, hl: 2, yaw: Math.PI / 2 }, out)); near(out.pen, 0.5, 1e-9, 'rotated penetration'); near(out.nx, 1, 1e-9, 'rotated normal');
assert(obbCircle({ x: 0, z: 0, hw: 1, hl: 2, yaw: 0 }, { x: 0, z: -2.5, r: 0.8 }, out)); near(out.pen, 0.3, 1e-9, 'circle penetration'); near(out.nz, 1, 1e-9, 'circle normal points back toward the box');
assert(!obbCircle({ x: 0, z: 0, hw: 1, hl: 2, yaw: 0 }, { x: 3, z: 0, r: 0.8 }, out), 'circle beside the box');
assert(obbCircle({ x: 0, z: 0, hw: 1, hl: 2, yaw: 0 }, { x: 0.2, z: 0.1, r: 0.3 }, out), 'circle centre inside the box still resolves');

// --- head-on, perfectly inelastic: shared velocity by momentum conservation ----------------------------------------------
{ const f = fwdOf(0); const A = body(0, 0, 2000, f[0] * 10, f[1] * 10), B = body(0, -4, 1000); const p0 = A.m * A.vz + B.m * B.vz, e0 = KE(A) + KE(B);
  const j = impulse(A, B, 0, 1, 0, -2, 0, 0); assert(j > 0); near(A.vz, -6.667, 0.01, 'A speed after'); near(B.vz, -6.667, 0.01, 'B speed after'); near(A.m * A.vz + B.m * B.vz, p0, 1e-6, 'momentum conserved'); near(A.w, 0, 1e-9, 'centred hit has no spin'); assert(KE(A) + KE(B) < e0, 'inelastic loses energy'); }
// --- elastic equal masses swap velocities ---------------------------------------------------------------------------------
{ const A = body(0, 0, 1000, 0, -8), B = body(0, -4, 1000); impulse(A, B, 0, 1, 0, -2, 1, 0); near(A.vz, 0, 1e-6, 'A stops'); near(B.vz, -8, 1e-6, 'B takes the speed'); }
// --- immovable wall: bounce scaled by restitution ---------------------------------------------------------------------------
{ const A = body(0, 0, 1500, 0, -10), wall = { x: 0, z: -3, vx: 0, vz: 0, w: 0, m: Infinity, I: Infinity }; impulse(A, wall, 0, 1, 0, -2, 0.3, 0); near(A.vz, 3, 1e-6, 'bounces back at e * v'); }
// --- already separating: nothing happens -----------------------------------------------------------------------------------
{ const A = body(0, 0, 1000, 0, 5), B = body(0, -4, 1000); assert.equal(impulse(A, B, 0, 1, 0, -2, 0.3), 0); near(A.vz, 5, 1e-12, 'unchanged'); }
// --- off-centre hit spins the struck body, in the right sense; energy never rises ---------------------------------------------
// A hits the front-RIGHT corner of B (contact 0.8 m to B's right, 2 m ahead of its centre) and pushes it forward: the nose swings left = positive yaw rate.
{ const A = body(0, 0, 2000, 0, -10), B = body(0, -4, 1000); const e0 = KE(A) + KE(B); impulse(A, B, 0, 1, 0.8, -2, 0.3, 0);
  assert(B.w > 0.3, 'right-front hit swings the nose left (w = ' + B.w + ')'); assert(KE(A) + KE(B) <= e0 + 1e-6, 'no energy created'); }
{ const A = body(0, 0, 2000, 0, -10), B = body(0, -4, 1000), A2 = body(0, 0, 2000, 0, -10), B2 = body(0, -4, 1000); impulse(A, B, 0, 1, -0.8, -2, 0.3, 0.25); impulse(A2, B2, 0, 1, 0.8, -2, 0.3, 0.25); near(B.w, -B2.w, 1e-9, 'mirror hits spin opposite ways'); assert(B.w < 0); }
// --- friction is bounded by mu * normal impulse ----------------------------------------------------------------------------
{ const A = body(0, 0, 1000, 6, -10), B = { x: 0, z: -3, vx: 0, vz: 0, w: 0, m: Infinity, I: Infinity }; impulse(A, B, 0, 1, 0, -2, 0, 0.25); assert(A.vx > 6 - 0.25 * 10 - 1e-6 && A.vx < 6, 'sliding speed reduced but not reversed: ' + A.vx); }
console.log('contact + impulse unit tests passed');
