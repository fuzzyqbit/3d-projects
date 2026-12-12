// How far each body can travel before something stops it: a lever's swing, a piston's stroke,
// a load coming to rest on the floor or two-blocking under its pulley, a rope's free end
// running out.
import { dot, rotatedHalf, scale } from '../vec.js';

export const LEVER_SWING_RAD = (60 * Math.PI) / 180; // FIXTURE: a lever or beam swings 60° either way from where it was built
export const MIN_ROPE_SEGMENT_M = 0.05; // a block cannot be hauled closer than 5 cm to its pulley (two-blocked)
export const FREE_TAIL_M = 1.0;
export const SLIDE_M = 2; // FIXTURE: a slider with no stroke given can move 2 m either way before it stops // FIXTURE: spare rope beyond the last pulley when a rope's length is not given

/** {min, max} in the body's own coordinate (radians or metres from where it was built). */
export function travelLimits(graph, g) {
  if (g.limits) return g.limits;
  let min = -Infinity, max = Infinity;
  if (g.motion === 'rotate' && g.support.some((s) => s === 'fulcrum' || s === 'hinge')) {
    min = -LEVER_SWING_RAD; max = LEVER_SWING_RAD;
    // Where the build stands on a floor (the free workshop: opts.stopAtFloor), a lever's end
    // comes to rest on it: the swing stops where any part of the body would reach the floor.
    if (graph.opts.stopAtFloor) {
      const reach = (dir) => {
        const step = dir * (Math.PI / 180);
        let a = 0;
        for (let i = 1; i <= 60; i++) { if (lowestAt(graph, g, i * step) < (graph.opts.floorY ?? 0) - 1e-3) break; a = i * step; }
        return a;
      };
      if (lowestAt(graph, g, 0) >= (graph.opts.floorY ?? 0) - 1e-3) { min = Math.max(min, reach(-1)); max = Math.min(max, reach(1)); }
    }
  }
  if (g.motion === 'linear' && g.support.includes('slider')) {
    // A piston can travel its cylinder's stroke, starting from the top (where it is built); a rod
    // in a barrel can travel half the barrel's travel either way; anything else ±SLIDE_M.
    min = -SLIDE_M; max = SLIDE_M;
    for (const pid of g.supportParts || []) {
      const d = graph.parts.get(pid)?.def;
      if (d?.stroke_m > 0) {
        const down = dot(g.axis, { x: 0, y: 1, z: 0 }) >= 0 ? -1 : 1;
        if (down < 0) { min = -d.stroke_m; max = 0; } else { min = 0; max = d.stroke_m; }
      } else if (d?.travel_m > 0) { min = -d.travel_m / 2; max = d.travel_m / 2; }
    }
  }
  if (g.motion === 'linear' && g.hanging) {
    // Down: to the floor, or no lower than where it was resting.
    if (g.rests) min = 0;
    else {
      let lowest = Infinity;
      for (const pid of g.parts) {
        const p = graph.parts.get(pid);
        const h = rotatedHalf(scale(p.def.size || { x: 0, y: 0, z: 0 }, 0.5), p.quat0);
        lowest = Math.min(lowest, p.pos0.y - h.y);
      }
      if (Number.isFinite(lowest)) min = Math.min(0, (graph.opts.floorY ?? 0) - lowest);
    }
  }
  g.limits = { min, max };
  return g.limits;
}

/** The lowest point of a turning body's parts (their boxes) when turned by angle a about its axis. */
function lowestAt(graph, g, a) {
  const c = Math.cos(a), sn = Math.sin(a), k = g.axis;
  const rot = (v) => { // Rodrigues' rotation of v about k by a
    const kv = dot(k, v), kx = { x: k.y * v.z - k.z * v.y, y: k.z * v.x - k.x * v.z, z: k.x * v.y - k.y * v.x };
    return { x: v.x * c + kx.x * sn + k.x * kv * (1 - c), y: v.y * c + kx.y * sn + k.y * kv * (1 - c), z: v.z * c + kx.z * sn + k.z * kv * (1 - c) };
  };
  let low = Infinity;
  for (const pid of g.parts) {
    const p = graph.parts.get(pid);
    const h = scale(p.def.size || { x: 0, y: 0, z: 0 }, 0.5);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const local = rotatedCorner(p.quat0, { x: sx * h.x, y: sy * h.y, z: sz * h.z });
      const w = { x: p.pos0.x + local.x - g.pivot.x, y: p.pos0.y + local.y - g.pivot.y, z: p.pos0.z + local.z - g.pivot.z };
      low = Math.min(low, g.pivot.y + rot(w).y);
    }
  }
  return low;
}
function rotatedCorner(q, v) {
  const ix = q.w * v.x + q.y * v.z - q.z * v.y, iy = q.w * v.y + q.z * v.x - q.x * v.z, iz = q.w * v.z + q.x * v.y - q.y * v.x, iw = -q.x * v.x - q.y * v.y - q.z * v.z;
  return { x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y, y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z, z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x };
}

/** Is a body at (or past) its limit in direction d (+1 / −1)? */
export function atLimit(graph, g, d, q = graph.state.q[g.id]) {
  const { min, max } = travelLimits(graph, g);
  return d > 0 ? q >= max - 1e-9 : q <= min + 1e-9;
}

/** Room left before the limit in direction d, ≥ 0 (Infinity if none). */
export function room(graph, g, d, q = graph.state.q[g.id]) {
  const { min, max } = travelLimits(graph, g);
  return Math.max(0, d > 0 ? max - q : q - min);
}
