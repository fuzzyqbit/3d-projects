// The notebook's contents, worked out from the save (core/save.js) and the content
// (core/content.js). Pure: ui/notebook.js draws it.
//
//   createNotebook(progress, content) -> {
//     add(card) -> boolean        a finished piece's page, once (card: {id, kind?, room?})
//     has(id), sections(), page(id), counts(), order(),
//     lore(room)                  "What I learned on the Nile": the era lore found there (core/lore.js),
//                                 or null when content.lore is not loaded or the world has none to find
//   }
//
// The pages run by period in the order of the hall's doorways. Every guided invention and
// experiment has a place: found ones a page with the history card, the sources and what the
// player's own build did; the rest an empty slot with a hint of what waits in that room.
import { ROOMS } from './rooms.js';
import { addCard } from './save.js';
import { loreAnchors, findable, isFound } from './lore.js';

/** The period rooms, in the order the notebook (and the hall's doorways) take them. */
export const NOTEBOOK_ROOMS = Object.freeze(['smithy', 'nile', 'classical', 'lab1660', 'lab1700', 'lab1800', 'steam']);

const round = (v, d = 0) => { const k = 10 ** d; return Math.round(v * k) / k; };
// A number as one writes it: 62, 7.5, 0.45, 1,200.
export function fmt(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return String(v);
  const a = Math.abs(v);
  const r = a >= 100 ? round(v) : a >= 10 ? round(v, 1) : a >= 1 ? round(v, 2) : round(v, 3);
  const s = String(r);
  if (a >= 10000) return r.toLocaleString('en-GB');
  return s.replace(/\.0+$/, '');
}
const pct = (v) => `${Math.round(v * 100)}%`;

/**
 * How each number a run gives reads in the notebook, after "Your <machine>" or as a line of its
 * own. Keys the table does not know are not shown (a page shows what reads well, not every
 * internal reading).
 */
export const NUMBER_LINES = {
  // the smithy
  hearthTemp_C: (v) => `brought the fire to ${fmt(v)} °C`,
  withoutBlast_C: (v) => `without the blast it would have stayed near ${fmt(v)} °C`,
  pourTemp_C: (v) => `poured the bronze at ${fmt(v)} °C`,
  metalAtMould_C: (v) => `the metal was still ${fmt(v)} °C as it ran into the mould`,
  tinFraction: (v) => `${pct(v)} tin to the copper`,
  axeMass_g: (v) => `cast an axe of ${fmt(v)} g`,
  edgeHardness_HV: (v) => `hammered the edge to about ${fmt(v)} on the Vickers scale, some ${fmt(Math.round(v / 10) / 10)} times as hard as cast (an estimate: one source)`,
  // the Nile
  flow_l_s: (v) => `lifted ${fmt(v * 60)} litres of water a minute`,
  lift_m: (v) => `raised it ${fmt(v)} m`,
  leverRatio: (v) => `a beam of ${fmt(v)} to 1`,
  counterweight_kg: (v) => `a ${fmt(v)} kg counterweight of mud`,
  handForce_kgf: (v) => `the bucket came down with a pull of only ${fmt(v)} kg`,
  level_cubits: (v) => `read a flood of ${fmt(v)} cubits`,
  haulersLevelDry: (v) => `${fmt(v)} haulers to drag the block on dry ground`,
  haulersLevelWet: (v) => `only ${fmt(v)} once the track was wetted`,
  haulersRamp10Wet: (v) => `${fmt(v)} up a one-in-ten ramp`,
  leverEffort_kgf: (v) => `a lever needed ${fmt(v)} kg of push`,
  // Greek and Roman
  angle_deg: (v) => `set the screw at ${fmt(v)}°`,
  power_W: (v) => `turned by a man's ${fmt(v)} W`,
  falls: (v) => `${fmt(v)} falls of rope`,
  wheelAxleRatio: (v) => `a wheel ${fmt(v)} times the axle`,
  realLift_t: (v) => `could raise ${fmt(v)} tonnes`,
  lift_m_s: (v) => `raised the stone 10 m in ${fmt(10 / v / 60)} minutes`,
  wheel_rpm: (v) => `the wheel turned ${fmt(v)} times a minute`,
  runner_rpm: (v) => `the millstone ${fmt(v)} times a minute`,
  flour_kg_h: (v) => `ground ${fmt(v)} kg of flour an hour`,
  work_W: (v) => `gave ${fmt(v)} W of useful work`,
  // steam
  strokes_per_min: (v) => `ran at ${fmt(v)} strokes a minute`,
  waterPerStroke_L: (v) => `${fmt(v)} litres up the pit at every stroke`,
  workingForce_kN: (v) => `the air pressed the piston down with ${fmt(v)} kN`,
  force_kN: (v) => `the piston pulled with ${fmt(v)} kN`,
  condenser_kPa: (v) => `the condenser held ${fmt(v)} kPa, against the air's 101`,
  coalSaving: (v) => `saved ${pct(v)} of the coal`,
  duty_million_ftlb: (v) => `a duty of ${fmt(v)} million foot-pounds a bushel of coal`,
  // experiments (bench-save.js experimentNumbers)
  hottest_C: (v) => `heated to ${fmt(v)} °C`,
  massBefore_g: (v) => `weighed ${fmt(v)} g before`,
  massAfter_g: (v) => `and ${fmt(v)} g after`,
  mass_g: (v) => `weighed ${fmt(v)} g`,
  airMost_mL: (v) => `trapped air from ${fmt(v)} mL`,
  airLeast_mL: (v) => `squeezed it to ${fmt(v)} mL`,
};
// The line that leads the results, by invention (the rest follow in table order).
const LEAD = { 'shaduf': 'flow_l_s', 'archimedes-screw': 'flow_l_s', 'newcomen-atmospheric-engine': 'flow_l_s', 'vitruvian-water-mill': 'flour_kg_h', 'treadwheel-crane': 'realLift_t', 'pot-bellows-hearth': 'hearthTemp_C', 'bronze-axe-casting': 'axeMass_g', 'nilometer': 'level_cubits', 'block-sledge-ramp': 'haulersLevelWet', 'watt-separate-condenser-engine': 'coalSaving' };
const GAS_NAMES = { hydrogen: 'inflammable air', oxygen: 'dephlogisticated air', 'carbon-dioxide': 'fixed air', nitrogen: 'phlogisticated air', mercury: 'quicksilver vapour' };

/** A record's short name: "Shaduf (swing-beam water lift)" -> "shaduf". */
export function shortName(name) {
  const s = String(name ?? '').replace(/\s*\(.*\)\s*$/, '').replace(/^(Bonus|The)\s*:?\s*/i, '').trim();
  return /^[A-Z][a-z]/.test(s) && !/^(Archimedes|Newcomen|Watt|Boyle|Newton|Volta|Hales|Fahrenheit|Lavoisier|Leyden|Vitruvi|Roman|Florentine)/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

/**
 * What the player's own build did, as lines in the inventor's hand: the first reads
 * "Your shaduf lifted 62 litres of water a minute", the rest are short lines. At most `max`.
 */
export function achievedLines(record, numbers, { max = 4 } = {}) {
  const out = [];
  const n = numbers ?? {};
  const keys = Object.keys(NUMBER_LINES).filter((k) => typeof n[k] === 'number' && Number.isFinite(n[k]));
  const lead = LEAD[record?.id];
  if (lead && keys.includes(lead)) { keys.splice(keys.indexOf(lead), 1); keys.unshift(lead); }
  const gasName = (id) => GAS_NAMES[id] ?? id.replace(/-/g, ' ');
  const caught = Object.keys(n).filter((k) => /^gas_.+_mL$/.test(k) && Number.isFinite(n[k]) && n[k] > 0 && !/mercury/.test(k)).map((k) => k.slice(4, -3));
  for (const id of caught) out.push(`caught ${fmt(n[`gas_${id}_mL`])} mL of ${gasName(id)}`);
  for (const k of Object.keys(n).filter((k) => /^made_.+_mL$/.test(k) && Number.isFinite(n[k]) && n[k] > 0 && !/mercury/.test(k))) {
    const id = k.slice(5, -3);
    if (!caught.includes(id)) out.push(`gave off ${fmt(n[k])} mL of ${gasName(id)}`);
  }
  for (const k of keys) {
    if (k === 'massAfter_g' && !keys.includes('massBefore_g')) continue;
    out.push(NUMBER_LINES[k](n[k]));
  }
  // "weighed 21 g before" + "and 21.2 g after" read as one line.
  const bi = out.findIndex((l) => l.startsWith('weighed') && l.endsWith('before'));
  if (bi >= 0 && out[bi + 1]?.startsWith('and ')) out.splice(bi, 2, `${out[bi]} ${out[bi + 1]}`);
  const mi = out.findIndex((l) => l.startsWith('trapped air from'));
  if (mi >= 0 && out[mi + 1]?.startsWith('squeezed')) out.splice(mi, 2, `${out[mi]} and ${out[mi + 1].replace(/^squeezed it/, 'squeezed it')}`);
  const lines = out.slice(0, max);
  if (lines.length && record) lines[0] = `Your ${record.kind === 'experiment' || record.setup ? 'experiment' : shortName(record.name)} ${lines[0]}`;
  return lines;
}

/** Split a source line into its title and its link (the first http(s) URL in it). */
export function splitSource(s) {
  const text = String(s ?? '');
  const m = text.match(/https?:\/\/[^\s)]+/);
  if (!m) return { title: text.trim(), url: null, note: '' };
  const before = text.slice(0, m.index).replace(/[:,\s]+$/, '').trim();
  const after = text.slice(m.index + m[0].length).replace(/^[\s,.;:]+/, '').trim();
  return { title: before || m[0].replace(/^https?:\/\//, '').replace(/\/.*$/, ''), url: m[0].replace(/[.,;]+$/, ''), note: after };
}

// What the levels mean (docs/data/lab/overlay.json's about, the research's own scale).
const SURE = { high: 'two independent reliable sources agree', medium: 'one reliable source', low: 'not confirmed' };
/**
 * A record's certainty as {level, reason}: the level its main claims have (the first of high,
 * medium or low it names), and the rest of the research's own words as the reason ("for the
 * method and temperatures; medium for ..."), or the level's meaning when it gives only the level.
 */
export function certaintyLine(certainty) {
  const t = String(certainty ?? '').trim();
  const m = /\b(high|medium|low)\b/i.exec(t);
  if (!m) return null;
  const level = m[1].toLowerCase();
  const reason = t.slice(m.index + m[0].length).replace(/^[\s:.,;-]+/, '').trim();
  return { level, reason: reason || SURE[level] };
}

/** The pieces of a room, in the content's order. */
function itemsOf(content, room) {
  const inv = (content?.inventions ?? []).filter((r) => r.room === room).map((r) => ({ record: r, kind: 'invention' }));
  const exp = (content?.experiments ?? []).filter((r) => r.room === room).map((r) => ({ record: r, kind: 'experiment' }));
  return [...inv, ...exp];
}

/** How many pages the notebook has of all it can hold (a page for a piece no longer in the content is not counted). */
export function notebookTally(progress, content) {
  const ids = new Set([...(content?.inventions ?? []), ...(content?.experiments ?? [])].map((r) => r.id));
  return { found: new Set((progress?.cards ?? []).map((c) => c.id).filter((id) => ids.has(id))).size, total: ids.size };
}

export function createNotebook(progress, content) {
  const recordOf = (id) => (content?.inventions ?? []).find((r) => r.id === id) ?? (content?.experiments ?? []).find((r) => r.id === id) ?? null;
  const has = (id) => progress.cards.some((c) => c.id === id);

  function sections() {
    return NOTEBOOK_ROOMS.map((room) => {
      const r = ROOMS[room];
      const items = itemsOf(content, room).map(({ record, kind }) => ({
        id: record.id, kind, name: record.name, short: shortName(record.name), found: has(record.id),
        hint: record.card?.why ?? '', bonus: /^Bonus\b/i.test(record.name),
      }));
      return { room, name: r?.name ?? room, period: r?.period ?? '', kind: r?.kind ?? 'workshop', items, found: items.filter((i) => i.found).length, total: items.length };
    });
  }

  function page(id) {
    const record = recordOf(id);
    if (!record) return null;
    const kind = content.inventions?.includes(record) ? 'invention' : 'experiment';
    const done = progress.done[id] ?? null;
    const card = record.card ?? {};
    const lastSee = kind === 'experiment' ? [...(record.steps ?? [])].reverse().find((s) => s.see)?.see ?? '' : '';
    return {
      id, kind, room: record.room, roomName: ROOMS[record.room]?.name ?? record.room, period: ROOMS[record.room]?.period ?? '',
      name: record.name, short: shortName(record.name), found: has(id), at: done?.at ?? progress.cards.find((c) => c.id === id)?.at ?? null,
      card: { who: card.who ?? '', when: card.when ?? '', where: card.where ?? '', why: card.why ?? '', text: card.text ?? '' },
      sources: (record.sources ?? []).map(splitSource),
      lines: achievedLines({ ...record, kind }, done?.numbers ?? {}),
      saw: lastSee,
      looks: record.run?.looks ?? '',
      certainty: typeof record.certainty === 'string' ? record.certainty : '',
      sure: certaintyLine(record.certainty),
      // Where the game simplifies: an invention's notes, an experiment's simplifications.
      simplifies: [...(kind === 'invention' ? record.notes ?? [] : record.simplifications ?? [])].filter((s) => typeof s === 'string' && s),
      safety: Array.isArray(record.safety) ? record.safety.join(' ') : typeof record.safety === 'string' ? record.safety : '',
    };
  }

  /** Every place in the notebook, in order: {room, id|null (the section's opening), found}. */
  function order() {
    const out = [];
    for (const s of sections()) {
      out.push({ room: s.room, id: null });
      for (const i of s.items) out.push({ room: s.room, id: i.id, found: i.found });
    }
    return out;
  }

  function counts() {
    const s = sections();
    return { found: s.reduce((n, x) => n + x.found, 0), total: s.reduce((n, x) => n + x.total, 0), byRoom: Object.fromEntries(s.map((x) => [x.room, { found: x.found, total: x.total }])) };
  }

  /** The free workshop's known machines, in the order they were first made. */
  function machines() { return (progress.machineCards ?? []).map((c) => ({ id: c.id, name: c.name, short: shortName(c.name), found: true, at: c.at })); }
  /** A machine's page: its card, its headline and the numbers it gave. */
  function machinePage(id) {
    const c = (progress.machineCards ?? []).find((x) => x.id === id);
    if (!c) return null;
    const words = (k) => k.replace(/_([a-zA-Z]+)$/, ' ($1)').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
    const lines = [c.headline || `Your ${shortName(c.name).toLowerCase()} worked`, ...Object.entries(c.numbers ?? {}).filter(([, v]) => typeof v === 'number').slice(0, 4).map(([k, v]) => `${words(k)}: ${fmt(v)}`)];
    return {
      id, kind: 'machine', name: c.name, short: shortName(c.name), at: c.at, found: true,
      card: { who: c.who, when: c.when, where: c.where, why: c.why, text: c.text }, lines, hasModel: !!c.parts?.length,
    };
  }

  /**
   * The era lore of a world for its notebook pages: {room, title, era, found, total, entries}, each
   * entry {id, kind: 'sight'|'person', title, text?, role?, lines?, source, certainty, hint, found}.
   * Only what the world's anchors make findable counts; a world with none gives null.
   */
  function lore(room) {
    const L = content?.lore?.[room];
    if (!L) return null;
    const all = findable(L, loreAnchors(ROOMS[room]));
    if (!all.length) return null;
    const entries = all.map(({ kind, e }) => ({
      id: e.id, kind, title: kind === 'sight' ? e.title : e.role.charAt(0).toUpperCase() + e.role.slice(1),
      ...(kind === 'sight' ? { text: e.text } : { role: e.role, lines: [...e.lines] }),
      source: e.source, certainty: e.certainty, hint: e.hint ?? (kind === 'person' ? e.role : ''), found: isFound(progress, room, e.id),
    }));
    return { room, title: `What I learned ${L.era?.in ?? `in ${ROOMS[room]?.name ?? room}`}`, era: L.era ?? null, found: entries.filter((x) => x.found).length, total: entries.length, entries };
  }

  return {
    machines, machinePage, lore,
    add(card) { const r = recordOf(card?.id); return addCard(progress, { id: card?.id, kind: card?.kind ?? (r && content.experiments?.includes(r) ? 'experiment' : 'invention'), room: card?.room ?? r?.room ?? null }); },
    has, sections, page, order, counts, record: recordOf,
  };
}
