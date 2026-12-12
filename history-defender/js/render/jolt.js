// A hit knocks a figure: a quick shove away from the shot and a lean back, springing home within a
// fraction of a second. Drawing only; the world never sees it. Effects call kick() on a hit; the
// actor sync calls applyJolt() after placing each figure.
const kicks = new WeakMap();
const RISE = 0.045, LEN = 0.4; // seconds to the peak, and until it has settled

/** Shove entity `e` along (dx, dz) (normalised here) by `strength` metres at world time `time`. */
export function kick(e, dx, dz, strength, time) {
  const l = Math.hypot(dx, dz);
  if (!e || l < 1e-6) return;
  const k = kicks.get(e);
  // A hit on a figure still reeling adds to the shove, up to a limit.
  const carry = k ? joltAmount(time - k.t) * k.s : 0;
  kicks.set(e, { t: time, dx: dx / l, dz: dz / l, s: Math.min(0.32, strength + carry * 0.5) });
}

/** The profile of a shove over time: 0 → 1 at RISE, then a damped spring back through 0. */
export function joltAmount(age) {
  if (age < 0 || age > LEN) return 0;
  if (age < RISE) return Math.sin((age / RISE) * Math.PI * 0.5);
  const a = age - RISE;
  return Math.exp(-a * 11) * Math.cos(a * 16);
}

/** The offset {x, z, lean} for `e` now, or null when it is not reeling. */
export function joltOf(e, time) {
  const k = kicks.get(e);
  if (!k) return null;
  const amt = joltAmount(time - k.t);
  if (time - k.t > LEN) { kicks.delete(e); return null; }
  const m = amt * k.s;
  return { x: k.dx * m, z: k.dz * m, lean: m * 0.9, dx: k.dx, dz: k.dz };
}

/** Offset and tilt a placed figure (an Object3D at e.pos, turned to e.yaw) by its jolt. */
export function applyJolt(obj, e, time) {
  const j = joltOf(e, time);
  if (!j) { if (obj.userData.jolted) { obj.rotation.set(0, e.yaw, 0); obj.userData.jolted = false; } return; }
  obj.position.x += j.x; obj.position.z += j.z;
  // Lean the top away from the shot: tip about the horizontal axis across the shove.
  obj.rotation.set(0, e.yaw, 0);
  AXIS.set(j.dz, 0, -j.dx);
  obj.rotateOnWorldAxis(AXIS, j.lean);
  obj.userData.jolted = true;
}
const AXIS = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
