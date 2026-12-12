// Cover out of doors. Boarding Party's levels listed their cover by hand; a world has houses,
// granaries, columns and walls, so the spots are found: 0.7 m off each face of anything of the
// world (`mat: 'world'`) that stands a metre or more above its ground, where someone can stand.
// Pure: no drawing.
import { standable } from './navgrid.js';

export const COVER = Object.freeze({ off: 0.7, minH: 1.0, every: 1.6, keep: 1.4 });

/** A box on the floor plan as its own frame: centre, half sizes, and the turn (collision.js's `ob`). */
const frameOf = (b) => b.ob ?? { cx: (b.min.x + b.max.x) / 2, cz: (b.min.z + b.max.z) / 2, hw: (b.max.x - b.min.x) / 2, hd: (b.max.z - b.min.z) / 2, c: 1, s: 0 };

/**
 * The cover within `radius` of `centre`: [{x, z, nx, nz, h, box}], (nx, nz) the way the face looks
 * (out from the box, towards the spot), h how far the box stands above the ground there. Kept for
 * the same centre (to within 2 m) and radius, as fights stay about one place.
 */
export function coverSpots(field, centre, radius) {
  const k = field.coverCache;
  if (k && k.radius === radius && Math.hypot(k.x - centre.x, k.z - centre.z) < 2) return k.spots;
  const C = field.collider, spots = [];
  for (const b of C.near(centre.x - radius, centre.z - radius, centre.x + radius, centre.z + radius)) {
    if (!b.solid || b.mat !== 'world') continue;
    const o = frameOf(b);
    // each face: its outward normal in the box's frame, and how long it is
    for (const [lnx, lnz, half, len] of [[1, 0, o.hw, o.hd], [-1, 0, o.hw, o.hd], [0, 1, o.hd, o.hw], [0, -1, o.hd, o.hw]]) {
      const n = Math.max(1, Math.round((2 * len) / COVER.every));
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0 : -len + 0.5 + ((2 * len - 1) * i) / (n - 1); // along the face, half a metre in from its corners
        const lx = lnx * (half + COVER.off) + (lnx ? 0 : u), lz = lnz * (half + COVER.off) + (lnz ? 0 : u);
        const x = o.cx + lx * o.c + lz * o.s, z = o.cz - lx * o.s + lz * o.c;
        if (Math.hypot(x - centre.x, z - centre.z) > radius) continue;
        const g = C.ground ? C.ground.heightAt(x, z) : C.groundHeight(x, b.min.y + 0.1, z, 0.1);
        const h = b.max.y - (Number.isFinite(g) ? g : 0);
        if (h < COVER.minH || b.min.y > (Number.isFinite(g) ? g : 0) + 0.45) continue; // too low to hide behind, or overhead
        if (!standable(field, x, z, null, 0.35)) continue;
        spots.push({ x, z, nx: lnx * o.c + lnz * o.s, nz: -lnx * o.s + lnz * o.c, h, box: b });
      }
    }
  }
  field.coverCache = { x: centre.x, z: centre.z, radius, spots };
  return spots;
}

/**
 * The spot nearest `near` that has its box between it and `threat` (the face looks away from the
 * threat, and the threat is not off to one side of it), and that nobody in `taken` ([{x, z}]) has.
 */
export function coverFrom(spots, threat, near, taken = []) {
  let best = null, bd = Infinity;
  for (const s of spots) {
    const tx = threat.x - s.x, tz = threat.z - s.z, l = Math.hypot(tx, tz);
    if (l < 1.5) continue;
    const facing = -(tx * s.nx + tz * s.nz) / l; // 1: the threat is straight through the box
    if (facing < 0.6) continue;
    const d = (s.x - near.x) ** 2 + (s.z - near.z) ** 2;
    if (d >= bd || taken.some((o) => o !== s && (o.x - s.x) ** 2 + (o.z - s.z) ** 2 < COVER.keep * COVER.keep) || taken.includes(s)) continue;
    bd = d; best = s;
  }
  return best;
}
