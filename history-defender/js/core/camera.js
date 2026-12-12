// The over-the-shoulder camera, and the closer view over a bench. (Adapted from Boarding Party's
// camera.js.) Walking, the camera sits behind the inventor's right shoulder and is pulled in
// before any wall. At a bench it eases to a closer, higher view looking down on the work, so
// fitting small parts is comfortable; looking about only nudges that view.
import { rightOf, forwardOf, clamp } from './geom.js';

export const EYE = 1.62;
/** A world's invisible limits (its bounds and the line along a river's edge) do not pull the camera in. */
const unseen = (b) => b.mat === 'bound' || b.mat === 'edge';
const SIDE = 0.5, DIST = 2.7;
// Over a bench: how far back from the work point and how high above it the camera sits.
const BENCH_BACK = 0.82, BENCH_UP = 0.78, BENCH_SIDE = 0.16;

export function lookDir(yaw, pitch) {
  const c = Math.cos(pitch);
  return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c };
}

/** The point on a bench's top where work happens: its middle, at its height. */
export function benchPoint(bench, height = 0.9) {
  return { x: bench.x, y: bench.top ?? height, z: bench.z, yaw: bench.yaw ?? 0 };
}

/**
 * mode 'walk': behind the right shoulder. mode 'bench': over the bench work point `bench`
 * ({x, y, z, yaw}; yaw is the way the inventor faces working at it).
 * Returns {pos, dir, pivot, dist, mode}.
 */
export function cameraPose(body, yaw, pitch, mode, collider, bench = body.bench) {
  if (mode === 'bench' && bench) return benchPose(bench, yaw, pitch, collider);
  const dir = lookDir(yaw, pitch), right = rightOf(yaw);
  const head = { x: body.pos.x, y: body.pos.y + EYE, z: body.pos.z };
  let side = SIDE;
  const sh = collider.raycast(head, { x: right.x, y: 0, z: right.z }, side + 0.2, unseen);
  if (sh) side = Math.max(0, sh.t - 0.2);
  const pivot = { x: head.x + right.x * side, y: head.y, z: head.z + right.z * side };
  let dist = DIST;
  const back = { x: -dir.x, y: -dir.y, z: -dir.z };
  const h = collider.raycast(pivot, back, dist + 0.2, unseen);
  if (h) dist = Math.max(0.3, h.t - 0.2);
  const pos = { x: pivot.x + back.x * dist, y: pivot.y + back.y * dist, z: pivot.z + back.z * dist };
  // Out in a world the ground behind may rise (a bank, a slope): the camera stays above it.
  if (collider.ground) pos.y = Math.max(pos.y, collider.ground.heightAt(pos.x, pos.z) + 0.35);
  return { pos, dir, pivot, dist, mode: 'walk' };
}

function benchPose(bench, yaw, pitch, collider) {
  const by = bench.yaw ?? 0, f = forwardOf(by), r = rightOf(by);
  const pos = { x: bench.x - f.x * BENCH_BACK + r.x * BENCH_SIDE, y: bench.y + BENCH_UP, z: bench.z - f.z * BENCH_BACK + r.z * BENCH_SIDE };
  // Looking about nudges the view a little across and along the bench; never off it.
  let dy = yaw - by;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  const nudge = clamp(dy, -0.45, 0.45), lift = clamp(pitch, -0.12, 0.12);
  const tx = bench.x - r.x * nudge * 0.6, tz = bench.z - r.z * nudge * 0.6, ty = bench.y + lift * 0.9;
  let dx = tx - pos.x, dyy = ty - pos.y, dz = tz - pos.z;
  const l = Math.hypot(dx, dyy, dz);
  dx /= l; dyy /= l; dz /= l;
  // Keep within 30-50 degrees down whatever the nudge.
  const down = clamp(Math.asin(-dyy), (31 * Math.PI) / 180, (49 * Math.PI) / 180);
  const hl = Math.hypot(dx, dz) || 1, ch = Math.cos(down);
  const dir = { x: (dx / hl) * ch, y: -Math.sin(down), z: (dz / hl) * ch };
  return { pos, dir, pivot: { x: tx, y: ty, z: tz }, dist: l, mode: 'bench' };
}

/**
 * The view of a thing under glass while its return card is up (the Vault): from behind where the
 * agent stands at the plinth (`stand` [x, z]), looking at the case (`look` [x, y, z]) but turned
 * aside so that the case stands at `at` of the picture's width (0 the left edge, 0.5 the middle)
 * and the card can stand beside it. The agent is not drawn in this view (he would be in the way).
 * fov is the vertical field of view in degrees. Returns {pos, dir, dist} as cameraPose does.
 */
export function caseView(stand, look, { fov = 60, aspect = 1.6, at = 0.5, back = 1.7, eye = EYE, aim = 1.3 } = {}) {
  let ox = stand[0] - look[0], oz = stand[1] - look[2];
  const ol = Math.hypot(ox, oz) || 1;
  ox /= ol; oz /= ol;
  const pos = { x: stand[0] + ox * back, y: eye, z: stand[1] + oz * back };
  const D = ol + back, dy = look[1] - eye, pitch = Math.atan2(aim - eye, D);
  // Turn to the right of the case by the angle that puts it at `at`: with the view pitched, a point
  // D away and dy up is n of the half-width off the middle when D sin a = n T (D cos a cos p + dy sin p).
  const n = 1 - 2 * clamp(at, 0.05, 0.95), T = Math.tan((fov * Math.PI) / 360) * aspect;
  const B = n * T * D * Math.cos(pitch), C = n * T * dy * Math.sin(pitch);
  const a = Math.atan2(B, D) + Math.asin(clamp(C / Math.hypot(D, B), -1, 1));
  // toward the case is (-ox, -oz); its right-hand side is (oz, -ox)
  const fx = -ox * Math.cos(a) + oz * Math.sin(a), fz = -oz * Math.cos(a) - ox * Math.sin(a), c = Math.cos(pitch);
  return { pos, dir: { x: fx * c, y: Math.sin(pitch), z: fz * c }, dist: D };
}

/**
 * Room the inventor needs round him: a camera looking over his shoulder at a bench must not come
 * into his head or his arms, even when he throws them up in a cheer. He is an upright column from
 * `low` to `high` above his feet, `radius` round (his reach to the side with an arm up, and a
 * little more); above the column the room closes in like a dome.
 */
export const CLEAR = Object.freeze({ radius: 1.4, low: 0.6, high: 2.25 });

/**
 * The camera position `pos` moved straight out from the inventor standing at `feet` ({x, y, z})
 * until it is clear of him (CLEAR). A camera already clear, or below his knees, is returned as it
 * is. The camera keeps looking where it looked, so the work stays in view.
 */
export function keepClear(pos, feet, clear = CLEAR) {
  const y = pos.y - feet.y;
  if (y < clear.low) return { ...pos };
  const over = Math.max(0, y - clear.high);
  if (over >= clear.radius) return { ...pos };
  const need = Math.sqrt(clear.radius * clear.radius - over * over);
  let dx = pos.x - feet.x, dz = pos.z - feet.z;
  const h = Math.hypot(dx, dz);
  if (h >= need) return { ...pos };
  if (h < 1e-6) { dx = 1; dz = 0; } else { dx /= h; dz /= h; }
  return { x: feet.x + dx * need, y: pos.y, z: feet.z + dz * need };
}

/**
 * Ease the current view {pos, dir} toward a target pose, framerate-independently: about 95% of
 * the way in half a second. Returns a new {pos, dir}.
 */
export function easePose(cur, target, dt, rate = 6) {
  const k = 1 - Math.exp(-rate * dt);
  const pos = { x: cur.pos.x + (target.pos.x - cur.pos.x) * k, y: cur.pos.y + (target.pos.y - cur.pos.y) * k, z: cur.pos.z + (target.pos.z - cur.pos.z) * k };
  let dx = cur.dir.x + (target.dir.x - cur.dir.x) * k, dy = cur.dir.y + (target.dir.y - cur.dir.y) * k, dz = cur.dir.z + (target.dir.z - cur.dir.z) * k;
  const l = Math.hypot(dx, dy, dz) || 1;
  dx /= l; dy /= l; dz /= l;
  return { pos, dir: { x: dx, y: dy, z: dz } };
}
