// Mission 2's dressing, in the world `smithy` (see index.js; the props and createMissionDress are
// render/mission-kit.js's; the pattern is Mission 1's, render/missions/nile.js). What the Collectors
// have left in the Bronze Age village:
//   mould-cage     a small cage of light (the kit's, a third of its size) over the stone moulds on
//                  the smithy's clay ledge, and a crate waiting on the floor beside it; the cage
//                  opens when the fight at the stream is won
//   tin-canister   a sealed drum by the ore heap in the yard (its own); the smith's cakes of tin are
//                  off their hide in the smithy meanwhile (the room art's own handle, `takeTin`: the
//                  one real thing hidden)
//   steel-picks    a rack of steel picks behind their case, at the foot of the crag (its own)
//   fan-blower     the kit's blower beside the bellows, with a duct of its own over the furnace's rim
//   turning-quern  a quern of two round stones with a handle, on a hide by the first house's door
//                  (its own). It is of the village's own stuff: stone and wood, with nothing of
//                  the Collectors' make on it, so it is built on the kit's bare frame (propBase).
// A mission's own props take the brass tag, brighten to the scanner and fade with the healing like
// the kit's, because they are built on the kit's frame.
import * as THREE from 'three';
import { dressByRecord, lockCrate, extractionFrame, futureDevice, propBase, placeOn, KIT_TRIM } from '../mission-kit.js';
import { FURNACE } from '../../worlds/smithy.js';

const PI = Math.PI;
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r0, r1, h, seg = 10, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z);
const ring = (r, tube, seg = 24) => new THREE.TorusGeometry(r, tube, 6, seg).rotateX(PI / 2); // lying flat

/** The smithy's clay ledge along its west wall (render/rooms/smithy.js): its middle, its top, and where the moulds lie on it. */
export const LEDGE = Object.freeze({ x: -5.76, top: 0.42, z: -8.05 });
/** The fight that holds the cage's key (the record's: it yields the moulds). */
export const CAGE_OPENS_AFTER = 'stream-crossing';

/**
 * The cage over the moulds: the kit's cage of light at a third of its size, 36 cm by 1.1 m and 42 cm
 * high, to stand on the ledge round the three moulds. Its tag stands on the floor in front.
 */
export function mouldCage() {
  const k = 1 / 3, P = extractionFrame({ w: 0.36 / k, d: 1.1 / k, h: 0.42 / k, opensAfter: CAGE_OPENS_AFTER });
  P.group.name = 'mould-cage';
  P.body.scale.setScalar(k);
  P.tagAt[0] = 0.6; P.tagAt[1] = -LEDGE.top; P.tagAt[2] = 0.25;
  return P;
}

/** The canister: a sealed dark drum on three feet, a seam of light under its lid, a lock on its side. */
export function tinCanister() {
  const P = propBase('tin-canister', { tagAt: [0.52, 0, 0.4] });
  const dark = P.M.dark(), seam = P.M.glow(KIT_TRIM, (t) => 0.88 + 0.12 * Math.sin(t * 1.3)), lock = P.M.glow(KIT_TRIM, (t) => 0.7 + 0.3 * Math.sin(t * 2.6), 2.1);
  for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + 0.4; P.put(dark, cyl(0.04, 0.055, 0.07, 6, 0.2 * Math.cos(a), 0.035, 0.2 * Math.sin(a))); }
  P.put(dark, cyl(0.27, 0.27, 0.5, 28, 0, 0.32, 0)); // the drum
  P.put(seam, cyl(0.262, 0.262, 0.014, 28, 0, 0.577, 0)); // the seam under the lid
  P.put(dark, cyl(0.235, 0.275, 0.09, 28, 0, 0.629, 0)); // the lid, domed a little
  P.put(dark, cyl(0.06, 0.085, 0.035, 12, 0, 0.69, 0));
  for (const y of [0.12, 0.5]) P.put(dark, ring(0.272, 0.013, 28).translate(0, y, 0)); // the hoops
  for (const s of [-1, 1]) { // a grip each side
    P.put(dark, box(0.03, 0.03, 0.2, s * 0.31, 0.44, 0));
    for (const e of [-1, 1]) P.put(dark, box(0.06, 0.03, 0.03, s * 0.285, 0.44, e * 0.1));
  }
  // the lock, on the side toward whoever comes: a plate, a ring of light with a bar across it
  P.put(dark, box(0.18, 0.22, 0.03, 0, 0.33, 0.268));
  P.put(lock, new THREE.TorusGeometry(0.052, 0.008, 6, 20).translate(0, 0.35, 0.287));
  P.put(lock, box(0.012, 0.08, 0.008, 0, 0.35, 0.287));
  P.put(lock, box(0.07, 0.008, 0.006, 0, 0.26, 0.285));
  return P.finish();
}

/**
 * The picks: four with heads of bright steel on dark hafts, leaning in a rack behind the case they
 * came in. Nothing here is of stone, bone or antler; each head is two long points of forged steel.
 */
export function pickRack() {
  const P = lockCrate({ w: 1.1, h: 0.3, d: 0.42 });
  P.group.name = 'steel-picks';
  const dark = P.M.dark(), steel = P.M.solid(0xd8dee4, 0.22, 0.95), seam = P.M.glow(KIT_TRIM, null, 1.5);
  const zr = -0.62, hr = 0.86; // the rack: two posts and a rail, behind the case
  for (const s of [-1, 1]) {
    P.put(dark, cyl(0.022, 0.028, hr, 8, s * 0.72, hr / 2, zr));
    P.put(dark, box(0.07, 0.022, 0.56, s * 0.72, 0.011, zr + 0.1));
  }
  P.put(dark, box(1.5, 0.03, 0.03, 0, hr, zr));
  P.put(seam, box(1.42, 0.007, 0.007, 0, hr + 0.019, zr));
  for (let i = 0; i < 4; i++) {
    const x = -0.51 + i * 0.34, foot = zr + 0.4 + (i % 2) * 0.05, top = zr + 0.02, len = 1.0;
    const lean = Math.atan2(foot - top, Math.sqrt(len * len - (foot - top) ** 2));
    const M = new THREE.Matrix4().makeRotationX(-lean).setPosition(x, 0, foot); // the haft's own frame: up its length from its foot
    const put = (mat, g) => P.put(mat, g.applyMatrix4(M));
    put(dark, cyl(0.017, 0.021, len, 7, 0, len / 2, 0));
    put(seam, cyl(0.021, 0.021, 0.018, 7, 0, len - 0.1, 0));
    put(steel, box(0.07, 0.06, 0.05, 0, len, 0)); // the eye the haft goes through
    // the two points, each a long taper bent a little down toward the haft
    for (const s of [-1, 1]) put(steel, new THREE.CylinderGeometry(0.004, 0.024, 0.27, 7).translate(0, 0.135, 0).rotateZ(-s * (PI / 2 + 0.2 + (i % 2) * 0.04)).translate(s * 0.03, len, 0));
  }
  P.tagAt[0] = 0.82; P.tagAt[2] = 0.42;
  return P.finish();
}

/**
 * The blower: the kit's, with a duct of its own from its nozzle up over the furnace's rim and down
 * into the fire. Built facing +x; `reach` is how far off (m) the middle of the furnace's mouth is,
 * and `rim` how high.
 */
export function fanBlower(size = 1.25, reach = 1.71, rim = 1.27) {
  const P = futureDevice('blower', size);
  P.group.name = 'fan-blower';
  const dark = P.M.dark(), seam = P.M.glow(KIT_TRIM, (t) => 0.8 + 0.2 * Math.sin(t * 5), 1.8);
  // in the body's own measure (it is scaled by `size`): the mouth's middle at (R, H)
  const R = reach / size, H = rim / size;
  const pts = [[0.6, 0.3], [0.72, 0.42], [R - 0.57, 0.62], [R - 0.5, H - 0.12], [R - 0.38, H + 0.08], [R - 0.2, H + 0.13], [R - 0.1, H + 0.06], [R - 0.07, H - 0.04]].map(([x, y]) => new THREE.Vector3(x, y, 0));
  P.put(dark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.052, 8));
  P.put(seam, new THREE.TorusGeometry(0.056, 0.007, 6, 14).rotateX(PI / 2).translate(pts.at(-1).x, pts.at(-1).y + 0.02, 0)); // the duct's mouth, over the fire
  P.put(dark, cyl(0.062, 0.062, 0.05, 10).rotateZ(PI / 2).translate(0.62, 0.3, 0)); // the collar on the nozzle
  return P.finish();
}

/**
 * The quern that turns: a bed stone and a runner on it, both round, a wooden handle standing in the
 * runner's rim, on a hide dusted with flour. Stone and wood only (the scanner's violet shows it up),
 * and it is known for what it is only by someone who has heard how flour is made here.
 */
export function turningQuern() {
  const P = propBase('turning-quern', { tagAt: [0.6, 0, 0.3] });
  const bed = P.M.solid(0xa9a59a, 0.96), runner = P.M.solid(0xb8b4a8, 0.93), wood = P.M.solid(0x6e5234, 0.82), hide = P.M.solid(0x86684a, 0.96), flour = P.M.solid(0xe9e2cf, 1), eye = P.M.solid(0x2a2622, 1);
  P.put(hide, box(1.0, 0.012, 0.84, 0, 0.012, 0.05).rotateY(0.2));
  P.put(bed, cyl(0.25, 0.275, 0.11, 30, 0, 0.073, 0));
  P.put(runner, cyl(0.2, 0.245, 0.1, 30, 0, 0.18, 0));
  P.put(eye, cyl(0.046, 0.046, 0.012, 14, 0, 0.226, 0)); // the eye the grain is fed into
  P.put(wood, cyl(0.014, 0.014, 0.05, 6, 0, 0.245, 0)); // the spindle it turns on
  P.put(wood, cyl(0.015, 0.018, 0.2, 8, 0.17, 0.32, 0.02)); // the handle, upright in the rim
  // flour thrown out all round the stones, a little heap of it swept together, a few grains by the eye
  P.put(flour, ring(0.3, 0.03, 30).scale(1, 0.25, 1).translate(0, 0.022, 0));
  P.put(flour, new THREE.SphereGeometry(0.09, 12, 6, 0, PI * 2, 0, PI / 2).scale(1, 0.45, 1).translate(0.34, 0.018, 0.24));
  return P.finish();
}

/** The room art's handle on the smith's tin (render/rooms/smithy.js), or nothing (a check page, a test with no room). */
const tinHandle = (group) => group?.getObjectByName?.('dressing-smithy')?.userData?.takeTin ?? null;

/** Mission 2's dressing: dressMission(group, room, def, quality) -> createMissionDress(...), filled. */
export function dressMission(group, room, def, quality = 'high') {
  const dress = dressByRecord(group, room, def, { quality }); // (every prop here is the mission's own: the record names none of the kit's)
  const A = Object.fromEntries((def?.anomalies ?? []).map((a) => [a.id, a])), G = dress.ground;
  const stand = (id, prop, x, z, ry = 0, lift = 0) => { placeOn(G, prop, x, z, ry); prop.group.position.y += lift; return dress.add(id, prop); };

  const m = A['mould-cage'];
  if (m) {
    stand(m.id, mouldCage(), LEDGE.x + 0.04, LEDGE.z, 0, LEDGE.top);
    stand(m.id, lockCrate({ w: 0.62, h: 0.4, d: 0.46 }), LEDGE.x + 0.68, LEDGE.z - 1.3, 1.35); // the crate they were to go in
  }
  const t = A['tin-canister'];
  if (t) stand(t.id, tinCanister(), t.look[0], t.look[2], t.ry ?? 0);
  const p = A['steel-picks'];
  if (p) stand(p.id, pickRack(), p.look[0], p.look[2], p.ry ?? 0);
  const b = A['fan-blower'];
  if (b) {
    // turned so that its nozzle and duct run to the furnace
    const dx = FURNACE.x - b.look[0], dz = FURNACE.z - b.look[2];
    stand(b.id, fanBlower(1.25, Math.hypot(dx, dz)), b.look[0], b.look[2], Math.atan2(-dz, dx));
  }
  const q = A['turning-quern'];
  if (q) stand(q.id, turningQuern(), q.look[0], q.look[2], q.ry ?? 0, 0.02);

  // The one real thing hidden: the cakes of tin on their hide in the smithy, until the place heals
  // (and given back when this dressing is thrown away, so the room is left as it was built).
  const take = tinHandle(group);
  take?.(true);
  const setHealed = dress.setHealed, dispose = dress.dispose;
  dress.setHealed = (on, instant) => { setHealed(on, instant); take?.(!on); };
  dress.dispose = () => { take?.(false); dispose(); };
  return dress;
}
