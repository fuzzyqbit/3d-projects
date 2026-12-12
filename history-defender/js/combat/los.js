// Lines of sight and of fire over real ground. Boarding Party's ray knew only boxes: on a ship that
// is everything. Out in a world the ground itself hides and stops things (a silt bank, a village
// mound, a spoil heap), and two kinds of box are not there at all: the invisible line along a
// river's edge (`edge`) and the backstop round the walk area (`bound`). They stop feet, never a
// look or a bolt. Pure: no drawing.
import { rayBox } from '../core/geom.js';

/** Boxes that are not there for a look or a bolt. */
export const OPEN = (b) => b.mat === 'edge' || b.mat === 'bound';

const MARCH = 0.5;

/**
 * The first thing along o + d t (d a unit vector, t in metres up to maxT): the nearer of the box
 * ray and a 0.5 m march over the collider's ground. {t, box | null, ground} or null when the way is
 * clear. A ray that starts under the ground (a muzzle against a bank the height grid has smeared)
 * is let out: only its coming down again counts.
 */
export function sightRay(collider, o, d, maxT, skip = OPEN) {
  const hit = collider.raycast(o, d, maxT, skip);
  let t = hit ? hit.t : maxT, box = hit ? hit.box : null, ground = false;
  const g = collider.ground;
  if (g) {
    const over = (s) => o.y + d.y * s - g.heightAt(o.x + d.x * s, o.z + d.z * s);
    let prev = 0, out = over(0) >= 0;
    for (let s = MARCH; prev < t; s += MARCH) {
      const k = Math.min(s, t), h = over(k);
      if (h < 0 && out) {
        // between prev (above) and k (below): close in on the surface
        let a = prev, b = k;
        for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (over(m) < 0) b = m; else a = m; }
        t = a; box = null; ground = true;
        break;
      }
      if (h >= 0) out = true;
      prev = k;
    }
  }
  return box || ground ? { t, box, ground } : null;
}

/** Whether anything (a box, the ground) stands between two points. `field` needs only its collider. */
export function canSee(field, from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, l = Math.hypot(dx, dy, dz);
  if (l < 0.1) return true;
  return !sightRay(field.collider, from, { x: dx / l, y: dy / l, z: dz / l }, l - 0.05);
}

/** The box a bolt must meet to hit someone: upright, or low on the ground when down. */
export function hitBoxOf(e) {
  const r = e.radius, h = e.down ? 0.5 : e.height;
  return { min: { x: e.pos.x - r, y: e.pos.y, z: e.pos.z - r }, max: { x: e.pos.x + r, y: e.pos.y + h, z: e.pos.z + r } };
}
/** Where someone looks from. */
export const eyeOf = (e) => ({ x: e.pos.x, y: e.pos.y + (e.down ? 0.4 : e.height - 0.25), z: e.pos.z });
/** Where to aim at someone. */
export const chestOf = (e) => ({ x: e.pos.x, y: e.pos.y + (e.down ? 0.3 : Math.min(1.1, e.height * 0.6)), z: e.pos.z });

/** A ray against someone's hit box: the distance, or Infinity. */
export const rayEntity = (o, d, e, maxT) => rayBox(o, d, hitBoxOf(e), maxT);

/**
 * What the crosshair is on: along the camera's look from its pivot (core/camera.js cameraPose), the
 * nearer of the world (a box, the ground) and anyone of `team` still up. {t, point, entity | null,
 * hit: boolean} (hit false: nothing within maxT, and the point is maxT out).
 */
export function aimPoint(field, pose, maxT = 120, team = 'collector') {
  const o = pose.pivot, d = pose.dir, w = sightRay(field.collider, o, d, maxT);
  let t = w ? w.t : maxT, entity = null;
  for (const e of field.entities) {
    if (e.team !== team || !e.alive) continue;
    const te = rayEntity(o, d, e, t);
    if (te < t) { t = te; entity = e; }
  }
  return { t, point: { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t }, entity, hit: !!w || !!entity };
}
