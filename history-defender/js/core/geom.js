// Small shared math. Vectors are plain {x, y, z}. A box is {min, max, solid, mat, id?}. (From Boarding Party.)

export function box(x0, y0, z0, x1, y1, z1, extra = {}) {
  return {
    min: { x: Math.min(x0, x1), y: Math.min(y0, y1), z: Math.min(z0, z1) },
    max: { x: Math.max(x0, x1), y: Math.max(y0, y1), z: Math.max(z0, z1) },
    solid: true, mat: 'wall', ...extra,
  };
}

/**
 * A box turned `ry` about the vertical (three.js's sense: its own x axis runs along (cos ry, -sin ry)
 * on the floor), its foot centre at (cx, cz), w along its own x, d along its own z, from y0 to y1.
 * Its min and max are the upright box round it; `ob` carries the turn for the collider.
 */
export function obox(cx, cz, w, d, y0, y1, ry = 0, extra = {}) {
  const c = Math.cos(ry), s = Math.sin(ry);
  if (Math.abs(s) < 1e-9) return box(cx - w / 2, y0, cz - d / 2, cx + w / 2, y1, cz + d / 2, extra);
  const ex = Math.abs(c) * w / 2 + Math.abs(s) * d / 2, ez = Math.abs(s) * w / 2 + Math.abs(c) * d / 2;
  return { ...box(cx - ex, y0, cz - ez, cx + ex, y1, cz + ez, extra), ob: { cx, cz, hw: w / 2, hd: d / 2, c, s } };
}

const AX = ['x', 'y', 'z'];
// Distance along d (d need not be unit; t is in units of |d|) to the box, 0 if o is inside, Infinity if missed.
export function rayBox(o, d, b, maxT = Infinity) {
  let tmin = 0, tmax = maxT;
  for (const a of AX) {
    const da = d[a], oa = o[a];
    if (Math.abs(da) < 1e-12) {
      if (oa < b.min[a] || oa > b.max[a]) return Infinity;
      continue;
    }
    const inv = 1 / da;
    let t1 = (b.min[a] - oa) * inv, t2 = (b.max[a] - oa) * inv;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function wrapAngle(a) {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}
export const dist2xz = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export function norm(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
export const forwardOf = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
export const rightOf = (yaw) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });
/** Yaw that faces from a towards b. */
export const yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
