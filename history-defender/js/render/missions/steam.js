// Mission 5's dressing, in the world `steam` (see index.js; the props and createMissionDress are
// render/mission-kit.js's; the pattern is Mission 1's, render/missions/nile.js). What the Collectors
// have left at the Cornish mine:
//   injection-collar  the kit's collar, made wide enough to go round the foot of the engine's
//                     cylinder on its masonry bed in the engine house, a cap of its own over the
//                     hole where the cold-water pipe went in; the injection pipe and its cock, the
//                     snifting valve and the eduction pipe are off the engine meanwhile (the room
//                     art's own handle, `takePipes`) and the beam and its rods stand still (the
//                     world art's own handle, `stopEngine`): the real things hidden and held
//   rod-clamp         the kit's clamp, turned to grip the pump rod over the engine shaft, braced by
//                     two struts of its own to the coping of the shaft's collar
//   steam-whim        a small beam engine of timber, brick and iron with a flywheel and a winding
//                     drum, standing by the horse whim and turning by itself, a rope led off from
//                     its drum toward the whim shaft's headframe (its own)
//   watt-notice       the record's printed sheet, pasted on the count house's front at its east end
//   cornish-coal      the record's painted board on its two posts, at the foot of the coal heap
// The last three are of the mine's own stuff: timber, brick, iron, paint and paper, with nothing of the
// Collectors' make on them, so the winding engine is built on the kit's bare frame (propBase) and
// the sheet and the board are the kit's boards. A mission's own props take the brass tag, brighten
// to the scanner and fade with the healing like the kit's, because they are built on the kit's frame.
import * as THREE from 'three';
import { dressByRecord, futureDevice, propBase, placeOn, KIT_TRIM, HEAL_SECS } from '../mission-kit.js';
import { COUNT, COLLAR, SHAFT, WHIM_SHAFT } from '../../worlds/steam.js';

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

/**
 * A place on the north front of a house K ({x, z, w, d, ry}: docs/js/worlds/steam.js COUNT), `lx`
 * metres along the front from its middle (toward the east end) and `out` proud of the wall:
 * {x, z, ry (a thing built facing +z, turned so, faces out from the wall)}. The house's own frame
 * is the world art's (render/world-kit/props.js localFrame).
 */
export function frontOf(K, lx, out = 0) {
  const c = Math.cos(K.ry), s = Math.sin(K.ry), lz = -K.d / 2 - out;
  return { x: K.x + lx * c + lz * s, z: K.z - lx * s + lz * c, ry: PI + K.ry };
}

/**
 * The collar on the cylinder: the kit's collar, `size` times its own so that it goes round the
 * cylinder's barrel (0.33 m in radius) just above the bottom flange, `up` metres above the floor,
 * and a dark cap of its own on the cylinder's side where the cold-water pipe went in, a thread of
 * light from the cap round to the collar's clasp. It stands at its group's origin on the floor at
 * the foot of the cylinder's bed, under the cylinder's own axis.
 */
export function cylinderCollar(up = 4.2, size = 1.5) {
  const P = futureDevice('collar', size);
  P.group.name = 'injection-collar';
  P.body.position.y = up;
  const k = 1 / size, dark = P.M.dark(), seam = P.M.glow(KIT_TRIM, (t) => 0.7 + 0.3 * Math.sin(t * 5), 1.9);
  // the cap over the pipe's hole, low on the barrel's north-west side (render/rooms/steam.js: the
  // injection pipe came in at 0.25 west and 0.2 north of the axis, a hand above the bed)
  const a = Math.atan2(-0.2, -0.25), cx = Math.cos(a) * 0.36, cz = Math.sin(a) * 0.36;
  P.put(dark, cyl(0.075 * k, 0.09 * k, 0.12 * k, 10).rotateZ(PI / 2).rotateY(-a).translate(cx * k, -0.13 * k, cz * k));
  P.put(seam, new THREE.TorusGeometry(0.08 * k, 0.008 * k, 6, 14).rotateY(PI / 2 - a).translate(cx * 1.14 * k, -0.13 * k, cz * 1.14 * k));
  P.put(dark, rod([cx * k, -0.13 * k, cz * k], [cx * 1.05 * k, -0.02 * k, cz * 1.05 * k], 0.02 * k, 0.02 * k, 6));
  // a second, thinner band under the first, round the flange
  P.put(dark, new THREE.TorusGeometry(0.44 * k, 0.018 * k, 6, 30).rotateX(PI / 2).translate(0, -0.2 * k, 0));
  P.put(seam, new THREE.TorusGeometry(0.455 * k, 0.006 * k, 5, 30).rotateX(PI / 2).translate(0, -0.2 * k, 0));
  // its tag on the floor before the bed's south face, where it is looked up at from
  P.tagAt[0] = -0.2; P.tagAt[1] = 0; P.tagAt[2] = 1.0;
  return P.finish();
}

/**
 * The clamp on the pump rod: the kit's clamp, turned so that its jaws go round an upright bar and
 * made `size` times its own to take the rod (0.34 m square, iron-strapped), `up` metres above the
 * ground, with two struts of its own down to the north and south coping of the shaft's collar
 * (`reach` metres either side, `wall` high), a foot of light on each. It stands at its group's
 * origin on the ground under the rod.
 */
export function rodClamp(up = 2.3, size = 2.3, reach = 2.0, wall = 0.95) {
  const P = futureDevice('clamp', size);
  P.group.name = 'rod-clamp';
  P.body.position.y = up;
  P.body.rotation.z = PI / 2; // (the kit's jaws go round a bar along x: now round one along y)
  const braces = P.sub('braces', P.group), dark = P.M.dark(), seam = P.M.glow(KIT_TRIM, (t) => 0.75 + 0.25 * Math.sin(t * 2.2), 1.8);
  for (const s of [-1, 1]) {
    P.put(dark, rod([0, up - 0.1, s * 0.3], [0, wall + 0.06, s * (reach - 0.22)], 0.04, 0.03, 7), braces);
    P.put(dark, box(0.3, 0.07, 0.3, 0, wall + 0.035, s * (reach - 0.22)), braces);
    P.put(seam, box(0.31, 0.012, 0.31, 0, wall + 0.075, s * (reach - 0.22)), braces);
  }
  // a band of light round the rod above the jaws and one below, where the clamp bites
  for (const s of [-1, 1]) P.put(seam, new THREE.TorusGeometry(0.29, 0.014, 6, 24).rotateX(PI / 2).translate(0, up + s * 0.2 * size, 0), braces);
  return P.finish();
}

/**
 * The engine that winds: a small beam engine to look at, of the mine's own stuff. A brick setting
 * with a little copper boiler under a lead dome, an iron cylinder beside it, a timber post carrying
 * a rocking beam, the beam's far end working a crank on a shaft that carries a spoked flywheel and
 * a winding drum with rope on it; the rope leads off the drum to `ropeTo` ([x, y, z] from the
 * group's origin: the whim shaft's headframe). It rocks and turns with nobody at it. Timber, brick,
 * dull iron, rope, with no seam of light (the scanner's violet shows it up). Built along x with its drum at the +x end; `reach` is
 * how far it stands out from its middle.
 */
export const WINDER = Object.freeze({ reach: 2.1, beamY: 2.1, half: 1.05, shaftX: 1.15, shaftY: 0.82, crank: 0.24, drumZ: 0.52, drumR: 0.3, wheelR: 0.6, rate: 2.4 });
export function windingEngine({ ropeTo = [-6, 6, -18] } = {}) {
  const W = WINDER, P = propBase('steam-winder', { tagAt: [0.3, 0, 1.45] });
  const brick = P.M.solid(0x7a4a38, 0.92), timber = P.M.solid(0x6a5038, 0.88), dark = P.M.solid(0x4a3828, 0.9), iron = P.M.solid(0x3c3834, 0.72), copper = P.M.solid(0x9a5e3a, 0.6), lead = P.M.solid(0x6e7278, 0.7), rope = P.M.solid(0x9a8862, 0.95);
  // the bed: a low brick plinth, two timber soles along it
  P.put(brick, box(4.0, 0.12, 1.9, 0, 0.06, 0.2));
  for (const s of [-1, 1]) P.put(dark, box(3.6, 0.14, 0.16, 0, 0.19, s * 0.42));
  // the boiler in its brick setting at the -x end, a lead dome on it, a stub of iron flue
  P.put(brick, box(0.95, 0.62, 0.95, -1.5, 0.43, 0));
  P.put(copper, cyl(0.4, 0.42, 0.34, 18, -1.5, 0.91, 0));
  P.put(lead, new THREE.SphereGeometry(0.4, 18, 8, 0, PI * 2, 0, PI / 2).scale(1, 0.62, 1).translate(-1.5, 1.08, 0));
  P.put(iron, cyl(0.07, 0.08, 1.5, 8, -1.84, 1.5, -0.3));
  P.put(iron, box(0.34, 0.3, 0.04, -1.5, 0.42, 0.49)); // the fire door
  // the cylinder on its block under the beam's -x end, open at the top, the steam pipe to it
  const cx = -W.half;
  P.put(brick, box(0.6, 0.36, 0.6, cx, 0.3, 0));
  P.put(iron, new THREE.CylinderGeometry(0.2, 0.2, 0.85, 16, 1, true).translate(cx, 0.905, 0));
  for (const y of [0.5, 1.33]) P.put(iron, new THREE.TorusGeometry(0.21, 0.03, 6, 18).rotateX(PI / 2).translate(cx, y, 0));
  P.put(copper, rod([-1.5, 1.3, 0], [cx, 0.6, -0.18], 0.035, 0.035, 6));
  // the post: two raking timbers to a head block, the beam's pivot through it
  for (const s of [-1, 1]) {
    P.put(timber, rod([s * 0.42, 0.24, 0.28], [0, W.beamY - 0.02, 0.2], 0.075, 0.065, 6));
    P.put(timber, rod([s * 0.42, 0.24, -0.28], [0, W.beamY - 0.02, -0.2], 0.075, 0.065, 6));
  }
  P.put(dark, box(0.2, 0.2, 0.56, 0, W.beamY - 0.06, 0));
  // the shaft's two bearings on timber blocks
  for (const z of [-0.45, W.drumZ + 0.42]) { P.put(timber, box(0.3, W.shaftY - 0.17, 0.16, W.shaftX, 0.12 + (W.shaftY - 0.17) / 2, z)); P.put(iron, box(0.2, 0.1, 0.18, W.shaftX, W.shaftY, z)); }
  // what moves. The beam, about its pivot:
  const beam = P.sub('beam');
  beam.position.set(0, W.beamY, 0);
  P.put(timber, box(2 * W.half + 0.24, 0.17, 0.15), beam);
  for (const s of [-1, 1]) P.put(iron, box(0.07, 0.2, 0.18, s * W.half, 0, 0), beam);
  P.put(iron, cyl(0.035, 0.035, 0.62, 8).rotateX(PI / 2), beam);
  // ... the piston's rod down into the cylinder, and the connecting rod to the crank (each a bar a metre long, stretched and leaned to reach)
  const piston = P.sub('piston'), conn = P.sub('conn');
  P.put(iron, cyl(0.022, 0.022, 1, 6, 0, -0.5, 0), piston);
  P.put(dark, box(0.07, 1, 0.07, 0, -0.5, 0), conn);
  // ... and the shaft: the crank, the flywheel with its spokes, the drum and the rope wound on it
  const shaft = P.sub('shaft');
  shaft.position.set(W.shaftX, W.shaftY, 0);
  P.put(iron, cyl(0.045, 0.045, W.drumZ + 0.94, 8).rotateX(PI / 2).translate(0, 0, (W.drumZ + 0.94) / 2 - 0.47), shaft);
  P.put(iron, box(0.07, W.crank + 0.1, 0.05, 0, W.crank / 2, 0), shaft); // the crank's web
  P.put(iron, cyl(0.03, 0.03, 0.14, 6).rotateX(PI / 2).translate(0, W.crank, 0.05), shaft);
  P.put(iron, new THREE.TorusGeometry(W.wheelR, 0.055, 6, 30).translate(0, 0, -0.2), shaft);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; P.put(iron, rod([0, 0, -0.2], [Math.cos(a) * W.wheelR, Math.sin(a) * W.wheelR, -0.2], 0.025, 0.02, 5), shaft); }
  P.put(timber, cyl(W.drumR, W.drumR, 0.5, 16).rotateX(PI / 2).translate(0, 0, W.drumZ), shaft);
  for (const s of [-1, 1]) P.put(dark, cyl(W.drumR + 0.1, W.drumR + 0.1, 0.04, 16).rotateX(PI / 2).translate(0, 0, W.drumZ + s * 0.27), shaft);
  for (let i = 0; i < 7; i++) P.put(rope, new THREE.TorusGeometry(W.drumR + 0.02, 0.024, 5, 18).translate(0, 0, W.drumZ - 0.18 + i * 0.05), shaft);
  // the rope off the top of the drum, away to the headframe
  P.put(rope, rod([W.shaftX, W.shaftY + W.drumR + 0.03, W.drumZ + 0.14], ropeTo, 0.022, 0.022, 5));
  const place = (g, a, b) => { // lay a unit bar (hanging from its origin down -y) from a to b in the x-y plane
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    g.position.set(a[0], a[1], a[2] ?? 0);
    g.rotation.z = Math.atan2(dx, -dy);
    g.scale.set(1, len, 1);
  };
  const pose = (t) => {
    const th = t * W.rate, pin = [W.shaftX - Math.sin(th) * W.crank, W.shaftY + Math.cos(th) * W.crank];
    shaft.rotation.z = th;
    // the beam's +x end stands over the shaft: it goes up and down with the crank pin
    const tilt = Math.asin(Math.max(-1, Math.min(1, (Math.cos(th) * W.crank) / W.half)));
    beam.rotation.z = tilt;
    const endX = Math.cos(tilt) * W.half, endY = W.beamY + Math.sin(tilt) * W.half;
    place(conn, [endX, endY, 0.05], pin);
    place(piston, [-endX, W.beamY - Math.sin(tilt) * W.half, 0], [cx, 0.95 - Math.sin(tilt) * W.half * 0.6]);
  };
  pose(0);
  P.ticks.push(pose);
  return P.finish();
}

/** Where the notice is pasted on the count house's front: this far east of the door, between the last window and the corner's quoins. */
export const NOTICE_AT = 5.3;

/** The room art's handle on the engine's pipes (render/rooms/steam.js), or nothing (a check page, a test with no room). */
const pipesHandle = (group) => group?.getObjectByName?.('dressing-steam')?.userData?.takePipes ?? null;
/** The world art's handle on the working engine (render/worlds/steam.js), or nothing. */
const engineHandle = (group) => group?.getObjectByName?.('steam-moving')?.userData?.stopEngine ?? null;

/** Mission 5's dressing: dressMission(group, room, def, quality) -> createMissionDress(...), filled. */
export function dressMission(group, room, def, quality = 'high') {
  const dress = dressByRecord(group, room, def, { quality }); // the printed sheet and the painted board, from the record
  const A = Object.fromEntries((def?.anomalies ?? []).map((a) => [a.id, a])), G = dress.ground;
  const stand = (id, prop, x, z, ry = 0) => dress.add(id, placeOn(G, prop, x, z, ry));

  const c = A['injection-collar'];
  if (c) stand(c.id, cylinderCollar(c.look[1] - G.heightAt(c.look[0], c.look[2])), c.look[0], c.look[2], 0);

  const k = A['rod-clamp'];
  if (k) {
    // on the rod itself, its struts to the collar's north and south coping, its tag on the ground east of the collar
    const p = stand(k.id, rodClamp(k.look[1] - G.heightAt(k.look[0], k.look[2]), 2.3, (COLLAR.z1 - COLLAR.z0) / 2, COLLAR.h), SHAFT.x, SHAFT.z, 0);
    p.tagAt[0] = COLLAR.x1 - SHAFT.x + 0.45; p.tagAt[1] = 0; p.tagAt[2] = 1.6;
  }

  const w = A['steam-whim'];
  if (w) {
    // its drum end toward the whim shaft, the rope from the drum up to the headframe's sheaves
    const [x, , z] = w.look, y = G.heightAt(x, z), ry = Math.atan2(-(WHIM_SHAFT.z - z), WHIM_SHAFT.x - x);
    const to = new THREE.Vector3(WHIM_SHAFT.x - x, G.heightAt(WHIM_SHAFT.x, WHIM_SHAFT.z) + 7.1 - y, WHIM_SHAFT.z - 0.55 - z).applyAxisAngle(UP, -ry);
    stand(w.id, windingEngine({ ropeTo: [to.x, to.y, to.z] }), x, z, ry);
  }

  // the sheet: pasted flat on the count house's front at reading height (the kit hangs a board by its middle)
  const n = A['watt-notice'];
  for (const p of n ? dress.props(n.id) : []) {
    const f = frontOf(COUNT, NOTICE_AT, 0.02), up = n.look[1] - G.heightAt(f.x, f.z);
    p.group.position.set(f.x, n.look[1], f.z);
    p.group.rotation.y = f.ry;
    p.tagAt[0] = -0.5; p.tagAt[1] = -up; p.tagAt[2] = 0.45;
  }
  // the board: on its two posts at the foot of the coal heap, its tag beside it
  const b = A['cornish-coal'];
  for (const p of b ? dress.props(b.id) : []) { p.tagAt[0] = 0.85; p.tagAt[1] = 0; p.tagAt[2] = 0.3; }

  // The real things hidden and held: the engine's injection pipe, snifting valve and eduction pipe
  // are off it, and its beam and rods stand still, until the place heals. They come back when the
  // Collectors' things have gone (the fade's own time: the rod does not work through the clamp
  // that holds it, nor the pipe run through the collar), and are given back when this dressing is
  // thrown away, so the room and the world are left as they were built.
  const take = pipesHandle(group), stop = engineHandle(group);
  const hold = (on) => { take?.(on); stop?.(on); };
  hold(true);
  const setHealed = dress.setHealed, update = dress.update, dispose = dress.dispose;
  let giveBackAt = null; // null: nothing owed; NaN: at the fade's end, counted from the next update; else the time
  dress.setHealed = (on, instant) => {
    setHealed(on, instant);
    if (on && !instant) giveBackAt = NaN; else { giveBackAt = null; hold(!on); }
  };
  dress.update = (t, ...rest) => {
    update(t, ...rest);
    if (giveBackAt === null) return;
    if (Number.isNaN(giveBackAt)) giveBackAt = t + HEAL_SECS;
    else if (t >= giveBackAt) { giveBackAt = null; hold(false); }
  };
  dress.dispose = () => { giveBackAt = null; hold(false); dispose(); };
  return dress;
}
