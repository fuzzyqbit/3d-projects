// A camera frame for every point of a path: the way along (dir), up and right, turning smoothly with the path. Plain
// "up is +y" breaks where the ride dives straight down the food pipe, so the frame is carried along the path
// (parallel transport): each step keeps the previous up as close as it can while staying square to the new direction.
// right = dir x up, so a camera looking along dir with this up is not mirrored. Pure maths: no three.js.

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** `up` made square to `dir`, unit length; falls back to `alt` if they line up. */
const square = (up, dir, alt) => {
  let u = [up[0] - dir[0] * dot(up, dir), up[1] - dir[1] * dot(up, dir), up[2] - dir[2] * dot(up, dir)];
  if (Math.hypot(...u) < 1e-6) u = [alt[0] - dir[0] * dot(alt, dir), alt[1] - dir[1] * dot(alt, dir), alt[2] - dir[2] * dot(alt, dir)];
  return norm(u);
};

/**
 * buildFrames(path, spacing = 0.4, startUp = null) -> {at(t) -> {pos, dir, right, up}} for a path from makePath. startUp is the up the
 * first frame should lean toward (the previous world's last), so a ride handed from one world to the next does not roll.
 */
export function buildFrames(path, spacing = 0.4, startUp = null) {
  const n = Math.max(8, Math.ceil(path.length / spacing));
  const ups = new Array(n + 1);
  let up = null;
  for (let i = 0; i <= n; i++) {
    const dir = path.at(i / n).dir;
    up = square(up ?? startUp ?? [0, 1, 0], dir, Math.abs(dir[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
    ups[i] = up;
  }
  return {
    at(t) {
      const f = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
      const { pos, dir } = path.at(f);
      const x = f * n, i = Math.min(n - 1, Math.floor(x)), k = x - i;
      const a = ups[i], b = ups[i + 1];
      const u = square([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], dir, a);
      return { pos, dir, right: norm(cross(dir, u)), up: u };
    },
  };
}
