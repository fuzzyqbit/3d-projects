// The people of a world, in a fight. They are not in it: nobody targets them, nothing done near
// them hurts, scores or costs. They are only places (the world-kit people's `positions()`, by
// their place in the roster) that a guard's bolt stops at, harmlessly, and that the squad will not
// fire past. Those near a fight duck (`cowering`) until it is over. Pure.
import { rayBox } from '../core/geom.js';

/** A bystander is a column this far round and this tall; lower when ducked down. */
export const BYSTANDER = Object.freeze({ r: 0.35, h: 1.7, low: 1.0 });
const xz = (c) => (Array.isArray(c) ? { x: c[0], z: c[1] } : c);

/** Who is near enough to a fight to duck: the roster places within `radius` of `centre` ({x, z} or [x, z]). */
export function alarmed(positions, centre, radius = 40) {
  const out = new Set(), c = xz(centre);
  for (let i = 0; i < positions.length; i++) {
    const p = positions[i];
    if (p && (p.x - c.x) ** 2 + (p.z - c.z) ** 2 <= radius * radius) out.add(i);
  }
  return out;
}

/** The first bystander along o + d t (t up to maxT): {t, i} or null. `cowering`: the Set of those ducked. */
export function bystanderOnRay(positions, cowering, o, d, maxT) {
  let best = null, bt = maxT;
  const r = BYSTANDER.r;
  for (let i = 0; i < positions.length; i++) {
    const p = positions[i];
    if (!p) continue;
    // nowhere near the ray's reach: skip the box test
    if ((p.x - o.x) ** 2 + (p.z - o.z) ** 2 > (bt + 1) ** 2) continue;
    const h = cowering && cowering.has(i) ? BYSTANDER.low : BYSTANDER.h, y = p.y ?? 0;
    const t = rayBox(o, d, { min: { x: p.x - r, y, z: p.z - r }, max: { x: p.x + r, y: y + h, z: p.z + r } }, bt);
    if (t < bt) { bt = t; best = { t, i }; }
  }
  return best;
}

/** Whether anyone stands within `margin` of the line of fire from `from` to `to` (on the floor plan, between its ends). */
export function lineNearBystander(positions, from, to, margin = 0.6) {
  const dx = to.x - from.x, dz = to.z - from.z, l2 = dx * dx + dz * dz;
  for (const p of positions) {
    if (!p) continue;
    const k = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p.x - from.x) * dx + (p.z - from.z) * dz) / l2));
    if ((p.x - from.x - dx * k) ** 2 + (p.z - from.z - dz * k) ** 2 < margin * margin) return true;
  }
  return false;
}
