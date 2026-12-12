// The level as solid boxes, found quickly through a 4 m grid on the floor plan. (From Boarding Party.)
// A world adds two things: boxes turned about the vertical (a house set at an angle: `ob` on the
// box, see obox in geom.js) and the ground itself (a terrain from core/terrain.js), which carries
// the walker up and down gentle slopes and stops him at banks too steep to climb or go down.
import { rayBox } from './geom.js';

export const STEP = 0.45;
/** Steepest ground a walker climbs (rise over run) and goes down without stopping at the edge. */
export const MAX_RISE = 0.75, MAX_DROP = 1.0;
const CELL = 4;

/** The point of box b nearest (x, z) on the floor plan: [px, pz]. */
function nearest(b, x, z) {
  const o = b.ob;
  if (!o) return [Math.max(b.min.x, Math.min(x, b.max.x)), Math.max(b.min.z, Math.min(z, b.max.z))];
  const dx = x - o.cx, dz = z - o.cz;
  const lx = Math.max(-o.hw, Math.min(o.hw, dx * o.c - dz * o.s)), lz = Math.max(-o.hd, Math.min(o.hd, dx * o.s + dz * o.c));
  return [o.cx + lx * o.c + lz * o.s, o.cz - lx * o.s + lz * o.c];
}
/** Out of a box whose middle the point is in, by its shallowest side: [dx, dz]. */
function shallowest(b, x, z, r) {
  const o = b.ob;
  if (!o) {
    const opts = [[b.min.x - r - x, 0], [b.max.x + r - x, 0], [0, b.min.z - r - z], [0, b.max.z + r - z]];
    opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
    return opts[0];
  }
  const dx = x - o.cx, dz = z - o.cz, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
  const opts = [[-o.hw - r - lx, 0], [o.hw + r - lx, 0], [0, -o.hd - r - lz], [0, o.hd + r - lz]];
  opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
  const [ax, az] = opts[0];
  return [ax * o.c + az * o.s, -ax * o.s + az * o.c];
}

export class Collider {
  /** boxes: the solids; ground: a terrain ({heightAt}) under them, or none (the boxes are the floor). */
  constructor(boxes, { ground = null } = {}) {
    this.boxes = boxes;
    this.ground = ground && !ground.flat ? ground : null;
    this.cells = new Map();
    this.stamp = 0;
    for (const b of boxes) {
      b._stamp = 0;
      for (let i = Math.floor(b.min.x / CELL); i <= Math.floor(b.max.x / CELL); i++)
        for (let j = Math.floor(b.min.z / CELL); j <= Math.floor(b.max.z / CELL); j++) {
          const k = i * 100003 + j;
          let list = this.cells.get(k);
          if (!list) this.cells.set(k, (list = []));
          list.push(b);
        }
    }
  }

  /** Unique boxes (solid or not) whose cells touch the rectangle. */
  near(x0, z0, x1, z1) {
    const out = [];
    const s = ++this.stamp;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const list = this.cells.get(i * 100003 + j);
        if (!list) continue;
        for (const b of list) if (b._stamp !== s) { b._stamp = s; out.push(b); }
      }
    return out;
  }

  /** The ground's own height at (x, z) (the terrain), or -Infinity where there are only boxes. */
  terrainAt(x, z) { return this.ground ? this.ground.heightAt(x, z) : -Infinity; }

  /** Highest solid top at or below y + STEP under a circle (or the terrain, which is always under), or -Infinity. */
  groundHeight(x, y, z, r) {
    let best = this.ground ? this.ground.heightAt(x, z) : -Infinity;
    for (const b of this.near(x - r, z - r, x + r, z + r)) {
      if (!b.solid || b.max.y > y + STEP || b.max.y <= best) continue;
      const [cx, cz] = nearest(b, x, z);
      if ((cx - x) ** 2 + (cz - z) ** 2 < r * r) best = b.max.y;
    }
    return best;
  }

  /** Whether a standing circle at (x, z) with its feet at y overlaps a solid it cannot step onto. */
  blockedAt(x, y, z, r, h = 1.78) {
    for (const b of this.near(x - r, z - r, x + r, z + r)) {
      if (!b.solid || b.max.y <= y + STEP || b.min.y >= y + h) continue;
      const [cx, cz] = nearest(b, x, z);
      if ((cx - x) ** 2 + (cz - z) ** 2 < r * r) return true;
    }
    return false;
  }

  /** Whether a step on the terrain from (x0, z0) to (x1, z1) is too steep, for a walker at height y. */
  tooSteep(x0, z0, x1, z1, y, r) {
    const g = this.ground;
    if (!g) return false;
    const g0 = g.heightAt(x0, z0), g1 = g.heightAt(x1, z1), d = Math.hypot(x1 - x0, z1 - z0) || 1e-6;
    // standing on something above the ground: the boxes rule, but the terrain ahead may still rise
    // more than a step above his feet (a bank beside a solid top), and that he cannot climb onto
    if (y > g0 + 0.12) return g1 > y + STEP;
    if (g1 - g0 <= MAX_RISE * d && g0 - g1 <= MAX_DROP * d) return false;
    // a box top within a step of the walker carries him over the drop or the rise (a stair, a bridge),
    // even where the height grid's smear of a sheer edge leaves the terrain a little above the tread
    // (the top of a stair let into a pit): he stands on whichever is higher, and both are within a step.
    if (this.groundHeight(x1, y, z1, r * 0.5) > g1 + 1e-6) return false;
    const tread = this.treadAt(x1, y, z1, r);
    return !(tread > -Infinity && g1 <= y + STEP);
  }

  /** Highest solid top under a circle within a step of feet at y, up or down (the terrain aside), or -Infinity. */
  treadAt(x, y, z, r) {
    let best = -Infinity;
    for (const b of this.near(x - r, z - r, x + r, z + r)) {
      if (!b.solid || b.max.y > y + STEP || b.max.y < y - STEP || b.max.y <= best) continue;
      const [cx, cz] = nearest(b, x, z);
      if ((cx - x) ** 2 + (cz - z) ** 2 < r * r) best = b.max.y;
    }
    return best;
  }

  /** Move a standing circle by (dx, dz), sliding along anything in its way. Pure: returns the result. */
  moveCircle(pos, dx, dz, r, h) {
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(len / (r * 0.5)));
    let x = pos.x, z = pos.z, blocked = false;
    const y0 = pos.y + STEP, y1 = pos.y + h;
    const list = this.near(Math.min(x, x + dx) - r, Math.min(z, z + dz) - r, Math.max(x, x + dx) + r, Math.max(z, z + dz) + r)
      .filter((b) => b.solid && b.max.y > y0 && b.min.y < y1);
    for (let s = 0; s < n; s++) {
      let sx = dx / n, sz = dz / n;
      if (this.ground && (sx || sz) && this.tooSteep(x, z, x + sx, z + sz, pos.y, r)) {
        blocked = true;
        // slide along the bank: try each axis alone
        if (sx && !this.tooSteep(x, z, x + sx, z, pos.y, r)) sz = 0;
        else if (sz && !this.tooSteep(x, z, x, z + sz, pos.y, r)) sx = 0;
        else { sx = 0; sz = 0; }
      }
      x += sx; z += sz;
      for (let pass = 0; pass < 2; pass++)
        for (const b of list) {
          const [cx, cz] = nearest(b, x, z);
          const ex = x - cx, ez = z - cz, d2 = ex * ex + ez * ez;
          if (d2 >= r * r) continue;
          blocked = true;
          if (d2 > 1e-12) {
            const d = Math.sqrt(d2);
            x = cx + (ex / d) * r; z = cz + (ez / d) * r;
          } else {
            // Centre inside the box: leave by the shallowest side.
            const [ox, oz] = shallowest(b, x, z, r);
            x += ox; z += oz;
          }
        }
    }
    return { x, z, blocked };
  }

  /** First solid box along o + d t, t in [0, maxT] (d unit length for metres); `skip` is a box or a test. */
  raycast(o, d, maxT, skip = null) {
    const ex = o.x + d.x * maxT, ez = o.z + d.z * maxT;
    const list = maxT < 64
      ? this.near(Math.min(o.x, ex), Math.min(o.z, ez), Math.max(o.x, ex), Math.max(o.z, ez))
      : this.boxes;
    let best = null, bt = maxT;
    for (const b of list) {
      if (!b.solid || b === skip || (typeof skip === 'function' && skip(b))) continue;
      const t = b.ob ? rayObox(o, d, b, bt) : rayBox(o, d, b, bt);
      if (t <= bt) { bt = t; best = b; }
    }
    return best ? { t: bt, box: best } : null;
  }

  setSolid(id, solid) {
    for (const b of this.boxes) if (b.id === id) b.solid = solid;
  }
}

/** A ray against a turned box: the ray taken into the box's own frame. */
function rayObox(o, d, b, maxT) {
  const q = b.ob, ox = o.x - q.cx, oz = o.z - q.cz;
  const lo = { x: ox * q.c - oz * q.s, y: o.y, z: ox * q.s + oz * q.c };
  const ld = { x: d.x * q.c - d.z * q.s, y: d.y, z: d.x * q.s + d.z * q.c };
  return rayBox(lo, ld, { min: { x: -q.hw, y: b.min.y, z: -q.hd }, max: { x: q.hw, y: b.max.y, z: q.hd } }, maxT);
}
