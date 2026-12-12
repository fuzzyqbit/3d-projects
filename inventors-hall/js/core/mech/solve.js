// The mechanism solver. Each step:
//  1. Links between bodies (gear meshes, belts, taut ropes) become velocity ratios. A
//     breadth-first walk from a driven body gives every body in a connected set its ratio k to
//     one rate U; a link that closes a loop is checked, and a loop that disagrees jams the set
//     (a rope that would have to stretch holds it instead).
//  2. The drive on U is summed: sources and loads reflected through k, with each link's
//     efficiency applied along the path from the driven body (losses always cost the driver),
//     journal friction μ·N·r at every bearing and pivot, and gravity on every body.
//  3. One degree of freedom per set is integrated with its reflected inertia Σ I·k². At rest, a
//     set moves only if the drive beats friction and the load; otherwise a driven set stalls,
//     and the shortfall is given in the source's own units.
//  4. Forces through each link follow from the motion: rope tensions (a rope cannot push, and
//     breaks above its strength), belt pulls (slip above the capstan limit), and the loads on
//     each frame (a frame tips if they pass outside its base).
// Nothing here can produce NaN: every input is made finite and every division guarded.
import {
  G, MU, journalMu, DEFAULT_JOURNAL_M, DEFAULT_PIN_M, MESH_EFFICIENCY, SHEAVE_EFFICIENCY, BELT_EFFICIENCY, BELT_MU,
  BELT_WRAP_RAD, RHO_WATER,
} from './constants.js';
import { groupMotion, partPose, portNow, pointJacobian, comNow, isSheave, isWinder, radiusOf, nameOf, portOf, massPoint } from './graph.js';
import { sourceTorqueAt, steamPerStroke, defaultBoiler_kg_s } from './power.js';
import { travelLimits, room, atLimit, MIN_ROPE_SEGMENT_M, FREE_TAIL_M } from './limits.js';
import { add, sub, scale, dot, cross, len, norm, finite, clamp, qRotate, rotatedHalf, angleBetween } from '../vec.js';

export const PROBLEM_KINDS = ['jam', 'stall', 'slip', 'slack', 'unsupported', 'overload', 'tip'];
const SUBSTEP = 1 / 240;
const EPS_V = 1e-6;
const V_MAX = { rotate: 60, linear: 30, virtual: 30 }; // never explode: rad/s, m/s
const VIRTUAL_MASS = 0.2; // kg of rope at a free end
const UP = { x: 0, y: 1, z: 0 };
const sgn = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
const fin = (v) => (Number.isFinite(v) ? v : 0);
const fmt = (n) => (Math.abs(n) >= 100 ? n.toFixed(0) : Math.abs(n) >= 10 ? n.toFixed(1) : n.toFixed(2));

/** Advance the machine by dt seconds (0 analyses it without moving) and report. */
export function solve(graph, inputs = {}, dt = 0) {
  dt = clamp(fin(dt), 0, 0.25);
  const n = dt > 0 ? Math.min(60, Math.max(1, Math.ceil(dt / SUBSTEP - 1e-9))) : 1;
  let res;
  for (let i = 0; i < n; i++) res = step(graph, inputs || {}, dt / n);
  return res;
}

// --- Setup ------------------------------------------------------------------------------------

function init(graph) {
  if (graph.virtual) return;
  graph.virtual = new Map();
  graph.nodes = new Map(graph.groups.map((g) => [g.id, g]));
  for (const rope of graph.ropes) {
    for (const end of ['A', 'B']) {
      if (!rope[`free${end}`]) continue;
      const v = { id: `${rope.id}:${end}`, motion: 'virtual', rope: rope.id, end, parts: [], inertia: VIRTUAL_MASS, mass: VIRTUAL_MASS, support: [] };
      graph.virtual.set(v.id, v);
      graph.nodes.set(v.id, v);
      graph.state.q[v.id] = 0;
      graph.state.v[v.id] = 0;
    }
  }
}
const movable = (g) => g && (g.motion === 'rotate' || g.motion === 'linear' || g.motion === 'virtual');

// --- Ropes ------------------------------------------------------------------------------------

/** A rope's path now: points, segments, the rate of its used length per body rate, and friction. */
function ropeGeometry(graph, rope) {
  const cs = rope.contacts;
  const pts = []; // {pos, g, kind, part, wind?}
  const addVirtual = (end) => pts.push({ virtual: graph.virtual.get(`${rope.id}:${end}`) });
  if (rope.freeA) addVirtual('A');
  for (const c of cs) {
    const p = graph.parts.get(c.part);
    const g = graph.partGroup.get(c.part);
    if (!p) continue;
    const pose = partPose(graph, c.part);
    if (c.kind === 'attach' && isWinder(p.def) && g?.motion === 'rotate') {
      const tie = portOf(p.def, c.port) ? portNow(graph, c.part, c.port).pos : null;
      pts.push({ pos: pose.pos, g, kind: 'wind', part: c.part, r: p.def.radius_m, centre: pose.pos, tie });
    } else if (c.kind === 'over' && isSheave(p.def)) {
      const n = Math.max(1, p.def.sheaves || 1);
      const off = (Math.min(c.sheave, n - 1) - (n - 1) / 2) * 0.05;
      pts.push({ pos: add(pose.pos, qRotate(pose.quat, { x: off, y: 0, z: 0 })), g, kind: 'sheave', part: c.part });
    } else {
      const at = portOf(p.def, c.port) ? portNow(graph, c.part, c.port).pos : pose.pos;
      pts.push({ pos: at, g, kind: c.kind === 'over' ? 'capstan' : 'point', part: c.part });
    }
  }
  if (rope.freeB) addVirtual('B');
  // Tangent points for winding drums: where the rope leaves the drum for the next point, on the
  // side nearer where it is tied.
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.kind !== 'wind') continue;
    const nb = pts[i + 1]?.pos ? pts[i + 1] : pts[i - 1]?.pos ? pts[i - 1] : null;
    const axis = p.g.axis;
    p.dir = null;
    if (!nb) continue;
    let d = sub(nb.pos, p.centre);
    d = sub(d, scale(axis, dot(d, axis)));
    const dl = len(d);
    if (dl < 1e-6 || dl <= p.r * 1.0001) { p.pos = p.centre; continue; }
    const u = scale(d, 1 / dl), w = cross(axis, u);
    const ca = p.r / dl, sa = Math.sqrt(Math.max(0, 1 - ca * ca));
    const T1 = add(p.centre, scale(add(scale(u, ca), scale(w, sa)), p.r));
    const T2 = add(p.centre, scale(sub(scale(u, ca), scale(w, sa)), p.r));
    // The side is chosen once, where the rope is tied as built, and kept as the drum turns.
    const sides = (graph.state.windSide ||= {});
    const key = `${rope.id}:${i}`;
    if (sides[key] == null) {
      const ref = p.tie ?? null;
      sides[key] = ref && dot(sub(T2, ref), sub(T2, ref)) < dot(sub(T1, ref), sub(T1, ref)) ? -1 : 1;
    }
    p.pos = sides[key] < 0 ? T2 : T1;
    const t = norm(sub(nb.pos, p.pos));
    // Rope wound on per radian: the drum's surface carrying rope away from the next point.
    p.dir = t;
    p.windRate = -dot(cross(axis, sub(p.pos, p.centre)), t);
  }
  const coeff = new Map();
  const addC = (g, c) => { if (movable(g) && Math.abs(c) > 1e-12) coeff.set(g.id, (coeff.get(g.id) || 0) + c); };
  const segs = [];
  let used = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const seg = { i, c: new Map(), len: 0, e: null, a, b };
    if (a.virtual || b.virtual) {
      // The free end: rope hauled through the hands at rate q̇ along `e`, from the last contact
      // towards the hauler. If that contact moves towards the hauler the tail shortens.
      const v = a.virtual || b.virtual;
      seg.virtual = v;
      seg.c.set(v.id, 1);
      addC(v, 1);
      const other = a.virtual ? b : a;
      const e = other.pos ? haulDir(graph, rope, v, other.pos) : null;
      seg.e = e;
      if (e && movable(other.g) && other.kind !== 'wind') {
        const c = -dot(e, pointJacobian(other.g, other.pos, graph));
        if (Math.abs(c) > 1e-12) { seg.c.set(other.g.id, (seg.c.get(other.g.id) || 0) + c); addC(other.g, c); }
      }
      segs.push(seg);
      continue;
    }
    const d = sub(b.pos, a.pos);
    const l = len(d);
    seg.len = l;
    used += l;
    const e = l > 1e-9 ? scale(d, 1 / l) : null;
    seg.e = e;
    if (e) {
      for (const [pt, sign] of [[b, 1], [a, -1]]) {
        if (!movable(pt.g) || pt.kind === 'wind') continue;
        const c = sign * dot(e, pointJacobian(pt.g, pt.pos, graph));
        if (Math.abs(c) > 1e-12) { seg.c.set(pt.g.id, (seg.c.get(pt.g.id) || 0) + c); addC(pt.g, c); }
      }
    }
    segs.push(seg);
  }
  // A winding drum takes up rope at r per radian of its turning.
  for (const p of pts) {
    if (p.kind !== 'wind' || !p.dir || Math.abs(p.windRate) < 1e-12) continue;
    addC(p.g, p.windRate);
    p.windC = p.windRate;
  }
  // Friction where the rope slides: a sheave (catalogue efficiency per sheave) or a fixed round
  // (capstan rule e^{μθ}).
  for (let i = 1; i + 1 < pts.length; i++) {
    const p = pts[i];
    if (p.kind !== 'sheave' && p.kind !== 'capstan') { p.k = 1; continue; }
    if (p.kind === 'sheave') { p.k = 1 / SHEAVE_EFFICIENCY; continue; }
    const din = segs[i - 1]?.e, dout = segs[i]?.e;
    const theta = din && dout ? angleBetween(din, dout) : Math.PI;
    p.k = Math.exp(MU.ropeOnWood * theta);
  }
  return { pts, segs, coeff, used };
}

/** Which way a rope's free end runs from its last contact: the hauler's pull, else towards where the rope was laid out, else down. */
function haulDir(graph, rope, v, from) {
  const d = graph.haulDirs?.get(v.id);
  if (d) return d;
  const item = graph.parts.get(rope.id)?.pos0;
  if (item) {
    const t = sub(item, from);
    if (len(t) > 0.1) return norm(t);
  }
  return { x: 0, y: -1, z: 0 };
}

/** Efficiency of a rope from the driving body to the driven one, by stepping tension along it. */
function ropeEfficiency(geom, driverId, drivenId) {
  const { pts, segs } = geom;
  if (segs.length < 2) return 1;
  const touches = (pt, id) => pt.g?.id === id || pt.virtual?.id === id;
  const idx = pts.map((p, i) => (touches(p, driverId) ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return 1;
  const forward = Math.max(...idx) >= pts.length - 1 - Math.min(...idx); // driver nearer the far end
  const T = new Array(segs.length).fill(1);
  if (forward) for (let j = 1; j < segs.length; j++) T[j] = T[j - 1] * (pts[j].k || 1);
  else for (let j = segs.length - 2; j >= 0; j--) T[j] = T[j + 1] * (pts[j + 1].k || 1);
  let qd = 0, qn = 0, cd = 0, cn = 0;
  segs.forEach((s, j) => {
    const a = s.c.get(driverId) || 0, b = s.c.get(drivenId) || 0;
    qd += T[j] * a; cd += a; qn += T[j] * b; cn += b;
  });
  for (const p of pts) if (p.windC) {
    // Rope wound on a drum is at the tension of its own segment.
    const j = Math.min(pts.indexOf(p), segs.length - 1);
    if (p.g?.id === driverId) { qd += T[j] * p.windC; cd += p.windC; }
    if (p.g?.id === drivenId) { qn += T[j] * p.windC; cn += p.windC; }
  }
  if (Math.abs(qd) < 1e-12 || Math.abs(cn) < 1e-12) return 1;
  const eta = (Math.abs(qn) / Math.abs(qd)) * (Math.abs(cd) / Math.abs(cn));
  return Number.isFinite(eta) ? clamp(eta, 0.02, 1) : 1;
}

// --- Sources ------------------------------------------------------------------------------------

function resolveSources(graph, list) {
  const out = [];
  (list || []).forEach((src, index) => {
    if (!src || !src.kind) return;
    const key = src.id ?? `s${index}`;
    const st = (graph.state.sources[key] ||= { phase: src.kind === 'steam' ? 'power' : 'on', dir: null, dropped: 0, store: null });
    let g = null, point = null;
    const part = graph.parts.get(src.at);
    if (part && (part.def.kind === 'rope' || part.def.kind === 'chain')) {
      const end = src.end === 'A' || src.end === 'B' ? src.end : graph.virtual.has(`${src.at}:B`) ? 'B' : 'A';
      g = graph.virtual.get(`${src.at}:${end}`) || null;
    } else if (part) {
      g = graph.partGroup.get(src.at) || null;
      point = src.port && portOf(part.def, src.port) ? portNow(graph, src.at, src.port).pos : partPose(graph, src.at).pos;
    }
    out.push({ src, key, st, g, part, point, index });
  });
  return out;
}

/**
 * The generalized force (along body rate q) one source gives its body now, for push direction
 * sDir (in q's sense) and current body rate v. Returns {gen, perUnit, available, unit}.
 */
function sourceGen(graph, s, sDir, v) {
  const { src, g } = s;
  if (!movable(g)) return null;
  if (src.turning) {
    if (g.motion !== 'rotate') return null;
    const radius = radiusOf(s.part?.def) || 1;
    const tau = sourceTorqueAt(src, sDir * v, { radius_m: radius });
    if (src.kind === 'crank') return { gen: sDir * tau, perUnit: src.radius_m, available: src.force_N, unit: 'N' };
    if (src.kind === 'weight') return { gen: sDir * tau, perUnit: src.arm_m, available: src.force_N, unit: 'N' };
    return { gen: sDir * tau, perUnit: 1, available: sourceTorqueAt(src, 0, { radius_m: radius }), unit: 'N·m' };
  }
  if (g.motion === 'virtual') {
    if (src.kind === 'steam') return null;
    const F = src.kind === 'weight' && s.st.dropped >= src.drop_m ? 0 : sourceTorqueAt(src, v);
    return { gen: F, perUnit: 1, available: src.force_N, unit: 'N', dirSign: 1 };
  }
  const dir = norm(src.dir && typeof src.dir === 'object' ? src.dir : { x: 0, y: -1, z: 0 });
  let J;
  if (src.kind === 'steam') {
    if (g.motion !== 'linear') return null;
    J = g.axis;
  } else J = pointJacobian(g, s.point || comNow(graph, g), graph);
  const along = dot(dir, J);
  if (Math.abs(along) < 1e-9) return { gen: 0, perUnit: 0, available: src.force_N ?? 0, unit: 'N' };
  if (src.kind === 'steam') {
    const F = s.st.phase === 'admit' ? -src.returnForce_N : src.powerForce_N;
    return { gen: along * F, perUnit: Math.abs(along), available: src.powerForce_N, unit: 'N', dirSign: sgn(along) };
  }
  if (src.kind === 'weight' && s.st.dropped >= src.drop_m) return { gen: 0, perUnit: Math.abs(along), available: 0, unit: 'N' };
  const F = sourceTorqueAt(src, along * v);
  return { gen: along * F, perUnit: Math.abs(along), available: src.force_N, unit: 'N', dirSign: sgn(along) };
}

// --- One step -------------------------------------------------------------------------------------

function step(graph, inputs, h) {
  init(graph);
  const st = graph.state;
  const problems = graph.staticProblems.map((p) => ({ ...p, partIds: [...p.partIds], numbers: { ...p.numbers } }));
  const notes = [...graph.notes];
  const nodes = graph.nodes;

  for (const g of graph.groups) if (g.motion === 'unsupported') {
    problems.push({ kind: 'unsupported', partIds: [...g.parts], why: `The ${nameOf(graph.parts, g.parts[0])} ${g.why || 'is held by nothing'}: it would fall.`, numbers: {} });
  }

  // Free ends run the way their hauler pulls.
  graph.haulDirs = new Map();
  for (const src of inputs.sources || []) {
    if (!src || !(src.kind === 'pull' || src.kind === 'hand' || src.kind === 'weight') || src.turning) continue;
    const p = graph.parts.get(src.at);
    if (!p || !(p.def.kind === 'rope' || p.def.kind === 'chain')) continue;
    const end = src.end === 'A' || src.end === 'B' ? src.end : graph.virtual.has(`${src.at}:B`) ? 'B' : 'A';
    if (src.dir && typeof src.dir === 'object') graph.haulDirs.set(`${src.at}:${end}`, norm(src.dir));
  }

  // Ropes: taut or slack, and their geometry.
  const ropeInfo = new Map();
  for (const rope of graph.ropes) {
    const geom = ropeGeometry(graph, rope);
    const rs = (st.ropes[rope.id] ||= { L: null, wound: 0, everTaut: false, tension: 0 });
    let tails = 0;
    for (const end of ['A', 'B']) if (rope[`free${end}`]) tails += FREE_TAIL_M + (st.q[`${rope.id}:${end}`] || 0);
    const used = geom.used + rs.wound + tails;
    if (rs.L == null) rs.L = rope.lengthSet ?? used + rope.slack0;
    const broken = !!st.broken[rope.id];
    let taut = !broken && used >= rs.L - 1e-4;
    if (taut && used > rs.L && used - rs.L < 0.002) rs.L = used; // a taut rope takes up the solver's tiny drift, no more
    if (taut) rs.everTaut = true;
    ropeInfo.set(rope.id, { rope, geom, rs, taut, used, slack: Math.max(0, rs.L - used), broken, tension: 0, active: taut });
    if (broken) problems.push({ kind: 'overload', partIds: [rope.id], why: `The ${nameOf(graph.parts, rope.id)} has broken: it carried ${fmt(rs.brokeAt ?? 0)} N, more than its ${fmt(rope.strength_N)} N strength.`, numbers: { tension_N: rs.brokeAt ?? 0, strength_N: rope.strength_N } });
    else if (!taut && !rs.everTaut && rs.L - used > 0.005) {
      problems.push({ kind: 'slack', partIds: [rope.id], why: `The ${nameOf(graph.parts, rope.id)} is slack by ${fmt(rs.L - used)} m, so it passes on no pull until it is taken up.`, numbers: { slack_m: rs.L - used } });
    }
  }

  const sources = resolveSources(graph, inputs.sources);
  for (const s of sources) if (s.src.kind === 'steam') {
    const stroke = s.src.stroke_m ?? strokeOf(graph, s.g) ?? 1;
    s.stroke = stroke;
    s.perStroke = steamPerStroke(s.src, stroke);
    if (s.st.store == null) s.st.store = s.perStroke;
  }

  // Analyse with friction loads from the last known rope tensions, then once more from these.
  let A = null;
  for (let pass = 0; pass < 2; pass++) A = analyse(graph, ropeInfo, sources, h, pass === 0 ? 'last' : A);

  const { comps } = A;
  problems.push(...A.problems);
  notes.push(...A.notes);

  // Integrate.
  for (const c of comps) {
    let U = c.U;
    if (h > 0 && Math.abs(U) > 0) {
      const s = sgn(U);
      let maxStep = Infinity;
      for (const [id, k] of c.k) {
        if (Math.abs(k) < 1e-12) continue;
        const g = nodes.get(id);
        if (g.motion === 'virtual') continue;
        maxStep = Math.min(maxStep, room(graph, g, s * sgn(k)) / Math.abs(k));
      }
      let dU = U * h;
      let stopped = false;
      if (Math.abs(dU) > maxStep) { dU = s * maxStep; stopped = true; }
      for (const [id, k] of c.k) st.q[id] = fin((st.q[id] || 0) + k * dU);
      if (stopped) U = 0;
    }
    for (const [id, k] of c.k) st.v[id] = fin(k * U);
  }
  for (const g of nodes.values()) if (!A.inComp.has(g.id)) st.v[g.id] = 0;

  // Ropes wind onto drums; weights drop; steam cycles.
  for (const info of ropeInfo.values()) {
    for (const p of info.geom.pts) if (p.windC && p.g) info.rs.wound = fin(info.rs.wound + p.windC * (st.v[p.g.id] || 0) * h);
    info.rs.tension = info.active ? Math.max(0, info.tension) : 0;
  }
  for (const s of sources) {
    const gen = s.g && movable(s.g) ? s : null;
    if (!gen) continue;
    if (s.src.kind === 'weight') {
      const J = s.g.motion === 'virtual' ? 1 : dot(norm(s.src.dir), pointJacobian(s.g, s.point || comNow(graph, s.g), graph));
      s.st.dropped = Math.max(0, s.st.dropped + J * (st.v[s.g.id] || 0) * h);
    }
    if (s.src.kind === 'steam' && s.g.motion === 'linear') stepSteam(graph, s, h);
  }
  st.t += h;

  // Report.
  const res = report(graph, ropeInfo, sources, A, problems, notes);
  return res;
}

function strokeOf(graph, g) {
  for (const pid of g?.supportParts || []) {
    const d = graph.parts.get(pid)?.def;
    if (d?.stroke_m > 0) return d.stroke_m;
  }
  return null;
}

function stepSteam(graph, s, h) {
  const { src, st, g } = s;
  const along = dot(norm(src.dir), g.axis); // + if q runs the power way
  const travelled = (graph.state.q[g.id] || 0) * sgn(along || 1);
  const boiler = src.boiler_kg_s ?? defaultBoiler_kg_s(src, s.stroke);
  st.store = Math.min(2 * s.perStroke, (st.store ?? 0) + boiler * h);
  const atEnd = atLimit(graph, g, sgn(along || 1));
  const atTop = atLimit(graph, g, -sgn(along || 1));
  if (st.phase === 'power' && (travelled >= s.stroke - 1e-3 || (atEnd && travelled > 0.5 * s.stroke))) {
    st.phase = 'wait';
  }
  if (st.phase === 'wait' && st.store >= s.perStroke) { st.store -= s.perStroke; st.phase = 'admit'; }
  if (st.phase === 'admit' && (travelled <= 1e-3 || atTop)) st.phase = 'power';
}

// --- Analysis: links, sets, drive, motion, forces --------------------------------------------

function analyse(graph, ropeInfo, sources, h, prev) {
  const st = graph.state, nodes = graph.nodes;
  const problems = [], notes = [];
  const lastTension = (id) => (prev === 'last' ? st.ropes[id]?.tension || 0 : prev.tensions.get(id) || 0);

  // 1. Links → edges between bodies' rates.
  const edges = []; // {u, v, r, eff, kind, uni, ref, parts, cu, cv}
  const locks = []; // {u, h, uni, kind, ref, parts}
  for (const l of graph.links) {
    const ga = graph.partGroup.get(l.a), gb = graph.partGroup.get(l.b);
    if (!ga || !gb) continue;
    if (l.kind === 'lock') {
      for (const g of [ga, gb]) if (movable(g)) locks.push({ u: g.id, h: 1, uni: false, kind: 'bind', parts: [l.a, l.b] });
      continue;
    }
    const okA = movable(ga) || ga.motion === 'ground' || ga.motion === 'jammed';
    const okB = movable(gb) || gb.motion === 'ground' || gb.motion === 'jammed';
    if (!okA || !okB) continue;
    if ((movable(ga) && ga.motion !== 'rotate') || (movable(gb) && gb.motion !== 'rotate')) continue; // racks: not in this release
    let r;
    if (l.kind === 'mesh') {
      if (l.parallel) {
        const sa = sgn(dot(ga.axis, l.axA)) || 1, sb = sgn(dot(gb.axis, l.axA)) || 1;
        r = (-l.ratioMag * sa) / sb;
      } else r = l.ratioMag; // right-angle mesh: the sense is a matter of which side it is set
    } else {
      const sa = sgn(dot(ga.axis, gb.axis)) || 1;
      r = l.ratioMag * (l.crossed ? -1 : 1) * sa;
    }
    const eff = l.kind === 'mesh' ? Math.min(MESH_EFFICIENCY[l.mats[0]] ?? 0.9, MESH_EFFICIENCY[l.mats[1]] ?? 0.9) : BELT_EFFICIENCY;
    if (prev !== 'last' && prev.slipping.has(l)) continue;
    if (movable(ga) && movable(gb)) edges.push({ u: ga.id, v: gb.id, r, eff, kind: l.kind, uni: false, ref: l, parts: [l.a, l.b] });
    else if (movable(ga)) locks.push({ u: ga.id, h: 1, uni: false, kind: l.kind, parts: [l.a, l.b], fixedTo: l.b });
    else if (movable(gb)) locks.push({ u: gb.id, h: 1, uni: false, kind: l.kind, parts: [l.a, l.b], fixedTo: l.a });
  }
  const slackNow = prev === 'last' ? new Set() : prev.slackNow;
  for (const info of ropeInfo.values()) {
    if (!info.active || slackNow.has(info.rope.id)) { info.active = info.active && !slackNow.has(info.rope.id); continue; }
    const ids = [...info.geom.coeff.keys()];
    if (ids.length === 0) continue;
    if (ids.length === 1) {
      locks.push({ u: ids[0], h: info.geom.coeff.get(ids[0]), uni: true, kind: 'rope', ref: info, parts: [info.rope.id] });
    } else if (ids.length === 2) {
      const [a, b] = ids, ca = info.geom.coeff.get(a), cb = info.geom.coeff.get(b);
      edges.push({ u: a, v: b, r: -ca / cb, eff: 1, kind: 'rope', uni: true, ref: info, parts: [info.rope.id], cu: ca, cv: cb });
    } else {
      notes.push(`The ${nameOf(graph.parts, info.rope.id)} joins ${ids.length} moving things; dividing one rope's pull three ways is not solved yet, so it is left out (simplification).`);
      info.active = false;
    }
  }

  // 2. Connected sets, rooted at a driven body where there is one.
  const adj = new Map();
  for (const e of edges) {
    if (!adj.has(e.u)) adj.set(e.u, []);
    if (!adj.has(e.v)) adj.set(e.v, []);
    adj.get(e.u).push(e); adj.get(e.v).push(e);
  }
  const driven = new Set(sources.filter((s) => movable(s.g)).map((s) => s.g.id));
  const order = [...nodes.values()].filter(movable).map((g) => g.id);
  order.sort((a, b) => (driven.has(b) ? 1 : 0) - (driven.has(a) ? 1 : 0));
  const seen = new Set();
  const comps = [];
  const inComp = new Set();
  for (const root of order) {
    if (seen.has(root)) continue;
    const k = new Map([[root, 1]]), e = new Map([[root, 1]]), parent = new Map(), depth = new Map([[root, 0]]);
    const queue = [root];
    seen.add(root);
    const closers = [];
    const used = new Set();
    while (queue.length) {
      const x = queue.shift();
      for (const ed of adj.get(x) || []) {
        if (used.has(ed)) continue;
        used.add(ed);
        const y = ed.u === x ? ed.v : ed.u;
        const ky = ed.u === x ? ed.r * k.get(x) : Math.abs(ed.r) > 1e-12 ? k.get(x) / ed.r : NaN;
        if (seen.has(y)) { closers.push(ed); continue; }
        if (!Number.isFinite(ky)) { locks.push({ u: y, h: 1, uni: ed.uni, kind: ed.kind, ref: ed.ref, parts: ed.parts }); continue; }
        seen.add(y);
        k.set(y, ky); e.set(y, e.get(x) * ed.eff); parent.set(y, { from: x, edge: ed }); depth.set(y, depth.get(x) + 1);
        queue.push(y);
      }
    }
    for (const id of k.keys()) inComp.add(id);
    comps.push({ root, k, e, parent, depth, closers, locks: [] });
  }
  const compOf = new Map();
  for (const c of comps) for (const id of c.k.keys()) compOf.set(id, c);
  for (const l of locks) compOf.get(l.u)?.locks.push(l);

  // Rope efficiencies along the tree (driver = parent side).
  for (const c of comps) for (const [y, { from, edge }] of c.parent) {
    if (edge.kind !== 'rope') continue;
    const eta = ropeEfficiency(edge.ref.geom, from, y);
    edge.eff = eta;
    c.e.set(y, c.e.get(from) * eta);
  }
  // Propagate updated efficiencies to descendants (breadth-first order is depth order).
  for (const c of comps) {
    const ids = [...c.k.keys()].sort((a, b) => c.depth.get(a) - c.depth.get(b));
    for (const y of ids) { const p = c.parent.get(y); if (p) c.e.set(y, c.e.get(p.from) * p.edge.eff); }
  }

  // 3. Forces on each body.
  const forceOf = new Map(); // id → {act, R, oneway:[{dir, mag, out}], src:[]}
  const pointLoads = new Map(); // group id → [{F (vector), at}] for frame loads and journal N
  const pushLoad = (gid, F, at) => { if (!pointLoads.has(gid)) pointLoads.set(gid, []); pointLoads.get(gid).push({ F, at }); };
  for (const id of inComp) {
    const g = nodes.get(id);
    const f = { act: 0, R: 0, oneway: [], src: [] };
    if (g.motion !== 'virtual') {
      // gravity
      for (const pid of g.parts) {
        const p = graph.parts.get(pid), m = p.def.mass_kg || 0;
        if (!m) continue;
        const pose = partPose(graph, pid);
        f.act += dot({ x: 0, y: -m * G, z: 0 }, pointJacobian(g, massPoint(p.def, pose.pos, pose.quat), graph));
      }
      outputLoads(graph, g, f);
    }
    forceOf.set(id, f);
  }
  // Rope pulls on bodies (for journal friction and frame loads), from the last known tensions.
  for (const info of ropeInfo.values()) {
    const T = info.active ? lastTension(info.rope.id) : 0;
    if (!(T > 0)) continue;
    const { pts, segs } = info.geom;
    pts.forEach((p, i) => {
      if (!p.g) return;
      let F = { x: 0, y: 0, z: 0 };
      if (segs[i - 1]?.e) F = add(F, scale(segs[i - 1].e, -T));
      if (segs[i]?.e) F = add(F, scale(segs[i].e, T));
      pushLoad(p.g.id, F, p.pos);
    });
  }

  // Sources.
  for (const s of sources) {
    if (!movable(s.g) || !inComp.has(s.g.id)) {
      if (s.g && !movable(s.g) && s.src.kind) notes.push(`The ${s.src.kind} on ${s.src.at} is on something that cannot move.`);
      continue;
    }
    s.comp = compOf.get(s.g.id);
  }

  // Journal friction: μ·N·r at each bearing or pivot, N from weight, rope pulls and pushes.
  for (const id of inComp) {
    const g = nodes.get(id);
    if (g.motion !== 'rotate') continue;
    let F = { x: 0, y: -g.mass * G, z: 0 };
    for (const l of pointLoads.get(id) || []) F = add(F, l.F);
    for (const s of sources) if (s.g === g && !s.src.turning && s.src.force_N) F = add(F, scale(norm(s.src.dir || { x: 0, y: -1, z: 0 }), s.src.force_N));
    const N = len(F);
    let r = 0;
    for (const pid of g.parts) r = Math.max(r, graph.parts.get(pid).def.journal_m || 0);
    if (!r) r = g.support.includes('bearing') ? DEFAULT_JOURNAL_M : DEFAULT_PIN_M;
    const supDef = g.supportParts?.length ? graph.parts.get(g.supportParts[0])?.def : null;
    forceOf.get(id).R += journalMu(supDef) * N * r;
  }

  // Sliding friction: μ·N on a sledge or slide along its track (μ from the track, wet or dry).
  for (const id of inComp) {
    const g = nodes.get(id);
    if (g.motion !== 'linear' || !g.support.includes('slider')) continue;
    const sup = graph.parts.get(g.supportParts?.[0]);
    const mu = sup ? (sup.item.wet ? sup.def.mu_wet : sup.def.mu_dry) ?? sup.def.mu_slide ?? 0 : 0;
    if (!(mu > 0)) continue;
    let F = { x: 0, y: -g.mass * G, z: 0 };
    for (const l of pointLoads.get(id) || []) F = add(F, l.F);
    const Nperp = len(sub(F, scale(g.axis, dot(F, g.axis))));
    forceOf.get(id).R += mu * Nperp;
  }

  // 4. Each set: direction, drive, motion.
  const slipping = prev === 'last' ? new Set() : prev.slipping;
  const extra = prev === 'last' ? new Map() : prev.extra;
  const tensions = new Map();
  const newSlack = new Set(slackNow);
  const newSlip = new Set(slipping);
  let again = false;

  for (const c of comps) {
    const ids = [...c.k.keys()];
    let M = 0;
    for (const id of ids) M += nodes.get(id).inertia * c.k.get(id) ** 2;
    for (const s of sources) if (s.comp === c && s.src.kind === 'weight' && s.st.dropped < s.src.drop_m) {
      const J = s.g.motion === 'virtual' ? 1 : dot(norm(s.src.dir), pointJacobian(s.g, s.point || comNow(graph, s.g), graph));
      M += s.src.mass_kg * (J * c.k.get(s.g.id)) ** 2;
    }
    M = Math.max(M, 1e-6);
    const U0 = (() => {
      let num = 0;
      for (const id of ids) num += nodes.get(id).inertia * c.k.get(id) * (st.v[id] || 0);
      return fin(num / M);
    })();
    c.M = M; c.U0 = U0;

    // Jams: links that close a loop and disagree; locks to the ground.
    let jam = null;
    const holders = []; // unilateral: {h, ref, kind}
    for (const ed of c.closers) {
      const ku = c.k.get(ed.u), kv = c.k.get(ed.v);
      if (ed.kind === 'rope') {
        const hh = ed.cu * ku + ed.cv * kv;
        if (Math.abs(hh) > 1e-6 * (Math.abs(ed.cu * ku) + Math.abs(ed.cv * kv) + 1e-9)) holders.push({ h: hh, ref: ed.ref, kind: 'rope', parts: ed.parts });
        continue;
      }
      const gap = kv - ed.r * ku;
      if (Math.abs(gap) > 1e-6 * (Math.abs(kv) + Math.abs(ed.r * ku) + 1e-9)) jam ||= { ed, why: 'loop' };
    }
    for (const l of c.locks) {
      const hh = l.h * c.k.get(l.u);
      if (Math.abs(hh) < 1e-12) continue;
      if (l.uni) holders.push({ h: hh, ref: l.ref, kind: 'rope', parts: l.parts, u: l.u, coef: l.h });
      else jam ||= { lock: l, why: l.kind === 'bind' ? 'bind' : 'fixed' };
    }
    if (jam) {
      const partIds = jamParts(graph, c, jam);
      const why = jam.why === 'loop'
        ? `These gears form a loop that cannot turn: each would drive the next the wrong way round (${partIds.map((p) => nameOf(graph.parts, p)).join(', ')}).`
        : jam.why === 'bind'
          ? `The ${nameOf(graph.parts, jam.lock.parts[0])} and the ${nameOf(graph.parts, jam.lock.parts[1])} bind, so nothing joined to them can turn.`
          : `The ${nameOf(graph.parts, jam.lock.parts[0])} is geared to something fixed, so it cannot turn.`;
      problems.push({ kind: 'jam', partIds, why, numbers: {} });
      c.U = 0; c.acc = 0; c.locked = true;
    }

    // Generalized forces per body for direction s (in U's sense).
    const srcs = sources.filter((s) => s.comp === c);
    const autoDir = (s) => {
      if (s.st.dir != null && Math.abs(U0) > EPS_V) return s.st.dir;
      if (s.src.dir === 1 || s.src.dir === -1) return s.src.dir;
      if (!s.src.turning && (s.src.kind === 'pull' || s.src.kind === 'hand' || s.src.kind === 'weight' || s.src.kind === 'steam')) return 1;
      const kk = c.k.get(s.g.id);
      const Dp = drive(c, 1, null), Dm = drive(c, -1, null);
      if (Math.abs(Dp - Dm) > 1e-9) return (Dp < Dm ? 1 : -1) * sgn(kk || 1);
      // Nothing to lift: wind in any slack rope on this set, else turn forwards.
      for (const info of ropeInfo.values()) for (const p of info.geom.pts) if (p.windC && c.k.has(p.g?.id)) return sgn(p.windC * c.k.get(p.g.id)) * sgn(kk || 1) || 1;
      return 1;
    };
    const srcGen = new Map(); // s → {gen, perUnit, available, unit}
    const Fof = (id, si) => {
      const f = forceOf.get(id);
      let F = f.act + (extra.get(id) || 0);
      for (const o of f.oneway) if (o.dir === si) F -= o.dir * o.mag;
      return F;
    };
    function drive(cc, s, withSources) {
      let D = 0;
      for (const id of ids) {
        const kk = cc.k.get(id), ee = cc.e.get(id) || 1;
        if (Math.abs(kk) < 1e-15) continue;
        const si = s * sgn(kk);
        let F = Fof(id, si);
        if (withSources) for (const [sx, sg] of withSources) if (sx.g.id === id && sg) F += sg.gen;
        const a = s * kk * F;
        D += a > 0 ? a * ee : a / ee;
        D -= (forceOf.get(id).R * Math.abs(kk)) / ee;
      }
      return D;
    }
    for (const s of srcs) {
      s.dirNow = autoDir(s);
      s.st.dir = s.dirNow;
      srcGen.set(s, sourceGen(graph, s, s.dirNow, st.v[s.g.id] || 0));
    }
    const D = (s) => drive(c, s, srcGen);
    const blocked = (s) => {
      for (const id of ids) {
        const kk = c.k.get(id);
        const g = nodes.get(id);
        if (Math.abs(kk) < 1e-12 || g.motion === 'virtual') continue;
        if (atLimit(graph, g, s * sgn(kk))) return 'limit';
      }
      for (const hd of holders) if (s * hd.h > 0) return hd;
      // two-blocking
      for (const info of ropeInfo.values()) {
        if (!info.active) continue;
        for (const seg of info.geom.segs) {
          if (seg.virtual || seg.len >= MIN_ROPE_SEGMENT_M) continue;
          let rate = 0;
          for (const [gid, cc] of seg.c) if (c.k.has(gid)) rate += cc * c.k.get(gid);
          if (s * rate < -1e-12) return 'limit';
        }
      }
      return null;
    };

    if (!c.locked) {
      let U = U0, acc = 0, dirUsed = sgn(U0);
      if (Math.abs(U0) > EPS_V && !blocked(sgn(U0))) {
        const s = sgn(U0);
        acc = (s * D(s)) / M;
        U = U0 + acc * h;
        if (U * U0 < 0) U = 0;
      } else {
        const Dp = blocked(1) ? -Infinity : D(1), Dm = blocked(-1) ? -Infinity : D(-1);
        if (Dp > 0 && Dp >= Dm) { acc = Dp / M; dirUsed = 1; } else if (Dm > 0) { acc = -Dm / M; dirUsed = -1; } else { acc = 0; dirUsed = 0; }
        U = acc * h;
      }
      // Never explode.
      let cap = Infinity;
      for (const id of ids) {
        const kk = Math.abs(c.k.get(id));
        if (kk > 1e-12) cap = Math.min(cap, V_MAX[nodes.get(id).motion] / kk);
      }
      if (Math.abs(U) > cap) U = sgn(U) * cap;
      c.U = fin(U); c.acc = fin(acc); c.dir = dirUsed;
    }

    // Stall: a source that cannot move its machine its way.
    for (const s of srcs) {
      const sg = srcGen.get(s);
      if (!sg || c.locked) continue;
      if (s.src.kind === 'steam' && s.st.phase !== 'power') continue; // only the power stroke has to win
      const kk = c.k.get(s.g.id);
      const sRoot = s.dirNow * sgn(kk || 1) * (s.src.turning || s.g.motion === 'virtual' ? 1 : sgn(sg.dirSign || 1));
      const moving = c.U * sRoot > EPS_V;
      if (moving) continue;
      const b = blocked(sRoot);
      if (b === 'limit') continue;
      if (b && b.kind === 'rope') {
        problems.push({ kind: 'jam', partIds: [...new Set([...b.parts, ...(s.part ? [s.part.id] : [])])], why: `The ${nameOf(graph.parts, b.parts[0])} is tied fast, so the ${nameOf(graph.parts, s.part?.id ?? s.src.at)} cannot move that way.`, numbers: {} });
        continue;
      }
      if (sg.available <= 0 && !(sg.perUnit > 0)) continue;
      const Ds = D(sRoot);
      if (Ds > 1e-9) continue;
      const per = (sg.perUnit || 0) * Math.abs(kk) * (c.e.get(s.g.id) || 1);
      const shortfall = per > 1e-12 ? -Ds / per : Infinity;
      if (!Number.isFinite(shortfall)) continue;
      const needed = sg.available + shortfall;
      const unit = sg.unit;
      const extraWhy = s.src.kind === 'steam' && s.src.why ? ` ${s.src.why}` : '';
      problems.push({
        kind: 'stall', partIds: [...new Set([s.part?.id ?? s.src.at, ...loadPartsOf(graph, c)])],
        why: `The ${s.src.kind === 'hand' ? `crew of ${s.src.haulers}` : s.src.kind} gives ${fmt(sg.available)} ${unit} but the machine needs ${fmt(needed)} ${unit} to move: ${fmt(shortfall)} ${unit} short.${extraWhy}`,
        numbers: { needed_N: needed, available_N: sg.available, shortfall_N: shortfall, unit },
      });
    }

    // 5. Forces through each link (frictionless), from the motion just found.
    // Forces from the drive alone: a stop at the end of travel is taken as cushioned (ruling; the
    // real engines had spring beams to catch the beam), so it never shows an infinite impact.
    const a = c.locked ? 0 : c.acc;
    const sDir = sgn(c.U) || c.dir || 1;
    const F = new Map();
    for (const id of ids) {
      const kk = c.k.get(id);
      let f = Fof(id, sDir * sgn(kk));
      for (const [sx, sg] of srcGen) if (sx.g.id === id && sg) f += sg.gen;
      F.set(id, f);
    }
    // A holding rope carries the whole static load of its set.
    if (!c.locked && Math.abs(c.U) < EPS_V) {
      for (const hd of holders) {
        let sum = 0;
        for (const id of ids) sum += F.get(id) * c.k.get(id);
        const T = sum / hd.h;
        if (T > 0 && hd.ref) {
          tensions.set(hd.ref.rope.id, Math.max(tensions.get(hd.ref.rope.id) || 0, T));
          hd.ref.tension = T;
          for (const [gid, cc] of hd.ref.geom.coeff) if (c.k.has(gid)) F.set(gid, F.get(gid) - T * cc);
        }
        break;
      }
    }
    // λ through each tree edge, deepest first.
    const sub = new Map(ids.map((id) => [id, nodes.get(id).inertia * c.k.get(id) ** 2 * a - F.get(id) * c.k.get(id)]));
    const byDepth = [...ids].sort((x, y) => c.depth.get(y) - c.depth.get(x));
    for (const y of byDepth) {
      const p = c.parent.get(y);
      if (!p) continue;
      const ky = c.k.get(y);
      const lam = Math.abs(ky) > 1e-12 ? sub.get(y) / ky : 0;
      sub.set(p.from, sub.get(p.from) + sub.get(y));
      const ed = p.edge;
      if (ed.kind === 'rope') {
        const cy = ed.u === y ? ed.cu : ed.cv;
        const T = Math.abs(cy) > 1e-12 ? -lam / cy : 0;
        ed.ref.tension = T;
        tensions.set(ed.ref.rope.id, T);
        // A rope goes slack when it would have to push, unless the set is pressed against an end
        // of travel, whose reaction this sum leaves out.
        const pressed = ids.some((id) => { const gg = nodes.get(id); return gg.motion !== 'virtual' && (atLimit(graph, gg, 1) || atLimit(graph, gg, -1)); });
        if (T < -1e-6 * (1 + Math.abs(lam)) && !pressed && !newSlack.has(ed.ref.rope.id)) { newSlack.add(ed.ref.rope.id); again = true; }
        else if (T > ed.ref.rope.strength_N && !st.broken[ed.ref.rope.id]) {
          st.broken[ed.ref.rope.id] = true;
          st.ropes[ed.ref.rope.id].brokeAt = T;
          ed.ref.active = false;
          newSlack.add(ed.ref.rope.id);
          again = true;
        }
      } else if (ed.kind === 'belt') {
        const l = ed.ref;
        const rc = ed.u === y ? l.ra : l.rb;
        const pullN = Math.abs(lam) / rc;
        const ek = Math.exp(BELT_MU * BELT_WRAP_RAD);
        const max = (2 * l.pretension_N * (ek - 1)) / (ek + 1);
        if (pullN > max && !newSlip.has(l)) {
          newSlip.add(l);
          again = true;
          // While slipping the belt still drags with its full grip (kinetic, ruling: μ unchanged).
          const rp = ed.u === y ? l.rb : l.ra;
          extra.set(y, (extra.get(y) || 0) + sgn(lam) * max * rc);
          extra.set(p.from, (extra.get(p.from) || 0) - sgn(lam) * max * rp * Math.abs(ed.u === y ? 1 / ed.r : ed.r) * sgn(ed.r));
          problems.push({ kind: 'slip', partIds: [l.a, l.b], why: `The belt slips: it would need ${fmt(pullN)} N of pull but can grip only ${fmt(max)} N. Tighten it or lighten the load.`, numbers: { needed_N: pullN, grip_N: max } });
        }
      }
    }
  }

  if (again && (prev === 'last' || (prev.depth ?? 0) < 6)) {
    for (const info of ropeInfo.values()) if (newSlack.has(info.rope.id)) info.active = false;
    return analyse(graph, ropeInfo, sources, h, { tensions, slackNow: newSlack, slipping: newSlip, extra, depth: (prev?.depth ?? 0) + 1 });
  }
  for (const [y, f] of forceOf) f.net = fin(f.act);
  return { comps, inComp, problems, notes, tensions, slackNow: newSlack, slipping: newSlip, extra, forceOf, pointLoads, depth: prev?.depth ?? 0 };
}

// Loads that a machine does useful work against: water raised by a screw or pump, grain ground.
function outputLoads(graph, g, f) {
  for (const pid of g.parts) {
    const p = graph.parts.get(pid), d = p.def;
    if (d.kind === 'screw' && g.motion === 'rotate') {
      // Its lower end in water: borne in a trough of water, or standing in the river (item.inWater).
      const inWater = p.item.inWater === true || graph.joins.some((j) => (j.a === pid || j.b === pid) && j.joint === 'bearing' && graph.parts.get(j.a === pid ? j.b : j.a)?.def.water);
      if (!inWater) continue;
      const lo = portNow(graph, pid, 'lower').pos, hi = portNow(graph, pid, 'upper').pos;
      const H = Math.max(0, hi.y - lo.y);
      const L = len(sub(hi, lo)) || 1;
      if (Math.asin(clamp(H / L, 0, 1)) > ((d.stopAngle_deg ?? 45) * Math.PI) / 180) continue; // too steep: the water runs back [cat archimedes-screw-tube.limits]
      const vol = (d.flow_l_per_rev || 0) / 1000;
      const liftDir = sgn(dot(g.axis, norm(sub(hi, lo)))) * (d.handed ?? 1) || 1;
      // Lifting costs ρ·V·g·H a turn, divided by the screw's efficiency when it has one (water
      // slipping back past the blades: research, 40-50%).
      const eff = d.efficiency > 0 && d.efficiency <= 1 ? d.efficiency : 1;
      f.oneway.push({ dir: liftDir, mag: (RHO_WATER * vol * G * H) / (2 * Math.PI * eff), out: { kind: 'screw', pid, vol, H, eff } });
    }
    if (d.kind === 'pump' && g.motion === 'linear') {
      const A = Math.PI * ((d.pumpBore_m || 0) / 2) ** 2;
      const upDir = sgn(dot(g.axis, UP)) || 1;
      f.oneway.push({ dir: upDir, mag: RHO_WATER * G * A * (d.head_m || 0), out: { kind: 'pump', pid, A, H: d.head_m || 0 } });
    }
    if (d.kind === 'millstone' && g.motion === 'rotate' && p.item.grinding !== false) {
      // A runner stone dragging on its bed: friction torque of a disc on a plane, ⅔·μ·W·R
      // (μ: the part's grinding drag `mu_grind` when it has one, else wood on stone from the
      // catalogue, standing in for stone on grain: FIXTURE). An empty hopper grinds nothing.
      const tau = (2 / 3) * (d.mu_grind ?? MU.woodOnStone) * (d.mass_kg || 0) * G * (d.radius_m || 0.5);
      f.R += tau;
      f.mill = (f.mill || 0) + tau;
    }
  }
  // Rods working a pump barrel (a mine pump at the foot of the shaft): the barrel's bore and head
  // load the rods on their up-stroke, as a pump rod of its own does above.
  if (g.motion === 'linear' && g.support.includes('slider')) {
    for (const sp of g.supportParts || []) {
      const bd = graph.parts.get(sp)?.def;
      if (!(bd?.pumpBore_m > 0)) continue;
      const A = Math.PI * (bd.pumpBore_m / 2) ** 2;
      const upDir = sgn(dot(g.axis, UP)) || 1;
      f.oneway.push({ dir: upDir, mag: RHO_WATER * G * A * (bd.head_m || 0), out: { kind: 'pump', pid: sp, A, H: bd.head_m || 0 } });
    }
  }
}

function jamParts(graph, c, jam) {
  const ids = new Set();
  const addEdgeParts = (ed) => ed.parts.forEach((p) => ids.add(p));
  if (jam.ed) {
    addEdgeParts(jam.ed);
    // the tree paths from both ends to their common ancestor
    let a = jam.ed.u, b = jam.ed.v;
    while (a !== b) {
      if ((c.depth.get(a) ?? 0) >= (c.depth.get(b) ?? 0)) { const p = c.parent.get(a); if (!p) break; addEdgeParts(p.edge); a = p.from; }
      else { const p = c.parent.get(b); if (!p) break; addEdgeParts(p.edge); b = p.from; }
    }
  } else if (jam.lock) jam.lock.parts.forEach((p) => ids.add(p));
  return [...ids];
}

function loadPartsOf(graph, c) {
  const out = [];
  for (const id of c.k.keys()) {
    const g = graph.nodes.get(id);
    for (const pid of g.parts || []) if (['load', 'weight', 'bucket', 'pump', 'screw', 'millstone'].includes(graph.parts.get(pid).def.kind)) out.push(pid);
  }
  return out;
}

// --- Report ---------------------------------------------------------------------------------------

function report(graph, ropeInfo, sources, A, problems, notes) {
  const st = graph.state, nodes = graph.nodes;
  const bodies = {};
  for (const [pid, p] of graph.parts) {
    const g = graph.partGroup.get(pid);
    const pose = partPose(graph, pid);
    const v = g ? st.v[g.id] || 0 : 0;
    const vel = g && movable(g) ? scale(pointJacobian(g, pose.pos, graph), v) : { x: 0, y: 0, z: 0 };
    const f = g ? A.forceOf.get(g.id) : null;
    bodies[pid] = {
      angle: g?.motion === 'rotate' ? fin(st.q[g.id]) : 0,
      omega: g?.motion === 'rotate' ? fin(v) : 0,
      disp: g?.motion === 'linear' ? fin(st.q[g.id]) : 0,
      pos: { x: fin(pose.pos.x), y: fin(pose.pos.y), z: fin(pose.pos.z) },
      quat: { x: fin(pose.quat.x), y: fin(pose.quat.y), z: fin(pose.quat.z), w: fin(pose.quat.w) || 1 },
      vel: { x: fin(vel.x), y: fin(vel.y), z: fin(vel.z) },
      force: fin(f?.net ?? (isRopePart(p) ? ropeInfo.get(pid)?.tension ?? 0 : 0)),
      motion: g?.motion ?? (isRopePart(p) ? 'rope' : 'static'),
    };
  }
  const ropes = {};
  for (const [id, info] of ropeInfo) {
    const vB = graph.virtual.get(`${id}:B`), vA = graph.virtual.get(`${id}:A`);
    ropes[id] = {
      taut: !!info.active, broken: !!info.broken, tension_N: fin(info.active ? Math.max(0, info.tension) : 0),
      slack_m: fin(info.slack), length_m: fin(info.rs.L),
      hauled_m_s: fin(st.v[vB?.id] ?? st.v[vA?.id] ?? 0),
      points: info.geom.pts.filter((p) => p.pos).map((p) => ({ x: fin(p.pos.x), y: fin(p.pos.y), z: fin(p.pos.z) })),
    };
    bodies[id].force = ropes[id].tension_N;
  }

  // Outputs: the heaviest load's rise, water lifted, useful power.
  let lift = 0, heaviest = -1, flow = 0, work = 0;
  for (const g of graph.groups) {
    if (!movable(g)) continue;
    const v = st.v[g.id] || 0;
    const f = A.forceOf.get(g.id);
    for (const pid of g.parts) {
      const d = graph.parts.get(pid).def;
      if (d.kind === 'load' || d.kind === 'bucket') {
        const vy = dot(pointJacobian(g, partPose(graph, pid).pos, graph), UP) * v;
        if ((d.mass_kg || 0) > heaviest) { heaviest = d.mass_kg || 0; lift = vy; }
        if (vy > 0) work += (d.mass_kg || 0) * G * vy;
      }
    }
    for (const o of f?.oneway || []) {
      if (sgn(v) !== o.dir) continue;
      if (o.out.kind === 'screw') { const rev = Math.abs(v) / (2 * Math.PI); flow += o.out.vol * 1000 * rev; work += o.mag * (o.out.eff ?? 1) * Math.abs(v); }
      if (o.out.kind === 'pump') { flow += o.out.A * Math.abs(v) * 1000; work += o.mag * Math.abs(v); }
    }
    if (f?.mill) work += f.mill * Math.abs(v);
  }

  // Frames that tip.
  tipCheck(graph, ropeInfo, sources, A, problems);

  // Hanging loads whose ropes lead nowhere fall: point at why.
  for (const g of graph.groups) {
    if (!g.hanging || g.rests) continue;
    const held = [...ropeInfo.values()].some((info) => info.active && info.geom.coeff.has(g.id) && [...info.geom.coeff.keys()].some((id) => id !== g.id)) ||
      [...ropeInfo.values()].some((info) => info.active && info.geom.coeff.size === 1 && info.geom.coeff.has(g.id));
    const freeHeld = sources.some((s) => s.g?.motion === 'virtual');
    if (!held && !freeHeld && (st.v[g.id] || 0) < -1e-3) problems.push({ kind: 'unsupported', partIds: [...g.parts], why: `Nothing holds up the ${nameOf(graph.parts, g.parts[0])}: its rope is not tied to anything that can take its weight.`, numbers: {} });
  }

  // De-duplicate.
  const seen = new Set();
  const uniq = [];
  for (const p of problems) {
    const key = `${p.kind}|${[...p.partIds].sort().join(',')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const [k, v] of Object.entries(p.numbers || {})) if (typeof v === 'number') p.numbers[k] = fin(v);
    uniq.push(p);
  }
  return {
    bodies,
    outputs: { lift_m_s: fin(lift), flow_l_s: fin(flow), work_W: fin(work) },
    problems: uniq,
    ropes,
    sources: sources.map((s) => ({ kind: s.src.kind, at: s.src.at, port: s.src.port ?? null, end: s.src.end ?? null, phase: s.st.phase, dir: s.st.dir ?? 1, store_kg: fin(s.st.store ?? 0) })),
    components: A.comps.map((c) => ({ root: c.root, ratios: Object.fromEntries([...c.k].map(([id, k]) => [id, fin(k)])), locked: !!c.locked, moving: Math.abs(c.U) > EPS_V })),
    partBody: Object.fromEntries([...graph.partGroup].map(([pid, g]) => [pid, g.id])),
    notes: [...new Set(notes)],
    t: fin(st.t),
  };
}
const isRopePart = (p) => p.def.kind === 'rope' || p.def.kind === 'chain';

function tipCheck(graph, ropeInfo, sources, A, problems) {
  for (const g of graph.groups) {
    if (g.motion !== 'ground') continue;
    const ps = g.parts.map((pid) => graph.parts.get(pid));
    if (ps.some((p) => p.item.fixed === true)) continue; // bolted down
    const resting = ps.filter((p) => p.item.on != null);
    if (!resting.length) continue;
    // Base: the footprint of the resting parts at their lowest level.
    let minY = Infinity;
    const boxes = resting.map((p) => {
      const hh = rotatedHalf(scale(p.def.size || { x: 0.1, y: 0.1, z: 0.1 }, 0.5), p.quat0);
      minY = Math.min(minY, p.pos0.y - hh.y);
      return { p, hh };
    });
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const { p, hh } of boxes) {
      if (p.pos0.y - hh.y > minY + 0.05) continue;
      x0 = Math.min(x0, p.pos0.x - hh.x); x1 = Math.max(x1, p.pos0.x + hh.x);
      z0 = Math.min(z0, p.pos0.z - hh.z); z1 = Math.max(z1, p.pos0.z + hh.z);
    }
    const forces = [];
    for (const p of ps) if (p.def.mass_kg) forces.push({ F: { x: 0, y: -p.def.mass_kg * G, z: 0 }, at: massPoint(p.def, p.pos0, p.quat0) });
    // Ropes pulling on it.
    for (const info of ropeInfo.values()) {
      const T = info.active ? Math.max(0, info.tension) : 0;
      if (!(T > 0)) continue;
      info.geom.pts.forEach((pt, i) => {
        if (pt.g !== g) return;
        let F = { x: 0, y: 0, z: 0 };
        if (info.geom.segs[i - 1]?.e) F = add(F, scale(info.geom.segs[i - 1].e, -T));
        if (info.geom.segs[i]?.e) F = add(F, scale(info.geom.segs[i].e, T));
        forces.push({ F, at: pt.pos });
      });
    }
    // Bodies turning or sliding on it pass down their weight (and the loads on them).
    // Shared equally between its bearings, each at its own seat (ruling: statically simple).
    for (const m of graph.groups) {
      if (!movable(m) || !(m.supportParts || []).some((pid) => g.parts.includes(pid))) continue;
      let F = { x: 0, y: -m.mass * G, z: 0 };
      for (const l of A.pointLoads.get(m.id) || []) F = add(F, l.F);
      const pts = m.supportPoints || [{ part: m.supportParts[0], pos: m.pivot }];
      for (const sp of pts) if (g.parts.includes(sp.part)) forces.push({ F: scale(F, 1 / pts.length), at: sp.pos });
    }
    let V = 0, Mx = 0, Mz = 0;
    const c = { x: (x0 + x1) / 2, y: minY, z: (z0 + z1) / 2 };
    for (const { F, at } of forces) {
      V += F.y;
      const r = sub(at, c);
      const m = cross(r, F);
      Mx += m.x; Mz += m.z;
    }
    const N = -V;
    if (!(N > 1e-6)) continue;
    const px = c.x - Mz / N, pz = c.z + Mx / N;
    const out = px < x0 - 1e-6 || px > x1 + 1e-6 || pz < z0 - 1e-6 || pz > z1 + 1e-6;
    if (out) {
      const over = Math.max(x0 - px, px - x1, z0 - pz, pz - z1);
      problems.push({ kind: 'tip', partIds: [...g.parts], why: `The ${nameOf(graph.parts, g.parts[0])} tips over: the weight it carries acts ${fmt(over)} m outside its base. Widen the base, move the load in, or weigh down the far side.`, numbers: { outside_m: fin(over) } });
    }
  }
}
