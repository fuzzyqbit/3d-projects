// The machine as a graph: parts welded into rigid bodies, each body held one way (turning on an
// axis, sliding along one, hanging, resting, fixed to the ground, or held by nothing), and the
// links that pass motion between bodies (gear meshes, belts, ropes). solve.js moves it.
import { defOf } from './fixtures.js';
import { PITCH_TOLERANCE, CENTRE_TOLERANCE_MODULES } from './constants.js';
import {
  add, sub, scale, dot, cross, len, norm, finiteV, qIdentity, qNorm, qRotate, qConj, qAxisAngle, qMul, angleBetween,
} from '../vec.js';

export const JOINTS = new Set(['axle', 'bearing', 'mesh', 'belt', 'rope-over', 'rope-attach', 'hinge', 'fulcrum', 'crank', 'slider', 'fixed', 'bolt', 'peg', 'pipe', 'rest-on']);
// Steps that work on parts rather than join them (tools/build-content.mjs): no mechanics.
export const PROCESS_STEPS = new Set(['place-in', 'pour', 'heat-to', 'fill', 'operate']);
// `pipe` is a sealed pipe joint: mechanically rigid (build-content). `rest-on` is handled below.
const RIGID = new Set(['axle', 'crank', 'fixed', 'bolt', 'peg', 'pipe']);
const SUPPORT = new Set(['bearing', 'fulcrum', 'hinge', 'slider']);
const ROPELIKE = new Set(['rope', 'chain']);
const SHEAVES = new Set(['pulley', 'block', 'sheave']);
const WINDERS = new Set(['drum', 'axle', 'wheel', 'waterwheel', 'treadwheel', 'archhead']);
const X = { x: 1, y: 0, z: 0 }, UP = { x: 0, y: 1, z: 0 };

// A wheel, gear, crank or bearing can be keyed or set anywhere along an axle (catalogue joins:
// "axle-bore (through wheels, gears, drums)"), not only at its named mounts: "at:<x>" names the
// point x metres along an axle from its middle, a shaft port like the others (the free workshop).
export const portOf = (def, name) => {
  const p = (def?.ports || []).find((q) => q.name === name);
  if (p || def?.kind !== 'axle' || typeof name !== 'string' || !name.startsWith('at:')) return p || null;
  const x = Number(name.slice(3)), half = (def.size?.x ?? 1) / 2;
  if (!Number.isFinite(x) || Math.abs(x) > half + 1e-6) return null;
  return { name, type: 'shaft', pos: { x, y: 0, z: 0 }, axis: { x: 1, y: 0, z: 0 }, joints: ['bearing', 'axle', 'crank'], along: true };
};
export const isRope = (def) => ROPELIKE.has(def?.kind);
export const isSheave = (def) => SHEAVES.has(def?.kind);
export const isWinder = (def) => WINDERS.has(def?.kind) && def.radius_m > 0;
export const radiusOf = (def) => def?.radius_m || def?.pitchRadius_m || 0;
/** Where a part's weight acts, in world space, at pose (pos, quat): its centre, or `def.com` (local) when given. */
export const massPoint = (def, pos, quat) => (def?.com ? add(pos, qRotate(quat, def.com)) : pos);

class UF {
  constructor() { this.p = new Map(); }
  find(a) { let r = a; while (this.p.has(r) && this.p.get(r) !== r) r = this.p.get(r); if (!this.p.has(r)) this.p.set(r, r); this.p.set(a, r); return r; }
  union(a, b) { const ra = this.find(a), rb = this.find(b); if (ra !== rb) this.p.set(rb, ra); return ra; }
}

/** Box inertia about a unit axis (world) through the part's centre. */
function ownInertia(def, quat, axis) {
  const m = def.mass_kg || 0, s = def.size || { x: 0.1, y: 0.1, z: 0.1 };
  const n = qRotate(qConj(quat), axis);
  const Ixx = (m * (s.y ** 2 + s.z ** 2)) / 12, Iyy = (m * (s.x ** 2 + s.z ** 2)) / 12, Izz = (m * (s.x ** 2 + s.y ** 2)) / 12;
  return n.x * n.x * Ixx + n.y * n.y * Iyy + n.z * n.z * Izz;
}

/**
 * buildGraph(parts, joins, opts) → Graph.
 *   parts: Items {id, defId, pos, quat, on?, fixed?, length_m?}; joins: {a, aPort, b, bPort, joint, order?, sheave?, crossed?}.
 *   opts: {defs, ropeSlack: {ropeId: metres}, floorY}.
 * Positions are read once here; the graph never writes to the items.
 */
export function buildGraph(parts, joins, opts = {}) {
  const defs = opts.defs;
  const notes = [];
  const staticProblems = [];
  const P = new Map();
  for (const item of parts || []) {
    if (!item || item.id == null || P.has(item.id)) continue;
    const def = defOf(defs, item.defId);
    if (!def) { notes.push(`Unknown part "${item.defId}" left out.`); continue; }
    P.set(item.id, { id: item.id, item, def, pos0: finiteV(item.pos), quat0: qNorm(item.quat || qIdentity()) });
  }
  const portWorld0 = (pid, name) => {
    const p = P.get(pid), port = portOf(p.def, name);
    if (!port) return { pos: p.pos0, axis: norm(qRotate(p.quat0, X)), found: false };
    return { pos: add(p.pos0, qRotate(p.quat0, port.pos)), axis: norm(qRotate(p.quat0, port.axis || X)), found: true };
  };

  // Keep the joins that make sense; note the rest.
  const J = [];
  for (const j of joins || []) {
    if (j && PROCESS_STEPS.has(j.joint)) continue;
    if (!j || !P.has(j.a) || !P.has(j.b) || j.a === j.b || !JOINTS.has(j.joint)) {
      notes.push(`A join (${j?.joint ?? '?'}) between ${j?.a ?? '?'} and ${j?.b ?? '?'} does nothing and was ignored.`);
      continue;
    }
    const ra = isRope(P.get(j.a).def) || P.get(j.a).def.kind === 'belt', rb = isRope(P.get(j.b).def) || P.get(j.b).def.kind === 'belt';
    const ropeJoint = j.joint === 'rope-over' || j.joint === 'rope-attach';
    if (ropeJoint ? ra === rb : ra || rb) {
      notes.push(`A ${j.joint} join between ${j.a} and ${j.b} does not fit and was ignored.`);
      continue;
    }
    J.push(j);
  }

  // Rigid bodies: parts welded by axles, keys, bolts and fixings.
  const uf = new UF();
  for (const id of P.keys()) uf.find(id);
  for (const j of J) if (RIGID.has(j.joint)) uf.union(j.a, j.b);
  // rest-on: held only by weight and friction. On the ground (or anything fixed to it) the part
  // simply rests there, free to be lifted off; on a moving part it is carried along (ruling: the
  // solver does not let it slide off; loose.js handles sliding and tipping once it is loose).
  const restsOn = new Set();
  const groundPart0 = (p) => p.item.fixed === true || (p.def.static && p.item.on != null);
  for (const j of J) {
    if (j.joint !== 'rest-on') continue;
    const [top, under] = [P.get(j.a), P.get(j.b)];
    const underGround = [...P.values()].some((q) => groundPart0(q) && uf.find(q.id) === uf.find(under.id));
    if (underGround) restsOn.add(top.id);
    else uf.union(j.a, j.b);
  }
  const groupsByRoot = new Map();
  for (const id of P.keys()) {
    if (isRope(P.get(id).def) || P.get(id).def.kind === 'belt') continue;
    const r = uf.find(id);
    if (!groupsByRoot.has(r)) groupsByRoot.set(r, []);
    groupsByRoot.get(r).push(id);
  }

  // Merge bodies carried in a bearing on a moving body into it (ruling: their own spin is not
  // solved). Repeat until stable; ground is decided first.
  const groundPart = (p) => p.item.fixed === true || (p.def.static && p.item.on != null);
  const rootOf = (pid) => uf.find(pid);
  const isGroundRoot = (r) => (groupsByRoot.get(r) || []).some((pid) => groundPart(P.get(pid)));
  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    for (const [r, ids] of [...groupsByRoot]) {
      if (!groupsByRoot.has(r) || isGroundRoot(r)) continue;
      const sup = J.filter((j) => SUPPORT.has(j.joint) && (ids.includes(j.a) !== ids.includes(j.b)) && (ids.includes(j.a) || ids.includes(j.b)));
      if (!sup.length) continue;
      const others = sup.map((j) => rootOf(ids.includes(j.a) ? j.b : j.a));
      if (others.some((o) => isGroundRoot(o))) continue;
      const anyStatic = (o) => (groupsByRoot.get(o) || []).some((pid) => P.get(pid).def.static);
      const carrier = others.find((o) => groupsByRoot.has(o) && !anyStatic(o));
      if (!carrier) continue;
      const nr = uf.union(carrier, r);
      const merged = [...(groupsByRoot.get(carrier) || []), ...ids];
      groupsByRoot.delete(carrier); groupsByRoot.delete(r);
      groupsByRoot.set(nr, merged);
      changed = true;
    }
    if (!changed) break;
  }

  // Ropes and what touches them.
  const ropes = [];
  const ropeTouch = new Set(); // non-rope part ids a rope attaches to or runs over
  for (const [rid, rp] of P) {
    if (!isRope(rp.def)) continue;
    const rj = J.filter((j) => (j.a === rid || j.b === rid) && (j.joint === 'rope-attach' || j.joint === 'rope-over'));
    const other = (j) => (j.a === rid ? { part: j.b, port: j.bPort } : { part: j.a, port: j.aPort });
    const endOf = (j) => {
      const nm = String(j.end ?? (j.a === rid ? j.aPort : j.bPort) ?? '');
      return /B$|b$|2$/.test(nm) ? 'B' : 'A';
    };
    let endA = null, endB = null;
    const overs = [];
    for (const j of rj) {
      const o = other(j);
      if (j.joint === 'rope-over') overs.push({ ...o, kind: 'over', order: Number.isFinite(j.order) ? j.order : 0, sheave: Number.isFinite(j.sheave) ? j.sheave : 0, joinId: j.id });
      else {
        const e = endOf(j);
        if (e === 'A' && !endA) endA = { ...o, kind: 'attach', joinId: j.id };
        else if (e === 'B' && !endB) endB = { ...o, kind: 'attach', joinId: j.id };
        else if (!endA) endA = { ...o, kind: 'attach', joinId: j.id };
        else if (!endB) endB = { ...o, kind: 'attach', joinId: j.id };
        else notes.push(`Rope ${rid} has more than two ends tied; the extra one was ignored.`);
      }
    }
    overs.sort((a, b) => a.order - b.order);
    const contacts = [...(endA ? [endA] : []), ...overs, ...(endB ? [endB] : [])];
    for (const c of contacts) ropeTouch.add(c.part);
    if (contacts.length === 0) continue;
    ropes.push({
      id: rid, def: rp.def, contacts, freeA: !endA, freeB: !endB,
      strength_N: rp.def.strength_N || Infinity,
      lengthSet: Number.isFinite(rp.item.length_m) && rp.item.length_m > 0 ? rp.item.length_m : null,
      slack0: Number.isFinite(opts.ropeSlack?.[rid]) ? Math.max(0, opts.ropeSlack[rid]) : 0,
    });
  }

  // Bodies.
  const groups = [];
  const partGroup = new Map();
  let gi = 0;
  for (const [r, ids] of groupsByRoot) {
    const id = `g${gi++}`;
    const ps = ids.map((pid) => P.get(pid));
    let mass = 0; let com = { x: 0, y: 0, z: 0 };
    for (const p of ps) { mass += p.def.mass_kg || 0; com = add(com, scale(massPoint(p.def, p.pos0, p.quat0), p.def.mass_kg || 0)); }
    com = mass > 0 ? scale(com, 1 / mass) : ps[0].pos0;
    const g = { id, root: r, parts: ids, mass, com0: com, ground: ps.some(groundPart), motion: 'static', axis: UP, pivot: com, support: [], rests: ps.some((p) => p.item.on != null || restsOn.has(p.id)), why: '' };
    groups.push(g);
    for (const pid of ids) partGroup.set(pid, g);
  }
  const groupOfPart = (pid) => partGroup.get(pid) || null;

  for (const g of groups) {
    if (g.ground) { g.motion = 'ground'; continue; }
    const ids = new Set(g.parts);
    const hasStatic = g.parts.some((pid) => P.get(pid).def.static);
    const sup = J.filter((j) => SUPPORT.has(j.joint) && ids.has(j.a) !== ids.has(j.b) && (ids.has(j.a) || ids.has(j.b)));
    const toGround = [];
    for (const j of sup) {
      const mine = ids.has(j.a) ? j.a : j.b, theirs = mine === j.a ? j.b : j.a;
      const tg = groupOfPart(theirs);
      if (!tg || !tg.ground) continue;
      const tp = portWorld0(theirs, theirs === j.a ? j.aPort : j.bPort);
      const mp = portWorld0(mine, mine === j.a ? j.aPort : j.bPort);
      const axis = tp.found ? tp.axis : mp.axis;
      toGround.push({ joint: j.joint, join: j, axis, pivot: tp.found ? tp.pos : mp.pos, part: mine, other: theirs });
    }
    if (hasStatic) {
      g.motion = 'unsupported';
      g.why = 'stands on nothing';
      continue;
    }
    if (toGround.length) {
      const sliders = toGround.filter((s) => s.joint === 'slider');
      const pins = toGround.filter((s) => s.joint !== 'slider');
      if (sliders.length && pins.length) {
        g.motion = 'jammed';
        staticProblems.push({ kind: 'jam', partIds: [...g.parts], why: `The ${nameOf(P, g.parts[0])} is held to both slide and turn, so it can do neither.`, numbers: {} });
        continue;
      }
      const list = sliders.length ? sliders : pins;
      const a0 = list[0];
      let ok = true;
      for (const s of list.slice(1)) {
        if (angleBetween(s.axis, a0.axis, true) > (5 * Math.PI) / 180) ok = false;
        const d = sub(s.pivot, a0.pivot);
        const off = len(sub(d, scale(a0.axis, dot(d, a0.axis))));
        if (!sliders.length && off > 0.05) ok = false;
      }
      if (!ok) {
        g.motion = 'jammed';
        staticProblems.push({ kind: 'jam', partIds: [...g.parts, ...list.map((s) => s.other)], why: `The ${nameOf(P, g.parts[0])} is held on two axes that do not line up, so it cannot turn.`, numbers: {} });
        continue;
      }
      g.motion = sliders.length ? 'linear' : 'rotate';
      g.axis = norm(a0.axis);
      g.pivot = a0.pivot;
      g.support = list.map((s) => s.joint);
      g.supportParts = list.map((s) => s.other);
      g.supportPoints = list.map((s) => ({ part: s.other, pos: s.pivot }));
      continue;
    }
    if (g.parts.some((pid) => ropeTouch.has(pid))) {
      g.motion = 'linear'; // hangs: moves straight up and down (ruling: no swinging)
      g.axis = UP;
      g.pivot = g.com0;
      g.support = ['rope'];
      g.hanging = true;
      continue;
    }
    if (g.rests) { g.motion = 'rest'; continue; }
    g.motion = 'unsupported';
    g.why = 'is held by nothing';
  }

  // Mass properties about each body's own axis.
  for (const g of groups) {
    if (g.motion === 'rotate') {
      let I = 0;
      for (const pid of g.parts) {
        const p = P.get(pid), m = p.def.mass_kg || 0;
        const d = sub(massPoint(p.def, p.pos0, p.quat0), g.pivot);
        const perp = sub(d, scale(g.axis, dot(d, g.axis)));
        I += (p.def.inertia_kgm2 ?? ownInertia(p.def, p.quat0, g.axis)) + m * dot(perp, perp);
      }
      g.inertia = Math.max(I, 1e-4);
    } else g.inertia = Math.max(g.mass, 1e-3);
  }

  // Gear meshes and belts, checked once (meshing parts turn about fixed axes).
  const links = [];
  for (const j of J) {
    if (j.joint !== 'mesh' && j.joint !== 'belt') continue;
    const pa = P.get(j.a), pb = P.get(j.b), ga = groupOfPart(j.a), gb = groupOfPart(j.b);
    if (!ga || !gb) continue;
    const names = [j.a, j.b];
    if (ga === gb) {
      staticProblems.push({ kind: 'jam', partIds: names, why: `The ${nameOf(P, j.a)} and ${nameOf(P, j.b)} are fixed together, so they cannot drive each other.`, numbers: {} });
      ga.motion = ga.motion === 'ground' ? 'ground' : 'jammed';
      continue;
    }
    for (const [p, g] of [[pa, ga], [pb, gb]]) {
      if (g.motion === 'rest' || g.motion === 'unsupported') {
        if (!g.meshWhy) {
          g.meshWhy = true;
          staticProblems.push({ kind: 'unsupported', partIds: [...g.parts], why: `The ${p.def.kind === 'gear' ? 'gear' : nameOf(P, p.id)} has no axle or bearing to turn on, so it cannot pass on any motion.`, numbers: {} });
        }
      }
    }
    if (j.joint === 'mesh') {
      const ta = pa.def.teeth, tb = pb.def.teeth;
      if (!(ta > 0 && tb > 0)) {
        notes.push(`${j.a} and ${j.b} have no teeth to mesh.`);
        continue;
      }
      const ra = pa.def.pitchRadius_m, rb = pb.def.pitchRadius_m;
      const pitchA = (2 * Math.PI * ra) / ta, pitchB = (2 * Math.PI * rb) / tb;
      if (Math.abs(pitchA - pitchB) > PITCH_TOLERANCE * Math.max(pitchA, pitchB)) {
        staticProblems.push({ kind: 'jam', partIds: names, why: `The teeth of the ${nameOf(P, j.a)} and the ${nameOf(P, j.b)} are different sizes (${(pitchA * 1000).toFixed(0)} and ${(pitchB * 1000).toFixed(0)} mm apart), so they cannot mesh.`, numbers: { pitchA_mm: pitchA * 1000, pitchB_mm: pitchB * 1000 } });
        links.push({ kind: 'lock', a: j.a, b: j.b, join: j });
        continue;
      }
      const axA = norm(qRotate(pa.quat0, X)), axB = norm(qRotate(pb.quat0, X));
      const parallel = Math.abs(dot(axA, axB)) > 0.9;
      if (parallel) {
        const d = sub(pb.pos0, pa.pos0);
        const centre = len(sub(d, scale(axA, dot(d, axA))));
        const module = Math.max((2 * ra) / ta, 1e-3);
        const tol = CENTRE_TOLERANCE_MODULES * module + 0.005;
        if (centre > ra + rb + tol) {
          staticProblems.push({ kind: 'slip', partIds: names, why: `The ${nameOf(P, j.a)} and the ${nameOf(P, j.b)} are too far apart for their teeth to catch (${((centre - ra - rb) * 1000).toFixed(0)} mm too far).`, numbers: { gap_mm: (centre - ra - rb) * 1000 } });
          continue;
        }
        if (centre < ra + rb - tol) {
          staticProblems.push({ kind: 'jam', partIds: names, why: `The ${nameOf(P, j.a)} and the ${nameOf(P, j.b)} are pushed too close together, so their teeth bind.`, numbers: { overlap_mm: (ra + rb - centre) * 1000 } });
          links.push({ kind: 'lock', a: j.a, b: j.b, join: j });
          continue;
        }
      }
      const mat = (d) => (d.lantern ? 'lantern' : d.face ? 'crown' : d.material === 'iron' ? 'iron' : 'wood');
      links.push({ kind: 'mesh', a: j.a, b: j.b, join: j, ratioMag: ta / tb, parallel, axA, axB, mats: [mat(pa.def), mat(pb.def)], ra, rb });
    } else {
      const ra = radiusOf(pa.def), rb = radiusOf(pb.def);
      if (!(ra > 0 && rb > 0)) { notes.push(`A belt needs two pulleys; ${j.a} or ${j.b} has no rim.`); continue; }
      links.push({ kind: 'belt', a: j.a, b: j.b, join: j, ratioMag: ra / rb, crossed: !!j.crossed, ra, rb, pretension_N: j.pretension_N ?? 300, strength_N: j.strength_N ?? 4000 });
    }
  }

  const state = { t: 0, q: {}, v: {}, ropes: {}, sources: {}, broken: {} };
  for (const g of groups) { state.q[g.id] = 0; state.v[g.id] = 0; }
  return { parts: P, joins: J, groups, partGroup, ropes, links, notes, staticProblems, state, opts: { floorY: opts.floorY ?? 0, stopAtFloor: !!opts.stopAtFloor }, defs };
}

export function nameOf(P, pid) {
  const p = P.get ? P.get(pid) : P[pid];
  if (!p) return String(pid);
  return String(p.def.name || p.item.defId || p.def.kind).replace(/-/g, ' ');
}

// --- Poses as the machine moves ---------------------------------------------------------------

/** The rigid motion of a body now: rotate by q about its axis through its pivot, or slide by q. */
export function groupMotion(graph, g) {
  const q = graph.state.q[g.id] || 0;
  if (g.motion === 'rotate') return { rot: qAxisAngle(g.axis, q), pivot: g.pivot, shift: { x: 0, y: 0, z: 0 } };
  if (g.motion === 'linear') return { rot: qIdentity(), pivot: g.pivot, shift: scale(g.axis, q) };
  return { rot: qIdentity(), pivot: g.pivot, shift: { x: 0, y: 0, z: 0 } };
}
const apply = (m, p) => add(add(m.pivot, qRotate(m.rot, sub(p, m.pivot))), m.shift);

export function partPose(graph, pid) {
  const p = graph.parts.get(pid);
  const g = graph.partGroup.get(pid);
  if (!p) return null;
  if (!g) return { pos: p.pos0, quat: p.quat0 };
  const m = groupMotion(graph, g);
  return { pos: apply(m, p.pos0), quat: qNorm(qMul(m.rot, p.quat0)) };
}

/** A port (or the part's centre) in world space now, with its axis. */
export function portNow(graph, pid, portName) {
  const p = graph.parts.get(pid);
  const pose = partPose(graph, pid);
  const port = portOf(p.def, portName);
  if (!port) return { pos: pose.pos, axis: norm(qRotate(pose.quat, X)) };
  return { pos: add(pose.pos, qRotate(pose.quat, port.pos)), axis: norm(qRotate(pose.quat, port.axis || X)) };
}

/** Velocity of world point `p` on body g per unit of its rate q̇. */
export function pointJacobian(g, p, graph) {
  if (g.motion === 'rotate') {
    const m = groupMotion(graph, g);
    return cross(g.axis, sub(p, m.pivot));
  }
  if (g.motion === 'linear') return { ...g.axis };
  return { x: 0, y: 0, z: 0 };
}

/** Centre of mass of a body now. */
export function comNow(graph, g) {
  return apply(groupMotion(graph, g), g.com0);
}
