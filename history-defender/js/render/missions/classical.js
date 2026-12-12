// Mission 3's dressing, in the world `classical` (see index.js; the props and createMissionDress are
// render/mission-kit.js's; the pattern is Mission 1's, render/missions/nile.js). What the Collectors
// have left in the Roman harbour:
//   crane-motor        the kit's motor on a stand of its own at the west end of the treadwheel's axle,
//                      a sleeve over the axle's end, and a chain from the wheel's rim to a block on the
//                      quay; the crane's hoisting rope, lower block and tongs are off it meanwhile and
//                      its wheel stands still (the world art's own handle, `takeRigging`: the one real
//                      thing hidden)
//   hold-crates        the record's crate on the quay by the wine ship, and more beside and on it
//   lift-drone         the kit's drone hanging over a column drum in the stone yard, with a clamp of
//                      its own round the drum's top and threads of light up to it
//   steep-screw        a third water screw on the lower terrace, propped at sixty degrees, turning by
//                      itself and pouring into a launder that crosses the upper terrace's wall (its own)
//   forged-dedication  the record's slab of cut stone, stood on the altar's plinth against its north end
// The last two are of the town's own stuff: timber, pitch, stone and water, with nothing of the Collectors' make
// on them, so the screw is built on the kit's bare frame (propBase) and the slab is the kit's board.
// A mission's own props take the brass tag, brighten to the scanner and fade with the healing like
// the kit's, because they are built on the kit's frame.
import * as THREE from 'three';
import { dressByRecord, lockCrate, futureDevice, propBase, placeOn, KIT_TRIM } from '../mission-kit.js';
import { CRANE, TERRACES } from '../../worlds/classical.js';

const PI = Math.PI;
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r0, r1, h, seg = 10, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);
/** A round bar from a to b ([x, y, z] each). */
function rod(a, b, r0, r1 = r0, seg = 7) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
}

/** How high the treadwheel's axle is above the quay (render/worlds/classical.js: the wheel's radius and a hand's breadth). */
export const AXLE_UP = CRANE.wheel.r + 0.25;
/** The west end of the treadwheel's axle: [x, y above the quay, z]. */
export const AXLE_END = Object.freeze([CRANE.wheel.x - (CRANE.wheel.w + 0.9) / 2, AXLE_UP, CRANE.wheel.z]);

/**
 * The motor: the kit's, lifted on a stand of its own so that its shaft meets the end of the
 * treadwheel's axle, a sleeve of dark metal over the axle's end, and the wheel chained by its rim
 * to a block on the quay. It stands at its group's origin on the quay, its shaft toward +x (east,
 * the axle); `reach` is how far east of it the axle's end is.
 */
export function craneMotor(size = 1.3, reach = 0.7) {
  const P = futureDevice('motor', size);
  P.group.name = 'crane-motor';
  const lift = AXLE_UP - 0.32 * size; // the kit's shaft is 0.32 above its base
  P.body.position.y = lift;
  /** A point given in metres from the group's origin, in the (scaled, lifted) body's own measure. */
  const b = (x, y, z) => [x / size, (y - lift) / size, z / size];
  const dark = P.M.dark(), seam = P.M.glow(KIT_TRIM, (t) => 0.8 + 0.2 * Math.sin(t * 7), 1.8), k = 1 / size;
  // the stand: a column on three splayed legs, a seam of light round it
  P.put(dark, rod(b(0, 0, 0), b(0, lift + 0.02, 0), 0.085 * k, 0.065 * k, 10));
  for (let i = 0; i < 3; i++) {
    const a = i * PI * 2 / 3 + PI / 2, fx = 0.62 * Math.cos(a), fz = 0.62 * Math.sin(a);
    P.put(dark, rod(b(fx, 0.03, fz), b(0, 1.15, 0), 0.04 * k, 0.03 * k, 6));
    P.put(dark, cyl(0.1 * k, 0.12 * k, 0.05 * k, 8, ...b(fx, 0.025, fz)));
  }
  P.put(seam, new THREE.TorusGeometry(0.085 * k, 0.008 * k, 6, 16).rotateX(PI / 2).translate(...b(0, 1.2, 0)));
  // the sleeve over the end of the axle
  P.put(dark, cyl(0.22 * k, 0.22 * k, 0.16 * k, 14).rotateZ(PI / 2).translate(...b(reach - 0.02, AXLE_UP, 0)));
  P.put(seam, new THREE.TorusGeometry(0.225 * k, 0.009 * k, 6, 20).rotateY(PI / 2).translate(...b(reach - 0.1, AXLE_UP, 0)));
  // the chain: a shackle on the wheel's rim, links down to a block on the quay
  const Wh = CRANE.wheel, a = 0.96, rim = [reach + 0.36, AXLE_UP - Wh.r * Math.cos(a), Wh.r * Math.sin(a)], block = [reach - 0.12, 0.07, Wh.r * Math.sin(a) + 1.05];
  P.put(dark, box(0.2 * k, 0.26 * k, 0.24 * k, ...b(...rim)));
  P.put(seam, box(0.21 * k, 0.02 * k, 0.25 * k, ...b(...rim)));
  P.put(dark, box(0.34 * k, 0.14 * k, 0.34 * k, ...b(...block)));
  P.put(seam, box(0.22 * k, 0.012 * k, 0.22 * k, ...b(block[0], block[1] + 0.075, block[2])));
  const R = new THREE.Vector3(...b(...rim)), B = new THREE.Vector3(...b(...block)), along = B.clone().sub(R), n = Math.max(6, Math.round(along.length() * size / 0.11));
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), along.clone().normalize());
  for (let i = 0; i < n; i++) {
    const at = R.clone().addScaledVector(along, (i + 0.5) / n);
    const link = new THREE.TorusGeometry(0.04 * k, 0.011 * k, 5, 10).scale(1.55, 1, 1);
    if (i % 2) link.rotateX(PI / 2);
    P.put(dark, link.applyQuaternion(q).translate(at.x, at.y, at.z));
  }
  P.tagAt[0] = -0.75; P.tagAt[1] = 0; P.tagAt[2] = 0.75;
  return P.finish();
}

/**
 * The drone over the drum: the kit's, hanging `top` metres higher (the drum's height) so that the
 * light under it falls on the stone, with a clamp of its own round the drum's rim, four claws over
 * its edge and threads of light from the claws up to the pod. `r` is the drum's radius.
 */
export function liftDrone(top = 0.9, r = 0.55, size = 1.15) {
  const P = futureDevice('drone', size);
  P.group.name = 'lift-drone';
  P.body.position.y = top;
  const k = 1 / size, dark = P.M.dark(), seam = P.M.glow(KIT_TRIM, (t) => 0.75 + 0.25 * Math.sin(t * 3), 1.8), thread = P.M.glow(0xb9a2ff, (t) => 0.6 + 0.4 * Math.sin(t * 9), 1.4);
  const R = (r + 0.045) * k, pod = 1.75 * k - 0.1 * k; // (the kit's pod hangs 1.75 m over the body's own floor)
  P.put(dark, new THREE.TorusGeometry(R, 0.04 * k, 8, 36).rotateX(PI / 2).translate(0, -0.11 * k, 0)); // the band round the drum, under its top edge
  P.put(seam, new THREE.TorusGeometry(R + 0.012 * k, 0.008 * k, 6, 36).rotateX(PI / 2).translate(0, -0.06 * k, 0));
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4, cx = Math.cos(a), cz = Math.sin(a);
    P.put(dark, box(0.2 * k, 0.035 * k, 0.07 * k, (r - 0.05) * k, 0.02 * k, 0).rotateY(-a)); // a claw lying over the edge
    P.put(dark, box(0.05 * k, 0.16 * k, 0.07 * k, (r + 0.045) * k, -0.05 * k, 0).rotateY(-a)); // ... and down to the band
    P.put(thread, rod([(r - 0.12) * k * cx, 0.04 * k, (r - 0.12) * k * cz], [0.04 * cx, pod, 0.04 * cz], 0.006 * k, 0.004 * k, 4));
  }
  P.tagAt[0] = r + 0.3; P.tagAt[2] = r + 0.2;
  return P.finish();
}

/**
 * The screw that is too steep: a real screw to look at (a casing of pitched planks hooped with iron,
 * cleats for the feet, an iron pin), its foot in a tub of water on the lower terrace, propped on a
 * cradle and two tall posts, a wooden launder from its mouth across the top of the upper terrace's
 * wall. It stands at about sixty degrees where Vitruvius has about thirty-seven, nobody treads it,
 * and it turns and pours all the same. Wood, pitch, cold iron and water, with no seam of light:
 * the scanner's violet wash and beacon (the kit's) are what show it up.
 * Built with its foot at the group's origin, rising toward +x; the wall's west face is `STEEP.wall`
 * metres east of the foot, its top `STEEP.top` up, and the upper terrace `STEEP.step` metres higher.
 */
export const STEEP = (() => {
  const foot = [0, 0.22], head = [1.79, 3.32], run = head[0] - foot[0], rise = head[1] - foot[1];
  return Object.freeze({ foot, head, run, rise, len: Math.hypot(run, rise), angle: Math.atan2(rise, run), degrees: Math.atan2(rise, run) * 180 / PI, r: 0.3, wall: 2.6, thick: 0.7, step: TERRACES[1].h - TERRACES[0].h, top: TERRACES[1].h - TERRACES[0].h + 0.5 });
})();
export function steepScrew() {
  const S = STEEP, P = propBase('steep-screw', { tagAt: [-0.3, 0, 1.05] });
  const pitch = P.M.solid(0x221a14, 0.8), hoop = P.M.solid(0x2e2c2a, 0.7), cleat = P.M.solid(0x3a2e24, 0.85), timber = P.M.solid(0x6a5038, 0.88), water = P.M.solid(0xa4c8da, 0.14), stave = P.M.solid(0x5c452e, 0.9);
  // the tub its foot stands in, hooped, full of water
  P.put(stave, new THREE.CylinderGeometry(0.62, 0.56, 0.46, 22, 1, true).translate(0.12, 0.23, 0));
  P.put(stave, cyl(0.56, 0.56, 0.04, 22, 0.12, 0.02, 0));
  for (const y of [0.1, 0.36]) P.put(hoop, new THREE.TorusGeometry(0.6 + (y - 0.1) * 0.2, 0.014, 5, 26).rotateX(PI / 2).translate(0.12, y, 0));
  P.put(water, cyl(0.585, 0.585, 0.02, 22, 0.12, 0.39, 0));
  // the screw itself, in a frame that lies along its slope and a group that turns about its own length
  const axis = P.sub('axis'), spin = P.sub('spin', axis), len = S.len;
  axis.position.set(S.foot[0], S.foot[1], 0);
  axis.rotation.z = S.angle;
  P.put(pitch, cyl(S.r, S.r, len, 14).rotateZ(PI / 2).translate(len / 2, 0, 0), spin);
  for (let i = 0; i < 6; i++) P.put(hoop, new THREE.TorusGeometry(S.r + 0.01, 0.018, 4, 16).rotateY(PI / 2).translate(0.25 + i * (len - 0.5) / 5, 0, 0), spin);
  for (let i = 0; i < 10; i++) P.put(cleat, box(len * 0.5, 0.05, 0.06, len * 0.55, S.r + 0.02, 0).rotateX((i / 10) * PI * 2), spin);
  P.put(hoop, cyl(0.05, 0.05, len + 0.5, 6).rotateZ(PI / 2).translate(len / 2, 0, 0), spin);
  P.put(water, cyl(S.r - 0.03, S.r - 0.03, 0.012, 14).rotateZ(PI / 2).translate(len + 0.008, 0, 0), spin); // its mouth, brim-full
  P.ticks.push((t) => { spin.rotation.x = t * 1.6; });
  // what holds it up: a cradle on two struts half way, and two tall posts with a bar where the pin's end turns
  const nx = Math.sin(S.angle), ny = -Math.cos(S.angle); // down from the casing, square to it
  const mid = [S.foot[0] + S.run * 0.45 + nx * (S.r + 0.09), S.foot[1] + S.rise * 0.45 + ny * (S.r + 0.09)];
  P.put(timber, box(0.12, 0.12, 0.98, mid[0], mid[1], 0));
  const px = S.head[0] + 0.3 * Math.cos(S.angle), py = S.head[1] + 0.3 * Math.sin(S.angle);
  for (const s of [-1, 1]) {
    P.put(timber, rod([mid[0] - 0.42, 0, s * 0.5], [mid[0], mid[1], s * 0.43], 0.055, 0.05, 6));
    P.put(timber, rod([mid[0] + 0.5, 0, s * 0.5], [mid[0], mid[1], s * 0.43], 0.055, 0.05, 6));
    P.put(timber, box(0.13, py + 0.25, 0.13, px, (py + 0.25) / 2, s * 0.5));
  }
  P.put(timber, box(0.11, 0.11, 1.13, px, py - 0.06, 0));
  // the launder: a trough from under the screw's mouth, across the wall's top, to pour on the upper terrace
  const lip = [S.head[0] + nx * S.r, S.head[1] + ny * S.r], a0 = [lip[0] - 0.12, lip[1] - 0.1], a1 = [S.wall + S.thick + 0.7, S.top + 0.2];
  const tilt = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]), tl = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
  const along = (m, w, h, dy, dz = 0) => P.put(m, box(tl, h, w, tl / 2, dy, dz).rotateZ(tilt).translate(a0[0], a0[1], 0));
  along(timber, 0.36, 0.035, 0);
  for (const s of [-1, 1]) along(timber, 0.03, 0.12, 0.055, s * 0.18);
  along(water, 0.3, 0.035, 0.04);
  P.put(timber, box(0.12, 0.42, 0.42, a0[0] - 0.01, a0[1] + 0.03, 0)); // its closed end, under the mouth
  P.put(timber, box(0.12, a1[1] - S.top + 0.08, 0.12, S.wall + 0.35, S.top + (a1[1] - S.top) / 2, 0)); // a block under it on the wall's top
  P.put(water, rod([lip[0] - 0.05, lip[1] + 0.07, 0], [lip[0] + 0.1, a0[1] + 0.03, 0], 0.11, 0.14, 8)); // the gush from the mouth
  P.put(water, rod([a1[0] - 0.02, a1[1] + 0.03, 0], [a1[0] + 0.2, S.step + 0.02, 0], 0.07, 0.1, 8)); // the fall at the far end
  P.put(water, cyl(0.46, 0.5, 0.016, 20, a1[0] + 0.24, S.step + 0.012, 0)); // the pool it makes on the upper terrace
  return P.finish();
}

/** The world art's handle on the crane's rigging (render/worlds/classical.js), or nothing (a check page, a test with no world). */
const rigHandle = (group) => group?.getObjectByName?.('classical-moving')?.userData?.takeRigging ?? null;

/** Mission 3's dressing: dressMission(group, room, def, quality) -> createMissionDress(...), filled. */
export function dressMission(group, room, def, quality = 'high') {
  const dress = dressByRecord(group, room, def, { quality }); // the first crate and the slab of stone, from the record
  const A = Object.fromEntries((def?.anomalies ?? []).map((a) => [a.id, a])), G = dress.ground;
  const stand = (id, prop, x, z, ry = 0, lift = 0) => { placeOn(G, prop, x, z, ry); prop.group.position.y += lift; return dress.add(id, prop); };

  const m = A['crane-motor'];
  if (m) {
    // on the quay under the record's look, its shaft at the axle's own height and turned to the axle's end
    stand(m.id, craneMotor(1.3, AXLE_END[0] - m.look[0]), m.look[0], AXLE_END[2], 0);
  }
  const c = A['hold-crates'];
  if (c) {
    const [x, , z] = c.look;
    stand(c.id, lockCrate({ w: 0.62, h: 0.4, d: 0.46 }), x + 0.1, z + 0.05, 2.5, 0.84); // one on another
    stand(c.id, lockCrate({ w: 0.9, h: 0.6, d: 0.6 }), x + 1.3, z + 0.25, 2.55);
    if (quality !== 'low') stand(c.id, lockCrate({ w: 1.0, h: 0.66, d: 0.66 }), x - 1.35, z - 0.2, -2.95);
  }
  const d = A['lift-drone'];
  if (d) stand(d.id, liftDrone(), d.look[0], d.look[2], 0.4);
  const s = A['steep-screw'];
  if (s) stand(s.id, steepScrew(), TERRACES[1].x0 - STEEP.thick - STEEP.wall, s.look[2], 0);
  // the slab: on the altar's plinth, against the altar's north end (the kit hangs a board by its middle)
  const f = A['forged-dedication'];
  for (const p of f ? dress.props(f.id) : []) {
    const up = f.look[1] - G.heightAt(f.look[0], f.look[2]);
    p.group.position.y += up;
    p.tagAt[1] = -up; p.tagAt[2] = 0.45;
  }

  // The one real thing hidden: the crane's hoisting rope, lower block and tongs, with its wheel
  // standing still, until the place heals (and given back when this dressing is thrown away, so
  // the world is left as it was built).
  const take = rigHandle(group);
  take?.(true);
  const setHealed = dress.setHealed, dispose = dress.dispose;
  dress.setHealed = (on, instant) => { setHealed(on, instant); take?.(!on); };
  dress.dispose = () => { take?.(false); dispose(); };
  return dress;
}
