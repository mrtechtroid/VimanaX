export const timeStars = (t, par) => t <= par ? 3 : t <= par * 1.5 ? 2 : 1;
export const aimStars = d => d < 80 ? 3 : d < 200 ? 2 : 1;
export const unlocked = (list, i, stars) => i === 0 || !!stars[list[i - 1].id];
/** Is (x, z) on the runway? heading: degrees clockwise from north (-Z). */
export function onRunway(x, z, r, margin = 5) {
  const h = r.heading * Math.PI / 180, dx = x - r.x, dz = z - r.z, sin = Math.sin(h), cos = Math.cos(h);
  return Math.abs(dx * sin - dz * cos) <= r.length / 2 && Math.abs(dx * cos + dz * sin) <= r.width / 2 + margin;
}
