// The hall's lab: a thin adapter over Eureka's bench (act(data, bench, action)), giving the plan's
// interface labAct(state, action) -> { state, results, notes }. Every result still comes from a
// rule or apparatus outcome in the data, a plain fact about the bench, or "won't guess"; this file
// only translates actions in and sorts what happened into things the 3-D bench can draw.
// See docs/research/lab-engine-port.md, sections 3-5 and 7.
import { newBench, act, undo, gasVolume, WONT_GUESS } from './bench.js';
import { stateAt, gasLitres } from './physics.js';
import { shelf } from './knowledge.js';
import { yearOf } from './load.js';

// Rulings (port document section 5): each lab room runs to the end of its period.
export const ROOM_YEARS = { lab1660: 1699, lab1700: 1799, lab1800: 1849 };

// What the bench shows when the data is silent. Eureka's own line goes in the notes.
export const WONT_GUESS_SHOWN = "Nothing visible happens. The lab has no facts for this, so it won't guess.";

const TROUGHS = { water: 'water-trough', mercury: 'mercury-trough' };

// What each cue looks like on the bench, as the plan's result kinds (port document section 4).
export const CUE_KINDS = {
  bubbles: ['gas'], spring: ['gas'], hiss: ['gas'],
  drip: ['solid'], crumble: ['solid'], calx: ['solid'], powder: ['solid'],
  frost: ['solid'], snow: ['solid'], mist: ['solid'], globules: ['solid'],
  milky: ['colour', 'solid'], brown: ['colour'], violet: ['colour'], smoke: ['colour'],
  burn: ['flame'], flare: ['flame'], out: ['flame'], glow: ['flame'],
  pop: ['explosion'], bang: ['explosion'], dew: ['spark', 'explosion'],
  clear: ['none'], weighed: ['mass'], lines: ['spectrum'],
  table: ['none'], gap: ['none'], row: ['none'], placed: ['none'],
  // Cues the hall's overlay adds (docs/data/lab/overlay.json).
  fumes: ['gas', 'colour'], 'flame-colour': ['flame'], indicator: ['colour'],
  hot: ['heat'], cold: ['heat'], precipitate: ['solid', 'colour'], amalgam: ['solid'],
  dissolve: ['solid'], crust: ['solid', 'gas'], tarnish: ['colour', 'gas'], crackle: ['spark'],
  settle: ['solid'], 'goes-out': ['flame'], 'keeps-glowing': ['flame'], 'smoky-flame': ['flame', 'colour'],
  'fumes-powder': ['gas', 'colour', 'solid'], steamy: ['gas', 'colour'], smell: ['gas'], yellows: ['colour'],
};
const SIZES = { pop: 'small', dew: 'medium', bang: 'large' };
// Apparatus outcomes (set and use): a few draw as sparks or a spectrum; the rest are drawn by
// their own apparatus from the cue.
const APPARATUS_KINDS = {
  band: 'spectrum', white: 'spectrum', colours: 'spectrum', 'dark-lines': 'spectrum', 'many-lines': 'spectrum',
  'jar-charged': 'spark', shock: 'spark', 'small-shock': 'spark', 'arm-shock': 'spark', 'keeps-going': 'spark',
  sparks: 'spark', 'sky-sparks': 'spark', 'sky-jar': 'spark',
};

let active = null;
export function setLabData(data) { active = data; }
export function labData() { return active; }
const need = data => { if (!data) throw new Error('No lab data: call setLabData(data) first.'); return data; };

const cutOf = room => {
  if (!Object.hasOwn(ROOM_YEARS, room)) throw new Error(`${room} is not a lab room`);
  return ROOM_YEARS[room];
};

// Every discovery made by the room's last year: Eureka's entries, and the hall's own "ih-YYYY" ids.
export function knownFor(room, data = active) {
  need(data);
  const cut = cutOf(room);
  const ids = new Set(Object.keys(data.cards));
  for (const x of [...Object.values(data.substances), ...Object.values(data.tools)]) if (/^ih-/.test(x.knownFrom)) ids.add(x.knownFrom);
  return [...ids].filter(id => (yearOf(data, id) ?? Infinity) <= cut).sort((a, b) => yearOf(data, a) - yearOf(data, b) || a.localeCompare(b));
}

// Every tool of the period. Electrolysis wires are not bench tools: they are chosen per run.
export function toolsFor(room, data = active) {
  need(data);
  const cut = cutOf(room);
  return Object.values(data.tools).filter(t => !t.wire && (yearOf(data, t.knownFrom) ?? Infinity) <= cut).map(t => t.id);
}

// Every substance of the period that may be taken from the shelf, and common air for the sealed
// chamber (ruling, port document section 5: it is off Eureka's shelf only because open vessels
// already hold it).
export function substancesFor(room, data = active) {
  need(data);
  const ids = shelf(data, knownFor(room, data), []).substances;
  return ids.includes('common-air') ? ids : [...ids, 'common-air'];
}

// A bench for a room's free lab, or for a guided run from its own known list and tools.
export function newLabState({ room = null, known, tools, year, jarOver, setup = [] } = {}, data = active) {
  need(data);
  let bench = newBench({
    known: known ?? (room ? knownFor(room, data) : []),
    tools: tools ?? (room ? toolsFor(room, data) : []),
    year: year ?? (room ? ROOM_YEARS[room] : null),
  });
  if (jarOver) bench.vessels.jar.over = jarOver;
  for (const a of setup) bench = act(data, bench, a).bench;
  bench.history = [];
  return { room, bench };
}

// A guided record from docs/research/labs.json: its own known list, tools, jar and setup.
export function stateForRecord(record, data = active) {
  need(data);
  const year = record.eurekaCard ? data.cards[record.eurekaCard]?.year : record.newTools?.[0]?.year;
  return newLabState({ room: record.room ?? null, known: record.known ?? [], tools: record.tools ?? [], year, jarOver: record.jarOver, setup: record.setup ?? [] }, data);
}

export function labUndo(state) {
  return { ...state, bench: undo(state.bench) };
}

// The plan's action kinds, as Eureka bench actions. Eureka's own actions ({type}) pass through.
function translate(a) {
  if (a == null || typeof a !== 'object') return null;
  if (a.kind == null && typeof a.type === 'string') return { ...a };
  switch (a.kind) {
    case 'pour': case 'add': return { type: 'add', vessel: a.vessel, substance: a.substance, grams: a.grams };
    case 'heat': case 'cool': return { type: 'setTemp', vessel: a.vessel, temp: a.temp };
    case 'collect': return { type: 'collect', from: a.from, into: a.into ?? 'jar', over: a.over };
    case 'test-splint': return { type: 'splint', vessel: a.vessel };
    case 'test-flame': return { type: 'flame', vessel: a.vessel };
    case 'spark': return { type: 'spark', vessel: a.vessel };
    case 'electrolyse': return { type: 'current', vessel: a.vessel, wires: a.wires };
    case 'weigh': return { type: 'weigh', vessel: a.vessel };
    case 'pump': return a.vessel === 'chamber' ? { type: 'pump', vessel: 'chamber' } : { type: 'use', apparatus: 'boyle-air-pump', use: a.use ?? 'pump' };
    case 'prism': return { type: 'use', apparatus: 'newton-prism', use: a.use ?? 'shine' };
    case 'squeeze': return { type: 'compress', vessel: a.vessel ?? 'chamber', atm: a.atm };
    case 'release': return { type: 'expand', vessel: a.vessel ?? 'chamber' };
    case 'set': return { type: 'set', apparatus: a.apparatus, control: a.control, option: a.option };
    case 'use': return { type: 'use', apparatus: a.apparatus, use: a.use };
    default: return null;
  }
}

const refusedOut = (state, text) => ({ state, results: [], notes: [{ kind: 'refused', text }], events: [{ kind: 'refused', text }] });

// Ruling (port document section 6): a gas is caught only in a trough, and the jar stands over the
// trough the player uses.
function troughFor(data, bench, over) {
  const have = Object.entries(TROUGHS).filter(([, id]) => bench.tools.includes(id)).map(([o]) => o);
  if (!have.length) return { error: 'There is no trough on the bench to catch the gas in.' };
  const jar = bench.vessels.jar;
  if (over != null) {
    if (!Object.hasOwn(TROUGHS, over)) return { error: 'Gases are caught over water or over mercury.' };
    if (!have.includes(over)) return { error: `There is no ${over} trough on the bench.` };
    if (jar.contents.length && jar.over !== over) return { error: `The jar already stands over ${jar.over}. Empty it first.` };
    return { over };
  }
  if (have.includes(jar.over)) return { over: jar.over };
  if (jar.contents.length) return { error: `There is no ${jar.over} trough on the bench.` };
  return { over: have[0] };
}

// Electrolysis wires (overlay field): platinum unless brass is asked for. A wire is offered to the
// engine as a tool for this one action only.
function wireTool(data, wires) {
  if (wires == null || wires === 'platinum') return { tool: null };
  const tool = Object.values(data.tools).find(t => t.wire === wires);
  return tool ? { tool: tool.id } : { error: `There are no ${wires} wires on the bench.` };
}

const total = v => v.contents.reduce((s, c) => s + c.grams, 0);

// Grams gained per substance in one vessel between two benches.
function gained(before, after) {
  const was = new Map(before.contents.map(c => [c.id, c.grams]));
  return after.contents.map(c => ({ id: c.id, grams: c.grams - (was.get(c.id) ?? 0) })).filter(c => c.grams > 1e-9);
}

function diffOf(before, after) {
  const changes = {};
  for (const [name, v] of Object.entries(after.vessels)) {
    const old = before.vessels[name];
    const same = old.temp === v.temp && old.atm === v.atm && old.contents.length === v.contents.length
      && old.contents.every((c, i) => c.id === v.contents[i].id && Math.abs(c.grams - v.contents[i].grams) < 1e-12);
    if (!same) changes[name] = { before: old.contents, after: v.contents, temp: v.temp, atm: v.atm };
  }
  return changes;
}

// A substance's drawing colour; with skipClear, none for the clear, colourless ones.
function colourOf(data, id, skipClear = false) {
  const c = (data.colours ?? []).find(x => x.substance === id);
  return c && !(skipClear && c.clear) ? c.hex : null;
}

// The vessels an action is about, first the one the results belong to.
function vesselsOf(action) {
  if (action.type === 'collect') return { main: 'jar', from: action.from };
  return { main: action.vessel ?? null };
}

function sortResults(data, action, events, before, after) {
  const results = [], notes = [];
  const { main } = vesselsOf(action);
  const vBefore = main ? before.vessels[main] : null, vAfter = main ? after.vessels[main] : null;
  const newGases = () => (vAfter ? gained(vBefore, vAfter).filter(c => stateAt(data.substances[c.id], vAfter.temp) === 'gas') : []);
  const gasResults = (cue, text, rule) => {
    const gases = newGases();
    if (!gases.length) return [{ kind: 'gas', vessel: main, cue, text, rule, litres: vAfter ? gasVolume(data, vAfter) : 0 }];
    return gases.map(c => {
      const r = { kind: 'gas', vessel: main, cue, text, rule, substance: c.id, grams: c.grams, litres: gasLitres(data.substances[c.id], c.grams, vAfter.temp, vAfter.atm) };
      const at = rule && data.rules.find(x => x.id === rule)?.at?.[c.id];
      if (at) r.at = at;
      return r;
    });
  };
  if (action.type === 'setTemp' && vAfter && vAfter.temp !== vBefore.temp) {
    results.push({ kind: 'heat', vessel: main, temp: vAfter.temp, from: vBefore.temp, text: events.find(e => e.kind === 'change')?.text ?? '' });
  }
  for (const e of events) {
    if (e.safety) notes.push({ kind: 'safety', text: e.safety });
    if (e.note) notes.push({ kind: 'note', substance: e.note.substance, text: e.note.text });
    if (e.kind === 'refused' || e.kind === 'limit') { notes.push({ kind: e.kind, text: e.text }); continue; }
    if (e.kind === 'wontGuess') {
      notes.push({ kind: 'wontGuess', text: e.text });
      results.push({ kind: 'none', vessel: main, flagged: true, text: WONT_GUESS_SHOWN });
      continue;
    }
    const base = { vessel: main, text: e.text };
    if (e.rule) base.rule = e.rule;
    if (e.cue) base.cue = e.cue;
    if (action.type === 'use' || action.type === 'set') {
      results.push({ ...base, kind: APPARATUS_KINDS[e.cue] ?? 'none', apparatus: action.apparatus, vessel: undefined });
      continue;
    }
    const kinds = e.cue ? CUE_KINDS[e.cue] ?? ['none']
      : e.kind === 'nothing' ? ['none']
        : action.type === 'setTemp' ? ['heat']
          : action.type === 'compress' || action.type === 'expand' ? ['gas']
            : ['none'];
    let gasDone = false;
    for (const kind of kinds) {
      if (kind === 'gas') { results.push(...gasResults(e.cue, e.text, e.rule)); gasDone = true; continue; }
      if (kind === 'heat' && action.type === 'setTemp' && results.some(r => r.kind === 'heat' && !r.cue)) {
        continue;   // the furnace result already says the temperature; state changes ride on it
      }
      const r = { ...base, kind };
      if (kind === 'explosion') r.size = SIZES[e.cue] ?? 'medium';
      if (kind === 'flame' && (e.cue === 'out' || e.cue === 'goes-out')) r.out = true;
      if (kind === 'mass') r.grams = vAfter ? total(vAfter) : 0;
      if (kind === 'none' && e.kind === 'nothing') r.known = true;
      if (kind === 'colour' || kind === 'flame') {
        // The cue's colour, else the rule's own, else the colour of what the rule makes (not of what was just poured in).
        const rule = e.rule ? data.rules.find(x => x.id === e.rule) : null;
        const made = Object.keys(rule?.produces ?? {});
        const hex = data.cueColours?.[e.cue]?.hex ?? rule?.colour
          ?? made.map(id => colourOf(data, id, true)).find(Boolean)
          ?? (vAfter ? gained(vBefore, vAfter).map(c => colourOf(data, c.id, true)).find(Boolean) : null);
        if (hex) r.colour = hex;
      }
      results.push(r);
    }
    // A change that gives off a gas shows its bubbles too, whatever its cue (red calx drips and fizzes).
    if (!gasDone && e.kind === 'reaction' && newGases().length) results.push(...gasResults(e.cue, e.text, e.rule));
  }
  if (action.type === 'setTemp') {
    const heat = results.find(r => r.kind === 'heat');
    if (heat) heat.text = events.filter(ev => ev.kind === 'change').map(ev => ev.text).join(' ') || heat.text;
  }
  return { results, notes };
}

// The one way to change the hall's lab bench. Never changes the state it is given.
export function labAct(state, action, data = active) {
  need(data);
  const a = translate(action);
  if (!a) return refusedOut(state, "That isn't something this bench can do.");
  let bench = state.bench, wire = null;
  if (a.type === 'collect') {
    const t = troughFor(data, bench, a.over);
    if (t.error) return refusedOut(state, t.error);
    if (bench.vessels.jar.over !== t.over) bench = { ...bench, vessels: { ...bench.vessels, jar: { ...bench.vessels.jar, over: t.over } } };
    delete a.over;
  }
  if (a.type === 'current') {
    const w = wireTool(data, a.wires);
    if (w.error) return refusedOut(state, w.error);
    wire = w.tool;
    if (wire) bench = { ...bench, tools: [...bench.tools, wire] };
    delete a.wires;
  }
  const { bench: out, events } = act(data, bench, a);
  // With brass wires the lab knows only what the brass rules say; anything else it won't guess.
  if (wire && events.some(e => e.rule && data.rules.find(r => r.id === e.rule)?.when?.tool !== wire)) {
    const ev = [{ kind: 'wontGuess', text: WONT_GUESS }];
    const sorted = sortResults(data, a, ev, state.bench, state.bench);
    return { state, results: sorted.results, notes: sorted.notes, events: ev, changes: {} };
  }
  let next = out;
  if (wire && next !== bench) next = { ...next, tools: state.bench.tools, history: [...next.history.slice(0, -1), { ...state.bench, history: [] }] };
  const changed = next !== bench;
  const { results, notes } = sortResults(data, a, events, state.bench, changed ? next : state.bench);
  const newState = changed ? { ...state, bench: next } : state;
  return { state: newState, results, notes, events, changes: changed ? diffOf(state.bench, next) : {} };
}
