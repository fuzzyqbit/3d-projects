// Snapping a held part onto another part's port, and choosing where a click will place it.
// Pure logic: a world is { items, joins, surfaces:[{id,min,max}], defs? }.
import { defOf } from './mech/fixtures.js';
import { PORT_PAIRS } from './mech/ports.js';
import {
  add, sub, scale, dot, dist, norm, qRotate, qMul, qFromTo, angleBetween, rayBox, rotatedHalf,
} from './vec.js';

export const SNAP_DIST = 0.08;
export const SNAP_ANGLE = (20 * Math.PI) / 180;

// Which port types mate, the joint they make, and whether their axes are lines (either way
// round, `line`) or faces that must point at each other (`face`).
const PAIRS = PORT_PAIRS;
export const COMPAT = new Map();
for (const [a, b, joint, fit] of PAIRS) {
  COMPAT.set(`${a}|${b}`, { joint, fit, flip: false });
  COMPAT.set(`${b}|${a}`, { joint, fit, flip: true });
}
// Ports that can take more than one join (several ropes on one eye).
const SHARED = new Set(['eye', 'hook', 'groove']);

const itemsOf = (world) => world.items || [];

/** A port's position and axis in world space for an item at its current pose (or a given one). */
export function portWorld(item, port, pos = item.pos, quat = item.quat) {
  return { pos: add(pos, qRotate(quat, port.pos)), axis: norm(qRotate(quat, port.axis)) };
}

/** Is this port on this item already used by a join? */
export function portTaken(world, itemId, portName, type) {
  if (SHARED.has(type)) return false;
  return (world.joins || []).some(
    (j) => (j.a === itemId && j.aPort === portName) || (j.b === itemId && j.bPort === portName),
  );
}

// The pose the held item takes when port P (local) meets target port Q (world), rotated the
// least amount so its axis lines up. (Exported for the free workshop's magnetic aiming.)
export function snappedPose(item, P, Qw, fit, quat = item.quat) {
  const pa = norm(qRotate(quat, P.axis));
  let want = Qw.axis;
  if (fit === 'face') want = scale(Qw.axis, -1);
  else if (fit === 'line' && dot(pa, want) < 0) want = scale(want, -1);
  const q = fit === 'any' ? quat : qMul(qFromTo(pa, want), quat);
  const pos = sub(Qw.pos, qRotate(q, P.pos));
  return { pos, quat: q };
}

function axisAngle(pa, qa, fit) {
  if (fit === 'any') return 0;
  if (fit === 'face') return angleBetween(pa, scale(qa, -1));
  return angleBetween(pa, qa, true);
}

/**
 * Every snap the held item could make from where it is now, nearest first:
 * [{targetId, joint, aPort, bPort, pos, quat, dist}].
 */
export function snapCandidates(item, world, pose = { pos: item.pos, quat: item.quat }) {
  const def = defOf(world.defs, item.defId);
  if (!def) return [];
  const out = [];
  for (const other of itemsOf(world)) {
    if (other === item || other.id === item.id) continue;
    const od = defOf(world.defs, other.defId);
    if (!od) continue;
    for (const P of def.ports || []) {
      if (portTaken(world, item.id, P.name, P.type)) continue;
      const Pw = portWorld(item, P, pose.pos, pose.quat);
      for (const Q of od.ports || []) {
        const c = COMPAT.get(`${P.type}|${Q.type}`);
        if (!c || portTaken(world, other.id, Q.name, Q.type)) continue;
        const Qw = portWorld(other, Q);
        const d = dist(Pw.pos, Qw.pos);
        if (d > SNAP_DIST) continue;
        if (axisAngle(Pw.axis, Qw.axis, c.fit) > SNAP_ANGLE) continue;
        const s = snappedPose({ ...item, quat: pose.quat }, P, Qw, c.fit, pose.quat);
        const join = c.flip
          ? { a: other.id, aPort: Q.name, b: item.id, bPort: P.name }
          : { a: item.id, aPort: P.name, b: other.id, bPort: Q.name };
        out.push({ targetId: other.id, joint: c.joint, aPort: P.name, bPort: Q.name, join, pos: s.pos, quat: s.quat, dist: d });
      }
    }
    const m = meshSnap(item, def, other, od, pose);
    if (m) out.push(m);
  }
  out.sort((a, b) => a.dist - b.dist);
  return out;
}

// Gears mesh when their axes are parallel and their centres sit the sum of their pitch radii
// apart in the same plane. A face (crown) wheel also meshes at a right angle: the other gear's
// axis runs out from the crown's axis like a spoke, its centre beside the crown's face by its own
// pitch radius and out from the crown's axis by the crown's (the Vitruvian mill's lantern and
// drum). `tolerance` (default SNAP_DIST) is how near the held gear must already be.
export function meshSnap(item, def, other, od, pose, tolerance = SNAP_DIST) {
  if (def.kind !== 'gear' || od.kind !== 'gear') return null;
  const axH = norm(qRotate(pose.quat, { x: 1, y: 0, z: 0 }));
  const axT = norm(qRotate(other.quat, { x: 1, y: 0, z: 0 }));
  const join = { a: item.id, aPort: 'teeth', b: other.id, bPort: 'teeth' };
  if (angleBetween(axH, axT, true) > SNAP_ANGLE) {
    if ((def.face || od.face) && Math.abs(angleBetween(axH, axT, true) - Math.PI / 2) <= SNAP_ANGLE) return faceMeshSnap(item, def, other, od, pose, axH, axT, join, tolerance);
    return null;
  }
  const rel = sub(pose.pos, other.pos);
  const axial = dot(rel, axT);
  const inPlane = sub(rel, scale(axT, axial));
  const rho = Math.hypot(inPlane.x, inPlane.y, inPlane.z);
  const want = def.pitchRadius_m + od.pitchRadius_m;
  const d = Math.hypot(rho - want, axial);
  if (d > tolerance || rho < 1e-6) return null;
  const dirP = scale(inPlane, 1 / rho);
  const pos = add(other.pos, scale(dirP, want));
  const sign = dot(axH, axT) < 0 ? -1 : 1;
  const quat = qMul(qFromTo(axH, scale(axT, sign)), pose.quat);
  return { targetId: other.id, joint: 'mesh', aPort: 'teeth', bPort: 'teeth', join, pos, quat, dist: d };
}

function faceMeshSnap(item, def, other, od, pose, axH, axT, join, tolerance) {
  // The crown is whichever of the two has its teeth in its face; the other is the pinion.
  const heldIsCrown = !!def.face && !od.face;
  const crown = heldIsCrown ? { pos: pose.pos, ax: axH, def } : { pos: other.pos, ax: axT, def: od };
  const pin = heldIsCrown ? { pos: other.pos, ax: axT, def: od } : { pos: pose.pos, ax: axH, def };
  const rel = sub(pin.pos, crown.pos);
  const axial = dot(rel, crown.ax);
  const side = axial < 0 ? -1 : 1;
  const radial = sub(rel, scale(crown.ax, axial));
  const rr = Math.hypot(radial.x, radial.y, radial.z);
  if (rr < 1e-6) return null;
  const u = scale(radial, 1 / rr);
  const faceOff = (crown.def.size?.x ?? 0.2) / 2 + pin.def.pitchRadius_m;
  const R = crown.def.pitchRadius_m;
  const wantRel = add(scale(crown.ax, side * faceOff), scale(u, R));
  const d = Math.hypot(rr - R, Math.abs(axial) - faceOff);
  if (d > tolerance) return null;
  if (heldIsCrown) {
    // The pinion stays and the crown comes to it: its axis square to the pinion's, the pinion's
    // axis running out from it like a spoke.
    const ax = norm(sub(axH, scale(pin.ax, dot(axH, pin.ax))), axH);
    const quat = qMul(qFromTo(axH, ax), pose.quat);
    const toPin = sub(pin.pos, pose.pos);
    const s1 = dot(toPin, ax) < 0 ? -1 : 1, s2 = dot(toPin, pin.ax) < 0 ? -1 : 1;
    const pos = sub(pin.pos, add(scale(ax, s1 * faceOff), scale(pin.ax, s2 * R)));
    return { targetId: other.id, joint: 'mesh', aPort: 'teeth', bPort: 'teeth', join, pos, quat, dist: d };
  }
  const sgn = dot(axH, u) < 0 ? -1 : 1;
  const quat = qMul(qFromTo(axH, scale(u, sgn)), pose.quat);
  return { targetId: other.id, joint: 'mesh', aPort: 'teeth', bPort: 'teeth', join, pos: add(crown.pos, wantRel), quat, dist: d };
}

/**
 * Where a click along `ray` ({origin, dir}) would put the held item: a snap if the ray passes
 * within reach of a free port the item can mate with, otherwise the top of the bench (or part)
 * the ray hits. Returns {kind:'snap', ...candidate} | {kind:'surface', surfaceId, pos, quat} | null.
 */
export function placeTarget(world, ray, item = world.hands?.held) {
  if (!item || !ray) return null;
  const o = ray.origin, d = norm(ray.dir);
  const def = defOf(world.defs, item.defId);
  if (!def) return null;

  // 1. Snaps: try the item as if the ray carried each of its ports to the target port.
  let best = null;
  for (const other of itemsOf(world)) {
    if (other === item) continue;
    const od = defOf(world.defs, other.defId);
    if (!od) continue;
    for (const Q of od.ports || []) {
      const Qw = portWorld(other, Q);
      const t = Math.max(0, dot(sub(Qw.pos, o), d));
      const X = add(o, scale(d, t));
      for (const P of def.ports || []) {
        if (!COMPAT.has(`${P.type}|${Q.type}`)) continue;
        const pos = sub(X, qRotate(item.quat, P.pos));
        for (const c of snapCandidates(item, { ...world, items: [other] }, { pos, quat: item.quat }))
          if (c.aPort === P.name && c.bPort === Q.name && (!best || c.dist < best.dist)) best = c;
      }
    }
    if (def.kind === 'gear' && od.kind === 'gear') {
      const ax = norm(qRotate(other.quat, { x: 1, y: 0, z: 0 }));
      const den = dot(d, ax);
      if (Math.abs(den) > 1e-6) {
        const t = dot(sub(other.pos, o), ax) / den;
        if (t > 0) {
          const c = meshSnap(item, def, other, od, { pos: add(o, scale(d, t)), quat: item.quat });
          if (c && (!best || c.dist < best.dist)) best = c;
        }
      }
    }
  }
  if (best) return { kind: 'snap', ...best };

  // 2. Surfaces: the nearest top face the ray strikes.
  const half = rotatedHalf(scale(def.size, 0.5), item.quat);
  let hit = null;
  const tops = [...(world.surfaces || []).map((s) => ({ id: s.id, box: s }))];
  for (const other of itemsOf(world)) {
    if (other === item) continue;
    const od = defOf(world.defs, other.defId);
    if (!od) continue;
    const h = rotatedHalf(scale(od.size, 0.5), other.quat);
    tops.push({ id: other.id, box: { min: sub(other.pos, h), max: add(other.pos, h) } });
  }
  for (const s of tops) {
    const t = rayBox(o, d, s.box);
    if (!Number.isFinite(t)) continue;
    const p = add(o, scale(d, t));
    if (Math.abs(p.y - s.box.max.y) > 1e-6) continue; // only top faces take a part
    if (!hit || t < hit.t) hit = { t, p, id: s.id };
  }
  if (!hit) return null;
  return { kind: 'surface', surfaceId: hit.id, pos: { x: hit.p.x, y: hit.p.y + half.y, z: hit.p.z }, quat: { ...item.quat } };
}
