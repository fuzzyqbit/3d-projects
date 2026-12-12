// Mission 4's dressing, in the world `lab1660` (see index.js; the props and createMissionDress are
// render/mission-kit.js's; the pattern is Mission 1's, render/missions/nile.js). What the Collectors
// have left in the Oxford street of 1665:
//   pump-scar      the kit's scar of light, fitted to the air pump's own frame in the corner of the
//                  laboratory; the pump's glass receiver, brass cylinder and stopcock are off the
//                  frame meanwhile (the room art's own handle, `takePump`: the one real thing hidden)
//   tube-crate     one of their crates, made long for a tall glass tube, lying up the stair that
//                  rises out of the passage, its lock toward whoever looks over the dog gate (its own)
//   house-numbers  two small painted plates with numbers on them, on the wall beside two house doors
//                  under the hanging signs
//   sash-window    a sash window (two glazed frames, the lower slid half way up) set over a casement
//                  in the house front that the sight of the jettied houses looks at (its own)
//   fire-news      the record's printed sheet, pasted on the inn's wall by its door
// The last three are of the town's own stuff: wood, paint, glass and paper, with nothing of the Collectors' make
// on them, so the window is built on the kit's bare frame (propBase) and the plates and the sheet
// are the kit's boards. A mission's own props take the brass tag, brighten to the scanner and fade
// with the healing like the kit's, because they are built on the kit's frame.
import * as THREE from 'three';
import { dressByRecord, lockCrate, signBoard, propBase, placeOn } from '../mission-kit.js';
import { LOTS, lotFrame, HOUSE } from '../../worlds/lab1660.js';

const PI = Math.PI;
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/**
 * The house front at z on the street's west ('w') or east ('e') side: {x (on the front's plane),
 * ry (a thing built facing +z, turned so, faces the street), n (the way out into the street), lot}.
 */
export function frontAt(side, z) {
  const lot = LOTS.find((l) => l.side === side && z >= l.z0 && z < l.z1);
  if (!lot) return null;
  const F = lotFrame(lot), t = (z - F.a[1]) / (F.b[1] - F.a[1]);
  return { x: F.a[0] + t * (F.b[0] - F.a[0]), ry: Math.atan2(F.n[0], F.n[1]), n: F.n, lot };
}

/**
 * The stair out of the passage (render/worlds/lab1660.js: nine treads of 0.27 m going and 0.19 m
 * rise, behind a dog gate 0.9 m high, climbing north from the passage's north wall into the dark).
 */
export const STAIR = (() => {
  const z0 = HOUSE.passage.z0 - 0.3, going = 0.27, rise = 0.19, treads = 9;
  return Object.freeze({ x: 10.25, z0, going, rise, treads, slope: Math.atan2(rise, going), gate: 0.9, /** how high the treads' nosings are at z */ noseAt: (z) => rise + rise * (z0 - z) / going });
})();

/**
 * The crate on the stair: one of the Collectors' crates, `len` long for a tall tube, lying up the
 * treads with its lock at the lower end, toward the passage. It is built at its group's origin with
 * its lower end `back` metres north of the origin (toward -z) and `up` above it.
 */
export function stairCrate(len = 2.0, back = 0, up = 0) {
  const P = lockCrate({ w: 0.46, h: 0.4, d: len });
  P.group.name = 'stair-crate';
  // lying on the nosings: its bottom along their line, its lower end at (back, up)
  const a = STAIR.slope;
  P.body.rotation.x = a;
  P.body.position.set(0, up + (len / 2) * Math.sin(a), -back - (len / 2) * Math.cos(a));
  return P;
}

/**
 * The sash window: a box frame of painted wood with two glazed sashes of square panes, the lower
 * slid half way up in front of the upper, a sill under it, the room dark behind. Built facing +z
 * with the middle of its opening (w by h) at the group's origin, to be set on a house front over
 * the casement that was there. Wood, paint and glass, with no seam of light: the scanner's violet
 * wash and beacon (the kit's) are what show it up.
 */
export function sashWindow(w = 1.7, h = 1.2, lift = 0.3) {
  const P = propBase('sash-window', { tagAt: [w / 2 + 0.3, 0, 0.4] });
  const paint = P.M.solid(0xd9d4c4, 0.62), glass = P.M.solid(0x2c353c, 0.1), dark = P.M.solid(0x141210, 1);
  const t = 0.085, bar = 0.022, st = 0.045;
  // what is behind it: the room's dark (and the old casement out of sight)
  P.put(dark, box(w + 0.04, h + 0.04, 0.02, 0, 0, -0.03));
  // the box frame, standing a little proud of the wall, and the sill
  for (const s of [-1, 1]) {
    P.put(paint, box(t, h + 2 * t, 0.14, s * (w / 2 + t / 2), 0, 0.03));
    P.put(paint, box(w + 2 * t, t, 0.14, 0, s * (h / 2 + t / 2), 0.03));
  }
  P.put(paint, box(w + 2 * t + 0.12, 0.05, 0.2, 0, -h / 2 - t - 0.025, 0.07));
  // a sash: stiles, rails, a glazing-bar grid of `cols` by `rows` square panes, its glass
  const sash = (y0, hh, z, cols = 4, rows = 2) => {
    const yc = y0 + hh / 2;
    for (const s of [-1, 1]) {
      P.put(paint, box(st, hh, 0.035, s * (w / 2 - st / 2), yc, z));
      P.put(paint, box(w, st, 0.035, 0, yc + s * (hh / 2 - st / 2), z));
    }
    for (let i = 1; i < cols; i++) P.put(paint, box(bar, hh - 2 * st, 0.03, -w / 2 + st + (i * (w - 2 * st)) / cols, yc, z));
    for (let j = 1; j < rows; j++) P.put(paint, box(w - 2 * st, bar, 0.03, 0, y0 + st + (j * (hh - 2 * st)) / rows, z));
    P.put(glass, box(w - 2 * st, hh - 2 * st, 0.008, 0, yc, z - 0.006));
  };
  sash(0, h / 2, 0.0); // the upper sash, in its place
  sash(-h / 2 + lift, h / 2 + 0.02, 0.045); // the lower, slid up in front of it: the gap under it is open
  return P.finish();
}

/** The room art's handle on the pump (render/rooms/lab1660.js), or nothing (a check page, a test with no room). */
const pumpHandle = (group) => group?.getObjectByName?.('dress-lab1660')?.userData?.takePump ?? null;

/** Mission 4's dressing: dressMission(group, room, def, quality) -> createMissionDress(...), filled. */
export function dressMission(group, room, def, quality = 'high') {
  const dress = dressByRecord(group, room, def, { quality }); // the scar and the printed sheet, from the record
  const A = Object.fromEntries((def?.anomalies ?? []).map((a) => [a.id, a])), G = dress.ground;
  const stand = (id, prop, x, z, ry = 0, lift = 0) => { placeOn(G, prop, x, z, ry); prop.group.position.y += lift; return dress.add(id, prop); };
  /** Hang a board or a window on a house front at z, its middle at the height y (the world's), `out` proud of the wall; its tag in the ground under it. */
  const hang = (id, prop, side, z, y, out = 0.02) => {
    const f = frontAt(side, z);
    if (!f) { prop.dispose(); return null; }
    const x = f.x + f.n[0] * out, zz = z + f.n[1] * out, up = y - G.heightAt(x, zz);
    stand(id, prop, x, zz, f.ry, up);
    prop.tagAt[1] = -up;
    return prop;
  };

  // the scar: its tag on the room's side of the frame, out of the doorway
  for (const p of A['pump-scar'] ? dress.props('pump-scar') : []) p.tagAt[2] = -Math.abs(p.tagAt[2]);

  const c = A['tube-crate'];
  if (c) {
    // lying up the treads from the fourth, so that its lock shows over the dog gate
    const lower = STAIR.z0 - 3 * STAIR.going, p = stand(c.id, stairCrate(2.0, c.look[2] - lower, STAIR.noseAt(lower)), STAIR.x, c.look[2], 0);
    p.tagAt[0] = 0.62; p.tagAt[1] = 0; p.tagAt[2] = HOUSE.passage.z0 + 0.22 - c.look[2]; // the tag on the passage's flags, before the gate
  }

  const n = A['house-numbers'], plates = [];
  for (const q of n?.propOptions?.plates ?? []) {
    const at = frontAt('w', q.z), y = at ? G.heightAt(at.x, q.z) + (n.propOptions.up ?? 1.6) : 0;
    if (at && hang(n.id, signBoard({ w: 0.34, h: 0.26, text: q.text, style: 'stone' }), 'w', q.z, y)) plates.push([at.x, y, q.z]);
  }
  if (plates.length) dress.placeBeacons(n.id, plates); // a beacon at each door's plate, not one over the shop front between them

  const s = A['sash-window'];
  if (s) { const p = hang(s.id, sashWindow(), 'e', s.look[2], s.look[1], 0.012); if (p) p.tagAt[2] = 0.45; }

  // the sheet: pasted flat on the inn's wall at reading height (the kit hangs a board by its middle)
  const f = A['fire-news'];
  for (const p of f ? dress.props(f.id) : []) {
    const at = frontAt('w', f.look[2]), up = f.look[1] - G.heightAt(f.look[0], f.look[2]);
    if (at) p.group.position.x = at.x - 0.004;
    p.group.position.y += up;
    p.tagAt[0] = 0.42; p.tagAt[1] = -up; p.tagAt[2] = 0.4;
  }

  // The one real thing hidden: the pump's receiver, cylinder and stopcock, until the place heals
  // (and given back when this dressing is thrown away, so the room is left as it was built).
  const take = pumpHandle(group);
  take?.(true);
  const setHealed = dress.setHealed, dispose = dress.dispose;
  dress.setHealed = (on, instant) => { setHealed(on, instant); take?.(!on); };
  dress.dispose = () => { take?.(false); dispose(); };
  return dress;
}
