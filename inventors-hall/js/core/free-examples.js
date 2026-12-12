// Known machines built in the free workshop the way a player would, step by step through the same
// calls (for the tests and the check page; the game's ideas give principles, never these steps).
import { addPart, attach, attachMesh, threadRope, addSource, connect } from './freebuild.js';

const Q = (axis, deg) => { const a = (deg * Math.PI) / 360, s = Math.sin(a); return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(a) }; };
export const UPRIGHT = Q({ x: 0, y: 0, z: 1 }, 90); // a part's own x axis turned to stand vertical
export const ACROSS = Q({ x: 0, y: 1, z: 0 }, 90); // its x axis turned to run front to back
export const OVER = Q({ x: 0, y: 0, z: 1 }, 180); // upside down (a block's hook hanging)
const ok = (r, what) => { if (!r?.ok) throw new Error(`${what}: ${r?.why}`); return r; };

/** A frame on the floor, a fixed block under it, a moving block hooked to a stone, rope through both. */
export function blockAndTackle(S, { at = { x: 0, z: 0 }, stone = 'weight-load@0.3', workers = 1, falls = 4 } = {}) {
  const frame = addPart(S, 'frame', { pos: { x: at.x, y: 0, z: at.z }, on: 'floor' });
  const upper = ok(attach(S, 'block-fixed', 'hook', frame.id, 'hookM'), 'upper block').item;
  const load = addPart(S, stone, { pos: { x: at.x, y: 0, z: at.z }, on: 'floor' });
  const lower = ok(attach(S, 'block-moving', 'hook', load.id, 'eye', { quat: OVER }), 'lower block').item;
  const path = falls === 4 ? [[upper.id, 'becket'], [lower.id, 'groove'], [upper.id, 'groove'], [lower.id, 'groove'], [upper.id, 'groove']]
    : [[upper.id, 'becket'], [lower.id, 'groove'], [upper.id, 'groove']];
  const rope = ok(threadRope(S, 'rope-hemp', path), 'rope').rope;
  if (workers) ok(addSource(S, 'worker', rope.id, { workers }), 'hauler');
  return { frame, upper, lower, load, rope };
}

/** A frame with a 2.4 m axle across its bearings, a crank on its end and a rope from its drum to a stone. */
export function windlass(S, { at = { x: 0, z: 0 }, stone = 'weight-load@0.3', workers = 1, axle = 'axle-wood@2.4m' } = {}) {
  const frame = addPart(S, 'frame', { pos: { x: at.x, y: 0, z: at.z }, on: 'floor' });
  const shaft = ok(attach(S, axle, 'at:-0.9', frame.id, 'bearingL'), 'axle').item;
  const handle = ok(attach(S, 'crank', 'hub', shaft.id, 'endR'), 'crank').item;
  const drum = S.defs[axle].ports.find((p) => p.name === 'drum').pos.x;
  const load = addPart(S, stone, { pos: { x: at.x + drum, y: 0, z: at.z + 0.14 }, on: 'floor' });
  const rope = ok(threadRope(S, 'rope-hemp', [[shaft.id, 'drum'], [load.id, 'eye']]), 'rope').rope;
  if (workers) ok(addSource(S, 'worker', handle.id, { workers }), 'worker');
  return { frame, shaft, handle, load, rope };
}

/** A stone fulcrum, a 3 m lever over it at its quarter, a stone on the short end, a worker on the long. */
export function lever(S, { at = { x: 0, z: 0 }, stone = 'weight-load@0.3', pivot = 'pivot5', mirror = false } = {}) {
  const fulcrum = addPart(S, 'fulcrum', { pos: { x: at.x, y: 0, z: at.z }, on: 'floor' });
  const beam = ok(attach(S, 'lever-beam', mirror ? pivot.replace(/\d+/, (n) => 20 - n) : pivot, fulcrum.id, 'fulcrum'), 'beam').item;
  const load = ok(attach(S, stone, 'base', beam.id, mirror ? 'mount20' : 'mount0'), 'stone').item;
  ok(addSource(S, 'worker', beam.id, { port: mirror ? 'eye0' : 'eye20' }), 'worker');
  return { fulcrum, beam, load };
}

/** Two frames side by side, each with an axle; a big gear on one, a small on the other, meshing; a crank on the big. */
export function gearTrain(S, { at = { x: 0, z: 0 }, big = 'spur-gear-wood@60', small = 'spur-gear-wood@12', workers = 1 } = {}) {
  const gap = S.defs[big].pitchRadius_m + S.defs[small].pitchRadius_m;
  const fa = addPart(S, 'frame', { pos: { x: at.x, y: 0, z: at.z }, on: 'floor' });
  const fb = addPart(S, 'frame', { pos: { x: at.x, y: 0, z: at.z + gap }, on: 'floor' });
  const a = ok(attach(S, 'axle-wood@2.4m', 'at:-0.9', fa.id, 'bearingL'), 'axle A').item;
  const b = ok(attach(S, 'axle-wood@2.4m', 'at:-0.9', fb.id, 'bearingL'), 'axle B').item;
  const g1 = ok(attach(S, big, 'hub', a.id, 'endL'), 'big gear').item;
  const g2 = ok(attachMesh(S, small, g1.id, { dir: { x: 0, y: 0, z: 1 } }), 'small gear').item;
  const c2 = connect(S, g2.id, 'hub', b.id, 'endL');
  if (!c2.ok && !S.world.joins.some((j) => (j.a === g2.id || j.b === g2.id) && j.joint === 'axle')) throw new Error(`small gear on its axle: ${c2.why}`);
  const handle = ok(attach(S, 'crank', 'hub', a.id, 'endR'), 'crank').item;
  if (workers) ok(addSource(S, 'worker', handle.id, { workers }), 'worker');
  return { fa, fb, a, b, g1, g2, handle };
}

/**
 * The Vitruvian mill in the free workshop: a 2 m undershot wheel and a crown wheel on a 3 m shaft
 * across a frame; the crown drives a horizontal cog wheel on an upright spindle in a footstep
 * bearing; the runner stone turns on the spindle above it. Water in the race.
 */
export function waterMill(S, { at = { x: 0, z: 0 }, pinion = 'spur-gear-wood@36', crown = 'crown-gear@24', flow = 600 } = {}) {
  const frame = addPart(S, 'frame', { pos: { x: at.x, y: 0, z: at.z }, on: 'floor' });
  const shaft = ok(attach(S, 'axle-wood@3m', 'at:-0.9', frame.id, 'bearingL'), 'shaft').item;
  const wheel = ok(attach(S, 'water-wheel-undershot@2m', 'hub', shaft.id, 'at:-1.25'), 'wheel').item;
  const drum = ok(attach(S, crown, 'hub', shaft.id, 'at:1.3'), 'crown').item;
  const horiz = ok(attachMesh(S, pinion, drum.id, { dir: { x: 1, y: 1, z: 0 }, quat: UPRIGHT }), 'horizontal wheel').item;
  const spindle = ok(attach(S, 'axle-wood@2.4m', 'at:0.9', horiz.id, 'hub', { quat: UPRIGHT }), 'spindle').item;
  // The footstep bearing, on its side so its bore stands upright, on the floor under the spindle.
  const foot = S.defs['bearing'];
  const footY = horiz.pos.y - 0.9 - 0.645; // where the spindle's at:-0.645 is
  void foot; void footY;
  const step = ok(attach(S, 'bearing', 'bore', spindle.id, 'at:-0.645', { quat: UPRIGHT }), 'footstep bearing').item;
  const runner = ok(attach(S, 'millstone', 'hub', spindle.id, 'at:1.1'), 'runner').item;
  ok(addSource(S, 'water', wheel.id, { flow_kg_s: flow }), 'water');
  return { frame, shaft, wheel, drum, horiz, spindle, step, runner };
}
