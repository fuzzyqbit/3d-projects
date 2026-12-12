// Guided inventions: the steps of an invention record (docs/data/inventions.json), followed one
// at a time with the real parts, then the machine run.
//
//   startGuide(world, inventionId)            set the bench for an invention (world.content: loadContent())
//   guideGhost(world) -> {ref, pos, quat, kind, target, text, ...} | null   where the next part goes
//   guideAttempt(world, item, target) -> {ok, why?}   put a part somewhere, or do the step's work
//   guideTick(world, dt, input?)              let the fire, the crucible, the river or the boiler run
//   skipStep(world) -> {ok, why?}             leave out a step the research says can go wrong
//   undo(world) -> {ok, why?}                 take the last step back (always possible)
//   guideRun(world, opts?) -> result          run the finished machine against the research
//
//   yardTick(world, dt, clock) / yardSpeed(world)   one frame of the yard's clock, as the workbench runs it
//
// Events (world.guide.events, and world.onGuideEvent if set):
//   {type:'stepDone', step, text, last?} {type:'wrong', step, why} {type:'undo', step}
//   {type:'skipped', step} {type:'finished', result} {type:'failedRun', result, failure}
//
// item: a world item (or its id). target:
//   {kind:'ghost'}                  where the ghost shows: the right place for the right part
//   {kind:'part', id}               onto, into or against another part
//   {kind:'anchor', id:'ground'|'water'}
//   {kind:'act', values?}           do a step's work (pump, pour, fill, read, haul...), with any
//                                   of its check values chosen differently (values: {haulers: 6})
// A wrong part or a wrong place is refused with the reason; the step stays as it was. A check
// value outside the research's range is taken if the research says what goes wrong then (the run
// fails that way, with the research's reason), and refused with the range if not.
import { mechDefs } from './mech/defs.js';
import { qMul, qConj, qRotate, qNorm, add, sub, qIdentity } from './vec.js';
import { RUNS, runTimes } from './runs.js';
import * as PR from './process.js';

export const ANCHORS = ['ground', 'water'];
const CARRY = new Set(['place-in', 'fixed', 'axle', 'crank', 'tie']);
const ACTS = new Set(['operate', 'fill', 'heat-to', 'pour']);
export const JOINT_WORDS = {
  fixed: 'is fixed to', 'rest-on': 'rests on', hinge: 'pivots on', fulcrum: 'goes over', bearing: 'turns in',
  axle: 'goes on', crank: 'goes on', mesh: 'meshes with', belt: 'is belted to', 'rope-attach': 'is tied to',
  'rope-over': 'runs over', slider: 'slides in', pipe: 'is piped to', 'place-in': 'goes into', pour: 'is poured into',
  'heat-to': 'is heated by', fill: 'is filled', operate: 'is worked against',
};

const emit = (world, ev) => {
  world.guide.events.push(ev);
  try { world.onGuideEvent?.(ev); } catch { /* a listener's error is not the guide's */ }
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const partOf = (world, ref) => world.guide.inv.parts.find((p) => p.ref === ref) || null;
export const itemOf = (world, idOrItem) => (typeof idOrItem === 'string' ? world.items.find((i) => i.id === idOrItem) : idOrItem && world.items.find((i) => i === idOrItem || i.id === idOrItem.id)) || null;
export const nameOf = (world, ref) => (ANCHORS.includes(ref) ? (ref === 'ground' ? 'the ground' : 'the water') : `the ${String(partOf(world, ref)?.name ?? ref).replace(/^(.)/, (c) => c.toLowerCase())}`);

/** Set up a guided invention on the world. world.content must be loadContent()'s result. */
export function startGuide(world, inventionId, content = world.content) {
  const inv = content?.invention?.(inventionId);
  if (!inv) throw new Error(`guide: no guided invention "${inventionId}"`);
  world.content = content;
  // Each part's own numbers at its research size: "<invention>:<ref>" (id = the catalogue id).
  const extra = {};
  for (const p of inv.parts) extra[`${inv.id}:${p.ref}`] = { id: p.defId, mech: p.mech, name: p.name };
  extra['@ground'] = { id: 'ground', mech: { kind: 'base', static: true, mass_kg: 0, size: { x: 200, y: 0.01, z: 200 }, ports: [] } };
  extra['@water'] = { id: 'water', mech: { kind: 'trough', static: true, water: true, mass_kg: 0, size: { x: 200, y: 0.01, z: 200 }, ports: [] } };
  world.defs = mechDefs(content.parts, extra);
  const fixed = new Set(inv.build?.fixed || []);
  world.items = inv.parts.map((p, i) => ({
    id: p.ref, kind: 'part', defId: `${inv.id}:${p.ref}`, partId: p.defId, name: p.name,
    pos: p.given ? { ...p.pose.pos } : { x: 0, y: 0, z: 0 }, quat: p.given ? { ...p.pose.quat } : qIdentity(),
    placed: !!p.given, given: !!p.given, made: !!p.made, hidden: !!p.made || !!p.with, with: p.with ?? undefined, shelf: !p.given && !p.made && !p.with ? i : null,
    on: p.given ? 'ground' : null, fixed: p.given && (fixed.has(p.ref) || p.mech.static === true) ? true : undefined,
  }));
  world.joins = [];
  world.guide = {
    inv, step: 0, history: [], checks: {}, skipped: [], events: [], ready: false, finished: false, lastRun: null,
    proc: createProcess(inv),
  };
  advanceMade(world);
  return world;
}

function createProcess(inv) {
  const id = inv.id;
  const p = {};
  if (id === 'pot-bellows-hearth' || id === 'bronze-axe-casting') {
    p.hearth = PR.createHearth({ charcoal_kg: id === 'bronze-axe-casting' ? 4 : 0, lit: true, T: 20 });
    p.pumping = id === 'bronze-axe-casting' ? 0.75 : 0; // the bellows of the first build stand ready
    p.bellows = id === 'bronze-axe-casting';
  }
  if (id === 'bronze-axe-casting') p.casting = PR.createCasting();
  if (id === 'nilometer') p.nile = PR.createNilometer({ peakCubits: 15, day: 140 });
  if (id.includes('engine')) p.boiler = PR.createBoiler();
  return p;
}

// ── Steps ─────────────────────────────────────────────────────────────────────────────────────

export const currentStep = (world) => world.guide.inv.steps[world.guide.step] || null;
export const stepsLeft = (world) => world.guide.inv.steps.length - world.guide.step;

/** The value a check asks for by default (the research's value or the middle of its range). */
export function checkDefault(spec) {
  if (spec == null || typeof spec !== 'object' || Array.isArray(spec)) return spec;
  if (spec.value != null) return spec.value;
  if (spec.about != null) return spec.about;
  if (spec.to != null) return spec.to;
  if (spec.min != null && spec.max != null) return (spec.min + spec.max) / 2;
  if (spec.min != null) return spec.min;
  if (spec.max != null) return spec.max;
  return spec;
}
const inRange = (spec, v) => {
  if (spec == null || typeof spec !== 'object' || Array.isArray(spec)) return JSON.stringify(spec) === JSON.stringify(v);
  if (typeof v !== 'number') return false;
  if (spec.min != null && v < spec.min - 1e-9) return false;
  if (spec.max != null && v > spec.max + 1e-9) return false;
  if (spec.min == null && spec.max == null && spec.value != null) return Math.abs(v - spec.value) <= Math.abs(spec.value) * 0.1;
  return true;
};
const describe = (spec) => (spec && typeof spec === 'object' && !Array.isArray(spec)
  ? [spec.min != null ? `at least ${spec.min}` : '', spec.max != null ? `at most ${spec.max}` : '', spec.value != null && spec.min == null && spec.max == null ? `about ${spec.value}` : ''].filter(Boolean).join(' and ')
  : JSON.stringify(spec));
// Checks the process decides (the fire's heat, the time in the fire), not the player.
const PROCESS_CHECKS = new Set(['temp_C', 'minutes', 'colour', 'gauge_psi', 'dry', 'jacketWarm', 'hardness_HV']);

/** Failures the research ties to a check, a step left out, or a part missing. */
function failureFor(world, kind, key) {
  return world.guide.inv.failures.find((f) => f.when && (
    (kind === 'check' && f.when.check === key) ||
    (kind === 'skip' && f.when.skip === key) ||
    (kind === 'missing' && [].concat(f.when.missing || []).includes(key))
  )) || null;
}

/** Where the current step's part goes (or what it works on), for the ghost and the panel. */
export function guideGhost(world) {
  const st = currentStep(world);
  if (!st) return null;
  const g = world.guide;
  const ref = st.needs.part;
  const it = itemOf(world, ref);
  const move = (st.moves || []).find((m) => m.ref === ref);
  const act = ACTS.has(st.needs.joint) && !move && it?.placed;
  const pose = move ? { pos: move.pos, quat: move.quat } : it?.placed && !st.moves ? { pos: it.pos, quat: it.quat } : relativePose(world, g.step, ref);
  return {
    ref, name: partOf(world, ref)?.name ?? ref, step: g.step, text: st.text, joint: st.needs.joint, target: st.needs.joinTo,
    kind: act ? 'act' : it?.placed ? 'move' : 'place', pos: pose.pos, quat: pose.quat,
    others: (st.moves || []).filter((m) => m.ref !== ref).map((m) => ({ ref: m.ref, pos: m.pos, quat: m.quat })),
    joins: st.joins, check: st.check || null, optional: !!st.optional, canSkip: canSkip(world).ok,
    process: processHint(world, st),
  };
}

// A part's layout pose, kept relative to the part its step joins it to when that part stands
// somewhere other than its own layout pose (copper into a crucible still on the shelf).
function relativePose(world, stepIndex, ref) {
  const inv = world.guide.inv;
  const p = partOf(world, ref);
  const st = inv.steps[stepIndex];
  const b = st?.needs.joinTo;
  if (!b || ANCHORS.includes(b) || b === ref || !CARRY.has(st.needs.joint)) return { pos: { ...p.pose.pos }, quat: { ...p.pose.quat } };
  const bi = itemOf(world, b);
  if (!bi) return { pos: { ...p.pose.pos }, quat: { ...p.pose.quat } };
  const bl = layoutPoseAt(world, b, stepIndex);
  return transformPose({ pos: p.pose.pos, quat: p.pose.quat }, bl, { pos: bi.pos, quat: bi.quat });
}
// Where the layout has a part at a step: its last move at or before it, else its own pose (or,
// for a part placed only later, that pose). A part fixed to one that a step moves goes with it, in
// the layout as on the bench: the screw's casing rides up with its core onto the pivots, so the
// treads fixed to the casing go where the casing went, not where it first lay.
function layoutPoseAt(world, ref, stepIndex) {
  const pose = layoutAt(world.guide.inv, stepIndex).get(ref) ?? partOf(world, ref).pose;
  return { pos: pose.pos, quat: pose.quat };
}
/** Every part's layout pose once steps 0..stepIndex have been done (moves carry what is fixed to them). */
export function layoutAt(inv, stepIndex = inv.steps.length - 1) {
  const poses = new Map(inv.parts.map((p) => [p.ref, { pos: p.pose.pos, quat: p.pose.quat }]));
  const joins = [];
  for (let i = 0; i <= stepIndex && i < inv.steps.length; i++) {
    const st = inv.steps[i];
    for (const m of st.moves || []) {
      const from = poses.get(m.ref);
      if (!from) continue;
      const to = { pos: m.pos, quat: m.quat };
      poses.set(m.ref, to);
      // Carry what is already joined to it, as moveItem does (before this step's own joins).
      const seen = new Set([m.ref]);
      const carry = (b, f, t) => {
        for (const j of joins) {
          if (j.b !== b || !CARRY.has(j.joint) || seen.has(j.a) || !poses.has(j.a)) continue;
          seen.add(j.a);
          const before = poses.get(j.a), after = transformPose(before, f, t);
          poses.set(j.a, after);
          carry(j.a, before, after);
        }
      };
      carry(m.ref, from, to);
    }
    if (i < stepIndex) {
      joins.push(...(st.joins || []));
      for (const p of inv.parts) if (p.with === st.needs.part) joins.push(...(p.joins || []));
    }
  }
  return poses;
}
/** Carry pose `p` by the rigid motion that takes `from` to `to`. */
export function transformPose(p, from, to) {
  const dq = qNorm(qMul(to.quat, qConj(from.quat)));
  return { pos: add(to.pos, qRotate(dq, sub(p.pos, from.pos))), quat: qNorm(qMul(dq, p.quat)) };
}

function carryWith(world, moved, from, to, seen = new Set([moved.id])) {
  for (const j of world.joins) {
    if (j.b !== moved.id || !CARRY.has(j.joint) || seen.has(j.a)) continue;
    const it = itemOf(world, j.a);
    if (!it) continue;
    seen.add(it.id);
    const before = { pos: { ...it.pos }, quat: { ...it.quat } };
    const after = transformPose(before, from, to);
    it.pos = after.pos; it.quat = after.quat;
    carryWith(world, it, before, after, seen);
  }
}
function moveItem(world, it, pose) {
  const from = { pos: { ...it.pos }, quat: { ...it.quat } };
  it.pos = { ...pose.pos }; it.quat = { ...pose.quat };
  if (it.placed || world.joins.some((j) => j.b === it.id)) carryWith(world, it, from, pose);
  it.placed = true; it.shelf = null; it.hidden = false;
}

function snapshot(world) {
  const g = world.guide;
  return clone({ items: world.items, joins: world.joins, step: g.step, checks: g.checks, skipped: g.skipped, proc: g.proc, ready: g.ready });
}
function restore(world, s) {
  const g = world.guide;
  // Keep the same item objects (the drawing holds them): copy the old state back into them.
  for (const old of s.items) { const it = itemOf(world, old.id); if (it) { for (const k of Object.keys(it)) if (!(k in old)) delete it[k]; Object.assign(it, old); } }
  world.joins = s.joins; g.step = s.step; g.checks = s.checks; g.skipped = s.skipped; g.proc = s.proc; g.ready = s.ready;
  g.finished = false; g.lastRun = null;
}

function wrong(world, why) {
  emit(world, { type: 'wrong', step: world.guide.step, why });
  return { ok: false, why };
}

/**
 * Put `item` at `target` (or do the step's work). Returns {ok, why?}.
 */
export function guideAttempt(world, item, target = { kind: 'ghost' }) {
  const g = world.guide;
  if (!g) return { ok: false, why: 'Choose an invention to build first.' };
  const st = currentStep(world);
  if (!st) return wrong(world, g.ready ? 'Every step is done: run the machine.' : 'There is nothing more to do.');
  if (typeof target === 'string') target = target === 'ghost' ? { kind: 'ghost' } : ANCHORS.includes(target) ? { kind: 'anchor', id: target } : { kind: 'part', id: target };
  const needRef = st.needs.part;
  let it = item == null ? itemOf(world, needRef) : itemOf(world, item);
  if (!it) return wrong(world, `That is not part of the ${g.inv.name}. This step needs ${nameOf(world, needRef)}.`);
  if (it.id !== needRef) {
    const need = itemOf(world, needRef);
    // Twins (the left and right bellows): either will do; they swap names.
    if (need && it.partId === need.partId && !it.placed && !need.placed && sameMech(world, it, need)) swapIds(world, it, need);
    else {
      const later = g.inv.steps.findIndex((s, i) => i > g.step && s.needs.part === it.id);
      if (it.placed && later < 0) return wrong(world, `${cap(nameOf(world, it.id))} is already in place. This step needs ${nameOf(world, needRef)}.`);
      if (later >= 0) return wrong(world, `Not yet: ${nameOf(world, it.id)} comes in at step ${later + 1}. First, step ${g.step + 1} needs ${nameOf(world, needRef)}.`);
      return wrong(world, `This step needs ${nameOf(world, needRef)}, not ${nameOf(world, it.id)}.`);
    }
  }
  // The place.
  const want = st.needs.joinTo;
  const isAct = ACTS.has(st.needs.joint);
  if (target.kind === 'part' || target.kind === 'anchor') {
    const tid = target.id;
    const ok = tid === want || (want == null && (tid === needRef)) || (isAct && tid === needRef);
    if (!ok) {
      const word = JOINT_WORDS[st.needs.joint] || 'goes with';
      return wrong(world, want == null
        ? `This step works ${nameOf(world, needRef)} where it is; it does not go on ${nameOf(world, tid)}.`
        : `${cap(nameOf(world, needRef))} ${word} ${nameOf(world, want)}, not ${nameOf(world, tid)}.`);
    }
  } else if (target.kind !== 'ghost' && target.kind !== 'act') return wrong(world, 'There is nowhere there for it.');

  // The checks: the research's values unless the player chose others.
  const values = {};
  for (const [key, spec] of Object.entries(st.check || {})) {
    if (PROCESS_CHECKS.has(key)) continue;
    const v = target.values?.[key] ?? checkDefault(spec);
    if (!inRange(spec, v)) {
      const f = failureFor(world, 'check', key);
      if (!f) return wrong(world, `That will not do: ${key.replace(/_/g, ' ')} needs to be ${describe(spec)} (you chose ${JSON.stringify(v)}).`);
    }
    values[key] = v;
  }
  for (const [key, v] of Object.entries(target.values || {})) if (values[key] === undefined) values[key] = v;
  // The process has its say (the fire hot enough, the metal molten).
  const pre = processBefore(world, st, values);
  if (pre && !pre.ok) return wrong(world, pre.why);

  g.history.push({ snap: snapshot(world), step: g.step, kind: 'step' });
  // Place or move.
  const move = st.moves || [];
  // The step's moves first, so a part placed against one that moves in the same step (the binding
  // round the mould as it is lifted) goes where that part now stands.
  for (const m of move) { const mi = itemOf(world, m.ref); if (mi) moveItem(world, mi, m); }
  if (!it.placed && !move.some((m) => m.ref === it.id)) moveItem(world, it, relativePose(world, g.step, it.id));
  // Joins and how parts are held.
  for (const j of st.joins || []) {
    world.joins.push({ ...j, id: `s${g.step}-${world.joins.length}`, step: g.step });
    const a = itemOf(world, j.a);
    if (a && j.b === 'ground' && j.joint === 'fixed') a.fixed = true;
    if (a && j.joint === 'rest-on') a.on = j.b;
  }
  if (g.inv.build?.fixed?.includes(it.id)) it.fixed = true;
  g.checks[g.step] = values;
  const after = processAfter(world, st, values);
  const done = completeStep(world);
  for (const ev of after) emit(world, ev); // told after the step's own "done" (a cold pour)
  return done;
}

function completeStep(world) {
  const g = world.guide;
  const st = currentStep(world);
  const n = g.step;
  // Parts that come with this one (a balance weight with the beam, the chains hung from it).
  for (const p of g.inv.parts) {
    if (p.with !== st.needs.part) continue;
    const it = itemOf(world, p.ref);
    if (!it || it.placed) continue;
    moveItem(world, it, p.pose);
    for (const j of p.joins || []) world.joins.push({ ...j, id: `w-${p.ref}-${world.joins.length}`, step: n });
  }
  g.step++;
  advanceMade(world);
  const last = g.step >= g.inv.steps.length;
  if (last) g.ready = true;
  emit(world, { type: 'stepDone', step: n, text: st.text, ...(last ? { last: true } : {}) });
  return { ok: true, step: n, last };
}

// A part the build makes (the cast axe) appears when the step before its first use is done.
function advanceMade(world) {
  const g = world.guide;
  for (const it of world.items) {
    if (!it.made || !it.hidden) continue;
    const first = g.inv.steps.findIndex((s) => s.needs.part === it.id || (s.needs.also || []).some((a) => a.part === it.id));
    if (first >= 0 && g.step >= first && (g.proc.casting ? g.proc.casting.axe : true)) {
      const p = partOf(world, it.id);
      it.pos = { ...p.pose.pos }; it.quat = { ...p.pose.quat }; it.hidden = false; it.placed = true; it.shelf = null;
    }
  }
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function sameMech(world, a, b) { return JSON.stringify(partOf(world, a.id)?.mech) === JSON.stringify(partOf(world, b.id)?.mech); }
function swapIds(world, a, b) {
  // The item the player picked takes the needed part's name, and the other the picked one's.
  const ka = { id: a.id, defId: a.defId, shelf: a.shelf, pos: a.pos, quat: a.quat };
  const kb = { id: b.id, defId: b.defId, shelf: b.shelf, pos: b.pos, quat: b.quat };
  Object.assign(a, { id: kb.id, defId: kb.defId });
  Object.assign(b, { id: ka.id, defId: ka.defId });
  // Keep the shelf where each object is.
  void ka; void kb;
}

/** Can the current step be left out? Only an optional step or one the research says goes wrong without. */
export function canSkip(world) {
  const g = world.guide;
  const st = currentStep(world);
  if (!st) return { ok: false, why: 'There is no step to leave out.' };
  const f = failureFor(world, 'skip', g.step + 1) || failureFor(world, 'missing', st.needs.part);
  if (st.optional || f) return { ok: true, failure: f };
  return { ok: false, why: 'This step cannot be left out: the machine needs it.' };
}

export function skipStep(world) {
  const g = world.guide;
  const can = canSkip(world);
  if (!can.ok) return wrong(world, can.why);
  g.history.push({ snap: snapshot(world), step: g.step, kind: 'skip' });
  g.skipped.push(g.step);
  const n = g.step;
  g.step++;
  advanceMade(world);
  if (g.step >= g.inv.steps.length) g.ready = true;
  emit(world, { type: 'skipped', step: n });
  return { ok: true, step: n };
}

/** Take back the last step (or the last skip, or a run). */
export function undo(world) {
  const g = world.guide;
  const h = g.history.pop();
  if (!h) return { ok: false, why: 'Nothing to take back.' };
  restore(world, h.snap);
  emit(world, { type: 'undo', step: g.step });
  return { ok: true, step: g.step };
}

// ── Processes in the steps ─────────────────────────────────────────────────────────────────────

function processHint(world, st) {
  const p = world.guide.proc;
  if (st.needs.joint !== 'heat-to') return null;
  if (p.hearth) return { T: p.hearth.T, colour: PR.glowColour(p.hearth.T), want: st.check?.temp_C ?? null, crucible: p.casting?.crucible.T ?? null, melted: p.casting?.crucible.melted ?? null };
  if (p.boiler) return { T: p.boiler.T, gauge_psi: p.boiler.gauge_psi };
  return null;
}

function processBefore(world, st, values) {
  const p = world.guide.proc;
  const n = st.needs;
  if (n.joint === 'heat-to') {
    if (p.hearth && n.part === 'charcoal' || (p.hearth && n.part === 'hearth')) {
      const want = st.check?.temp_C?.min ?? 1200;
      if (p.hearth.T < want - 5) return { ok: false, why: `Not hot enough yet: the bed is at ${Math.round(p.hearth.T)} C (${PR.glowColour(p.hearth.T)}). Keep the bellows going until it reaches about ${want} C and glows yellow.` };
    }
    if (p.casting && n.part === 'crucible') {
      if (p.casting.crucible.melted < 1) return { ok: false, why: `The copper is ${Math.round(p.casting.crucible.melted * 100)}% melted (${Math.round(p.casting.crucible.T)} C). Keep the bellows going: it takes about 20-25 minutes in a 1200 C fire.` };
    }
    if (p.casting && n.part === 'mould-a' && n.joinTo == null) {
      if (!PR.solid(p.casting)) return { ok: false, why: p.casting.metal ? `Still ${Math.round(p.casting.metal.T)} C inside: wait until it is below ${PR.BRONZE.solidus_C} C, when bronze is solid.` : 'There is no metal in the mould.' };
    }
    if (p.boiler && n.part === 'boiler') {
      if (!p.boiler.water) return { ok: false, why: 'The boiler is empty: fill it first.' };
      if (p.boiler.T < 100 || p.boiler.gauge_psi < 1) return { ok: false, why: `Raising steam: the water is at ${Math.round(p.boiler.T)} C${p.boiler.T >= 100 ? `, ${p.boiler.gauge_psi.toFixed(1)} psi` : ''}. It needs to boil and stand a little above the atmosphere.` };
    }
  }
  if (p.casting && n.joint === 'pour') {
    const c = p.casting;
    if (!c.closed || !c.sealed) return { ok: false, why: 'Close and bind the mould first.' };
    if (!(c.crucible.melted >= 1)) return { ok: false, why: 'The copper has not all melted.' };
    // Too cool to fill the mould still pours (a misrun); frozen solid in the crucible does not.
    if (!PR.pourable(c)) return { ok: false, why: `The bronze has frozen in the crucible (${Math.round(c.crucible.T)} C; it is solid below ${PR.BRONZE.solidus_C} C). Press U (Undo) to put the crucible back in the fire, then lift it and pour straight away.` };
  }
  if (p.casting && n.joint === 'operate' && n.part === 'mould-b' && !PR.solid(p.casting)) return { ok: false, why: 'Wait until the bronze is solid before opening the mould.' };
  return { ok: true, values };
}

function processAfter(world, st, values) {
  const p = world.guide.proc;
  const n = st.needs;
  const events = [];
  if (p.hearth) {
    if (n.part === 'charcoal' && n.joint === 'place-in') p.hearth.charcoal_kg = values.mass_kg ?? 4;
    if (n.joint === 'operate' && (n.part === 'leather-left' || n.part === 'leather-right')) { p.pumping = values.strokesPerSecondPerFoot ?? 0.75; p.bellows = true; p.heelOverHole = values.heelOverHole !== false; }
    if (n.part === 'tuyere') p.reedsOutsideFire = values.reedsOutsideFire !== false;
  }
  const c = p.casting;
  if (c) {
    if (n.part === 'copper') c.crucible.copper_g = values.mass_g ?? 450;
    if (n.part === 'crucible' && n.joint === 'place-in') c.crucible.inHearth = true;
    if (n.part === 'tin') c.crucible.tin_g = values.mass_g ?? 50;
    if ((n.part === 'mould-a' || n.part === 'mould-b') && n.joint === 'heat-to' && n.joinTo === 'hearth') { if (values.dry !== false) PR.dryMould(c, n.part === 'mould-a' ? 'a' : 'b'); }
    if (n.part === 'mould-b' && n.joint === 'fixed') { c.closed = true; c.aligned = values.aligned !== false; }
    if (n.part === 'binding') c.sealed = values.sealed !== false;
    if (n.part === 'withies') { c.crucible.inHearth = false; c.crucible.liftT = c.crucible.T; }
    if (n.joint === 'pour') {
      const r = PR.pour(c);
      // The metal's heat as it reached the mould is the pour's check: below 1000 C the run shows
      // the research's misrun (failure "metal too cool").
      values.temp_C = Math.round(r.metalAtMould_C);
      if (r.cold) events.push({ type: 'cold', step: world.guide.step, why: r.why });
    }
    if (n.part === 'mould-b' && n.joint === 'operate') PR.openMould(c);
    if (n.part === 'axe' && n.joinTo === 'hammer') PR.hammer(c, values.blows ?? 25);
    if (n.part === 'axe' && n.joinTo === 'whetstone' && c.axe) c.axe.sharp = true;
  }
  if (p.boiler) {
    if (n.part === 'boiler' && n.joint === 'fill') p.boiler.water = true;
  }
  if (p.nile) {
    if (n.part === 'inlet') p.nile.silted = false;
    if (n.part === 'scale' && n.joint === 'fixed') p.nile.zeroTied = values.zeroAt === 'low water';
  }
  return events;
}

/**
 * Let time pass: the fire under the bellows, the crucible, the cooling mould, the boiler, the
 * river. input: {pump: strokes per second per foot (the bellows), days (the Nile)}.
 */
export function guideTick(world, dt, input = {}) {
  const g = world.guide;
  if (!g) return;
  const p = g.proc;
  if (p.hearth) {
    const rate = input.pump ?? (p.bellows ? p.pumping : 0);
    PR.stepHearth(p.hearth, dt, { strokesPerSecondPerFoot: p.bellows || input.pump != null ? rate : 0, heelOverHole: p.heelOverHole, reedsOutsideFire: p.reedsOutsideFire });
  }
  if (p.casting) PR.stepCasting(p.casting, dt, p.hearth?.T ?? 20);
  if (p.boiler) PR.stepBoiler(p.boiler, dt);
  if (p.nile && input.days) PR.stepNilometer(p.nile, input.days);
  // A heat-to step whose heat has come completes itself.
  const st = currentStep(world);
  if (st && st.needs.joint === 'heat-to' && input.auto !== false) {
    const pre = processBefore(world, st, {});
    if (pre.ok) guideAttempt(world, null, { kind: 'act' });
  }
}

// ── The yard's clock ───────────────────────────────────────────────────────────────────────────
// What the workbench runs each frame (scene/workbench.js), here so the pilot can run it the same way.

/** Seconds of the real process for each second on screen, by what the step waits on. */
export const YARD_SPEED = Object.freeze({ hearth: 30, melt: 75, cool: 60, boiler: 60, nile: 18 });

/**
 * How fast the yard's processes run now: faster than life only while a heat-to step waits on the
 * process. While a step waits on the player the clock runs at real time, so a crucible lifted out
 * of the fire cools as it would (about 9 °C a second at first: several real seconds to pour in).
 */
export function yardSpeed(world) {
  const st = currentStep(world);
  // The melt sits on in the fire while the tin goes in and the mould is closed and bound: minutes
  // in life, so the yard runs as fast as for the fire (it only heats the melt towards the bed's heat).
  const cr = world.guide.proc.casting?.crucible;
  if (st && st.needs.joint !== 'heat-to' && cr?.inHearth && cr.melted >= 1) return YARD_SPEED.hearth;
  if (!st || st.needs.joint !== 'heat-to') return 1;
  if (st.needs.part === 'crucible') return YARD_SPEED.melt;
  if (st.needs.part === 'mould-a' && st.needs.joinTo == null) return YARD_SPEED.cool;
  if (st.needs.part === 'boiler') return YARD_SPEED.boiler;
  return YARD_SPEED.hearth;
}

/**
 * One frame of the yard, dt real seconds: the fire, the crucible, the mould and the boiler run on
 * (faster than life where yardSpeed says), and a season of the Nile is read when clock.season is
 * set ({days: 0}, by the scale's step). Returns {advanced}: whether a step completed itself.
 */
export function yardTick(world, dt, clock = {}) {
  const g = world.guide;
  if (!g) return { advanced: false };
  const p = g.proc, before = g.step;
  if (clock.season && p.nile) {
    guideTick(world, 0, { days: YARD_SPEED.nile * dt });
    clock.season.days += YARD_SPEED.nile * dt;
    if (clock.season.days > 230) { clock.season = null; guideAttempt(world, 'scale', { kind: 'act' }); }
  } else if (p.hearth || p.boiler) {
    const st = currentStep(world);
    if (st?.needs.joint === 'heat-to' || p.bellows || p.boiler?.water) guideTick(world, Math.min(dt, 0.1) * yardSpeed(world), {});
  }
  return { advanced: g.step !== before };
}

// ── The run ─────────────────────────────────────────────────────────────────────────────────

/** How each expected number is compared: a range, or within 10% of a single value. */
export function meets(expect, value) {
  if (value == null) return false;
  if (typeof expect === 'number') return typeof value === 'number' && Math.abs(value - expect) <= Math.max(1e-9, Math.abs(expect) * 0.1);
  if (expect && typeof expect === 'object' && !Array.isArray(expect) && (expect.min != null || expect.max != null || expect.value != null)) {
    if (typeof value !== 'number') return false;
    if (expect.min != null || expect.max != null) return (expect.min == null || value >= expect.min - 1e-9) && (expect.max == null || value <= expect.max + 1e-9);
    return Math.abs(value - expect.value) <= Math.abs(expect.value) * 0.1;
  }
  return JSON.stringify(expect) === JSON.stringify(value);
}

/**
 * Run the finished machine. Returns {ok, measured: {key: {value, expect, ok, how, note?}},
 * failure?, problems, frames, why}. Emits 'finished' or 'failedRun'.
 */
export function guideRun(world, opts = {}) {
  const g = world.guide;
  if (!g) return { ok: false, why: 'Choose an invention to build first.' };
  if (!g.ready) {
    const why = `Finish the steps first: ${stepsLeft(world)} to go.`;
    return { ok: false, why, measured: {}, problems: [] };
  }
  const run = RUNS[g.inv.id];
  if (!run) throw new Error(`guide: no run for ${g.inv.id}`);
  const ctx = runContext(world, opts);
  const out = run(ctx);
  const measured = {};
  for (const [key, expect] of Object.entries(g.inv.run.expect)) {
    const m = out.measured[key];
    const basis = g.inv.run.basis?.[key] ?? 'recorded';
    measured[key] = m ? { ...m, expect, basis, ok: meets(expect, m.value) } : { value: null, expect, basis, ok: false, how: 'not measured' };
  }
  // What went wrong: the research's failure the build matches, then the solver's own problems.
  let failure = out.failure ? g.inv.failures.find((f) => f.id === out.failure) || null : null;
  if (!failure) failure = buildFailure(world);
  const misses = Object.entries(measured).filter(([, m]) => !m.ok);
  const ok = !failure && !out.failed && misses.length === 0;
  const result = {
    ok, measured, failure: failure ? { ...failure, partIds: out.failureParts || failureParts(world, failure) } : null, problems: out.problems || [],
    frames: out.frames || [], times: out.times || runTimes(g.inv.id), notes: out.notes || [],
    why: ok ? out.summary || 'It works as the research says it should.' : failure ? `${failure.cause}: ${failure.why}.` : out.why || `It runs, but ${misses.map(([k, m]) => `${k} came out ${fmtV(m.value)} (the research: ${fmtE(m.expect)})`).join('; ')}.`,
    summary: out.summary || '',
  };
  g.lastRun = result;
  g.finished = ok;
  g.history.push({ snap: snapshot(world), step: g.step, kind: 'run' });
  emit(world, ok ? { type: 'finished', result } : { type: 'failedRun', result, failure: result.failure });
  return result;
}
const fmtV = (v) => (typeof v === 'number' ? (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100) : JSON.stringify(v));
const fmtE = (e) => (typeof e === 'number' ? e : e && typeof e === 'object' && (e.min != null || e.max != null) ? `${e.min ?? ''}-${e.max ?? ''}` : e && e.value != null ? e.value : JSON.stringify(e));

/** The research failure a build matches: a part left out, a step skipped, a check met that way. */
export function buildFailure(world) {
  const g = world.guide;
  for (const f of g.inv.failures) {
    const w = f.when;
    if (!w) continue;
    if (w.missing) {
      const refs = [].concat(w.missing);
      if (refs.some((r) => !itemOf(world, r)?.placed)) return f;
    }
    if (w.skip != null && g.skipped.includes(w.skip - 1)) return f;
    if (w.check) {
      for (const [, vals] of Object.entries(g.checks)) {
        if (!(w.check in vals)) continue;
        const v = vals[w.check];
        if ((w.below != null && v < w.below) || (w.above != null && v > w.above) || (w.is !== undefined && v === w.is)) return f;
      }
    }
  }
  return null;
}
function failureParts(world, f) {
  const g = world.guide;
  const w = f.when || {};
  if (w.missing) return [].concat(w.missing);
  if (w.skip != null) return [g.inv.steps[w.skip - 1]?.needs.part].filter(Boolean);
  if (w.check) for (const [i, vals] of Object.entries(g.checks)) if (w.check in vals) return [g.inv.steps[i].needs.part];
  return [];
}

function runContext(world, opts) {
  const g = world.guide;
  const checks = {};
  for (const vals of Object.values(g.checks)) Object.assign(checks, vals);
  return {
    world, inv: g.inv, defs: world.defs, proc: g.proc, checks, opts,
    placed: (ref) => !!itemOf(world, ref)?.placed,
    skipped: (stepNo) => g.skipped.includes(stepNo - 1),
    item: (ref) => itemOf(world, ref),
    failure: buildFailure(world),
  };
}
