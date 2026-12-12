// Guided experiments and the free lab. Pure logic over a lab world
// { data, content, lab (a labAct state), exp (a guided run) | null, free (the free lab) | null }.
// Every result still comes from the lab engine (lab.js's labAct); this file only keeps the
// guided steps in order, says why when they are not, and keeps the free lab to its period.
//
// - startExperiment(world, id): a bench from the record's own known list, tools and setup.
// - experimentAct(world, action) -> {ok, see, why?, results, notes, events, vessels, done?, finished?, card?, hazards}
// - hazardOf(data, id): a substance's hazard (its jar's label), or null.
//   hazards: [{id, kind: 'substance'|'apparatus'|'mixture', name, text}], what was handled or made,
//   and the apparatus worked, that carry a hazard (substances' `hazard`, the overlay's apparatusSafety).
// - freeLab(world, room): every substance and tool of the period; actions run straight through labAct.
//
// Rulings:
// - In a guided run an action counts for a step when it is the same kind of thing done to the same
//   vessel, substance or apparatus. The record's own amounts and temperatures are then used, so the
//   readings are the research's (a step's "see" was written from running exactly those amounts).
// - "Wash out" (empty) is not an engine action: it is a plain fact about the bench (the vessel is
//   empty again; the jar is refilled with water), kept in the undo history like any other change.
import { labAct, labUndo, newLabState, toolsFor, substancesFor, labData, ROOM_YEARS, WONT_GUESS_SHOWN } from './lab/lab.js';
import { vesselState } from './vessels.js';
import { displayName } from './lab/knowledge.js';

// ── Hazards ─────────────────────────────────────────────────────────────────────────────────────
/** A substance's hazard, as its jar's label gives it, or null. */
export function hazardOf(data, id) { return data?.substances?.[id]?.hazard || null; }
// Together in one vessel (labs.md: splitting water, water from two airs).
const MIXTURES = [{ ids: ['hydrogen', 'oxygen'], id: 'hydrogen+oxygen', name: 'Inflammable and dephlogisticated air together', text: 'Hydrogen and oxygen together explode violently when lit, and can shatter glass.' }];
const toolName = (t) => String(t?.name ?? t?.id ?? '').split(/[:,(]/)[0].trim();
/** What this action handled, made or worked that carries a hazard (the bench as it now stands). */
export function hazardsOf(world, action, out = {}) {
  const data = world.data, bench = world.lab?.bench;
  const list = [], seen = new Set();
  if (!action || !bench) return list;
  const known = bench.known?.length ? bench.known : Object.keys(data.cards ?? {});
  const sub = (id) => {
    const text = hazardOf(data, id);
    if (!text || seen.has(id)) return;
    seen.add(id);
    list.push({ id, kind: 'substance', name: displayName(data, id, known), text });
  };
  const tool = (id) => {
    const a = data.apparatusSafety?.[id];
    if (!a?.safety || seen.has(id)) return;
    seen.add(id);
    list.push({ id, kind: 'apparatus', name: toolName(data.tools?.[id] ?? { id }), text: a.safety });
  };
  if (action.substance) sub(action.substance);
  const vessels = new Set([action.vessel, action.from, action.into].filter(Boolean));
  for (const r of out.results ?? []) { if (r.substance) sub(r.substance); if (r.vessel) vessels.add(r.vessel); }
  for (const v of vessels) for (const c of bench.vessels[v]?.contents ?? []) if (c.grams > 1e-9) sub(c.id);
  if (action.apparatus) {
    tool(action.apparatus);
    // What stands in the apparatus (the air pump's Torricelli tube is full of quicksilver).
    const t = data.tools?.[action.apparatus], holds = data.apparatusSafety?.[action.apparatus]?.holds ?? {};
    for (const c of t?.controls ?? []) {
      const opt = bench.settings?.[t.id]?.[c.id] ?? c.start;
      if (holds[c.id]?.[opt]) sub(holds[c.id][opt]);
    }
  }
  if (action.kind === 'squeeze' || action.kind === 'release') for (const id of bench.tools ?? []) if (data.tools?.[id]?.maxAtm) tool(id);
  if (action.kind === 'electrolyse') for (const id of bench.tools ?? []) if (data.tools?.[id]?.battery) tool(id);
  for (const v of vessels) {
    const ids = new Set((bench.vessels[v]?.contents ?? []).filter((c) => c.grams > 1e-9).map((c) => c.id));
    for (const m of MIXTURES) if (!seen.has(m.id) && m.ids.every((i) => ids.has(i))) { seen.add(m.id); list.push({ id: m.id, kind: 'mixture', name: m.name, text: m.text }); }
  }
  return list;
}

/** The small flagged note shown when the lab has no facts for what the player did. */
export const FLAGGED_NOTE = 'No one had recorded what this does — the game won\'t make it up.';

/** A lab world. data: the lab data (else lab.js's active data); content: loadContent()'s. */
export function createLabWorld({ data = labData(), content = null } = {}) {
  return { data, content, lab: null, exp: null, free: null };
}

/** The actions one step asks for, in order (a step may be several). */
export function stepActions(step) {
  const a = step?.action;
  if (!a) return [{ kind: 'observe' }];
  return a.kind === 'sequence' ? a.actions : [a];
}

const VESSEL_NAMES = { flask: 'flask', jar: 'jar', retort: 'retort', chamber: 'sealed vessel' };

// Which fields say what an action is done to; amounts are left to the record.
const SAME = ['vessel', 'substance', 'apparatus', 'control', 'option', 'use', 'from'];
const kindOf = k => (k === 'pour' ? 'add' : k === 'cool' ? 'heat' : k);
function matches(want, got) {
  if (!got || kindOf(want.kind) !== kindOf(got.kind)) return false;
  // The air pump: the plan's "pump" with an apparatus is the same as using it.
  return SAME.every(k => want[k] === undefined || got[k] === undefined || want[k] === got[k]);
}

function recordOf(world, id) {
  const exp = world.content?.experiment?.(id) ?? world.content?.experiments?.find(e => e.id === id) ?? null;
  return exp;
}

// A guided run's bench: the record's known list (so nothing is named before its discovery), its
// tools, the jar over mercury where the record says so, and its starting actions.
function benchFor(world, rec) {
  const data = world.data;
  const year = rec.eurekaCard ? data.cards[rec.eurekaCard]?.year : ROOM_YEARS[rec.room];
  return newLabState({ room: rec.room, known: rec.known ?? [], tools: rec.setup?.tools ?? [], year, jarOver: rec.jarOver, setup: rec.setup?.start ?? [] }, data);
}

/** Start a guided experiment by id. Returns {ok, why?, experiment, step}. */
export function startExperiment(world, id) {
  const rec = recordOf(world, id);
  if (!rec) return { ok: false, why: `There is no experiment called ${id}.` };
  world.free = null;
  world.lab = benchFor(world, rec);
  world.exp = { id, record: rec, index: 0, sub: 0, finished: false, past: [] };
  return { ok: true, experiment: rec, step: currentStep(world) };
}

/** The step the player is on: {index, count, text, see, actions, sub} (null when not guided). */
export function currentStep(world) {
  const e = world.exp;
  if (!e) return null;
  const steps = e.record.steps;
  const i = Math.min(e.index, steps.length - 1);
  return { index: e.finished ? steps.length : e.index, count: steps.length, text: steps[i].text, see: steps[i].see, actions: stepActions(steps[i]), sub: e.sub, finished: e.finished };
}

/** Every vessel's drawn state after an action. */
function vesselsOf(world, out) {
  const v = {};
  for (const [name, x] of Object.entries(world.lab.bench.vessels)) {
    v[name] = vesselState(x.contents, out.results ?? [], { vessel: name, temp: x.temp, atm: x.atm, data: world.data, notes: out.notes ?? [] });
  }
  return v;
}

const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
const textOf = events => (events ?? []).map(e => e.text).filter(Boolean).join(' ');

// What the engine would say to this action on the bench as it stands, if it says no.
function engineSays(world, action) {
  if (action.kind === 'observe') return '';
  const r = labAct(world.lab, action, world.data);
  const bad = r.events.filter(e => e.kind === 'refused' || e.kind === 'nothing' || e.kind === 'wontGuess' || e.kind === 'limit');
  return bad.length ? textOf(bad) : '';
}

function guidedAct(world, action) {
  const e = world.exp;
  const steps = e.record.steps;
  const blank = { results: [], notes: [], events: [] };
  if (e.finished) return { ok: false, why: 'This experiment is finished. Its page is in your notebook.', ...blank, vessels: vesselsOf(world, blank) };
  const step = steps[e.index], acts = stepActions(step), want = acts[e.sub];
  if (!matches(want, action)) {
    // Where else in the experiment does this belong?
    let at = null;
    steps.forEach((s, i) => stepActions(s).forEach((a, k) => {
      if (at == null && (i > e.index || (i === e.index && k > e.sub)) && matches(a, action)) at = { i, k };
    }));
    const now = engineSays(world, action);
    const first = acts.length > 1 && e.sub > 0 ? `finish this step: ${lower(step.text)}` : lower(step.text);
    let why;
    if (at) {
      why = `Not yet. First ${first.replace(/\.$/, '')}.`;
      if (at.i > e.index + 1) why += ` That belongs to step ${at.i + 1}, and the steps before it make what it needs.`;
      if (now) why += ` If you did it now: ${lower(now)}`;
    } else {
      const earlier = steps.slice(0, e.index).some(s => stepActions(s).some(a => matches(a, action)));
      why = earlier ? `That step is done. Next: ${lower(step.text)}` : `That isn't part of this experiment. Next: ${lower(step.text)}`;
    }
    return { ok: false, why, ...blank, vessels: vesselsOf(world, blank) };
  }
  // The record's own action, with its amounts.
  const before = { lab: world.lab, index: e.index, sub: e.sub };
  let out = { state: world.lab, results: [], notes: [], events: [], changes: {} };
  if (want.kind !== 'observe') out = labAct(world.lab, want, world.data);
  const refused = out.notes.find(n => n.kind === 'refused');
  if (refused) return { ok: false, why: refused.text, results: [], notes: out.notes, events: out.events, vessels: vesselsOf(world, blank) };
  e.past.push(before);
  world.lab = out.state;
  e.sub++;
  let done = false;
  if (e.sub >= acts.length) { done = true; e.sub = 0; e.index++; }
  if (e.index >= steps.length) e.finished = true;
  return {
    ok: true, action: want, see: done ? step.see : textOf(out.events), said: textOf(out.events), done, finished: e.finished,
    card: e.finished ? e.record.card : undefined, safety: out.notes.find(n => n.kind === 'safety')?.text,
    results: out.results, notes: out.notes, events: out.events, changes: out.changes, step: currentStep(world), vessels: vesselsOf(world, out),
    hazards: hazardsOf(world, want, out),
  };
}

/** The free lab of a period room: every substance and tool on its shelves. Returns {room, substances, tools}. */
export function freeLab(world, room) {
  world.exp = null;
  world.lab = newLabState({ room }, world.data);
  world.free = { room, substances: substancesFor(room, world.data), tools: toolsFor(room, world.data), past: [] };
  return { room, substances: world.free.substances, tools: world.free.tools };
}

function emptied(world, name) {
  const bench = world.lab.bench;
  const v = bench.vessels[name];
  if (!v) return { error: 'There is no such vessel on the bench.' };
  if (!v.contents.length && v.temp === 20 && v.atm === 1) return { error: `The ${VESSEL_NAMES[name]} is already empty.` };
  const prev = { ...bench, history: [] };
  const next = structuredClone(prev);
  next.history = [...bench.history, prev].slice(-50);
  next.vessels[name] = { ...next.vessels[name], contents: [], temp: 20, atm: 1, short: 0 };
  return {
    state: { ...world.lab, bench: next },
    text: name === 'jar' ? 'You lift the jar, fill it with water again and stand it back upside down in the trough.' : `You wash out the ${VESSEL_NAMES[name]} and set it back, clean and cool.`,
  };
}

function freeAct(world, action) {
  const f = world.free;
  const blank = { results: [], notes: [], events: [] };
  const no = why => ({ ok: false, why, ...blank, vessels: vesselsOf(world, blank) });
  if (action?.kind === 'empty') {
    const r = emptied(world, action.vessel);
    if (r.error) return no(r.error);
    f.past.push(world.lab);
    world.lab = r.state;
    const out = { results: [{ kind: 'none', vessel: action.vessel, emptied: true, text: r.text }], notes: [], events: [{ kind: 'change', text: r.text }] };
    return { ok: true, action, see: r.text, ...out, vessels: vesselsOf(world, out) };
  }
  if ((action?.kind === 'pour' || action?.kind === 'add') && !f.substances.includes(action.substance)) {
    return no(`That isn't on the shelves in this room: it was not known by ${ROOM_YEARS[f.room]}.`);
  }
  const out = labAct(world.lab, action, world.data);
  const refused = out.notes.find(n => n.kind === 'refused' || n.kind === 'limit');
  const vessels = () => vesselsOf(world, out);
  if (refused) return { ok: false, why: refused.text, results: out.results, notes: out.notes, events: out.events, vessels: vessels() };
  if (out.state !== world.lab) { f.past.push(world.lab); world.lab = out.state; }
  const flagged = out.results.some(r => r.flagged);
  const known = !flagged && out.results.length > 0 && out.results.every(r => r.kind === 'none' && r.known);
  return {
    ok: true, action, see: flagged ? WONT_GUESS_SHOWN : textOf(out.events), flagged: flagged || undefined, note: flagged ? FLAGGED_NOTE : undefined,
    known: known || undefined, safety: out.notes.find(n => n.kind === 'safety')?.text,
    results: out.results, notes: out.notes, events: out.events, changes: out.changes, vessels: vessels(),
    hazards: hazardsOf(world, action, out),
  };
}

/** Do one thing at the bench: a guided step, or anything in the free lab. */
export function experimentAct(world, action) {
  if (world.exp) return guidedAct(world, action);
  if (world.free) return freeAct(world, action);
  return { ok: false, why: 'Choose an experiment, or the free lab, first.', results: [], notes: [], events: [], vessels: {} };
}

/** What the bench says when asked to do or undo something while it is still showing the last thing. */
export const BUSY_WHY = 'Wait a moment: the last thing is still happening.';

/** Z or U at the bench: wait while it is still moving (busy), else one step back. Returns {ok, busy?, why?}. */
export function undoAtBench(world, { busy = false } = {}) {
  if (busy) return { ok: false, busy: true, why: BUSY_WHY };
  const ok = experimentUndo(world);
  return ok ? { ok: true } : { ok: false, why: 'Nothing to take back.' };
}

/** One step back: a guided run goes back one action (never past its start); the free lab undoes one change. */
export function experimentUndo(world) {
  const e = world.exp;
  if (e) {
    const prev = e.past.pop();
    if (!prev) return false;
    world.lab = prev.lab; e.index = prev.index; e.sub = prev.sub; e.finished = false;
    return true;
  }
  if (world.free) {
    const prev = world.free.past.pop();
    if (!prev) { world.lab = labUndo(world.lab); return false; }
    world.lab = prev;
    return true;
  }
  return false;
}
