// The free workshop: build anything from the store's real parts, give it power, and run it. The
// mechanism solver decides whether it works; the recogniser names it when it is a machine the
// catalogue knows. Pure logic (no drawing): scene/freeshop.js puts it on screen.
//
//   createFreeBuild({content, surfaces?, made?, onEvent?}) -> session S
//     content: loadContent() (or {parts, machines, inventions}); surfaces: [{id, min, max}] the
//     build stands on (default FLOOR and BENCH, in the build's frame); made: machine ids already
//     made (the ideas panel ticks them).
//
// Building
//   take(S, key) -> {ok, held}                  a part (or a power source, "source:<kind>") into the hands
//   rotateHeld(S, axis 'y'|'x'|'z', steps)      turn what is held, 15° a step (y) or 90° (x, z)
//   cyclePort(S)                                the next way the held part could fit the target
//   aim(S, ray, {tol}) -> target | null         where a click along the ray would put it: a snap
//                                               onto a free port (magnetic: within `tol` radians
//                                               of the ray) or the top of the floor, bench or a part
//   put(S, target?) -> {ok, why?, item, join?}  put the held part there
//   addPart(S, key, {pos, quat?, on?}) -> item   put a part straight down (on: a surface or part id)
//   attach(S, key, port, toId, toPort, {quat?})  put a part with its port on another's, joined
//   attachMesh(S, key, toId, {dir, quat?})       put a gear meshing with another, towards `dir`
//   connect(S, a, aPort, b, bPort)               join two placed parts whose ports touch
//   threadRope(S, key, [[partId, port], ...])    a rope tied or run over each in turn; a groove at
//                                               either end leaves that end free to haul on
//   nearestPort(S, partId, point, kinds) -> port name   (for clicks on a part)
//   pickUp(S, id) / remove(S, id)               take a placed part back (its joins and power go)
//   addSource(S, kind, partId, opts) -> {ok, why?, source}   worker | walker | weight | water | wind | steam
//   setSource(S, id, opts), removeSource(S, id)
//   undo(S), clear(S)
//
// Running
//   run(S, {seconds}) -> report    builds the graph, solves it, recognises what it is
//     report: { ok, empty?, moving, summary, problems: [{kind, partIds, title, why, numbers}],
//               machines: [{machineId, name, headline, numbers, card, partIds, newly}],
//               looksLike: [{machineId, name, why}], outputs, notes, frames }
//   step(S, dt) -> frame | null    the machine running on from its built pose, live (loops)
//   stop(S)
//
// Keeping
//   saveToDisplay(S, {progress, saveMachine, name}) -> {ok, machine, slot?, pending?}
//     with core/save.js's saveMachine the machine goes on the hall's plinths; without it the
//     session emits {type:'save', machine} for the host to keep.
//   ideas(S) -> [{id, name, made, hint}]   the 24 known machines as goals
//
// Events (S.events, and onEvent): placed ({id, key: the catalogue part, storeKey}), removed, rope,
// source, run, recognised (a machine made
// for the first time: {machine, card, headline}), notebook ({card} for the notebook to write),
// saved, save, undo, clear.
//
// RULINGS
// - The worker: a man at a crank gives 90 N at the handle (catalogue), hauls a rope's free end
//   or bears down on a lever with 500 N (the Nile research's hauler), several workers the sum.
//   Walkers in a treadwheel give 700 N each at 0.4 of its radius, at a walking pace of 0.5 m/s
//   at the rim (the treadwheel crane's research). A falling weight drops up to 4 m.
// - A water channel to an undershot wheel is a race on the floor whose stream runs at 3 m/s and
//   600 kg/s (the Vitruvian mill's research); the paddles must dip in it, so the wheel's rim must
//   come within 0.34 m of the floor (the race's water stands 0.36 m deep). The sluice can be half
//   open or the race doubled (est). An overshot wheel is fed by a launder at its top with
//   150 kg/s falling its diameter (est, a small mill stream).
// - Wind: 7 m/s unless chosen (a fresh breeze, est).
// - Steam: Newcomen's engine (catalogue cylinder, condensing in the cylinder); the cylinder has
//   to be piped to a boiler, or stood on it so their steam ports meet.
// - A machine only counts as made when it works when driven: it matches the catalogue's pattern,
//   none of its parts jams, stalls, slips, falls, breaks or tips, and some part of it moves (or a
//   fixed pulley holds its load). One that matches but has no power is "looks like".
// - A static part (a frame, bearing, post) stands only on the floor, the bench, or another part
//   that does; one snapped onto a moving part, or left in the air, is unsupported.
import { buildGraph, portOf } from './mech/graph.js';
import { solve } from './mech/solve.js';
import { crank, hand, pull, weight, water, sail, steam } from './mech/power.js';
import { MAN_CRANK_N, HAULER_N, G } from './mech/constants.js';
import { recogniseAll } from './recognise.js';
import { snappedPose, meshSnap, COMPAT, portWorld, SNAP_DIST } from './snap.js';
import { storeCatalogue, IDEA_HINTS } from './store.js';
import {
  add, sub, scale, dot, dist, norm, qRotate, qMul, qNorm, qAxisAngle, qIdentity, rotatedHalf, rayBox, finite,
} from './vec.js';

export const FLOOR = { id: 'floor', min: { x: -9, y: -0.3, z: -6 }, max: { x: 9, y: 0, z: 6 } };
export const BENCH = { id: 'bench', min: { x: -1.5, y: 0, z: -4.4 }, max: { x: 1.5, y: 0.9, z: -3.6 } };
export const WORKER = { crank_N: MAN_CRANK_N, haul_N: HAULER_N, walker_N: 700, walk_m_s: 0.5 };
export const WATER = { undershot: { flow_kg_s: 600, speed_m_s: 3, dip_m: 0.34 }, overshot: { flow_kg_s: 150 } };
// The channel's sluice: a trickle, the mill's own race (research), or a strong race (est).
export const FLOWS = [{ kg_s: 300, label: 'half open' }, { kg_s: 600, label: 'open (the mill race)' }, { kg_s: 1200, label: 'a strong race' }];
export const WIND_M_S = 7;
export const WEIGHT_DROP_M = 4;
const ROTATE_Y = Math.PI / 12;
const BAD = new Set(['jam', 'stall', 'slip', 'slack', 'unsupported', 'overload', 'tip']);
export const TITLES = { jam: 'Jammed', stall: 'Not enough force', slip: 'Slipping', slack: 'Slack rope', unsupported: 'Nothing holds it up', overload: 'Overloaded', tip: 'Tips over' };

const fin = (v) => (Number.isFinite(v) ? v : 0);
const clone = (o) => JSON.parse(JSON.stringify(o));

/** Numbers as people write them: 1,200 N, 380 N, 0.25 m. */
export function fmtN(n) {
  n = fin(n);
  const a = Math.abs(n);
  if (a >= 100) return Math.round(n).toLocaleString('en-GB');
  if (a >= 10) return String(Math.round(n * 10) / 10);
  if (a >= 1) return String(Math.round(n * 100) / 100);
  if (a === 0) return '0';
  return String(Number(n.toPrecision(2)));
}

// ── The session ────────────────────────────────────────────────────────────────────────────────

export function createFreeBuild({ content, surfaces = [FLOOR, BENCH], made = [], onEvent = null } = {}) {
  const store = storeCatalogue(content);
  const S = {
    content, store, defs: store.defs, machines: content?.machines ?? [],
    world: { items: [], joins: [], surfaces: surfaces.map((s) => ({ ...s, min: { ...s.min }, max: { ...s.max } })), defs: store.defs },
    sources: [], held: null, heldPort: 0, history: [], made: new Set(made), seq: {}, lastRun: null, live: null,
    events: [], onEvent,
  };
  return S;
}

function emit(S, ev) {
  S.events.push(ev);
  if (S.events.length > 200) S.events.shift();
  try { S.onEvent?.(ev); } catch { /* a listener's error is not the workshop's */ }
}
function snapshot(S) {
  S.history.push(clone({ items: S.world.items, joins: S.world.joins, sources: S.sources, seq: S.seq }));
  if (S.history.length > 120) S.history.shift();
  stop(S);
}
const itemOf = (S, id) => S.world.items.find((i) => i.id === id) || null;
const defOfItem = (S, it) => (it ? S.defs[it.defId] || null : null);
const entryOf = (S, key) => S.store.entries.get(key) || null;
export const partName = (S, id) => {
  const it = itemOf(S, id);
  const e = it ? entryOf(S, it.defId) : null;
  return (e?.name || it?.defId || String(id)).replace(/\s*\(.*\)$/, '');
};
const lower = (s) => String(s).charAt(0).toLowerCase() + String(s).slice(1);
const the = (S, id) => `the ${lower(partName(S, id))}`;

function newId(S, key) {
  const base = String(key).split('@')[0].replace(/-(wood|iron|hemp|undershot|overshot|cart|load|chute|tube|sheave)$/, '');
  S.seq[base] = (S.seq[base] || 0) + 1;
  let id = `${base}-${S.seq[base]}`;
  while (itemOf(S, id)) { S.seq[base]++; id = `${base}-${S.seq[base]}`; }
  return id;
}

function makeItem(S, key, quat) {
  const e = entryOf(S, key), def = S.defs[key];
  if (!e || !def || e.source) return null;
  return { id: newId(S, key), kind: 'part', defId: key, partId: e.partId, pos: { x: 0, y: 0, z: 0 }, quat: qNorm(quat || e.rest || qIdentity()), on: null };
}

// ── Holding ────────────────────────────────────────────────────────────────────────────────────

export function take(S, key) {
  const e = entryOf(S, key);
  if (!e) return { ok: false, why: `The store has no "${key}".` };
  if (e.source) { S.held = { source: e.source, key }; return { ok: true, held: S.held }; }
  if (S.defs[key]?.kind === 'rope' || S.defs[key]?.kind === 'chain') { S.held = { rope: true, key, defId: key }; return { ok: true, held: S.held }; }
  const it = makeItem(S, key);
  if (!it) return { ok: false, why: `The store has no "${key}".` };
  S.held = it;
  S.heldPort = 0;
  return { ok: true, held: it };
}
export function drop(S) { S.held = null; }

export function rotateHeld(S, axis = 'y', steps = 1) {
  const it = S.held;
  if (!it || it.source || it.rope) return;
  const ax = axis === 'x' ? { x: 1, y: 0, z: 0 } : axis === 'z' ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 };
  const ang = axis === 'y' ? ROTATE_Y * steps : (Math.PI / 2) * steps;
  it.quat = qNorm(qMul(qAxisAngle(ax, ang), it.quat));
}
export function cyclePort(S) { S.heldPort = (S.heldPort || 0) + 1; }

const SHARED = new Set(['eye', 'hook', 'groove']);
function portFree(S, itemId, port) {
  if (SHARED.has(port.type)) return true;
  return !S.world.joins.some((j) => (j.a === itemId && j.aPort === port.name) || (j.b === itemId && j.bPort === port.name));
}
// Which of the held part's ports to offer first for a joint: an axle's end goes in a bearing or
// takes a crank; a gear goes on an axle's mount.
function prefer(joint, P, heldIsShaft) {
  const end = /^end/.test(P.name), mount = /^mount/.test(P.name);
  if (joint === 'bearing' || joint === 'crank') return end ? 0 : mount ? 1 : 2;
  if (joint === 'axle') return heldIsShaft ? (mount ? 0 : end ? 1 : 2) : 0;
  return 0;
}

const ALONG = new Set(['hub', 'bearing', 'crank-hub']);
const X = { x: 1, y: 0, z: 0 };
const r3 = (v) => Math.round(v * 1000) / 1000;
/** The point along a placed axle nearest the ray, as an "at:<x>" port (graph.js portOf). */
function alongPort(S, axle, def, o, d) {
  const a = norm(qRotate(axle.quat, X));
  // Closest points of two lines: the axle's (axle.pos + a s) and the ray's (o + d t).
  const w = sub(axle.pos, o), b = dot(a, d), den = 1 - b * b;
  if (den < 1e-6) return null;
  const sa = (b * dot(w, d) - dot(w, a)) / den;
  const half = def.size.x / 2 - 0.02;
  const x = r3(Math.max(-half, Math.min(half, sa)));
  return portOf(def, `at:${x}`);
}
/** For a held axle and a bearing Q with a partner in line on the same part, the axle's point that centres it between them. */
function centredPort(S, it, def, other, od, Q) {
  const Qw = portWorld(other, Q);
  for (const Q2 of od.ports || []) {
    if (Q2 === Q || Q2.type !== 'bearing' || !portFree(S, other.id, Q2)) continue;
    const Q2w = portWorld(other, Q2);
    const span = sub(Q2w.pos, Qw.pos), L = Math.hypot(span.x, span.y, span.z);
    if (L < 0.1 || L > def.size.x - 0.02) continue;
    const off = sub(span, scale(Qw.axis, dot(span, Qw.axis)));
    if (Math.hypot(off.x, off.y, off.z) > 0.03) continue;
    // The axle turned (the least) to lie along the bearings' axis; then its point at the near bearing.
    const pose = snappedPose(it, { pos: { x: 0, y: 0, z: 0 }, axis: X }, Qw, 'line', it.quat);
    const ax = norm(qRotate(pose.quat, X));
    const x = r3(dot(span, ax) > 0 ? -L / 2 : L / 2);
    const P = portOf(def, `at:${x}`);
    if (P) return { ...P, centred: true };
  }
  return null;
}

/** After a part is put down, join every free port of it that meets a mating port (within 3 cm, lined up). */
function autoJoin(S, it) {
  const def = S.defs[it.defId];
  const made = [];
  const ports = (item, d) => (d.ports || []).map((P) => ({ P, w: portWorld(item, P) }));
  for (const other of S.world.items) {
    if (other === it) continue;
    const od = S.defs[other.defId];
    if (!od) continue;
    const pairs = [];
    for (const A of ports(it, def)) for (const B of ports(other, od)) pairs.push([A, B, it, other]);
    // Along an axle: a hub or bearing whose port lies on the axle's line.
    for (const [ax, axd, hb, hbd] of [[other, od, it, def], [it, def, other, od]]) {
      if (axd.kind !== 'axle') continue;
      const a = norm(qRotate(ax.quat, X));
      for (const B of ports(hb, hbd)) {
        if (!ALONG.has(B.P.type)) continue;
        const rel = sub(B.w.pos, ax.pos), x = dot(rel, a);
        if (Math.abs(x) > axd.size.x / 2) continue;
        const perp = sub(rel, scale(a, x));
        if (Math.hypot(perp.x, perp.y, perp.z) > 0.03) continue;
        const V = portOf(axd, `at:${r3(x)}`);
        if (V) pairs.push([{ P: V, w: portWorld(ax, V) }, B, ax, hb]);
      }
    }
    for (const [A, B, ia, ib] of pairs) {
      const c = COMPAT.get(`${A.P.type}|${B.P.type}`);
      if (!c || c.joint === 'rope-over' || c.joint === 'rope-attach') continue;
      if (!portFree(S, ia.id, A.P) || !portFree(S, ib.id, B.P)) continue;
      if (S.world.joins.some((j) => (j.a === ia.id && j.b === ib.id) || (j.a === ib.id && j.b === ia.id)) && !(c.joint === 'bearing')) continue;
      if (S.world.joins.some((j) => ((j.a === ia.id && j.aPort === A.P.name) || (j.b === ia.id && j.bPort === A.P.name)) && (j.a === ib.id || j.b === ib.id))) continue;
      if (dist(A.w.pos, B.w.pos) > 0.03) continue;
      const ang = c.fit === 'any' ? 0 : c.fit === 'face' ? Math.acos(Math.max(-1, Math.min(1, -dot(A.w.axis, B.w.axis)))) : Math.acos(Math.min(1, Math.abs(dot(A.w.axis, B.w.axis))));
      if (ang > (10 * Math.PI) / 180) continue;
      const j = c.flip ? { id: newJoinId(S), a: ib.id, aPort: B.P.name, b: ia.id, bPort: A.P.name, joint: c.joint, auto: true } : { id: newJoinId(S), a: ia.id, aPort: A.P.name, b: ib.id, bPort: B.P.name, joint: c.joint, auto: true };
      S.world.joins.push(j);
      made.push(j);
    }
    // Gears set down already meshing.
    if (def.kind === 'gear' && od.kind === 'gear' && !S.world.joins.some((j) => j.joint === 'mesh' && ((j.a === it.id && j.b === other.id) || (j.b === it.id && j.a === other.id)))) {
      const m = meshSnap(it, def, other, od, { pos: it.pos, quat: it.quat }, 0.01);
      if (m) { const j = { id: newJoinId(S), ...m.join, joint: 'mesh', auto: true }; S.world.joins.push(j); made.push(j); }
    }
  }
  return made;
}

/**
 * Where a click along `ray` would put the held part. Magnetic: any free port the held part can
 * mate with whose position is within `tol` radians of the ray, the nearest to the ray first.
 */
export function aim(S, ray, { tol = 0.045 } = {}) {
  const it = S.held;
  if (!it || it.source || it.rope || !ray) return null;
  const def = S.defs[it.defId];
  if (!def) return null;
  const o = ray.origin, d = norm(ray.dir);
  const quats = [it.quat];
  // A block or bucket turned over so its hook (or bail) hangs down to take an eye.
  if ((def.ports || []).some((p) => p.type === 'hook')) quats.push(qNorm(qMul(qAxisAngle({ x: 0, y: 0, z: 1 }, Math.PI), it.quat)));
  const heldIsShaft = def.kind === 'axle';
  let bestQ = null;
  const cands = [];
  for (const other of S.world.items) {
    const od = S.defs[other.defId];
    if (!od) continue;
    const targets = [...(od.ports || [])];
    // Along a placed axle: the point on it nearest the ray, for a hub, bearing or crank.
    if (od.kind === 'axle' && (def.ports || []).some((P) => ALONG.has(P.type))) {
      const v = alongPort(S, other, od, o, d);
      if (v) targets.push(v);
    }
    for (const Q of targets) {
      if (!portFree(S, other.id, Q)) continue;
      if (Q.type === 'base' && other.on) continue; // its foot already rests on something
      const Qw = portWorld(other, Q);
      const t = dot(sub(Qw.pos, o), d);
      if (t <= 0.2) continue;
      const perp = dist(Qw.pos, add(o, scale(d, t)));
      const score = perp / t;
      if (score > tol) continue;
      const list = [];
      const heldPorts = [...(def.ports || [])];
      // A held axle offered to one of a pair of bearings in line (a frame's two) sits centred between them.
      if (heldIsShaft && Q.type === 'bearing') {
        const mid = centredPort(S, it, def, other, od, Q);
        if (mid) heldPorts.unshift(mid);
      }
      for (const P of heldPorts) {
        const c = COMPAT.get(`${P.type}|${Q.type}`);
        if (!c || !portFree(S, it.id, P)) continue;
        if (c.joint === 'rope-over' || c.joint === 'rope-attach') continue; // ropes are threaded, not snapped
        for (const q of quats) {
          const pose = snappedPose(it, P, Qw, c.fit, q);
          if (belowFloor(S, def, pose)) continue;
          const join = c.flip ? { a: other.id, aPort: Q.name, b: it.id, bPort: P.name } : { a: it.id, aPort: P.name, b: other.id, bPort: Q.name };
          // A hook hangs its part below a frame, a post or a beam, and holds a load beneath it.
          let turn = q === it.quat ? 0 : 0.5;
          if (P.type === 'hook') {
            const hookUp = qRotate(pose.quat, P.pos).y > 0;
            const hangs = !!(od.static || od.kind === 'beam' || od.kind === 'block');
            turn = hookUp === hangs ? 0 : 0.6;
          }
          list.push({ kind: 'snap', targetId: other.id, joint: c.joint, aPort: P.name, bPort: Q.name, join, pos: pose.pos, quat: pose.quat, score, pref: (P.centred ? -1 : prefer(c.joint, P, heldIsShaft)) + turn, port: Q.name });
        }
      }
      if (!list.length) continue;
      list.sort((a, b) => a.pref - b.pref);
      if (!bestQ || score < bestQ.score - 1e-9) bestQ = { score, list };
      cands.push(...list);
    }
    // Gears: mesh where the ray crosses the other gear's plane (or beside a crown's face).
    if (def.kind === 'gear' && od.kind === 'gear' && other.id !== it.id) {
      const axT = norm(qRotate(other.quat, { x: 1, y: 0, z: 0 }));
      const tries = [];
      const den = dot(d, axT);
      if (Math.abs(den) > 1e-4) { const t = dot(sub(other.pos, o), axT) / den; if (t > 0.2) tries.push({ t, pos: add(o, scale(d, t)) }); }
      // Beside a crown's face, or a pinion beside the held crown: the ray's nearest point to the gear.
      const tc = dot(sub(other.pos, o), d);
      if (tc > 0.2) tries.push({ t: tc, pos: add(o, scale(d, tc)) });
      for (const tr of tries) {
        const m = meshSnap(it, def, other, od, { pos: tr.pos, quat: it.quat }, Math.max(SNAP_DIST, tol * tr.t * 2.5));
        if (!m) continue;
        const score = m.dist / tr.t / 2.5;
        if (score > tol) continue;
        const c = { kind: 'snap', ...m, score, pref: 0, port: 'teeth' };
        if (!bestQ || score < bestQ.score - 1e-9) bestQ = { score, list: [c] };
        break;
      }
    }
  }
  if (bestQ) {
    const pick = bestQ.list[(S.heldPort || 0) % bestQ.list.length];
    return { ...pick, choices: bestQ.list.length };
  }
  // The top of the floor, the bench or a part.
  return surfaceTarget(S, o, d, it, def);
}

/** The nearest top face the ray strikes (the floor, the bench, a part), with the part set down on it. */
function surfaceTarget(S, o, d, it, def) {
  const half = rotatedHalf(scale(def.size, 0.5), it.quat);
  const tops = S.world.surfaces.map((s) => ({ id: s.id, box: s }));
  for (const other of S.world.items) {
    const od = S.defs[other.defId];
    // Ropes have no top, and an open frame is rails round nothing: the ray goes through to the floor.
    if (!od || od.kind === 'rope' || od.kind === 'chain' || od.kind === 'frame') continue;
    const h = rotatedHalf(scale(od.size, 0.5), other.quat);
    tops.push({ id: other.id, box: { min: sub(other.pos, h), max: add(other.pos, h) } });
  }
  let hit = null;
  for (const s of tops) {
    const t = rayBox(o, d, s.box);
    if (!Number.isFinite(t)) continue;
    const p = add(o, scale(d, t));
    if (Math.abs(p.y - s.box.max.y) > 1e-6) continue;
    if (!hit || t < hit.t) hit = { t, p, id: s.id };
  }
  if (!hit) return null;
  return { kind: 'surface', surfaceId: hit.id, pos: { x: hit.p.x, y: hit.p.y + half.y, z: hit.p.z }, quat: { ...it.quat } };
}

/** Would a part at this pose sink into the floor (or the bench top) under it? */
function belowFloor(S, def, pose) {
  const h = rotatedHalf(scale(def.size, 0.5), pose.quat);
  for (const s of S.world.surfaces) {
    if (pose.pos.x < s.min.x || pose.pos.x > s.max.x || pose.pos.z < s.min.z || pose.pos.z > s.max.z) continue;
    if (pose.pos.y - h.y < s.max.y - 0.02 && pose.pos.y > s.min.y) return true;
  }
  return false;
}

/** Does a static part touch the top of a surface (or a grounded part) beneath it? */
function restingOn(S, it) {
  const def = S.defs[it.defId];
  const h = rotatedHalf(scale(def.size, 0.5), it.quat);
  const bottom = it.pos.y - h.y;
  for (const s of S.world.surfaces) {
    if (it.pos.x < s.min.x || it.pos.x > s.max.x || it.pos.z < s.min.z || it.pos.z > s.max.z) continue;
    if (Math.abs(bottom - s.max.y) <= 0.03) return s.id;
  }
  for (const o of S.world.items) {
    if (o === it) continue;
    const od = S.defs[o.defId];
    if (!od?.static) continue;
    const oh = rotatedHalf(scale(od.size, 0.5), o.quat);
    if (Math.abs(it.pos.x - o.pos.x) > oh.x || Math.abs(it.pos.z - o.pos.z) > oh.z) continue;
    if (Math.abs(bottom - (o.pos.y + oh.y)) <= 0.03) return o.id;
  }
  return null;
}

export function put(S, target) {
  const it = S.held;
  if (!it || it.source || it.rope) return { ok: false, why: 'You are not holding a part.' };
  if (!target?.pos) return { ok: false, why: 'There is nowhere there to put it: aim at the floor, the bench, or a part it fits.' };
  snapshot(S);
  it.pos = { x: fin(target.pos.x), y: fin(target.pos.y), z: fin(target.pos.z) };
  it.quat = qNorm(target.quat || it.quat);
  S.world.items.push(it);
  S.held = null;
  let join = null;
  if (target.kind === 'snap') {
    join = { id: newJoinId(S), ...target.join, joint: target.joint };
    S.world.joins.push(join);
    it.on = S.defs[it.defId]?.static ? restingOn(S, it) : null;
  } else it.on = target.surfaceId ?? null;
  const also = autoJoin(S, it);
  emit(S, { type: 'placed', id: it.id, key: it.partId ?? it.defId, storeKey: it.defId, join, also });
  return { ok: true, item: it, join, also };
}
function newJoinId(S) {
  let n = S.world.joins.length + 1;
  while (S.world.joins.some((j) => j.id === `j${n}`)) n++;
  return `j${n}`;
}

/** Put a part straight down: at pos, or with its base on a surface or a part (`on`). */
export function addPart(S, key, { pos = { x: 0, y: 0, z: 0 }, quat = null, on = null } = {}) {
  const it = makeItem(S, key, quat);
  if (!it) throw new Error(`freebuild: no part ${key}`);
  snapshot(S);
  it.pos = { x: fin(pos.x), y: fin(pos.y), z: fin(pos.z) };
  if (on) {
    const def = S.defs[key];
    const h = rotatedHalf(scale(def.size, 0.5), it.quat);
    const surf = S.world.surfaces.find((s) => s.id === on);
    const under = surf ? null : itemOf(S, on);
    if (surf) it.pos.y = surf.max.y + h.y;
    else if (under) { const uh = rotatedHalf(scale(S.defs[under.defId].size, 0.5), under.quat); it.pos.y = under.pos.y + uh.y + h.y; }
    it.on = on;
  }
  S.world.items.push(it);
  emit(S, { type: 'placed', id: it.id, key: it.partId ?? key, storeKey: key });
  return it;
}

/** Put a part with its `port` on another part's port, turned to fit, and join them. */
export function attach(S, key, port, toId, toPort, { quat = null } = {}) {
  const it = makeItem(S, key, quat);
  const other = itemOf(S, toId);
  if (!it || !other) return { ok: false, why: `There is no ${it ? toId : key} to put it on.` };
  const P = portOf(S.defs[key], port), Q = portOf(S.defs[other.defId], toPort);
  if (!P || !Q) return { ok: false, why: `${P ? the(S, toId) : 'That part'} has no ${P ? toPort : port}.` };
  const c = COMPAT.get(`${P.type}|${Q.type}`);
  if (!c) return { ok: false, why: `A ${P.type} does not fit a ${Q.type}.` };
  if (!portFree(S, other.id, Q)) return { ok: false, why: `Something is already on ${the(S, toId)}'s ${toPort}.` };
  const pose = snappedPose(it, P, portWorld(other, Q), c.fit, it.quat);
  S.held = it;
  const join = c.flip ? { a: other.id, aPort: Q.name, b: it.id, bPort: P.name } : { a: it.id, aPort: P.name, b: other.id, bPort: Q.name };
  return put(S, { kind: 'snap', pos: pose.pos, quat: pose.quat, joint: c.joint, join });
}

/** Put a gear meshing with another, its centre towards `dir` from the other's. */
export function attachMesh(S, key, toId, { dir = { x: 0, y: 0, z: 1 }, quat = null } = {}) {
  const it = makeItem(S, key, quat);
  const other = itemOf(S, toId);
  if (!it || !other) return { ok: false, why: 'There is no gear there to mesh with.' };
  const def = S.defs[key], od = S.defs[other.defId];
  const u = norm(dir);
  const axT = norm(qRotate(other.quat, { x: 1, y: 0, z: 0 }));
  const axH = norm(qRotate(it.quat, { x: 1, y: 0, z: 0 }));
  const square = Math.abs(dot(axT, axH)) < 0.5;
  let guess;
  if (square) {
    const crownIsOther = !!od.face;
    const crown = crownIsOther ? od : def, pin = crownIsOther ? def : od;
    const off = (crown.size?.x ?? 0.2) / 2 + pin.pitchRadius_m;
    const cAx = crownIsOther ? axT : axH;
    const side = dot(u, cAx) < 0 ? -1 : 1;
    const radial = norm(sub(u, scale(cAx, dot(u, cAx))));
    guess = crownIsOther ? add(other.pos, add(scale(cAx, side * off), scale(radial, crown.pitchRadius_m)))
      : sub(other.pos, add(scale(cAx, side * off), scale(radial, crown.pitchRadius_m)));
  } else guess = add(other.pos, scale(u, def.pitchRadius_m + od.pitchRadius_m));
  const m = meshSnap(it, def, other, od, { pos: guess, quat: it.quat }, 0.2);
  if (!m) return { ok: false, why: `The ${lower(def.name)} cannot mesh with ${the(S, toId)} that way.` };
  S.held = it;
  return put(S, { kind: 'snap', ...m });
}

/** Join two placed parts whose ports touch (within 8 cm). */
export function connect(S, a, aPort, b, bPort) {
  const A = itemOf(S, a), B = itemOf(S, b);
  if (!A || !B || A === B) return { ok: false, why: 'Choose two different parts to join.' };
  const da = S.defs[A.defId], db = S.defs[B.defId];
  if (aPort === 'teeth' && bPort === 'teeth') {
    if (da.kind !== 'gear' || db.kind !== 'gear') return { ok: false, why: 'Only gears mesh.' };
    snapshot(S);
    const join = { id: newJoinId(S), a, aPort, b, bPort, joint: 'mesh' };
    S.world.joins.push(join);
    return { ok: true, join };
  }
  const P = portOf(da, aPort), Q = portOf(db, bPort);
  if (!P || !Q) return { ok: false, why: 'One of those parts has no such place to join.' };
  const c = COMPAT.get(`${P.type}|${Q.type}`);
  if (!c) return { ok: false, why: `A ${P.type} does not fit a ${Q.type}.` };
  if (!portFree(S, a, P) || !portFree(S, b, Q)) return { ok: false, why: 'Something is already joined there.' };
  const gap = dist(portWorld(A, P).pos, portWorld(B, Q).pos);
  if (gap > SNAP_DIST) return { ok: false, why: `${cap(the(S, a))}'s ${aPort} is ${fmtN(gap)} m from ${the(S, b)}'s ${bPort}: bring them together first.` };
  snapshot(S);
  const join = c.flip ? { id: newJoinId(S), a: b, aPort: bPort, b: a, bPort: aPort, joint: c.joint } : { id: newJoinId(S), a, aPort, b, bPort, joint: c.joint };
  S.world.joins.push(join);
  return { ok: true, join };
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ── Rope ───────────────────────────────────────────────────────────────────────────────────────

const TIE = new Set(['eye', 'hook']);
/** The port of `partId` nearest `point` among those of the given types. */
export function nearestPort(S, partId, point, types = null) {
  const it = itemOf(S, partId);
  const def = defOfItem(S, it);
  if (!def) return null;
  let best = null, bd = Infinity;
  for (const p of def.ports || []) {
    if (types && !types.includes(p.type)) continue;
    const d = point ? dist(portWorld(it, p).pos, point) : 0;
    if (d < bd) { bd = d; best = p.name; }
  }
  return best;
}

/**
 * The eye, hook or sheave nearest a ray (within `tol` radians of it), for threading a rope:
 * {id, port, type, pos} or null. Ropes themselves are skipped.
 */
export function ropeTarget(S, ray, { tol = 0.05, types = ['eye', 'hook', 'groove'] } = {}) {
  if (!ray) return null;
  const o = ray.origin, d = norm(ray.dir);
  let best = null;
  for (const it of S.world.items) {
    const def = S.defs[it.defId];
    if (!def || def.kind === 'rope' || def.kind === 'chain') continue;
    for (const P of def.ports || []) {
      if (!types.includes(P.type)) continue;
      const w = portWorld(it, P).pos;
      const t = dot(sub(w, o), d);
      if (t <= 0.2) continue;
      const score = dist(w, add(o, scale(d, t))) / t;
      if (score <= tol && (!best || score < best.score - 1e-6)) best = { id: it.id, port: P.name, type: P.type, pos: w, score };
    }
  }
  return best;
}

/** Where each rope with a free end leaves its last contact: [{id, end, pos}]. */
export function freeEndPoints(S, frame = null) {
  const out = [];
  for (const it of S.world.items) {
    const def = S.defs[it.defId];
    if (!(def?.kind === 'rope' || def?.kind === 'chain')) continue;
    for (const end of freeEnds(S, it.id)) {
      const pts = frame?.ropes?.[it.id]?.points;
      const js = S.world.joins.filter((j) => j.a === it.id).sort((a, b) => (a.order ?? (/B$/.test(a.aPort) ? 99 : 0)) - (b.order ?? (/B$/.test(b.aPort) ? 99 : 0)));
      const j = end === 'B' ? js[js.length - 1] : js[0];
      const at = pts?.length ? pts[end === 'B' ? pts.length - 1 : 0] : j ? portWorld(itemOf(S, j.b), portOf(S.defs[itemOf(S, j.b).defId], j.bPort)).pos : it.pos;
      out.push({ id: it.id, end, pos: at });
    }
  }
  return out;
}

/**
 * A rope (or chain) tied or run over each [partId, port] in turn. An eye or hook at either end is
 * tied; a groove (a sheave) is run over; a groove at either end leaves that end free for a worker
 * or a weight. An axle's drum eye winds the rope on as the axle turns.
 */
export function threadRope(S, key = 'rope-hemp', path = []) {
  const def = S.defs[key];
  if (!def || !(def.kind === 'rope' || def.kind === 'chain')) return { ok: false, why: `${key} is not a rope.` };
  if (!Array.isArray(path) || path.length < 1) return { ok: false, why: 'Tie the rope to something, or run it over a sheave.' };
  const steps = [];
  for (const [i, [pid, port]] of path.entries()) {
    const it = itemOf(S, pid);
    const pd = defOfItem(S, it);
    const P = portOf(pd, port);
    if (!P) return { ok: false, why: `${it ? cap(the(S, pid)) : 'That'} has nowhere called ${port} for a rope.` };
    const ends = i === 0 || i === path.length - 1;
    if (TIE.has(P.type)) {
      if (!ends) return { ok: false, why: `A rope is tied only at its ends; ${the(S, pid)}'s ${port} is in the middle of its run. Run it over a sheave there instead.` };
      steps.push({ pid, port, tie: true });
    } else if (P.type === 'groove') steps.push({ pid, port, tie: false });
    else return { ok: false, why: `A rope cannot take hold of ${the(S, pid)}'s ${port}: tie it to an eye or hook, or run it over a sheave.` };
  }
  if (path.length === 1 && steps[0].tie) return { ok: false, why: 'A rope tied at one end only hangs loose: run it over a sheave or tie the other end.' };
  if (steps.length === 2 && steps[0].tie && steps[1].tie && steps[0].pid === steps[1].pid) return { ok: false, why: 'Both ends are tied to the same part: the rope does nothing.' };
  // Sheaves: each pass over a block takes its next sheave.
  const used = {};
  for (const s of steps) {
    if (s.tie) continue;
    const pd = defOfItem(S, itemOf(S, s.pid));
    const n = Math.max(1, pd.sheaves || 1);
    s.sheave = used[s.pid] = (used[s.pid] ?? -1) + 1;
    if (s.sheave >= n) return { ok: false, why: `${cap(the(S, s.pid))} has ${n} sheave${n > 1 ? 's' : ''}: the rope cannot pass over it ${s.sheave + 1} times.` };
  }
  snapshot(S);
  const rope = makeItem(S, key);
  const pts = steps.map((s) => portWorld(itemOf(S, s.pid), portOf(defOfItem(S, itemOf(S, s.pid)), s.port)).pos);
  const c = pts.reduce((a, p) => add(a, scale(p, 1 / pts.length)), { x: 0, y: 0, z: 0 });
  rope.pos = { x: c.x, y: Math.min(...pts.map((p) => p.y)) - 0.3, z: c.z };
  S.world.items.push(rope);
  let order = 0;
  steps.forEach((s, i) => {
    if (s.tie) S.world.joins.push({ id: newJoinId(S), a: rope.id, aPort: i === 0 ? 'endA' : 'endB', b: s.pid, bPort: s.port, joint: 'rope-attach' });
    else S.world.joins.push({ id: newJoinId(S), a: rope.id, aPort: `over${order}`, b: s.pid, bPort: s.port, joint: 'rope-over', order: ++order, sheave: s.sheave });
  });
  const free = [!steps[0].tie ? 'A' : null, !steps[steps.length - 1].tie ? 'B' : null].filter(Boolean);
  S.held = null;
  emit(S, { type: 'rope', id: rope.id, free });
  return { ok: true, rope, free };
}

/** The free ends of a rope ('A', 'B'). */
export function freeEnds(S, ropeId) {
  const js = S.world.joins.filter((j) => j.a === ropeId && j.joint === 'rope-attach');
  const tied = new Set(js.map((j) => (/B$/.test(j.aPort) ? 'B' : 'A')));
  const overs = S.world.joins.some((j) => j.a === ropeId && j.joint === 'rope-over');
  if (!overs && tied.size === 0) return [];
  return ['A', 'B'].filter((e) => !tied.has(e));
}

// ── Taking parts back ──────────────────────────────────────────────────────────────────────────

export function remove(S, id) {
  const it = itemOf(S, id);
  if (!it) return { ok: false, why: 'There is no such part.' };
  snapshot(S);
  S.world.items = S.world.items.filter((x) => x !== it);
  // A rope that ran over or was tied to it comes off too.
  const ropes = new Set(S.world.joins.filter((j) => j.b === id && (j.joint === 'rope-over' || j.joint === 'rope-attach')).map((j) => j.a));
  S.world.joins = S.world.joins.filter((j) => j.a !== id && j.b !== id && !ropes.has(j.a));
  S.world.items = S.world.items.filter((x) => !ropes.has(x.id));
  for (const x of S.world.items) if (x.on === id) x.on = null;
  S.sources = S.sources.filter((s) => s.at !== id && !ropes.has(s.at));
  emit(S, { type: 'removed', id, ropes: [...ropes] });
  return { ok: true, item: it };
}
export function pickUp(S, id) {
  const r = remove(S, id);
  if (!r.ok) return r;
  if (S.defs[r.item.defId]?.kind === 'rope' || S.defs[r.item.defId]?.kind === 'chain') return r;
  r.item.on = null;
  S.held = r.item;
  return { ok: true, held: r.item };
}

// ── Power ──────────────────────────────────────────────────────────────────────────────────────

const SOURCE_NAMES = { worker: 'a worker', walker: 'walkers', weight: 'a falling weight', water: 'the water channel', wind: 'the wind', steam: 'the boiler' };

export function addSource(S, kind, partId, opts = {}) {
  const it = itemOf(S, partId);
  const def = defOfItem(S, it);
  if (!it || !def) return { ok: false, why: 'Put the power on a part of the machine.' };
  const ropeEnd = () => {
    if (!(def.kind === 'rope' || def.kind === 'chain')) return null;
    const ends = freeEnds(S, partId);
    if (!ends.length) return false;
    return opts.end && ends.includes(opts.end) ? opts.end : ends[ends.length - 1];
  };
  let src = null;
  switch (kind) {
    case 'worker': {
      const n = Math.max(1, Math.min(8, Math.round(opts.workers ?? 1)));
      if (def.kind === 'crank') src = { kind, mode: 'crank', at: partId, workers: n };
      else if (def.kind === 'treadwheel') return addSource(S, 'walker', partId, { walkers: opts.workers ?? 1 });
      else if (def.kind === 'rope' || def.kind === 'chain') {
        const end = ropeEnd();
        if (!end) return { ok: false, why: 'Both ends of that rope are tied: leave one end free (run it over a sheave last) for the worker to haul.' };
        src = { kind, mode: 'haul', at: partId, end, workers: n };
      } else if (def.kind === 'beam') {
        const port = opts.port && portOf(def, opts.port) ? opts.port : farEye(S, it);
        src = { kind, mode: 'push', at: partId, port, workers: n };
      } else return { ok: false, why: 'A worker needs a crank handle to turn, a free rope end to haul, or a lever to bear down on.' };
      break;
    }
    case 'walker':
      if (def.kind !== 'treadwheel') return { ok: false, why: 'Walkers need a treadwheel to walk in.' };
      src = { kind, at: partId, walkers: Math.max(1, Math.min(3, Math.round(opts.walkers ?? 2))) };
      break;
    case 'weight': {
      const mass = Math.max(1, Math.min(2000, fin(opts.mass_kg ?? 50) || 50));
      if (def.kind === 'rope' || def.kind === 'chain') {
        const end = ropeEnd();
        if (!end) return { ok: false, why: 'Both ends of that rope are tied: the weight needs a free end to hang on.' };
        src = { kind, at: partId, end, mass_kg: mass };
      } else {
        const port = opts.port && portOf(def, opts.port) ? opts.port : (def.ports || []).find((p) => p.type === 'eye')?.name;
        if (!port) return { ok: false, why: 'A weight hangs on an eye or a rope\'s free end.' };
        src = { kind, at: partId, port, mass_kg: mass };
      }
      break;
    }
    case 'water':
      if (def.kind !== 'waterwheel') return { ok: false, why: 'Water needs a water wheel to turn.' };
      src = { kind, at: partId, on: opts.on !== false, flow_kg_s: opts.flow_kg_s ?? null };
      break;
    case 'wind':
      if (def.kind !== 'sail') return { ok: false, why: 'The wind needs sails to push.' };
      src = { kind, at: partId, wind_m_s: Math.max(0, Math.min(25, fin(opts.wind_m_s ?? WIND_M_S))) };
      break;
    case 'steam': {
      let piston = def.kind === 'piston' ? it : null;
      if (def.kind === 'cylinder' || def.kind === 'boiler') piston = pistonFor(S, it);
      if (!piston) return { ok: false, why: 'Steam needs a piston in a cylinder to drive.' };
      src = { kind, at: piston.id, on: opts.on !== false };
      break;
    }
    default:
      return { ok: false, why: `There is no power called ${kind}.` };
  }
  snapshot(S);
  S.sources = S.sources.filter((s) => !(s.at === src.at && (s.end ?? null) === (src.end ?? null)));
  src.id = `p${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  S.sources.push(src);
  emit(S, { type: 'source', source: src });
  return { ok: true, source: src };
}
export function setSource(S, id, opts = {}) {
  const s = S.sources.find((x) => x.id === id);
  if (!s) return { ok: false };
  Object.assign(s, opts);
  stop(S);
  return { ok: true, source: s };
}
export function removeSource(S, id) {
  const n = S.sources.length;
  snapshot(S);
  S.sources = S.sources.filter((s) => s.id !== id);
  return { ok: S.sources.length < n };
}

function farEye(S, beam) {
  const def = defOfItem(S, beam);
  const pj = S.world.joins.find((j) => (j.a === beam.id || j.b === beam.id) && (j.joint === 'fulcrum' || j.joint === 'hinge'));
  const pivotPort = pj ? (pj.a === beam.id ? pj.aPort : pj.bPort) : null;
  const px = pivotPort ? portOf(def, pivotPort)?.pos.x ?? 0 : 0;
  let best = null, bd = -1;
  for (const p of def.ports || []) if (p.type === 'eye' && Math.abs(p.pos.x - px) > bd) { bd = Math.abs(p.pos.x - px); best = p.name; }
  return best;
}
function pistonFor(S, it) {
  const def = defOfItem(S, it);
  if (def.kind === 'boiler') {
    for (const c of S.world.items) if (defOfItem(S, c)?.kind === 'cylinder' && steamLinked(S, c.id)) return pistonFor(S, c);
    return null;
  }
  for (const j of S.world.joins) {
    if (j.joint !== 'slider') continue;
    const other = j.a === it.id ? j.b : j.b === it.id ? j.a : null;
    if (other && defOfItem(S, itemOf(S, other))?.kind === 'piston') return itemOf(S, other);
  }
  return null;
}
/** Is a cylinder piped to a boiler (pipe or fixing joins, or steam ports that meet)? */
function steamLinked(S, cylId) {
  const seen = new Set([cylId]);
  const q = [cylId];
  const joins = [...S.world.joins, ...autoPipes(S)];
  while (q.length) {
    const x = q.shift();
    if (defOfItem(S, itemOf(S, x))?.kind === 'boiler') return true;
    for (const j of joins) {
      if (!(j.joint === 'pipe' || j.joint === 'fixed')) continue;
      const y = j.a === x ? j.b : j.b === x ? j.a : null;
      if (y && !seen.has(y)) { seen.add(y); q.push(y); }
    }
  }
  return false;
}
/** Pipe ports of two parts that meet (within 5 cm) are joined: a cylinder stood on its boiler. */
function autoPipes(S) {
  const out = [];
  const pipes = [];
  for (const it of S.world.items) for (const p of defOfItem(S, it)?.ports || []) if (p.type === 'pipe') pipes.push({ it, p, w: portWorld(it, p).pos });
  for (let i = 0; i < pipes.length; i++) for (let k = i + 1; k < pipes.length; k++) {
    const a = pipes[i], b = pipes[k];
    if (a.it === b.it || dist(a.w, b.w) > 0.05) continue;
    if (S.world.joins.some((j) => (j.a === a.it.id && j.aPort === a.p.name) || (j.b === a.it.id && j.bPort === a.p.name))) continue;
    out.push({ id: `auto-${a.it.id}-${b.it.id}`, a: a.it.id, aPort: a.p.name, b: b.it.id, bPort: b.p.name, joint: 'pipe', auto: true });
  }
  return out;
}

/** The solver's power records for the session's sources, and the problems found before solving. */
function powerOf(S) {
  const out = [], pre = [];
  for (const s of S.sources) {
    const it = itemOf(S, s.at);
    const def = defOfItem(S, it);
    if (!def) continue;
    if (s.kind === 'worker' && s.mode === 'crank') out.push({ ...crank(WORKER.crank_N * s.workers, def.radius_m), at: s.at, id: s.id });
    else if (s.kind === 'worker' && s.mode === 'haul') out.push({ ...hand({ haulers: s.workers, force_N_each: WORKER.haul_N, dir: { x: 0, y: -1, z: 0 } }), at: s.at, end: s.end, id: s.id });
    else if (s.kind === 'worker' && s.mode === 'push') out.push({ ...pull(WORKER.haul_N * s.workers), at: s.at, port: s.port, id: s.id });
    else if (s.kind === 'walker') out.push({ ...weight({ walkers: s.walkers, force_N_each: WORKER.walker_N, wheelRadius_m: def.radius_m, walk_m_s: WORKER.walk_m_s }), at: s.at, id: s.id });
    else if (s.kind === 'weight') {
      const w = weight(s.mass_kg, WEIGHT_DROP_M);
      out.push(s.end ? { ...w, at: s.at, end: s.end, id: s.id } : { ...w, at: s.at, port: s.port, id: s.id });
    } else if (s.kind === 'water') {
      if (!s.on) continue;
      if (def.wheel === 'overshot') out.push({ ...water({ flow_kg_s: s.flow_kg_s ?? WATER.overshot.flow_kg_s, head_m: 2 * def.radius_m, kind: 'overshot', efficiency: def.efficiency }), at: s.at, id: s.id });
      else {
        const foot = it.pos.y - def.radius_m;
        if (foot > WATER.undershot.dip_m) {
          pre.push({ kind: 'stall', partIds: [s.at], why: `The paddles hang ${fmtN(foot)} m above the floor, clear of the race: lower the wheel until they dip in the stream (its rim within ${WATER.undershot.dip_m} m of the floor).`, numbers: { clear_m: foot }, source: s });
          continue;
        }
        out.push({ ...water({ flow_kg_s: s.flow_kg_s ?? WATER.undershot.flow_kg_s, speed_m_s: WATER.undershot.speed_m_s, kind: 'undershot', efficiency: def.efficiency }), at: s.at, id: s.id });
      }
    } else if (s.kind === 'wind') out.push({ ...sail(Math.PI * def.radius_m ** 2, s.wind_m_s), at: s.at, id: s.id });
    else if (s.kind === 'steam') {
      if (!s.on) continue;
      const cyl = S.world.joins.filter((j) => j.joint === 'slider' && (j.a === s.at || j.b === s.at)).map((j) => itemOf(S, j.a === s.at ? j.b : j.a)).find((c) => defOfItem(S, c)?.kind === 'cylinder');
      if (!cyl) { pre.push({ kind: 'stall', partIds: [s.at], why: 'The piston is not in a cylinder, so the steam has nothing to work in.', numbers: {}, source: s }); continue; }
      if (!steamLinked(S, cyl.id)) { pre.push({ kind: 'stall', partIds: [s.at, cyl.id], why: 'No steam reaches the cylinder: stand it on the boiler, or pipe the two together.', numbers: {}, source: s }); continue; }
      const cd = defOfItem(S, cyl);
      out.push({ ...steam({ bore_m: cd.bore_m, atmospheric: true, condense: 'cylinder', stroke_m: cd.stroke_m }), at: s.at, id: s.id });
    }
  }
  return { sources: out, pre };
}

// ── The machine for the solver ──────────────────────────────────────────────────────────────────

function grounded(S) {
  const out = new Set();
  const surf = new Set(S.world.surfaces.map((s) => s.id));
  let changed = true;
  for (let pass = 0; changed && pass < 20; pass++) {
    changed = false;
    for (const it of S.world.items) {
      if (out.has(it.id) || !defOfItem(S, it)?.static) continue;
      const fixedTo = S.world.joins.some((j) => ['fixed', 'bolt', 'peg', 'pipe'].includes(j.joint) && ((j.a === it.id && out.has(j.b)) || (j.b === it.id && out.has(j.a))));
      if (surf.has(it.on) || (it.on && out.has(it.on)) || fixedTo) { out.add(it.id); changed = true; }
    }
  }
  return out;
}

/** The placed parts and joins as the solver takes them, and its graph. */
export function assemble(S) {
  const surf = new Set(S.world.surfaces.map((s) => s.id));
  const ground = grounded(S);
  const items = [], joins = [];
  for (const it of S.world.items) {
    const c = { id: it.id, kind: 'part', defId: it.defId, pos: { ...it.pos }, quat: { ...it.quat }, on: null };
    if (it.on && surf.has(it.on)) c.on = it.on;
    else if (it.on && itemOf(S, it.on)) {
      if (defOfItem(S, it)?.static && ground.has(it.on)) c.on = it.on;
      else joins.push({ id: `rest-${it.id}`, a: it.id, b: it.on, joint: 'rest-on' });
    }
    items.push(c);
  }
  for (const j of [...S.world.joins, ...autoPipes(S)]) joins.push({ ...j });
  const graph = buildGraph(items, joins, { defs: S.defs, floorY: S.world.surfaces.find((x) => x.id === 'floor')?.max.y ?? 0, stopAtFloor: true });
  return { items, joins, graph };
}

// ── Running ────────────────────────────────────────────────────────────────────────────────────

const SPECIAL_DISPLAY = {
  'lever-class-1': 'a first-class lever', 'lever-class-2': 'a second-class lever', 'lever-class-3': 'a third-class lever',
  'wheel-and-axle': 'a wheel and axle', windlass: 'a windlass', capstan: 'a capstan', 'pulley-fixed': 'a fixed pulley',
  'pulley-moving': 'a moving pulley', 'block-and-tackle': 'a block and tackle', 'gear-train': 'a gear train',
  'worm-drive': 'a worm drive', 'rack-and-pinion': 'a rack and pinion', 'treadwheel-crane': 'a treadwheel crane',
  'water-mill': 'a water mill', 'archimedes-screw': 'an Archimedes\' screw', shaduf: 'a shaduf', 'force-pump': 'a force pump',
  'lift-pump': 'a lift pump', 'screw-press': 'a screw press', 'inclined-plane': 'a ramp and sledge', 'belt-drive': 'a belt drive',
  'beam-engine-atmospheric': 'an atmospheric engine', 'watt-engine': 'a Watt engine', windmill: 'a windmill',
};
/** The machine's short name: "Lever, first class (fulcrum ...)" -> "Lever, first class". */
export const shortMachineName = (name) => String(name || '').replace(/\s*\(.*\)\s*$/, '');

const times = (x) => {
  const r = Math.round(x * 10) / 10;
  return r === 1 ? 'as fast as' : `${fmtN(r)} times as fast as`;
};
/** The numbers that say what a recognised machine does. */
export function machineNumbers(m, report = null) {
  const n = m.numbers || {};
  const adv = (a) => `mechanical advantage ${Number.isInteger(Math.round(a * 10) / 10) ? Math.round(a) : fmtN(Math.round(a * 10) / 10)}`;
  switch (m.machineId) {
    case 'lever-class-1': case 'lever-class-2': case 'lever-class-3':
      return n.advantage ? `${adv(n.advantage)} (effort arm ${fmtN(n.effortArm_m)} m, load arm ${fmtN(n.loadArm_m)} m)` : '';
    case 'wheel-and-axle': case 'windlass': case 'capstan':
      return n.advantage ? adv(n.advantage) : '';
    case 'pulley-fixed': return 'it turns your pull the way you want it';
    case 'pulley-moving': return adv(2);
    case 'block-and-tackle': return n.advantage ? `${adv(n.advantage)} (${n.advantage} ropes hold the lower block)` : '';
    case 'gear-train': {
      if (!n.ratio) return '';
      const f = 1 / n.ratio;
      return f >= 1 ? `the last gear turns ${times(f)} the one you drive` : `geared down ${fmtN(Math.round((1 / f) * 10) / 10)} to 1`;
    }
    case 'water-mill': return n.ratio ? `the stone turns ${fmtN(Math.round(n.ratio * 100) / 100)} times for each turn of the wheel` : '';
    case 'archimedes-screw': return n.flow_l_s ? `${fmtN(n.flow_l_s)} litres a second lifted ${fmtN(n.lift_m)} m` : `tilted ${fmtN(n.angle_deg)}°`;
    case 'shaduf': return n.leverRatio ? `lever ratio ${fmtN(n.leverRatio)}` : '';
    default: {
      const w = report?.outputs?.work_W;
      return w > 0 ? `doing ${fmtN(w)} W of work` : '';
    }
  }
}
export function headline(m, report = null) {
  const name = SPECIAL_DISPLAY[m.machineId] || `a ${lower(shortMachineName(m.name))}`;
  const nums = machineNumbers(m, report);
  return `You built ${name}${nums ? ` — ${nums}` : ''}`;
}

/** A problem in plain words with its numbers. */
export function explain(S, p) {
  const out = { kind: p.kind, partIds: [...(p.partIds || [])], title: TITLES[p.kind] || 'A problem', why: p.why || '', numbers: { ...(p.numbers || {}) } };
  if (p.kind === 'stall' && p.numbers && Number.isFinite(p.numbers.needed_N) && Number.isFinite(p.numbers.available_N)) {
    const src = S.sources.find((s) => out.partIds.includes(s.at)) || p.source || null;
    const need = fmtN(p.numbers.needed_N), have = fmtN(p.numbers.available_N), short = fmtN(p.numbers.shortfall_N ?? p.numbers.needed_N - p.numbers.available_N);
    const u = p.numbers.unit || 'N';
    const n = src?.workers ?? src?.walkers ?? 1;
    let where = '', who = '', tip = '';
    if (src?.kind === 'worker' && src.mode === 'crank') { where = ' at the crank handle'; who = n > 1 ? `your ${n} workers give` : 'your worker gives'; tip = 'A longer crank, a thinner drum, gearing down, more workers or a lighter load would do it.'; }
    else if (src?.kind === 'worker' && src.mode === 'haul') { where = ' on the rope\'s end'; who = n > 1 ? `your ${n} haulers give` : 'your hauler gives'; tip = 'More ropes through the blocks, more haulers or a lighter load would do it.'; }
    else if (src?.kind === 'worker' && src.mode === 'push') { where = ' at the end of the lever'; who = n > 1 ? `your ${n} workers give` : 'your worker gives'; tip = 'Move the pivot nearer the load, or bear down further out.'; }
    else if (src?.kind === 'walker') { where = ' on the treads'; who = n > 1 ? `your ${n} walkers give` : 'your walker gives'; tip = 'More walkers, a thinner drum or a lighter load would do it.'; }
    else if (src?.kind === 'weight') { where = src.end ? ' on the rope\'s end' : ''; who = `your ${fmtN(src.mass_kg)} kg weight gives`; tip = 'A heavier weight, or more advantage between it and the load.'; }
    else if (src?.kind === 'water') { where = ' at the wheel\'s axle'; who = 'the water gives'; tip = 'Gear the wheel up less, or lighten what it drives.'; }
    else if (src?.kind === 'wind') { where = ' at the sails\' shaft'; who = 'the wind gives'; tip = 'A stronger wind, or less to drive.'; }
    else if (src?.kind === 'steam') { where = ' on the piston'; who = 'the air on the piston gives'; tip = 'A lighter load on the beam, or a longer arm on the piston\'s side.'; }
    else { who = 'the power gives'; }
    out.why = `The load needs ${need} ${u}${where}, but ${who} ${have} ${u}: ${short} ${u} short. ${tip}`.trim();
    if (p.why && /injection|vacuum|condensed/.test(p.why)) out.why += ` ${p.why.split('short.').pop().trim()}`;
  } else if (p.kind === 'unsupported' && /held by nothing|stands on nothing/.test(p.why)) {
    const id = out.partIds[0];
    out.why = `${cap(the(S, id))} ${/stands on/.test(p.why) ? 'stands on nothing' : 'is held by nothing'}: it would fall. ${S.defs[itemOf(S, id)?.defId]?.static ? 'Stand it on the floor, the bench, or a part that stands there.' : 'Give it an axle and bearing, hang it on a rope or hook, or set it down on something.'}`;
  }
  // Part names inside the solver's own sentences, as they are said: "the wooden cog wheel".
  for (const it of S.world.items) {
    const d = S.defs[it.defId];
    for (const nm of new Set([d?.name, d?.name?.replace(/-/g, ' ')].filter(Boolean))) {
      const short = lower(String(nm).replace(/\s*\(.*\)$/, ''));
      out.why = out.why.split(`The ${nm}`).join(`The ${short}`).split(`the ${nm}`).join(`the ${short}`);
    }
  }
  if (/^The (.+) is tied fast, so the \1 cannot move that way\.$/.test(out.why)) out.why = out.why.replace(/^The (.+) is tied fast.*$/, 'The $1 is tied fast at both ends, so pulling on it cannot move anything: leave one end free over a sheave.');
  delete out.source;
  return out;
}

function bodyMoved(a, b) {
  if (!a || !b) return false;
  return dist(a.pos, b.pos) > 0.002 || Math.abs((a.angle ?? 0) - (b.angle ?? 0)) > 0.01;
}

/** Build, solve and recognise. */
export function run(S, { seconds = 2.5, dt = 1 / 120, frameEvery = 1 / 30 } = {}) {
  stop(S);
  const placed = S.world.items;
  if (!placed.length) {
    const report = { ok: false, empty: true, moving: false, summary: 'Nothing is built yet: take a part from the cabinet.', problems: [], machines: [], looksLike: [], outputs: { lift_m_s: 0, flow_l_s: 0, work_W: 0 }, notes: [], frames: [] };
    S.lastRun = report;
    return report;
  }
  const { graph } = assemble(S);
  const power = powerOf(S);
  const inputs = { sources: power.sources };
  let res = solve(graph, inputs, 0);
  const first = res;
  const frames = [frameOf(res, 0)];
  const seen = new Map();
  const n = Math.max(1, Math.round(seconds / dt));
  let next = frameEvery;
  for (let i = 0; i < n; i++) {
    res = solve(graph, inputs, dt);
    const t = (i + 1) * dt;
    for (const p of res.problems) if (p.kind === 'overload' || p.kind === 'tip') seen.set(`${p.kind}|${p.partIds.join(',')}`, p);
    if (t >= next - 1e-9) { frames.push(frameOf(res, t)); next += frameEvery; }
  }
  const raw = [...power.pre, ...res.problems];
  for (const [k, p] of seen) if (!raw.some((q) => `${q.kind}|${q.partIds.join(',')}` === k)) raw.push(p);
  // Moved: any part whose pose changed.
  const moved = new Set();
  for (const [id, b] of Object.entries(res.bodies)) if (bodyMoved(first.bodies[id], b)) moved.add(id);
  const moving = moved.size > 0 || (res.components || []).some((c) => c.moving);
  const problems = dedupe(raw.filter((p) => BAD.has(p.kind)).map((p) => explain(S, p)));
  const { working, failing } = recogniseAll(graph, res, { machines: S.machines });
  const machines = [], looksLike = [];
  for (const m of working) {
    const ids = new Set(m.partIds.flatMap((pid) => graph.partGroup.get(pid)?.parts ?? [pid]));
    const driven = (res.sources || []).some((s) => ids.has(s.at) || m.partIds.includes(s.at) || ropeTouches(graph, s.at, ids));
    const did = [...ids].some((id) => moved.has(id)) || (m.machineId === 'pulley-fixed' && driven);
    if (driven && did) machines.push(m);
    else looksLike.push({ machineId: m.machineId, name: shortMachineName(m.name), why: driven ? 'It is driven but nothing in it moves yet.' : 'Give it power to try it: a worker, a weight, water, wind or steam from the Power drawer.' });
  }
  const outputs = { ...res.outputs };
  const report = {
    ok: machines.length > 0 && problems.length === 0,
    moving, problems, outputs, notes: [...(res.notes || [])], frames,
    machines: [], looksLike,
    failing: failing.map((f) => ({ machineId: f.machineId, name: shortMachineName(f.name), why: f.problems?.length ? f.problems.map((p) => explain(S, p).why).join(' ') : f.why })),
  };
  for (const m of machines) {
    const newly = !S.made.has(m.machineId);
    const out = { machineId: m.machineId, name: shortMachineName(m.name), fullName: m.name, numbers: m.numbers, card: m.card, partIds: m.partIds, newly, headline: '' };
    out.headline = headline(m, report);
    out.line = machineNumbers(m, report);
    report.machines.push(out);
  }
  report.summary = summarise(S, report);
  if (!power.sources.length && !power.pre.length) report.notes.unshift('Nothing drives it yet: add a worker, a weight, water, wind or steam from the Power drawer.');
  S.lastRun = report;
  emit(S, { type: 'run', report });
  for (const m of report.machines) if (m.newly) {
    S.made.add(m.machineId);
    emit(S, { type: 'recognised', machine: m, card: m.card, headline: m.headline });
    emit(S, { type: 'notebook', card: { id: `machine:${m.machineId}`, kind: 'machine', machineId: m.machineId, name: m.name, headline: m.headline, numbers: m.numbers, ...(m.card || {}) } });
  }
  // The machine runs on from where it was built.
  S.live = { graph: assemble(S).graph, inputs, t: 0, still: 0 };
  return report;
}
function ropeTouches(graph, at, ids) {
  const r = graph.ropes.find((x) => x.id === at);
  return !!r && r.contacts.some((c) => ids.has(c.part));
}
function dedupe(list) {
  const seen = new Set();
  return list.filter((p) => { const k = `${p.kind}|${[...p.partIds].sort().join(',')}`; if (seen.has(k)) return false; seen.add(k); return true; });
}
function summarise(S, r) {
  const loads = S.world.items.filter((it) => ['load', 'bucket'].includes(S.defs[it.defId]?.kind));
  const lift = r.outputs.lift_m_s;
  const liftLine = lift > 0.005 && loads.length ? ` It lifts the ${fmtN(Math.max(...loads.map((l) => S.defs[l.defId].mass_kg)))} kg ${S.defs[loads[0].defId].kind === 'bucket' ? 'bucket' : 'stone'} at ${fmtN(lift)} m/s.` : '';
  if (r.machines.length) return `It works: ${r.machines.map((m) => m.headline.replace(/^You built /, '')).join('; ')}.${liftLine}`;
  if (r.problems.length) return `${r.problems[0].title}: ${r.problems[0].why}`;
  if (r.moving) return `It runs.${liftLine} It is not a machine the catalogue knows yet.`;
  return 'It stands still: nothing drives it yet.';
}

export function frameOf(r, t) {
  const bodies = {};
  for (const [id, b] of Object.entries(r.bodies)) bodies[id] = { pos: b.pos, quat: b.quat, omega: b.omega, motion: b.motion };
  const ropes = {};
  for (const [id, rp] of Object.entries(r.ropes || {})) ropes[id] = { points: rp.points, taut: rp.taut, tension_N: rp.tension_N, hauled_m_s: rp.hauled_m_s };
  return { t, bodies, ropes, outputs: r.outputs, phase: r.sources?.[0]?.phase };
}

/** The machine running on, live, from its built pose; it starts again when it has stopped a while. */
export function step(S, dt) {
  const L = S.live;
  if (!L) return null;
  dt = Math.max(0, Math.min(0.05, fin(dt)));
  const r = solve(L.graph, L.inputs, dt);
  L.t += dt;
  const moving = (r.components || []).some((c) => c.moving);
  L.still = moving ? 0 : L.still + dt;
  const f = frameOf(r, L.t);
  f.problems = r.problems;
  f.restart = false;
  if ((L.still > 1.4 && L.t > 1.5) || L.t > 40) {
    L.graph = assemble(S).graph;
    L.t = 0; L.still = 0;
    f.restart = true;
  }
  return f;
}
export function stop(S) { S.live = null; }

/** The build standing as built: every body's pose and every rope's path (for drawing it still). */
export function standing(S) {
  if (!S.world.items.length) return { t: 0, bodies: {}, ropes: {} };
  try {
    const r = solve(assemble(S).graph, { sources: powerOf(S).sources }, 0);
    return frameOf(r, 0);
  } catch { return { t: 0, bodies: {}, ropes: {} }; }
}

// ── Undo and clear ─────────────────────────────────────────────────────────────────────────────

export function undo(S) {
  const h = S.history.pop();
  if (!h) return { ok: false, why: 'There is nothing to undo.' };
  S.world.items = h.items; S.world.joins = h.joins; S.sources = h.sources; S.seq = h.seq;
  S.held = null;
  stop(S);
  emit(S, { type: 'undo' });
  return { ok: true };
}
export function clear(S) {
  if (!S.world.items.length && !S.sources.length) return { ok: false, why: 'The floor is already clear.' };
  snapshot(S);
  S.world.items = []; S.world.joins = []; S.sources = []; S.held = null; S.lastRun = null;
  emit(S, { type: 'clear' });
  return { ok: true };
}

// ── Keeping it ─────────────────────────────────────────────────────────────────────────────────

/** The build as a machine record for the hall's display. */
export function machineRecord(S, name = null) {
  const items = S.world.items;
  if (!items.length) return null;
  const cx = items.reduce((a, it) => a + it.pos.x, 0) / items.length, cz = items.reduce((a, it) => a + it.pos.z, 0) / items.length;
  const best = S.lastRun?.machines?.[0] ?? null;
  const parts = items.map((it) => {
    const e = entryOf(S, it.defId);
    return { defId: e?.partId ?? it.defId, ...(e?.params && Object.keys(e.params).length ? { params: { ...e.params } } : {}), ref: it.id, pos: { x: it.pos.x - cx, y: it.pos.y, z: it.pos.z - cz }, quat: { ...it.quat } };
  });
  return {
    name: name || (best ? best.name : 'A machine of your own'), parts,
    ...(best ? { recognised: { machineId: best.machineId, name: best.name } } : {}),
    numbers: best?.numbers ? Object.fromEntries(Object.entries(best.numbers).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) : {},
  };
}

/**
 * Put the build on display. With `saveMachine` (core/save.js) and a `progress`, it goes on the
 * hall's plinths (slot: its index in progress.machines); otherwise a {type:'save'} event carries
 * the machine for the host to keep.
 */
export function saveToDisplay(S, { progress = null, saveMachine = null, name = null } = {}) {
  const machine = machineRecord(S, name);
  if (!machine) return { ok: false, why: 'There is nothing built to put on display.' };
  if (saveMachine && progress) {
    const r = saveMachine(progress, machine);
    if (!r?.ok) return { ok: false, why: r?.why ?? 'It could not be put on display.' };
    const slot = progress.machines.findIndex((m) => m.id === r.machine.id);
    emit(S, { type: 'saved', machine: r.machine, slot, replaced: r.replaced ?? null });
    return { ok: true, machine: r.machine, slot, replaced: r.replaced ?? null };
  }
  emit(S, { type: 'save', machine });
  return { ok: true, pending: true, machine };
}

/** The 24 known machines as goals: made ones ticked, the rest with the principle in a line. */
export function ideas(S) {
  return (S.machines || []).map((m) => ({ id: m.id, name: shortMachineName(m.name), made: S.made.has(m.id), hint: IDEA_HINTS[m.id] || m.formula || '' }));
}

export const WATER_G = G; // (re-exported for the drawing's falling water)
void finite;
