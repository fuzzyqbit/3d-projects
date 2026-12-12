// Loads the lab's data and refuses anything that is not fit to teach from:
// every fact must say where it came from and how sure we are.
// Ported from Eureka (docs/js/lab/load.js at fd51ffe). Inventors' Hall changes: the data paths,
// knownFrom also takes the hall's own "ih-YYYY" ids, and an overlay (data/lab/overlay.json) of
// new substances, tools, rules and drawing facts is merged in before validating, so the
// Eureka files stay exact copies.
import { findRuleTies } from './reactions.js';

const CERTAINTY = ['high', 'medium', 'low'];
const KNOWN = /^(1660|e\d+|ih-\d{4})$/;
const VESSELS = ['flask', 'jar', 'retort', 'chamber'];

function sourced(kind, x, problems) {
  if (!Array.isArray(x.sources) || x.sources.length === 0) problems.push(`${kind} ${x.id}: no sources`);
  if (!CERTAINTY.includes(x.certainty)) problems.push(`${kind} ${x.id}: certainty must be high, medium or low`);
}

// An apparatus: its settings and outcomes must name things it has, and no two outcomes may claim the same case.
function apparatusProblems(t, problems) {
  const controls = Object.fromEntries(t.controls.map(c => [c.id, c]));
  const optionOk = (c, o) => controls[c]?.options.some(x => x.id === o);
  for (const c of t.controls) if (!optionOk(c.id, c.start)) problems.push(`tool ${t.id}: control ${c.id} has start ${c.start}, which is not one of its options`);
  const uses = new Set((t.uses ?? []).map(u => u.id));
  const seen = new Set();
  for (const o of t.outcomes ?? []) {
    if (!uses.has(o.use)) problems.push(`tool ${t.id}: an outcome has unknown use ${o.use}`);
    for (const [c, opt] of [...Object.entries(o.when ?? {}), ...Object.entries(o.sets ?? {})]) {
      if (!optionOk(c, opt)) problems.push(`tool ${t.id}: an outcome of ${o.use} names unknown option ${opt} of ${c}`);
    }
    if (!o.text || !o.cue) problems.push(`tool ${t.id}: an outcome of ${o.use} needs a text and a cue`);
    const key = JSON.stringify([o.use, Object.entries(o.when ?? {}).sort()]);
    if (seen.has(key)) problems.push(`tool ${t.id}: two outcomes of ${o.use} claim the same settings`);
    seen.add(key);
  }
  // Two equally specific outcomes whose settings can both hold at once would leave the lab guessing.
  const outs = t.outcomes ?? [];
  outs.forEach((a, i) => outs.slice(i + 1).forEach(b => {
    const wa = a.when ?? {}, wb = b.when ?? {};
    if (a.use !== b.use || Object.keys(wa).length !== Object.keys(wb).length) return;
    if (JSON.stringify(Object.entries(wa).sort()) === JSON.stringify(Object.entries(wb).sort())) return;
    if (Object.keys(wa).every(k => !(k in wb) || wb[k] === wa[k])) problems.push(`tool ${t.id}: two outcomes of ${a.use} could both claim the same settings`);
  }));
}

// Every problem with the data, as plain sentences. An empty list means it is valid.
export function validateLabData(data) {
  const problems = [];
  const { substances = {}, tools = {}, rules = [], cards = {}, lines = {} } = data;
  for (const x of Object.values(lines)) sourced('lines', x, problems);
  const has = id => Object.hasOwn(substances, id);

  for (const s of Object.values(substances)) {
    sourced('substance', s, problems);
    if (!KNOWN.test(s.knownFrom ?? '')) problems.push(`substance ${s.id}: knownFrom must be "1660", an entry id like "e5" or a hall id like "ih-1825"`);
    if (!s.name || !s.look) problems.push(`substance ${s.id}: needs a name and a look`);
    for (const id of s.shows ?? []) if (!Object.hasOwn(lines, id)) problems.push(`substance ${s.id}: the lab has no lines for ${id}`);
  }
  for (const t of Object.values(tools)) {
    sourced('tool', t, problems);
    if (!KNOWN.test(t.knownFrom ?? '')) problems.push(`tool ${t.id}: knownFrom must be "1660", an entry id like "e5" or a hall id like "ih-1825"`);
    for (const need of t.needs ?? []) if (!Object.hasOwn(tools, need)) problems.push(`tool ${t.id}: needs unknown tool ${need}`);
    if (t.controls) apparatusProblems(t, problems);
    for (const c of t.puzzle?.cards ?? []) {
      if (!Number.isInteger(c.family) || c.family < 0 || c.family >= t.puzzle.columns.length) problems.push(`tool ${t.id}: card ${c.symbol} has no family the puzzle has`);
    }
  }
  const ruleIds = new Set();
  for (const r of rules) {
    sourced('rule', r, problems);
    if (ruleIds.has(r.id)) problems.push(`rule ${r.id}: used twice`);
    ruleIds.add(r.id);
    const ids = [...(r.inputs ?? []), ...Object.keys(r.consumes ?? {}), ...Object.keys(r.produces ?? {}), ...(r.alongside ?? [])];
    for (const id of ids) if (!has(id)) problems.push(`rule ${r.id}: unknown substance ${id}`);
    if (r.when?.tool && !Object.hasOwn(tools, r.when.tool)) problems.push(`rule ${r.id}: unknown tool ${r.when.tool}`);
    for (const id of Object.keys(r.limit ?? {})) if (!Object.hasOwn(r.consumes ?? {}, id)) problems.push(`rule ${r.id}: a limit on ${id}, which it does not use up`);
  }
  for (const c of Object.values(cards)) {
    sourced('card', c, problems);
    for (const t of c.tools ?? []) if (!Object.hasOwn(tools, t)) problems.push(`card ${c.id}: unknown tool ${t}`);
    for (const s of c.shelf ?? []) if (!has(s)) problems.push(`card ${c.id}: unknown substance ${s}`);
    const actions = [...(c.setup ?? []), ...(c.solution ?? [])];
    for (const a of actions) {
      for (const v of [a.vessel, a.from, a.into]) if (v !== undefined && !VESSELS.includes(v)) problems.push(`card ${c.id}: unknown vessel ${v}`);
      if (a.substance !== undefined && !has(a.substance)) problems.push(`card ${c.id}: unknown substance ${a.substance}`);
    }
    const flat = k => (k.type === 'all' ? (k.checks ?? []).flatMap(flat) : [k]);
    for (const k of (c.steps ?? []).flatMap(step => flat(step.check ?? {}))) {
      if (k.vessel !== undefined && !VESSELS.includes(k.vessel)) problems.push(`card ${c.id}: unknown vessel ${k.vessel}`);
      if (k.substance !== undefined && !has(k.substance)) problems.push(`card ${c.id}: unknown substance ${k.substance}`);
    }
  }
  return problems;
}

function keyed(kind, list, problems) {
  const out = {};
  for (const x of list) {
    if (Object.hasOwn(out, x.id)) problems.push(`${kind} ${x.id}: used twice`);
    out[x.id] = x;
  }
  return out;
}

// The year a knownFrom id stands for: 1660, an entry's card year, or the year in a hall id.
export function yearOf(data, knownFrom) {
  if (knownFrom === '1660') return 1660;
  const hall = /^ih-(\d{4})$/.exec(knownFrom ?? '');
  if (hall) return Number(hall[1]);
  return data.cards?.[knownFrom]?.year ?? null;
}

// The overlay may only add, and may change an existing rule or tool only in these ways.
const RULE_PATCHES = ['at', 'alongside', 'safety'];
const TOOL_PATCHES = ['addOutcomes'];

// Merge the hall's overlay into Eureka's lists (before they are keyed). Returns new lists.
export function mergeOverlay(raw, overlay) {
  if (!overlay) return { ...raw, colours: [], cueColours: {} };
  const problems = [];
  const rules = raw.rules.map(r => {
    const patch = overlay.rulePatches?.[r.id];
    if (!patch) return r;
    const out = { ...r };
    for (const [k, v] of Object.entries(patch)) {
      if (!RULE_PATCHES.includes(k)) problems.push(`overlay: rule ${r.id} cannot be patched with ${k}`);
      else if (k === 'alongside') out.alongside = [...new Set([...(r.alongside ?? []), ...v])];
      else out[k] = v;
    }
    return out;
  });
  for (const id of Object.keys(overlay.rulePatches ?? {})) if (!raw.rules.some(r => r.id === id)) problems.push(`overlay: patch for unknown rule ${id}`);
  const tools = raw.tools.map(t => {
    const patch = overlay.toolPatches?.[t.id];
    if (!patch) return t;
    const out = { ...t };
    for (const [k, v] of Object.entries(patch)) {
      if (!TOOL_PATCHES.includes(k)) problems.push(`overlay: tool ${t.id} cannot be patched with ${k}`);
      else out.outcomes = [...(t.outcomes ?? []), ...v];
    }
    return out;
  });
  for (const id of Object.keys(overlay.toolPatches ?? {})) if (!raw.tools.some(t => t.id === id)) problems.push(`overlay: patch for unknown tool ${id}`);
  if (problems.length) throw new Error('The lab overlay has problems:\n' + problems.join('\n'));
  return {
    substances: [...raw.substances, ...(overlay.substances ?? [])],
    tools: [...tools, ...(overlay.tools ?? [])],
    rules: [...rules, ...(overlay.rules ?? [])],
    cards: raw.cards,
    lines: raw.lines,
    colours: overlay.colours ?? [],
    cueColours: overlay.cueColours ?? {},
    apparatusSafety: overlay.apparatusSafety ?? {},
  };
}

// The hall's own checks on what the overlay adds: electrolysis wires and drawing colours.
export function hallProblems(data) {
  const problems = [];
  for (const r of data.rules) {
    for (const [id, wire] of Object.entries(r.at ?? {})) {
      if (r.trigger !== 'current') problems.push(`rule ${r.id}: only a current rule has wires`);
      if (wire !== '+' && wire !== '-') problems.push(`rule ${r.id}: ${id} must be at the + or - wire`);
      if (!Object.hasOwn(r.produces ?? {}, id)) problems.push(`rule ${r.id}: ${id} is at a wire but is not made`);
    }
  }
  for (const r of data.rules) {
    if (r.colour == null) continue;
    if (!/^#[0-9a-f]{6}$/.test(r.colour)) problems.push(`rule ${r.id}: colour ${r.colour} is not a colour`);
    if (!r.colourWord || !r.seen.toLowerCase().includes(r.colourWord.toLowerCase())) problems.push(`rule ${r.id}: its text does not say "${r.colourWord}"`);
  }
  for (const c of data.colours ?? []) {
    const s = data.substances[c.substance];
    if (!s) { problems.push(`colour for unknown substance ${c.substance}`); continue; }
    if (!/^#[0-9a-f]{6}$/.test(c.hex)) problems.push(`colour for ${c.substance}: ${c.hex} is not a colour`);
    const words = Object.values(s.look).filter(Boolean).join(' ').toLowerCase();
    if (!c.word || !words.includes(c.word.toLowerCase())) problems.push(`colour for ${c.substance}: its look does not say "${c.word}"`);
  }
  // A colour for a cue (limewater turning milky) must come from what a rule with that cue says.
  for (const [cue, c] of Object.entries(data.cueColours ?? {})) {
    if (!/^#[0-9a-f]{6}$/.test(c.hex ?? '')) problems.push(`colour for cue ${cue}: ${c.hex} is not a colour`);
    const said = data.rules.filter(r => r.cue === cue).map(r => r.seen.toLowerCase());
    if (!said.length) problems.push(`colour for cue ${cue}: no rule has that cue`);
    else if (!c.word || !said.some(t => t.includes(c.word.toLowerCase()))) problems.push(`colour for cue ${cue}: no rule with that cue says "${c.word}"`);
  }
  return problems;
}

// Key the lists by id and check everything. Throws with every problem found.
export function buildLabData(raw) {
  const problems = [];
  const data = {
    substances: keyed('substance', raw.substances, problems), tools: keyed('tool', raw.tools, problems),
    rules: raw.rules, cards: keyed('card', raw.cards, problems), lines: keyed('lines', raw.lines, problems),
  };
  if (raw.colours) { data.colours = raw.colours; data.cueColours = raw.cueColours ?? {}; }
  // The hall's safety lines for apparatus (overlay apparatusSafety): {toolId: {safety, holds?: {control: {option: substance}}}}.
  if (raw.apparatusSafety) {
    data.apparatusSafety = raw.apparatusSafety;
    for (const [id, a] of Object.entries(raw.apparatusSafety)) {
      if (!data.tools[id]) problems.push(`apparatusSafety: unknown tool ${id}`);
      for (const opts of Object.values(a.holds ?? {})) for (const s of Object.values(opts)) if (!data.substances[s]) problems.push(`apparatusSafety: ${id} holds unknown substance ${s}`);
    }
  }
  problems.push(...validateLabData(data));
  if (raw.colours) problems.push(...hallProblems(data), ...findRuleTies(data));
  if (problems.length) throw new Error('The lab data has problems:\n' + problems.join('\n'));
  return data;
}

export const LAB_FILES = {
  substances: 'data/lab/substances.json', tools: 'data/lab/tools.json', rules: 'data/lab/rules.json',
  cards: 'data/lab/eureka-steps.json', lines: 'data/lab/lines.json', overlay: 'data/lab/overlay.json',
};

// fetchJson(path) resolves to the parsed JSON at docs/<path>. Without an overlay file the data is
// exactly Eureka's.
export async function loadLabData(fetchJson) {
  const [substances, tools, rules, cards, lines] = await Promise.all([
    fetchJson(LAB_FILES.substances), fetchJson(LAB_FILES.tools),
    fetchJson(LAB_FILES.rules), fetchJson(LAB_FILES.cards), fetchJson(LAB_FILES.lines),
  ]);
  let overlay = null;
  try { overlay = (await fetchJson(LAB_FILES.overlay)) ?? null; } catch { overlay = null; }
  const raw = { substances, tools, rules, cards, lines };
  return buildLabData(overlay ? mergeOverlay(raw, overlay) : raw);
}
