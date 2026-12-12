// A world round a room: the room (a workshop yard, a laboratory) stands where it always stood, at
// y = 0 with its benches, spawn and way back unchanged, and a world's data (docs/js/worlds/<id>.js)
// adds the land round it: a larger walk area, ground with slopes and steps, gates through the
// room's walls, buildings and other solids, natural edges, the light and sky, the people at work.
// Pure: no drawing. core/rooms.js merges a world into its room when the rooms load.
//
// A world's data (see docs/superpowers/plans/2026-11-28-worlds.md for the full interface):
//   {id, stub?, bounds: {x0, x1, z0, z1}, ground: {features, cell?, flat?, flatMargin?, flatBlend?},
//    gates: [{side: 'x0'|'x1'|'z0'|'z1', at, w, h?}], solids: [{x, z, w, d, h, ry?, y?, what?}],
//    edges: [{line: [[x, z], ...], h?, what?}], light: {...}, far?, people: [...], views: [...], budget?}
// A stub ({id, stub: true}) leaves its room exactly as it was.
import { makeGround } from './terrain.js';
import { box, obox } from './geom.js';

/** The default per-world budget at default (high) quality and on ?quality=low, checked by tests/worlds.test.js. */
export const WORLD_BUDGET = Object.freeze({
  high: Object.freeze({ calls: 190, triangles: 1_600_000, built: 4_000_000 }),
  low: Object.freeze({ calls: 120, triangles: 700_000, built: 2_500_000 }),
});
const EDGE_T = 0.3, BOUND_H = 8, BOUND_T = 1;

/** Whether a world's data makes a world (not a stub). */
export const isWorld = (def) => !!def && !def.stub && !!def.bounds;

/**
 * A room's world, made from its data: {def, bounds, ground, gates, people, light, far, budget}.
 * The room's own floor (its size, a margin round it, and the doorway's recess) is held flat at y = 0.
 */
export function makeWorld(room, def) {
  if (!isWorld(def)) return null;
  const { x0, x1, z0, z1 } = room.size, m = def.ground?.flatMargin ?? 1.5;
  const b = def.bounds;
  const own = def.ground?.flat;
  const flat = own ? { kind: 'rect', h: 0, blend: 5, ...own } : { kind: 'rect', x0: x0 - m, z0: z0 - m, x1: x1 + m, z1: z1 + m, h: 0, blend: def.ground?.flatBlend ?? 5 };
  const pad = 40;
  const ground = makeGround({
    features: [...(def.ground?.features ?? []), flat],
    base: def.ground?.base ?? 0,
    cell: def.ground?.cell ?? 1,
    extent: { x0: b.x0 - pad, x1: b.x1 + pad, z0: b.z0 - pad, z1: b.z1 + pad },
  });
  return {
    def, bounds: { ...b }, ground,
    gates: (def.gates ?? []).map((g) => ({ ...g })),
    people: def.people ?? [],
    light: def.light ?? null,
    far: def.far ?? 1200,
    budget: { high: { ...WORLD_BUDGET.high, ...(def.budget?.high ?? {}) }, low: { ...WORLD_BUDGET.low, ...(def.budget?.low ?? {}) } },
  };
}

/** Where a solid stands: its foot y (given, or just under the ground at its middle) and its top. */
export function solidSpan(s, ground) {
  const g = ground.heightAt(s.x, s.z);
  const y0 = s.y ?? g - 0.4;
  const top = s.top ?? (s.y !== undefined ? s.y + s.h : g + s.h);
  return [y0, top];
}

/** The solid boxes a world adds round its room: its bounds' backstop walls, its solids and its edges. */
export function worldBoxes(world) {
  const out = [];
  const { x0, x1, z0, z1 } = world.bounds, H = BOUND_H, T = BOUND_T, lo = -60;
  // The backstop: invisible walls just outside the walk area (the natural edges inside do the real work).
  out.push(box(x0 - T, lo, z0 - T, x0, H + 60, z1 + T, { mat: 'bound' }));
  out.push(box(x1, lo, z0 - T, x1 + T, H + 60, z1 + T, { mat: 'bound' }));
  out.push(box(x0, lo, z0 - T, x1, H + 60, z0, { mat: 'bound' }));
  out.push(box(x0, lo, z1, x1, H + 60, z1 + T, { mat: 'bound' }));
  for (const s of world.def.solids ?? []) {
    const [y0, y1] = solidSpan(s, world.ground);
    out.push(obox(s.x, s.z, s.w, s.d, y0, y1, s.ry ?? 0, { mat: 'world', what: s.what }));
  }
  for (const e of world.def.edges ?? []) {
    const L = e.line;
    for (let i = 0; i < L.length - 1; i++) {
      const [ax, az] = L[i], [bx, bz] = L[i + 1], len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-6) continue;
      const cx = (ax + bx) / 2, cz = (az + bz) / 2, ry = Math.atan2(-(bz - az), bx - ax);
      // the ground along the whole segment, every half metre: the box reaches from under its lowest point
      // to above its highest, so where one end is down on a sea bed or a hedge runs up a hill the top is
      // still well over the walker's head (sampled only at the ends and middle, a box whose one end
      // was under water had its top level with the quay, and he stepped onto it and walked out).
      const n = Math.max(2, Math.ceil(len / 0.5));
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k <= n; k++) {
        const g = world.ground.heightAt(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
        if (g < lo) lo = g;
        if (g > hi) hi = g;
      }
      // a little longer than the segment, so the corners between segments have no gap
      out.push(obox(cx, cz, len + EDGE_T, e.t ?? EDGE_T, lo - 3, hi + (e.h ?? 2.2) + 3, ry, { mat: 'edge', what: e.what }));
    }
  }
  return out;
}

/** The area someone can walk in: the world's bounds, or the room's own size. */
export function walkBounds(room) {
  return room.world ? room.world.bounds : room.size;
}
