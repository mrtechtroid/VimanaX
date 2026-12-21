/**
 * Plan-view (x, z) contact geometry and rigid-body impulses shared by vehicles, crates, walkers and parked hulls.
 * Pure maths, no THREE, so it is unit-tested directly (tests/contacts.mjs).
 *
 * Conventions match the rest of the sim: a box with heading `yaw` faces (-sin yaw, -cos yaw) and its right-hand axis is
 * (cos yaw, -sin yaw). Yaw rate is about +Y (positive = turning left). A contact normal points FROM b TO a.
 */
export const fwdOf = yaw => [-Math.sin(yaw), -Math.cos(yaw)];
export const rightOf = yaw => [Math.cos(yaw), -Math.sin(yaw)];
export const inertiaBox = (m, hw, hl) => m * ((2 * hw) ** 2 + (2 * hl) ** 2) / 12;

/** Box = { x, z, hw, hl, yaw }. Fills out = { nx, nz, pen, cx, cz } and returns true when the two boxes overlap. */
export function obbObb(a, b, out) {
  const ar = rightOf(a.yaw), af = fwdOf(a.yaw), br = rightOf(b.yaw), bf = fwdOf(b.yaw);
  const dx = a.x - b.x, dz = a.z - b.z; let best = Infinity, bn = null, bs = 1;
  for (const n of [ar, af, br, bf]) {
    const ra = a.hw * Math.abs(n[0] * ar[0] + n[1] * ar[1]) + a.hl * Math.abs(n[0] * af[0] + n[1] * af[1]);
    const rb = b.hw * Math.abs(n[0] * br[0] + n[1] * br[1]) + b.hl * Math.abs(n[0] * bf[0] + n[1] * bf[1]);
    const d = dx * n[0] + dz * n[1], pen = ra + rb - Math.abs(d);
    if (pen <= 0) return false;
    if (pen < best) { best = pen; bn = n; bs = d < 0 ? -1 : 1; }
  }
  out.nx = bn[0] * bs; out.nz = bn[1] * bs; out.pen = best;
  // contact point: average of every corner of either box that lies inside the other (face / corner contacts); centre midpoint for edge-on-edge
  let n = 0, sx = 0, sz = 0;
  const inside = (bx, vx, vz) => { const r = rightOf(bx.yaw), f = fwdOf(bx.yaw), u = (vx - bx.x) * r[0] + (vz - bx.z) * r[1], v = (vx - bx.x) * f[0] + (vz - bx.z) * f[1]; return Math.abs(u) <= bx.hw + 1e-6 && Math.abs(v) <= bx.hl + 1e-6; };
  for (const [P, Q, pr, pf] of [[a, b, ar, af], [b, a, br, bf]]) for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const vx = P.x + pr[0] * P.hw * cx + pf[0] * P.hl * cz, vz = P.z + pr[1] * P.hw * cx + pf[1] * P.hl * cz;
    if (inside(Q, vx, vz)) { n++; sx += vx; sz += vz; }
  }
  if (n) { out.cx = sx / n; out.cz = sz / n; } else { out.cx = (a.x + b.x) / 2; out.cz = (a.z + b.z) / 2; }
  return true;
}

/** Box a vs circle c { x, z, r }. Same output as obbObb: the normal points from the circle toward the box. */
export function obbCircle(a, c, out) {
  const ar = rightOf(a.yaw), af = fwdOf(a.yaw), dx = c.x - a.x, dz = c.z - a.z;
  const u = dx * ar[0] + dz * ar[1], v = dx * af[0] + dz * af[1], qu = Math.max(-a.hw, Math.min(a.hw, u)), qv = Math.max(-a.hl, Math.min(a.hl, v));
  const ex = u - qu, ez = v - qv, d2 = ex * ex + ez * ez;
  if (d2 >= c.r * c.r && !(Math.abs(u) < a.hw && Math.abs(v) < a.hl)) return false;
  let nx, nz, pen;
  if (d2 > 1e-10) { const d = Math.sqrt(d2); pen = c.r - d; const lx = ex / d, lz = ez / d; nx = -(lx * ar[0] + lz * af[0]); nz = -(lx * ar[1] + lz * af[1]); } // from circle toward box
  else { // circle centre inside the box: leave through the nearest face
    const pu = a.hw - Math.abs(u), pv = a.hl - Math.abs(v);
    if (pu < pv) { const s = u < 0 ? -1 : 1; pen = pu + c.r; nx = -s * ar[0]; nz = -s * ar[1]; } else { const s = v < 0 ? -1 : 1; pen = pv + c.r; nx = -s * af[0]; nz = -s * af[1]; }
  }
  out.nx = nx; out.nz = nz; out.pen = pen; out.cx = c.x + nx * c.r; out.cz = c.z + nz * c.r; // contact on the circle's surface facing the box
  return true;
}

/**
 * Rigid impulse between bodies A and B at contact (cx, cz) with normal n (from B to A).
 * Body = { x, z, vx, vz, w, m, I }: m = Infinity (or I = Infinity) makes it immovable. Mutates both bodies' vx, vz and w (yaw rate).
 * Returns the normal impulse magnitude (0 when the bodies were already separating).
 */
export function impulse(A, B, nx, nz, cx, cz, e = 0.3, mu = 0.25) {
  const rax = cx - A.x, raz = cz - A.z, rbx = cx - B.x, rbz = cz - B.z;
  const va = [A.vx + A.w * raz, A.vz - A.w * rax], vb = [B.vx + B.w * rbz, B.vz - B.w * rbx];
  const rx = va[0] - vb[0], rz = va[1] - vb[1], vn = rx * nx + rz * nz;
  if (vn >= 0) return 0;
  const ima = 1 / A.m, imb = 1 / B.m, iia = 1 / A.I, iib = 1 / B.I;
  const cra = raz * nx - rax * nz, crb = rbz * nx - rbx * nz; // (r x n)_y
  const j = -(1 + e) * vn / (ima + imb + cra * cra * iia + crb * crb * iib);
  A.vx += j * nx * ima; A.vz += j * nz * ima; A.w += cra * j * iia;
  B.vx -= j * nx * imb; B.vz -= j * nz * imb; B.w -= crb * j * iib;
  // Coulomb friction along the contact tangent, capped at mu * j
  const tx = -nz, tz = nx, va2 = [A.vx + A.w * raz, A.vz - A.w * rax], vb2 = [B.vx + B.w * rbz, B.vz - B.w * rbx], vt = (va2[0] - vb2[0]) * tx + (va2[1] - vb2[1]) * tz;
  const cta = raz * tx - rax * tz, ctb = rbz * tx - rbx * tz, jt = Math.max(-mu * j, Math.min(mu * j, -vt / (ima + imb + cta * cta * iia + ctb * ctb * iib)));
  A.vx += jt * tx * ima; A.vz += jt * tz * ima; A.w += cta * jt * iia;
  B.vx -= jt * tx * imb; B.vz -= jt * tz * imb; B.w -= ctb * jt * iib;
  return j;
}
