// Recognising known machines in what the player built.
//
//   recognise(graph, solveResult, {machines}) → [{machineId, name, confidence, card, numbers, partIds}]
//   recogniseAll(...) → {working: [...], failing: [{...match, problems, why}]}
//
// `machines` are the catalogue's records (parts.json `machines`, from parts-catalogue.json): each
// pattern names roles (which catalogue parts can fill them), relations between roles, and
// conditions in words. A match follows the connections, never the positions, so the player's
// own arrangement counts; positions are read only to work out a condition the words ask for
// (which side of the pivot the load is on, how steep a screw is) and the numbers reported. A
// part fills a role when its id, its catalogue ids, or its `like` is in the role's list.
// A machine is named only when it works: none of its parts jammed, stalled, unsupported, broken,
// slack, slipping or tipping, and its conditions met. The rest come back as `failing`, with the
// problems that point at why.
import { portNow, partPose, portOf, radiusOf } from './mech/graph.js';
import { sub, dot, len, norm } from './vec.js';

const BAD = new Set(['jam', 'stall', 'unsupported', 'overload', 'slack', 'slip', 'tip']);
const SEARCH_LIMIT = 20000;
// A more exact name hides a more general one over the same parts.
const SPECIAL = {
  shaduf: ['lever-class-1', 'lever-class-2', 'lever-class-3'],
  windlass: ['wheel-and-axle'],
  capstan: ['wheel-and-axle', 'windlass'],
  'block-and-tackle': ['pulley-fixed', 'pulley-moving'],
  'treadwheel-crane': ['wheel-and-axle', 'windlass', 'block-and-tackle', 'pulley-fixed', 'pulley-moving'],
  'water-mill': ['gear-train'],
  windmill: ['gear-train'],
  'beam-engine-atmospheric': ['lever-class-1'],
  'watt-engine': ['lever-class-1', 'beam-engine-atmospheric'],
  'archimedes-screw': ['wheel-and-axle'],
  'rack-and-pinion': ['gear-train'],
  'worm-drive': ['gear-train'],
};
const EFFORT_KINDS = new Set(['pull', 'hand', 'crank', 'weight']);
// Parts a role also takes, beyond the catalogue's list, each with its research. The Vitruvian
// mill's "horizontal toothed wheel" is a spur cog wheel (the guided mill's 36-cog wheel,
// workshops-ancient research), as well as the lantern the catalogue names.
const ROLE_ALSO = { 'water-mill': { pinion: ['spur-gear-wood'] } };

export function recognise(graph, res, opts = {}) {
  return recogniseAll(graph, res, opts).working;
}

export function recogniseAll(graph, res, opts = {}) {
  const machines = opts.machines ?? graph?.machines ?? [];
  if (!graph || !res || !Array.isArray(machines) || !machines.length) return { working: [], failing: [] };
  const ctx = context(graph, res);
  const working = [], failing = [];
  for (const m of machines) {
    if (!m?.pattern?.roles) continue;
    const hit = matchMachine(ctx, m);
    if (!hit) continue;
    const ids = new Set();
    for (const pid of hit.partIds) for (const q of ctx.bodyParts(pid)) ids.add(q);
    const problems = (res.problems || []).filter((p) => BAD.has(p.kind) && p.partIds.some((id) => ids.has(id)));
    const out = { machineId: m.id, name: m.name, confidence: hit.confidence, card: m.card ?? null, numbers: hit.numbers, partIds: hit.partIds };
    if (problems.length || hit.fail) failing.push({ ...out, problems, why: hit.fail || problems.map((p) => p.why).join(' ') });
    else working.push(out);
  }
  // Prefer the exact name.
  const keep = working.filter((g) => !working.some((s) => s !== g && (SPECIAL[s.machineId] || []).includes(g.machineId) && overlap(s.partIds, g.partIds)));
  return { working: keep, failing };
}

const overlap = (a, b) => b.some((x) => a.includes(x));

// --- The build as the matcher sees it ---------------------------------------------------------

function context(graph, res) {
  const parts = new Map();
  for (const [id, p] of graph.parts) {
    const ids = new Set([p.item.defId, p.def.id, ...(p.def.catalogueIds || []), p.def.like].filter(Boolean));
    parts.set(id, { id, p, ids, real: true, rope: p.def.kind === 'rope' || p.def.kind === 'chain' });
  }
  const pseudo = [];
  (res.sources || []).forEach((s, i) => {
    if (EFFORT_KINDS.has(s.kind)) pseudo.push({ id: `@player${i}`, ids: new Set(['player']), src: s, real: false });
    if (s.kind === 'water') pseudo.push({ id: `@stream${i}`, ids: new Set(['stream']), src: s, real: false });
  });
  pseudo.push({ id: '@ground', ids: new Set(['ground']), real: false });
  const joins = graph.joins || [];
  const pair = new Map();
  for (const j of joins) {
    for (const [a, b] of [[j.a, j.b], [j.b, j.a]]) {
      const k = `${a}|${b}`;
      if (!pair.has(k)) pair.set(k, new Set());
      pair.get(k).add(j.joint);
    }
  }
  const ropeContacts = new Map(graph.ropes.map((r) => [r.id, r.contacts]));
  const groupOf = (pid) => graph.partGroup.get(pid) || null;
  const bodyParts = (pid) => groupOf(pid)?.parts || [pid];
  const sameBody = (a, b) => !!groupOf(a) && groupOf(a) === groupOf(b);
  const inBody = (pid, bodyPid) => pid === bodyPid || sameBody(pid, bodyPid);
  const compRatio = new Map();
  for (const c of res.components || []) for (const [gid, k] of Object.entries(c.ratios || {})) compRatio.set(gid, { comp: c, k });
  return {
    graph, res, parts, pseudo, pair, ropeContacts, groupOf, bodyParts, sameBody, inBody, compRatio,
    joined: (a, b, kinds) => { const s = pair.get(`${a}|${b}`); return !!s && (!kinds || kinds.some((k) => s.has(k))); },
    ropeOn: (rope, pid, kinds) => (ropeContacts.get(rope) || []).some((c) => (!kinds || kinds.includes(c.kind)) && inBody(c.part, pid)),
    ropesTouching: (pid) => graph.ropes.filter((r) => r.contacts.some((c) => inBody(c.part, pid))),
  };
}

function nodesFor(ctx, list) {
  const want = (list || []).map((e) => String(e).split(/[\s(]/)[0]).filter(Boolean);
  const out = [];
  const any = want.includes('any');
  for (const n of ctx.parts.values()) {
    if (any && !n.rope) { out.push(n); continue; }
    if (want.some((w) => n.ids.has(w))) out.push(n);
    else if ((want.includes('stream') || want.includes('sump')) && n.p.def.water) out.push(n);
  }
  for (const n of ctx.pseudo) if (want.some((w) => n.ids.has(w)) || (any && n.ids.has('player'))) out.push(n);
  return out;
}

// --- Relations (the catalogue's vocabulary) ----------------------------------------------------

function sourceAtBody(ctx, src, pid) {
  if (!src) return false;
  if (ctx.parts.get(src.at)?.rope) return ctx.ropeOn(src.at, pid);
  return ctx.inBody(src.at, pid);
}
const supportedBy = (ctx, a, b, kinds) => {
  const g = ctx.groupOf(a);
  if (!g?.supportParts) return false;
  return g.supportParts.some((sp, i) => ctx.inBody(sp, b) && (!kinds || kinds.includes(g.support[i])));
};
const sameComponent = (ctx, a, b) => {
  const ga = ctx.groupOf(a)?.id, gb = ctx.groupOf(b)?.id;
  if (!ga || !gb) return false;
  if (ga === gb) return true;
  const ra = ctx.compRatio.get(ga), rb = ctx.compRatio.get(gb);
  return !!ra && !!rb && ra.comp === rb.comp && Math.abs(ra.k) > 1e-9 && Math.abs(rb.k) > 1e-9;
};
const ropeBetween = (ctx, a, b) => ctx.graph.ropes.some((r) => ctx.ropeOn(r.id, a) && ctx.ropeOn(r.id, b));

function pipePath(ctx, a, b, via) {
  const seen = new Set([a]);
  const q = [[a, false]];
  while (q.length) {
    const [x, passed] = q.shift();
    for (const j of ctx.graph.joins) {
      if (j.joint !== 'pipe' || (j.a !== x && j.b !== x)) continue;
      const y = j.a === x ? j.b : j.a;
      const p2 = passed || (via && y === via);
      if (y === b && (!via || passed)) return true;
      if (!seen.has(y)) { seen.add(y); q.push([y, p2]); }
    }
  }
  return false;
}

/** Does relation `rel` hold from node A to node B? `roles` maps role → node for "via" roles. */
function relation(ctx, rel, A, B, roles) {
  const a = A.id, b = B.id;
  const real = A.real && B.real;
  switch (rel) {
    case 'hinge':
      return real && (ctx.joined(a, b, ['fulcrum', 'hinge']) || supportedBy(ctx, a, b, ['fulcrum', 'hinge']));
    case 'hinge-or-rest':
      return real ? relation(ctx, 'hinge', A, B, roles) || relation(ctx, 'rest-on', A, B, roles) : B.id === '@ground';
    case 'rest-on':
      if (!A.real) return false;
      return B.id === '@ground' ? A.p.item.on != null : ctx.joined(a, b, ['rest-on']) || A.p.item.on === b;
    case 'keyed-to':
    case 'fixed-to':
      return real && (ctx.sameBody(a, b) || supportedBy(ctx, a, b, ['bearing']) || ctx.joined(a, b, ['fixed', 'axle', 'crank', 'bolt', 'peg']));
    case 'axle-end-in':
      return real && (supportedBy(ctx, a, b, ['bearing']) || ctx.joined(a, b, ['bearing']));
    case 'wrapped-on':
      return real && A.rope && ctx.ropeOn(a, b, ['attach']) && ctx.bodyParts(b).some((pid) => radiusOf(ctx.parts.get(pid).p.def) > 0);
    case 'over':
    case 'reeved-through':
      return real && A.rope && (ctx.ropeContacts.get(a) || []).some((c) => c.kind === 'over' && c.part === b);
    case 'under':
      return relation(ctx, 'over', A, B, roles) && ctx.groupOf(b)?.motion === 'linear';
    case 'anchored-to':
      return real && A.rope && ctx.ropeOn(a, b, ['attach']);
    case 'hung-from':
      if (!real) return false;
      if (B.rope) return ctx.ropeOn(b, a, ['attach']);
      return (ctx.sameBody(a, b) && ctx.groupOf(a)?.motion === 'linear') || ropeBetween(ctx, a, b);
    case 'attached-or-resting':
      return real && (ctx.sameBody(a, b) || ropeBetween(ctx, a, b) || relation(ctx, 'rest-on', A, B, roles));
    case 'applied-to':
      if (A.src) return sourceAtBody(ctx, A.src, b);
      if (!real) return false;
      return A.rope ? ctx.ropeOn(a, b) : ctx.sameBody(a, b) || ropeBetween(ctx, a, b);
    case 'mesh':
    case 'mesh-nut':
      return real && ctx.joined(a, b, ['mesh']);
    case 'mesh-chain':
      if (!real) return false;
      if (a === b) return ctx.graph.joins.some((j) => j.joint === 'mesh' && (j.a === a || j.b === a));
      return ctx.joined(a, b, ['mesh']);
    case 'slider':
      return real && (ctx.joined(a, b, ['slider']) || supportedBy(ctx, a, b, ['slider']));
    case 'drives':
    case 'turns':
      if (A.src) return sourceAtBody(ctx, A.src, b) || [...ctx.compRatio.keys()].length > 0 && sameComponentSrc(ctx, A.src, b);
      return real && (ctx.sameBody(a, b) || sameComponent(ctx, a, b) || ctx.joined(a, b));
    case 'feeds':
      if (A.src) return sourceAtBody(ctx, A.src, b);
      return real && ctx.joined(a, b);
    case 'lower-end-in':
      return real && (ctx.joined(a, b) || (B.p.def.water && ctx.joined(a, b, ['bearing'])));
    case 'chain-or-rope':
      return real && ropeBetween(ctx, a, b);
    case 'linked-to':
      return real && (ropeBetween(ctx, a, b) || ctx.joined(a, b) || ctx.sameBody(a, b));
    case 'around':
      return real && (ctx.joined(a, b) || ctx.graph.links.some((l) => l.kind === 'belt' && (l.a === b || l.b === b)));
    case 'pipe':
      return real && (ctx.joined(a, b, ['pipe']) || pipePath(ctx, a, b, null));
    default:
      if (rel.startsWith('pipe-via-')) {
        const via = roles[rel.slice('pipe-via-'.length)];
        return real && pipePath(ctx, a, b, via?.real ? via.id : null);
      }
      // A relation this matcher does not know: hold it to "directly joined" (cautious).
      return real && (ctx.joined(a, b) || ctx.sameBody(a, b) || ropeBetween(ctx, a, b));
  }
}
function sameComponentSrc(ctx, src, pid) {
  const at = ctx.parts.get(src.at)?.rope ? null : src.at;
  return at ? sameComponent(ctx, at, pid) : false;
}

// Role names in relations can carry a qualifier ("pole-short-end", "rope-or-lower-block").
function resolveRole(name, roles) {
  if (roles[name] !== undefined) return [name];
  for (const suf of ['-short-end', '-long-end', '-other-end', '-and-foot']) if (name.endsWith(suf) && roles[name.slice(0, -suf.length)] !== undefined) return [name.slice(0, -suf.length)];
  if (name.includes('-or-')) {
    const alts = name.split('-or-').map((s) => s.replace(/^lower-block$/, 'lower')).filter((s) => roles[s] !== undefined);
    if (alts.length) return alts;
  }
  return null;
}

// --- Matching -------------------------------------------------------------------------------------

function matchMachine(ctx, m) {
  const also = ROLE_ALSO[m.id] || {};
  const roles = Object.fromEntries(Object.entries(m.pattern.roles).map(([r, list]) => [r, [...list, ...(also[r] || [])]]));
  const names = Object.keys(roles);
  const cands = {};
  for (const r of names) {
    cands[r] = nodesFor(ctx, roles[r]);
    if (!cands[r].length) return null;
  }
  let unresolved = 0;
  const rels = [];
  for (const [ra, rel, rb] of m.pattern.relations || []) {
    const A = resolveRole(ra, roles), B = resolveRole(rb, roles);
    if (!A || !B) { unresolved++; continue; }
    rels.push({ A, B, rel });
  }
  const order = [...names].sort((x, y) => cands[x].length - cands[y].length);
  const assign = {};
  const used = new Set();
  let steps = 0;
  let found = null;
  const ok = (r) => rels.every(({ A, B, rel }) => {
    const as = A.filter((x) => assign[x]), bs = B.filter((x) => assign[x]);
    if (!A.includes(r) && !B.includes(r)) return true;
    if (as.length < A.length && A.length === 1) return true;
    if (bs.length < B.length && B.length === 1) return true;
    if (!as.length || !bs.length) return true;
    return as.some((x) => bs.some((y) => relation(ctx, rel, assign[x], assign[y], assign)));
  });
  const check = CONDITIONS[m.id];
  const dfs = (i) => {
    if (found || ++steps > SEARCH_LIMIT) return;
    if (i === order.length) {
      const res = check ? check(ctx, assign) : { ok: true, numbers: {} };
      if (res.ok || res.fail) found = { assign: { ...assign }, ...res };
      return;
    }
    const r = order[i];
    for (const n of cands[r]) {
      if (n.real && used.has(n.id)) continue;
      assign[r] = n;
      if (n.real) used.add(n.id);
      if (ok(r)) dfs(i + 1);
      if (n.real) used.delete(n.id);
      delete assign[r];
      if (found) return;
    }
  };
  dfs(0);
  if (!found) return null;
  const partIds = [...new Set(Object.values(found.assign).filter((n) => n.real).map((n) => n.id))];
  // Confidence: lower when part of the pattern could not be checked, or the machine was not run.
  let confidence = unresolved ? 0.7 : 1;
  const driven = (ctx.res.sources || []).some((s) => partIds.some((pid) => sourceAtBody(ctx, s, pid) || (ctx.parts.get(s.at)?.real && !ctx.parts.get(s.at).rope && sameComponent(ctx, s.at, pid))));
  if (!driven) confidence *= 0.8;
  return { partIds, numbers: found.numbers || {}, confidence, fail: found.ok ? null : found.fail };
}

// --- Conditions and numbers, machine by machine ---------------------------------------------------

const posOf = (ctx, pid, port) => (port && portOf(ctx.parts.get(pid)?.p.def, port) ? portNow(ctx.graph, pid, port).pos : partPose(ctx.graph, pid).pos);
const LOADISH = new Set(['load', 'bucket', 'weight', 'pump']);

/** Pivot, load points and effort points along a lever's bar. */
function leverPoints(ctx, barId) {
  const g = ctx.groupOf(barId);
  if (!g || g.motion !== 'rotate') return null;
  const pivot = g.pivot;
  const bp = ctx.parts.get(barId).p;
  const axis = norm(sub(posOf(ctx, barId, 'eye1'), posOf(ctx, barId, 'eye0')), { x: 1, y: 0, z: 0 });
  const efforts = [], loads = [], weights = [];
  for (const s of ctx.res.sources || []) {
    if (!EFFORT_KINDS.has(s.kind) || s.kind === 'crank') continue;
    const sp = ctx.parts.get(s.at);
    if (!sp) continue;
    if (sp.rope) { for (const c of ctx.ropeContacts.get(s.at) || []) if (ctx.inBody(c.part, barId)) efforts.push(posOf(ctx, c.part, c.port)); }
    else if (ctx.inBody(s.at, barId)) efforts.push(posOf(ctx, s.at, s.port));
  }
  for (const r of ctx.ropesTouching(barId)) {
    const onBar = r.contacts.filter((c) => ctx.inBody(c.part, barId));
    const others = r.contacts.filter((c) => !ctx.inBody(c.part, barId));
    const pulled = (ctx.res.sources || []).some((s) => s.at === r.id);
    for (const c of onBar) {
      const pt = posOf(ctx, c.part, c.port);
      if (pulled) efforts.push(pt);
      else if (others.some((o) => LOADISH.has(ctx.parts.get(o.part)?.p.def.kind))) loads.push(pt);
    }
  }
  for (const pid of g.parts) {
    if (pid === barId) continue;
    const k = ctx.parts.get(pid).p.def.kind;
    if (k === 'weight') weights.push(partPose(ctx.graph, pid).pos);
    else if (LOADISH.has(k)) loads.push(partPose(ctx.graph, pid).pos);
  }
  const along = (pt) => dot(sub(pt, pivot), axis);
  return { pivot, axis, efforts: efforts.map(along), loads: loads.map(along), weights: weights.map(along), bar: bp };
}

function leverClass(ctx, barId) {
  const lp = leverPoints(ctx, barId);
  if (!lp) return null;
  let { efforts, loads } = lp;
  if (!efforts.length && lp.weights.length) efforts = lp.weights; // a counterweight does the work
  else loads = loads.concat(lp.weights);
  if (!efforts.length || !loads.length) return null;
  const e = efforts[0];
  const l = loads.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), loads[0]);
  if (Math.abs(e) < 1e-6 || Math.abs(l) < 1e-6) return null;
  const cls = e * l < 0 ? 1 : Math.abs(l) < Math.abs(e) ? 2 : 3;
  return { cls, advantage: Math.abs(e) / Math.abs(l), effortArm_m: Math.abs(e), loadArm_m: Math.abs(l) };
}
const leverCheck = (want) => (ctx, a) => {
  const lc = leverClass(ctx, a.bar.id);
  if (!lc || lc.cls !== want) return { ok: false };
  return { ok: true, numbers: { advantage: lc.advantage, effortArm_m: lc.effortArm_m, loadArm_m: lc.loadArm_m } };
};

// Rope parts holding a moving body: a sheave passed under it counts two, a rope tied to it one.
function partsHolding(ctx, rope, bodyPid) {
  let n = 0;
  for (const c of ctx.ropeContacts.get(rope) || []) if (ctx.inBody(c.part, bodyPid)) n += c.kind === 'over' ? 2 : 1;
  return n;
}
const moving = (ctx, pid) => ctx.groupOf(pid)?.motion === 'linear' || ctx.groupOf(pid)?.motion === 'rotate';
const fixedThing = (ctx, pid) => ['ground', 'static', 'rest'].includes(ctx.groupOf(pid)?.motion) || !ctx.groupOf(pid);

function wheelRadius(ctx, pid) {
  const d = ctx.parts.get(pid).p.def;
  return d.radius_m || d.pitchRadius_m || 0;
}
function drumRadius(ctx, ropeId, bodyPid) {
  for (const c of ctx.ropeContacts.get(ropeId) || []) if (c.kind === 'attach' && ctx.inBody(c.part, bodyPid)) {
    const r = wheelRadius(ctx, c.part);
    if (r > 0) return r;
  }
  return 0;
}

const CONDITIONS = {
  'lever-class-1': leverCheck(1),
  'lever-class-2': leverCheck(2),
  'lever-class-3': leverCheck(3),
  'wheel-and-axle': (ctx, a) => {
    const R = wheelRadius(ctx, a.big.id), r = drumRadius(ctx, a.rope.id, a.axle.id);
    return R > r && r > 0 ? { ok: true, numbers: { advantage: R / r } } : { ok: false };
  },
  windlass: (ctx, a) => {
    const R = wheelRadius(ctx, a.handle.id), r = drumRadius(ctx, a.rope.id, a.drum.id);
    const g = ctx.groupOf(a.drum.id);
    if (!(R > 0 && r > 0) || g?.motion !== 'rotate') return { ok: false };
    if (Math.abs(g.axis.y) > 0.7) return { ok: false }; // "drum axis roughly horizontal"
    return { ok: true, numbers: { advantage: R / r } };
  },
  capstan: (ctx, a) => {
    const g = ctx.groupOf(a.drum.id);
    if (g?.motion !== 'rotate' || Math.abs(g.axis.y) < 0.7) return { ok: false }; // upright drum
    const r = drumRadius(ctx, a.rope.id, a.drum.id) || wheelRadius(ctx, a.drum.id);
    const L = ctx.parts.get(a.bars.id).p.def.size?.x || 0;
    return r > 0 ? { ok: true, numbers: { advantage: L / 2 / r } } : { ok: false };
  },
  'pulley-fixed': (ctx, a) => {
    if (moving(ctx, a.sheave.id) && ctx.groupOf(a.sheave.id)?.motion === 'linear') return { ok: false };
    return { ok: true, numbers: { advantage: 1 } };
  },
  'pulley-moving': (ctx, a) => {
    if (ctx.groupOf(a.sheave.id)?.motion !== 'linear') return { ok: false };
    const n = partsHolding(ctx, a.rope.id, a.sheave.id);
    return n === 2 ? { ok: true, numbers: { advantage: 2 } } : { ok: false };
  },
  'block-and-tackle': (ctx, a) => {
    if (ctx.groupOf(a.lower.id)?.motion !== 'linear' || !fixedThing(ctx, a.upper.id)) return { ok: false };
    const n = partsHolding(ctx, a.rope.id, a.lower.id);
    return n >= 2 ? { ok: true, numbers: { advantage: n, ropeParts: n } } : { ok: false };
  },
  'gear-train': (ctx, a) => {
    // Gears joined by working meshes, from the driven one.
    const start = a.gears.id;
    const seen = new Map([[start, 0]]);
    const q = [start];
    while (q.length) {
      const x = q.shift();
      for (const j of ctx.graph.joins) {
        if (j.joint !== 'mesh' || (j.a !== x && j.b !== x)) continue;
        const y = j.a === x ? j.b : j.a;
        if (!seen.has(y)) { seen.set(y, seen.get(x) + 1); q.push(y); }
      }
    }
    if (seen.size < 2) return { ok: false };
    const gearIds = [...seen.keys()];
    const kOf = (pid) => ctx.compRatio.get(ctx.groupOf(pid)?.id)?.k;
    const drivenGear = gearIds.find((pid) => (ctx.res.sources || []).some((s) => ctx.inBody(s.at, pid))) ?? start;
    const far = gearIds.reduce((best, pid) => (Math.abs(Math.log(Math.abs(kOf(pid) || 1))) > Math.abs(Math.log(Math.abs(kOf(best) || 1))) ? pid : best), gearIds.find((x) => x !== drivenGear));
    const ki = kOf(drivenGear), ko = kOf(far);
    const ratio = ki && ko ? Math.abs(ki / ko) : teethRatio(ctx, drivenGear, far);
    return { ok: true, numbers: { ratio, gears: gearIds.length } };
  },
  'belt-drive': (ctx) => ({ ok: ctx.graph.links.some((l) => l.kind === 'belt'), numbers: {} }),
  'archimedes-screw': (ctx, a) => {
    const s = a.screw.id;
    const lo = posOf(ctx, s, 'lower'), hi = posOf(ctx, s, 'upper');
    const L = len(sub(hi, lo));
    if (!(L > 0)) return { ok: false };
    const H = Math.abs(hi.y - lo.y);
    const angle = (Math.asin(Math.min(1, H / L)) * 180) / Math.PI;
    const numbers = { angle_deg: angle, lift_m: H };
    // [cat machines archimedes-screw conditions]: "tilted between about 20 and 45 degrees (est)",
    // "turned in the right direction".
    if (angle < 20 || angle > 45) return { ok: false, fail: `At ${angle.toFixed(0)}° the screw is too ${angle > 45 ? 'steep: the water runs back down' : 'flat to lift much'}.`, numbers };
    const omega = ctx.res.bodies?.[s]?.omega || 0;
    if (Math.abs(omega) > 1e-3 && !((ctx.res.outputs?.flow_l_s || 0) > 0)) return { ok: false, fail: 'The screw is turning the wrong way, so it carries no water up.', numbers };
    return { ok: true, numbers: { ...numbers, flow_l_s: ctx.res.outputs?.flow_l_s || 0 } };
  },
  shaduf: (ctx, a) => {
    const lp = leverPoints(ctx, a.pole.id);
    if (!lp) return { ok: false };
    const cw = lp.weights[0], bucket = lp.loads[0];
    if (cw == null || bucket == null || cw * bucket >= 0) return { ok: false }; // "first-class lever"
    const mc = ctx.parts.get(a.counterweight.id).p.def.mass_kg || 0;
    const bd = ctx.parts.get(a.bucket.id).p.def;
    const full = (bd.mass_kg || 0) + (bd.capacity_l || 0); // a litre of water is a kilogram
    const balance = (mc * Math.abs(cw)) / Math.max(1e-6, full * Math.abs(bucket));
    // "counterweight roughly balances a full bucket at its arm": within a factor of two (ruling).
    if (balance < 0.5 || balance > 2) return { ok: false, fail: `The counterweight does not balance a full bucket (it gives ${(balance * 100).toFixed(0)}% of the turning needed).`, numbers: { balance } };
    return { ok: true, numbers: { leverRatio: Math.abs(bucket) / Math.abs(cw), balance } };
  },
  'water-mill': (ctx, a) => {
    const kw = ctx.compRatio.get(ctx.groupOf(a.wheel.id)?.id)?.k, ks = ctx.compRatio.get(ctx.groupOf(a.stone.id)?.id)?.k;
    return { ok: true, numbers: kw && ks ? { ratio: Math.abs(ks / kw) } : {} };
  },
  'beam-engine-atmospheric': (ctx) => {
    const hasCondenser = [...ctx.parts.values()].some((n) => n.ids.has('condenser'));
    return hasCondenser ? { ok: false } : { ok: true, numbers: {} };
  },
  'watt-engine': (ctx) => ({ ok: [...ctx.parts.values()].some((n) => n.ids.has('condenser')), numbers: {} }),
};

function teethRatio(ctx, a, b) {
  const ta = ctx.parts.get(a)?.p.def.teeth, tb = ctx.parts.get(b)?.p.def.teeth;
  return ta && tb ? tb / ta : null;
}
