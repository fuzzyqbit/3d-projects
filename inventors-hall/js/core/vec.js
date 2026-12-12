// Small vector and quaternion maths for the pure-logic core. Vectors are plain {x, y, z};
// quaternions are plain {x, y, z, w}. Every function returns a new object.

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const len = (a) => Math.hypot(a.x, a.y, a.z);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export function norm(a, fallback = { x: 0, y: 1, z: 0 }) {
  const l = len(a);
  return l > 1e-12 && Number.isFinite(l) ? scale(a, 1 / l) : { ...fallback };
}
export const finite = (n) => (Number.isFinite(n) ? n : 0);
export const finiteV = (a) => ({ x: finite(a?.x), y: finite(a?.y), z: finite(a?.z) });
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const qIdentity = () => ({ x: 0, y: 0, z: 0, w: 1 });
export function qAxisAngle(axis, angle) {
  const n = norm(axis), s = Math.sin(angle / 2);
  return { x: n.x * s, y: n.y * s, z: n.z * s, w: Math.cos(angle / 2) };
}
export function qMul(a, b) {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}
export function qNorm(q) {
  const l = Math.hypot(q.x, q.y, q.z, q.w);
  return l > 1e-12 && Number.isFinite(l) ? { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l } : qIdentity();
}
export const qConj = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
/** Rotate vector v by unit quaternion q. */
export function qRotate(q, v) {
  const u = { x: q.x, y: q.y, z: q.z };
  const t = scale(cross(u, v), 2);
  return add(add(v, scale(t, q.w)), cross(u, t));
}
/** The shortest rotation taking unit vector a onto unit vector b. */
export function qFromTo(a, b) {
  const d = dot(a, b);
  if (d < -0.999999) {
    let axis = cross({ x: 1, y: 0, z: 0 }, a);
    if (len(axis) < 1e-6) axis = cross({ x: 0, y: 1, z: 0 }, a);
    return qAxisAngle(axis, Math.PI);
  }
  const c = cross(a, b);
  return qNorm({ x: c.x, y: c.y, z: c.z, w: 1 + d });
}
/** Angle in radians between two directions, ignoring sign when `unsigned` (a shaft fits either way round). */
export function angleBetween(a, b, unsigned = false) {
  let d = dot(norm(a), norm(b));
  if (unsigned) d = Math.abs(d);
  return Math.acos(clamp(d, -1, 1));
}

/** Distance along unit-ish ray d from o to box b ({min,max}); 0 if inside; Infinity if missed. */
export function rayBox(o, d, b, maxT = Infinity) {
  let tmin = 0, tmax = maxT;
  for (const a of ['x', 'y', 'z']) {
    const da = d[a], oa = o[a];
    if (Math.abs(da) < 1e-12) {
      if (oa < b.min[a] || oa > b.max[a]) return Infinity;
      continue;
    }
    let t1 = (b.min[a] - oa) / da, t2 = (b.max[a] - oa) / da;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}

/** Seeded random numbers (mulberry32), as in Boarding Party. */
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

/** Half-extents along world axes of a box with half-size h rotated by q. */
export function rotatedHalf(h, q) {
  const ex = qRotate(q, { x: h.x, y: 0, z: 0 }), ey = qRotate(q, { x: 0, y: h.y, z: 0 }), ez = qRotate(q, { x: 0, y: 0, z: h.z });
  return {
    x: Math.abs(ex.x) + Math.abs(ey.x) + Math.abs(ez.x),
    y: Math.abs(ex.y) + Math.abs(ey.y) + Math.abs(ez.y),
    z: Math.abs(ex.z) + Math.abs(ey.z) + Math.abs(ez.z),
  };
}
