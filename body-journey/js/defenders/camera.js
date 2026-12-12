// Body Defenders camera and stick math. Pure functions: no three.js, so they are tested in node (tests/defenders-camera.test.js).
//
// Conventions: positions are {x, z} on the arena floor. A yaw of 0 looks along -z (the same as a three.js camera), a positive
// yaw turns the view to the left (toward -x), so the camera's forward is (-sin yaw, -cos yaw) and its right is (cos yaw, -sin yaw).
// The combat core (core/defenders/combat.js) takes moveX along +x and moveY as -z, so stickToArena converts to that.

const TAU = Math.PI * 2;
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);

/** The signed turn from angle `from` to angle `to`, the short way: in (-PI, PI]. */
export function shortestAngle(from, to) {
  let d = ((((to - from) + Math.PI) % TAU) + TAU) % TAU - Math.PI;
  if (d <= -Math.PI + 1e-12) d += TAU;
  return d;
}

/** Ease `yaw` toward `target` (the short way) at `rate` per second. Never overshoots; dt 0 changes nothing. */
export function stepYaw(yaw, target, dt, rate) {
  if (!Number.isFinite(yaw)) return fin(target);
  if (!(dt > 0) || !Number.isFinite(target)) return yaw;
  const k = 1 - Math.exp(-Math.max(0, rate) * dt);
  return yaw + shortestAngle(yaw, target) * k;
}

/** Turn a stick (mx right, my forward on the screen, as the camera sees it) into the combat core's moveX/moveY for a camera `yaw`. */
export function stickToArena(mx, my, yaw) {
  mx = fin(mx); my = fin(my); yaw = fin(yaw);
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const wx = -s * my + c * mx;   // forward * my + right * mx
  const wz = -c * my - s * mx;
  return { moveX: wx || 0, moveY: -wz || 0 };
}

/**
 * Where the camera wants to be: `dist` behind the player (opposite the facing `yaw`) and `height` above the floor, looking at a
 * point `lookHeight` above the player. `limit` keeps the camera inside the bowl: its horizontal distance from the middle is
 * never more than that (so it cannot end up behind the wall when the player is at the edge).
 */
export function cameraGoal({ pos, yaw = 0, dist = 6.5, height = 4, lookHeight = 1, limit = Infinity }) {
  const px = fin(pos?.x), pz = fin(pos?.z), s = Math.sin(fin(yaw)), c = Math.cos(fin(yaw));
  let x = px + s * dist, z = pz + c * dist;
  const d = Math.hypot(x, z);
  if (d > limit) { x *= limit / d; z *= limit / d; }
  return { pos: [x, height, z], look: [px, lookHeight, pz] };
}

/** Glide a camera {pos, look} toward a goal: exponential smoothing at `rate` per second. Returns a new object; ignores non-finite goal values. */
export function followStep(current, goal, dt, rate) {
  const k = dt > 0 ? 1 - Math.exp(-Math.max(0, rate) * dt) : 0;
  const mix = (a, b) => a.map((v, i) => v + (fin(b[i], v) - v) * k);
  return { pos: mix(current.pos, goal.pos), look: mix(current.look, goal.look) };
}

/** A small camera shake offset [x, y] at `time` for a shake of strength `amount` (metres, at most). */
export function shakeOffset(time, amount) {
  if (!(amount > 0)) return [0, 0];
  return [Math.sin(time * 53.1) * amount * Math.sin(time * 17.3 + 1), Math.cos(time * 61.7) * amount * Math.cos(time * 23.9)];
}
