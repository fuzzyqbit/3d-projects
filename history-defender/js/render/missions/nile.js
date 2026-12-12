// Mission 1's dressing, in the world `nile` (see index.js; the props and createMissionDress are
// render/mission-kit.js's). What the Collectors have left on the Nile:
//   future-pump     the kit's pump on the bank's lip beside the middle shaduf, its hose down to the
//                   river; that shaduf's sweep, rope and bucket are off its posts (the world art's
//                   own handle, `takeSweep`, on its moving parts: the one real thing hidden)
//   caged-colossus  the kit's cage of light round the west colossus; it opens when the Curator has gone
//   lock-crates     a stack of the kit's crates on the temple quay
//   coin-chest      a small chest with its tray of stamped coins out on the ground (its own)
//   steel-scythes   a rack of long steel scythes behind their case, at the edge of the barley (its own)
// A mission's own props are built on a kit prop (every kit prop gives its `put`, `M` and `finish`),
// so they take the brass tag, brighten to the scanner and fade with the healing like the rest.
import * as THREE from 'three';
import { dressByRecord, lockCrate, placeOn, KIT_TRIM } from '../mission-kit.js';

const PI = Math.PI;
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r0, r1, h, seg = 10, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z);
/** A small steady random, so the coins lie the same way every time. */
function rnd(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

/**
 * The coin chest: one of the Collectors' small crates, and before it a dark tray of stamped coins,
 * stacked and spilled: bright new gold, every disc the same, which is what is wrong with them.
 */
export function coinChest() {
  const P = lockCrate({ w: 0.72, h: 0.46, d: 0.46 });
  P.group.name = 'coin-chest';
  const dark = P.M.dark(), gold = P.M.solid(0xe2b040, 0.28, 0.9), seam = P.M.glow(KIT_TRIM, null, 1.5);
  const r = rnd(1300), z0 = 0.62;
  // the tray: a shallow dark dish with a seam of light round its rim
  P.put(dark, box(0.66, 0.022, 0.4, 0, 0.011, z0));
  for (const s of [-1, 1]) { P.put(dark, box(0.66, 0.04, 0.014, 0, 0.03, z0 + s * 0.2)); P.put(dark, box(0.014, 0.04, 0.4, s * 0.33, 0.03, z0)); }
  P.put(seam, box(0.64, 0.005, 0.005, 0, 0.052, z0 + 0.2));
  // stacks of coins standing in the tray, a few fallen over, a few spilled on the ground
  const coin = (x, y, z, n = 1, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(0.03, 0.03, 0.0052 * n, 16); if (rx || rz) g.rotateX(rx).rotateZ(rz); P.put(gold, g.translate(x, y, z)); };
  for (let ix = 0; ix < 6; ix++) for (let iz = 0; iz < 3; iz++) {
    if ((ix + iz * 2) % 7 === 5) continue;
    const n = 3 + Math.floor(r() * 12);
    coin(-0.25 + ix * 0.1 + (r() - 0.5) * 0.012, 0.022 + 0.0026 * n, z0 - 0.1 + iz * 0.1 + (r() - 0.5) * 0.012, n);
  }
  for (let i = 0; i < 12; i++) {
    const a = r() * PI * 2, d = 0.3 + r() * 0.42, flat = r() < 0.7;
    coin(Math.sin(a) * d * 1.2, flat ? 0.004 : 0.03, z0 + 0.12 + Math.abs(Math.cos(a)) * d * 0.8, 1, flat ? 0 : PI / 2 - 0.25, r() * PI);
  }
  // a short stack left on the lid, as if counted out
  for (let i = 0; i < 3; i++) coin(-0.2 + i * 0.075, 0.46 + 0.02 + 0.0026 * (5 - i), 0.05, 5 - i);
  P.tagAt[0] = 0.62; P.tagAt[2] = 0.5;
  return P.finish();
}

/**
 * The scythes: five long steel blades on dark snaths, leaning in a rack behind the case they came
 * in. Nothing here is of wood, flint or rope; the blades are a metre of bright steel.
 */
export function scytheRack() {
  const P = lockCrate({ w: 1.35, h: 0.3, d: 0.42 });
  P.group.name = 'steel-scythes';
  const dark = P.M.dark(), steel = P.M.solid(0xd8dee4, 0.2, 0.95), seam = P.M.glow(KIT_TRIM, null, 1.5);
  const zr = -0.62, hr = 1.3; // the rack: two posts and a rail, behind the case
  for (const s of [-1, 1]) {
    P.put(dark, cyl(0.022, 0.028, hr, 8, s * 0.86, hr / 2, zr));
    P.put(dark, box(0.07, 0.022, 0.6, s * 0.86, 0.011, zr + 0.1));
  }
  P.put(dark, box(1.78, 0.03, 0.03, 0, hr, zr));
  P.put(seam, box(1.7, 0.007, 0.007, 0, hr + 0.019, zr));
  // a blade: a long shallow crescent, its back thick and its edge fine, standing off the snath's head
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.05); shape.quadraticCurveTo(0.52, 0.1, 1.0, -0.22); shape.quadraticCurveTo(0.48, -0.05, 0, -0.07); shape.closePath();
  const blade = () => new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.003);
  for (let i = 0; i < 5; i++) {
    const x = -0.6 + i * 0.3, foot = zr + 0.4 + (i % 2) * 0.05, top = zr + 0.02, len = 1.82;
    const lean = Math.atan2(foot - top, Math.sqrt(len * len - (foot - top) ** 2));
    const M = new THREE.Matrix4().makeRotationX(-lean).setPosition(x, 0, foot); // the snath's own frame: up its length from its foot
    const put = (mat, g) => P.put(mat, g.applyMatrix4(M));
    put(dark, cyl(0.019, 0.025, len, 7, 0, len / 2, 0));
    for (const [y, side] of [[0.78, 1], [1.16, -1]]) put(dark, box(0.13, 0.022, 0.022, side * 0.06, y, 0.012)); // the two grips
    put(seam, cyl(0.022, 0.022, 0.02, 7, 0, len - 0.06, 0));
    put(dark, box(0.05, 0.05, 0.03, 0.01, len, 0)); // the head that holds the blade
    put(steel, blade().rotateZ(-0.06 + (i % 3) * 0.05).translate(0.02, len + 0.005, -0.012 * (i - 2)));
  }
  P.tagAt[0] = 0.95; P.tagAt[2] = 0.45;
  return P.finish();
}

/** The world art's handle on its moving parts (render/worlds/nile.js), or nothing (a check page, a test with no world). */
const sweepHandle = (group) => group?.getObjectByName?.('nile-moving')?.userData?.takeSweep ?? null;
/** Which shaduf the pump has replaced (worlds/nile.js SHADUFS: the middle one). */
export const TAKEN_SHADUF = 1;

/** Mission 1's dressing: dressMission(group, room, def, quality) -> createMissionDress(...), filled. */
export function dressMission(group, room, def, quality = 'high') {
  const dress = dressByRecord(group, room, def, { quality }); // the pump, the cage and the first crate, from the record
  const A = Object.fromEntries((def?.anomalies ?? []).map((a) => [a.id, a])), G = dress.ground;
  const stand = (id, prop, x, z, ry = 0, lift = 0) => { placeOn(G, prop, x, z, ry); prop.group.position.y += lift; return dress.add(id, prop); };

  // the quay: more crates beside the record's, one on another
  const q = A['lock-crates'];
  if (q) {
    const [x, , z] = q.look;
    stand(q.id, lockCrate({ w: 1.25, h: 0.82, d: 0.8 }), x - 1.35, z - 0.25, -0.12);
    stand(q.id, lockCrate({ w: 0.62, h: 0.4, d: 0.46 }), x - 1.3, z - 0.2, 0.35, 0.84);
    if (quality !== 'low') stand(q.id, lockCrate({ w: 0.9, h: 0.6, d: 0.6 }), x + 1.25, z - 0.35, 0.55);
  }
  const c = A['coin-chest'];
  if (c) stand(c.id, coinChest(), c.look[0], c.look[2], c.ry ?? 0);
  const s = A['steel-scythes'];
  if (s) stand(s.id, scytheRack(), s.look[0], s.look[2], s.ry ?? 0);

  // The one real thing hidden: the middle shaduf's sweep, until the place heals (and given back
  // when this dressing is thrown away, so the world is left as it was built).
  const take = sweepHandle(group);
  take?.(TAKEN_SHADUF, true);
  const setHealed = dress.setHealed, dispose = dress.dispose;
  dress.setHealed = (on, instant) => { setHealed(on, instant); take?.(TAKEN_SHADUF, !on); };
  dress.dispose = () => { take?.(TAKEN_SHADUF, false); dispose(); };
  return dress;
}
