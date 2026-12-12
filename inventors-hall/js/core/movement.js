// Walking and running for any standing body. (Adapted from Boarding Party's movement.js: the
// same acceleration and sliding, at a person's pace instead of a soldier's, and no jumping.)
import { forwardOf, rightOf } from './geom.js';

export const WALK = 3.2, RUN = 5.6, BENCH_STEP = 1.2, GRAVITY = 18, KILL_Y = -15;
const ACCEL_GROUND = 26, ACCEL_AIR = 6, STEP_DOWN = 0.45;

export function makeBody(x, y, z, yaw = 0, radius = 0.32, height = 1.78) {
  return { pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, yaw, radius, height, onGround: false, fell: false };
}

/** intent = {mx, mz, run?, speed?}: local axes, mz +1 forward (-z at yaw 0). */
export function stepBody(body, intent, dt, collider) {
  let mx = intent.mx || 0, mz = intent.mz || 0;
  const l = Math.hypot(mx, mz);
  if (l > 1) { mx /= l; mz /= l; }
  const speed = intent.speed ?? (intent.run && mz > 0.3 ? RUN : WALK);
  const f = forwardOf(body.yaw), r = rightOf(body.yaw);
  const wx = (f.x * mz + r.x * mx) * speed, wz = (f.z * mz + r.z * mx) * speed;
  const a = (body.onGround ? ACCEL_GROUND : ACCEL_AIR) * dt;
  const ddx = wx - body.vel.x, ddz = wz - body.vel.z, dl = Math.hypot(ddx, ddz);
  if (dl <= a) { body.vel.x = wx; body.vel.z = wz; } else { body.vel.x += (ddx / dl) * a; body.vel.z += (ddz / dl) * a; }

  const m = collider.moveCircle(body.pos, body.vel.x * dt, body.vel.z * dt, body.radius, body.height);
  // Walking into a wall stops you rather than leaving speed stored against it.
  if (m.blocked && dt > 0) {
    body.vel.x = (m.x - body.pos.x) / dt; body.vel.z = (m.z - body.pos.z) / dt;
  }
  body.pos.x = m.x; body.pos.z = m.z;
  body.blocked = m.blocked;

  const prevY = body.pos.y;
  body.vel.y -= GRAVITY * dt;
  let y = prevY + body.vel.y * dt;
  const g = collider.groundHeight(body.pos.x, prevY, body.pos.z, body.radius);
  // Walking down a slope or a stair the feet stay on it rather than skipping off into the air.
  const down = body.onGround && collider.ground && body.vel.y <= 0 && g < prevY && prevY - g <= STEP_DOWN;
  if ((body.vel.y <= 0 && y <= g) || down) { y = g; body.vel.y = 0; body.onGround = true; } else body.onGround = false;
  body.pos.y = y;
  if (y < KILL_Y) body.fell = true;
  return body;
}

/** How fast the body moves over the floor, m/s. */
export const groundSpeed = (body) => Math.hypot(body.vel.x, body.vel.z);

/**
 * How far a walker's legs turn from its facing to step the way it is moving (radians, ±1.2);
 * walking backwards folds round so the legs stay roughly ahead. Pure. (From Boarding Party.)
 */
export function strideFor(body) {
  const vx = body.vel.x, vz = body.vel.z;
  if (Math.hypot(vx, vz) < 0.3) return 0;
  const s = Math.sin(body.yaw), c = Math.cos(body.yaw);
  const lz = -s * vx - c * vz, lx = c * vx - s * vz; // along forward and right
  let d = -Math.atan2(lx, lz);
  if (d > Math.PI / 2) d -= Math.PI; else if (d < -Math.PI / 2) d += Math.PI;
  return Math.max(-1.2, Math.min(1.2, d)) + 0; // + 0 turns -0 into 0
}

/** The art action for a body's motion: idle, walk or run. */
export function gaitFor(body) {
  const v = groundSpeed(body);
  return v > (WALK + RUN) / 2 ? 'run' : v > 0.3 ? 'walk' : 'idle';
}
