// The mission engine: one mission being played. Pure: no drawing, no three.js, no DOM. It holds a
// mission's record (the save's own, changed in place) and changes it in exactly one way, by events;
// each event returns the effects the page acts on (cards, the objective, a fight to start, a save).
//
//   createMission(def, record = freshRecord(), {lore?, loreFound?}) -> M
//       def: a mission record (docs/js/missions/index.js); record: the save's (core/save.js's
//       missionRecord); lore: the world's lore file (docs/data/lore/<world>.json), for the titles and
//       texts of sights; loreFound: the lore ids the player has already found in this world.
//       M.def, M.rec, M.clock (seconds: the time walked plus the penalties), M.hintAt (the clock time
//       walked at which the next hint comes), M.encounter (the fight in progress, or null),
//       M.loreFound (a Set of lore ids).
//   missionEvent(M, ev) -> effects[]          the only way state changes
//   objectiveOf(M) -> {text, at?: [x, z], bench?}
//   encounterReady(M) -> id | null            the first fight whose trigger is met and which is not won
//   freshRecord()
//
// EVENTS
//   {type: 'arrive'}                          the player steps into the mission's world
//   {type: 'tick', dt, pos?: {x, z}}          sent only while playing in the field (not paused, no card
//                                             up, not at the bench); pos lets a ready fight start
//   {type: 'mark', target: {kind: 'anomaly' | 'sight', id}}      "this does not belong"
//   {type: 'heard', sneak}                    a sneak's slip line was shown
//   {type: 'challenge', person: {sneak?: id, role}}              "you are no local"
//   {type: 'encounterWon', id, yields?}       the fight in progress is won
//   {type: 'recalled'}                        the player fell to 0 HP and was pulled back
//   {type: 'restoreDone'}                     the restore job was finished at the bench
//   {type: 'return', id, choice}              at a return plinth (an anomaly of kind 'return'): the
//                                             place and time chosen for the thing under glass
//   {type: 'station', id}                     E at one of a shutdown's stations (a restore of kind
//                                             'shutdown'): one step of its work
//   {type: 'loreFound', id}                   the player read a sight or heard a person out
//   {type: 'leave'}                           the player leaves the world before it is healed
//
// EFFECTS
//   {type: 'act', act}                        'investigate' | 'fight' | 'restore' | 'done'
//   {type: 'objective', text, at?, bench?}
//   {type: 'found', id, title, why, source, n, of}
//   {type: 'wrongMark', id, title, why, source, penalty, charged}  a real sight: why it belongs
//   {type: 'exposed', sneak, correction: {says, truth, source}, at: [x, z]}
//                                             the page hides the person and puts a Collector there
//                                             (its skirmish is the field's own: the engine counts
//                                             only this mission's encounters)
//   {type: 'wrongAccusation', role, penalty}
//   {type: 'startEncounter', id}
//   {type: 'yield', id, name}
//   {type: 'hint', text, lore}                names lore to read, never the anomaly or its place
//   {type: 'corrections', corrections: [{id, role, says, truth, source}]}
//                                             on leaving: every slip heard whose sneak was not caught
//   {type: 'returned', id, title, home, why, source, label, n, of, load}
//                                             the thing is sent home (load: found / of, the engine's
//                                             overload); label: its Collectors' label put right, or null
//   {type: 'wrongReturn', id, choice, title, chose, no, source, penalty, charged}
//                                             not there: `no` says what is so (the lore's own words)
//   {type: 'stationStep', id, step, of, text} one step of a station done; text: the next step
//   {type: 'stationDone', id, name, text, n, of}
//   {type: 'stationWrong', id, name, text, penalty}   out of order: it is undone, and says why
//   {type: 'healed', commendations}           the page adds them to the save and opens the next
//                                             mission (awardHealing does both)
//   {type: 'debrief', debrief}                mission/casebook.js's debriefOf, with `commendations`
//   {type: 'save'}
//
// RULES
// - A mission is played once arrived in (state 'active'); a locked one cannot be arrived in, and a
//   healed one takes no events at all.
// - An encounter starts when its trigger is met and the player comes within its `r` (and not within
//   FIGHT_GRACE seconds of the last find: a thing found on a fight's own ground is read about first). The boss (the
//   last encounter) is ready only when every other encounter is won. One fight at a time. Marks and
//   challenges wait while a fight is on.
// - Winning the boss begins the restore; `restoreDone` heals the mission, once.
// - A mission whose anomalies are returns (kind 'return': the Vault) is investigated by sending each
//   thing home: a right choice finds it, a wrong one costs what a wrong call costs (once a choice)
//   and is kept in the record's `misses` ('<id>/<choice>') so the casebook can put it right. X marks
//   nothing there. A fight's trigger may ask for finds and earlier fights both.
// - A restore of kind 'shutdown' has no bench: its stations are worked in the record's order, a
//   step an E. A station worked out of order is undone (nothing is lost but PENALTY.wrongStation
//   seconds); the record keeps the stations finished (`stations`), and the last one heals the mission.
// - The clock moves only by ticks; penalties (PENALTY, mission/anomalies.js) add to it.
// - A hint comes after HINT_AFTER seconds of the field without a find, while something is still
//   unfound: "read about ..." naming a sight one of its `needs` (a person only where no sight
//   teaches it), preferring lore the player has not read. It never names the anomaly or where it is.
// - A real sight marked "does not belong" is a wrong call that teaches why it belongs (the sight's
//   own text and source). The same sight marked again shows the card again and is not charged again.
// - Nothing false is left standing: a slip is corrected when its sneak is exposed, at the debrief
//   (every sneak, heard or not) and, for a mission left part way, on leaving the world (`leave`
//   gives the corrections owed, each time, until the sneak is caught or the mission healed; in the
//   record it only ends a fight unwon, which comes round again).
// - A fight in progress is not kept: arriving again (a reload) finds the record investigating, the
//   encounter not won, the penalties and recalls as they were.
import { freshRecord, openNext } from '../core/save.js';
import { theRole } from '../core/lore.js';
import { PENALTY } from './anomalies.js';
import { correctionOf } from './sneaks.js';
import { scoreOf, commendationsFor } from './score.js';
import { debriefOf, uncorrected } from './casebook.js';

export { freshRecord };

/** Seconds of the field without a find before a hint. */
export const HINT_AFTER = 240;
/** Seconds of the field after a find before a fight may begin: the find's own notice is read first (a fight takes the notices down). */
export const FIGHT_GRACE = 5;

const isStub = (def) => !def || def.stub || !Array.isArray(def.anomalies) || !Array.isArray(def.encounters);
const finite = (n) => typeof n === 'number' && Number.isFinite(n);

export function createMission(def, record = freshRecord(), { lore = null, loreFound = [] } = {}) {
  if (isStub(def)) throw new Error(`mission: "${def?.id ?? '?'}" is a stub, not a mission to play`);
  const M = {
    def, rec: record, lore,
    encounter: null,
    hintAt: (record.time ?? 0) + HINT_AFTER,
    loreFound: new Set(loreFound ?? []),
    wrongSights: new Set(),
    hinted: [],
    fightAfter: 0, // the clock time walked before which no fight begins (FIGHT_GRACE after a find)
    get clock() { return this.rec.time + this.rec.penalties; },
  };
  return M;
}

const anomalyOf = (M, id) => M.def.anomalies.find((a) => a.id === id) ?? null;
const encounterOf = (M, id) => M.def.encounters.find((e) => e.id === id) ?? null;
const sneakOf = (M, id) => (M.def.sneaks ?? []).find((s) => s.id === id) ?? null;
const sightOf = (M, id) => M.lore?.sights?.find((s) => s.id === id) ?? null;
const personOf = (M, id) => M.lore?.people?.find((p) => p.id === id) ?? null;
const bossOf = (def) => def.encounters.find((e) => e.boss) ?? def.encounters[def.encounters.length - 1];
const playing = (M) => M.rec.state === 'active' && M.rec.act !== 'done';
/** A mission whose anomalies are things to send home (the Vault). */
export const hasReturns = (def) => !!def?.anomalies?.length && def.anomalies.every((a) => a.kind === 'return');
/** A mission whose restore is a shutdown worked at stations, not a build at a bench. */
export const isShutdown = (def) => def?.restore?.kind === 'shutdown' && Array.isArray(def.restore.stations);
/** The shutdown's next station (the record's order), or null when all are done or there is none. */
export function nextStation(M) {
  if (!isShutdown(M.def)) return null;
  const done = M.rec.stations ?? [];
  return M.def.restore.stations.find((q) => !done.includes(q.id)) ?? null;
}

function triggerMet(M, enc) {
  const { rec, def } = M;
  if (rec.won.includes(enc.id)) return false;
  if (enc === bossOf(def) && !def.encounters.every((e) => e === enc || rec.won.includes(e.id))) return false;
  const t = enc.trigger ?? {};
  if (finite(t.found) && rec.found.length < t.found) return false;
  if (Array.isArray(t.after) && !t.after.every((id) => rec.won.includes(id))) return false;
  return true;
}
const readyList = (M) => (playing(M) && M.rec.act === 'investigate' && !M.encounter ? M.def.encounters.filter((e) => triggerMet(M, e)) : []);

/** The first encounter whose trigger is met and which is not won (it starts when the player is near), or null. */
export function encounterReady(M) {
  return readyList(M)[0]?.id ?? null;
}

/** What the player should be doing now: {text, at?: [x, z], bench?}. */
export function objectiveOf(M) {
  const { def, rec } = M;
  if (rec.state === 'healed' || rec.act === 'done') return { text: def.done ?? `${def.when} is safe: history runs true again. Go back through the arch.` };
  if (rec.act === 'restore' && isShutdown(def)) {
    const st = nextStation(M);
    return st ? { text: `${def.restore.title}: ${st.go}`, at: [st.at[0], st.at[1]] } : { text: def.restore.title };
  }
  if (rec.act === 'restore') return { text: `${def.restore.title}: go to the bench.`, bench: def.restore.bench };
  if (rec.act === 'fight' && M.encounter) {
    const e = encounterOf(M, M.encounter);
    return { text: e.boss ? `Stop the Curator at ${e.name}.` : `Send the Collectors back from ${e.name}.`, at: [e.at[0], e.at[1]] };
  }
  const ready = readyList(M)[0];
  if (ready) return { text: ready.boss ? `The Curator is at ${ready.name}. Go there.` : `The Collectors are at ${ready.name}. Go there.`, at: [ready.at[0], ready.at[1]] };
  if (hasReturns(def)) return { text: `Send the stolen things home from their plinths: ${rec.found.length} of ${def.anomalies.length} sent.` };
  return { text: `Find what does not belong here: ${rec.found.length} of ${def.anomalies.length} found.` };
}
const objective = (M) => ({ type: 'objective', ...objectiveOf(M) });
const SAVE = { type: 'save' };

// ── Hints ────────────────────────────────────────────────────────────────────────────────────────

/** A hint towards something still unfound: the lore that teaches it, never the thing or its place. */
function hintFor(M) {
  const unfound = M.def.anomalies.filter((a) => !M.rec.found.includes(a.id));
  if (!unfound.length) return null;
  const cands = [];
  for (const a of unfound) {
    const needs = a.needs ?? [];
    // With the lore to hand, a sight is what a hint names; a person only where no sight teaches it.
    const sights = M.lore ? needs.filter((id) => sightOf(M, id)) : needs;
    for (const id of sights.length ? sights : needs.filter((n) => personOf(M, n))) if (!cands.includes(id)) cands.push(id);
  }
  if (!cands.length) return null;
  const unread = (id) => !M.loreFound.has(id), fresh = (id) => !M.hinted.includes(id);
  const pick = cands.find((id) => unread(id) && fresh(id)) ?? cands.find(fresh) ?? cands.find(unread)
    ?? [...cands].sort((a, b) => M.hinted.lastIndexOf(a) - M.hinted.lastIndexOf(b))[0];
  M.hinted.push(pick);
  const sight = sightOf(M, pick), person = sight ? null : personOf(M, pick);
  const text = sight ? `Not sure what is wrong here? Read about ${sight.title}.`
    : person ? `Not sure what is wrong here? Talk to ${theRole(person.role)}.`
      : 'Not sure what is wrong here? Talk to the people and read the sights: one of them tells you what should be here.';
  return { type: 'hint', text, lore: pick };
}

/** A hint in a mission of returns: there is nobody to ask here; what is true is in the casebook. */
function returnHint(M) {
  if (M.def.anomalies.every((a) => M.rec.found.includes(a.id))) return null;
  return { type: 'hint', text: 'Not sure where a thing belongs? The casebook has the five moments these were taken from. Their labels are the Collectors\' own, and not to be trusted.', lore: null };
}

// ── Events ───────────────────────────────────────────────────────────────────────────────────────

function arrive(M) {
  const { rec } = M;
  if (rec.state === 'locked') return [];
  if (rec.state === 'healed') return [{ type: 'act', act: 'done' }, objective(M)];
  const out = [];
  let changed = false;
  if (rec.state === 'open') { rec.state = 'active'; rec.act = 'investigate'; changed = true; }
  // A fight in progress is not kept: it comes round again.
  if (rec.act === 'fight' && !M.encounter) { rec.act = 'investigate'; changed = true; }
  if (rec.act === 'done') { rec.act = 'investigate'; changed = true; }
  M.hintAt = rec.time + HINT_AFTER;
  out.push({ type: 'act', act: rec.act }, objective(M));
  if (changed) out.push(SAVE);
  return out;
}

function tick(M, ev) {
  const { rec } = M;
  if (!finite(ev.dt) || ev.dt <= 0) return [];
  rec.time += ev.dt;
  const out = [];
  if (rec.act !== 'investigate') return out;
  // A ready fight starts when he walks within its r (the nearest, if he stands within two).
  const p = ev.pos;
  if (p && finite(p.x) && finite(p.z) && rec.time >= M.fightAfter) {
    let best = null, bd = Infinity;
    for (const e of readyList(M)) {
      const d = Math.hypot(p.x - e.at[0], p.z - e.at[1]);
      if (d <= (e.r ?? 26) && d < bd) { bd = d; best = e; }
    }
    if (best) {
      M.encounter = best.id;
      rec.act = 'fight';
      out.push({ type: 'startEncounter', id: best.id }, { type: 'act', act: 'fight' }, objective(M));
      return out;
    }
  }
  if (rec.time >= M.hintAt) {
    M.hintAt = rec.time + HINT_AFTER;
    const h = hasReturns(M.def) ? returnHint(M) : hintFor(M);
    if (h) out.push(h);
  }
  return out;
}

function mark(M, ev) {
  const { rec, def } = M;
  const t = ev.target;
  if (!t || rec.act === 'fight') return [];
  if (t.kind === 'anomaly') {
    const a = anomalyOf(M, t.id);
    if (!a || a.kind === 'return' || rec.found.includes(a.id)) return [];
    rec.found.push(a.id);
    M.hintAt = rec.time + HINT_AFTER;
    M.fightAfter = rec.time + FIGHT_GRACE;
    return [{ type: 'found', id: a.id, title: a.title, why: a.why, source: a.truth?.source ?? null, n: rec.found.length, of: def.anomalies.length }, objective(M), SAVE];
  }
  if (t.kind === 'sight' && typeof t.id === 'string' && t.id) {
    const sight = sightOf(M, t.id);
    if (M.lore && !sight) return [];
    const charged = !M.wrongSights.has(t.id);
    if (charged) { M.wrongSights.add(t.id); rec.wrongMarks += 1; rec.penalties += PENALTY.wrongMark; }
    const out = [{ type: 'wrongMark', id: t.id, title: sight?.title ?? null, why: sight?.text ?? null, source: sight?.source ?? null, penalty: charged ? PENALTY.wrongMark : 0, charged }];
    if (charged) out.push(SAVE);
    return out;
  }
  return [];
}

function heard(M, ev) {
  const s = sneakOf(M, ev.sneak);
  if (!s || M.rec.heard.includes(s.id)) return [];
  M.rec.heard.push(s.id);
  return [SAVE];
}

function challenge(M, ev) {
  const { rec } = M;
  const who = ev.person;
  if (!who || rec.act === 'fight') return [];
  const s = who.sneak ? sneakOf(M, who.sneak) : null;
  if (s) {
    if (rec.caught.includes(s.id)) return [];
    rec.caught.push(s.id);
    const at = s.person?.at ?? s.person?.path?.[0] ?? null;
    return [{ type: 'exposed', sneak: s.id, correction: correctionOf(s), at: at ? [at[0], at[1]] : null }, SAVE];
  }
  rec.wrongAccusations += 1;
  rec.penalties += PENALTY.wrongAccusation;
  return [{ type: 'wrongAccusation', role: who.role ?? null, penalty: PENALTY.wrongAccusation }, SAVE];
}

function encounterWon(M, ev) {
  const { rec, def } = M;
  const e = encounterOf(M, ev.id);
  if (!e || M.encounter !== e.id || rec.won.includes(e.id)) return [];
  rec.won.push(e.id);
  M.encounter = null;
  const out = [];
  if (e.yields?.id && !rec.yields.includes(e.yields.id)) {
    rec.yields.push(e.yields.id);
    out.push({ type: 'yield', id: e.yields.id, name: e.yields.name });
  }
  rec.act = e === bossOf(def) ? 'restore' : 'investigate';
  M.hintAt = rec.time + HINT_AFTER;
  out.push({ type: 'act', act: rec.act }, objective(M), SAVE);
  return out;
}

/** A choice at a return plinth: right sends the thing home; wrong costs a wrong call's time and points, once a choice. */
function giveBack(M, ev) {
  const { rec, def } = M;
  const a = anomalyOf(M, ev.id);
  if (!a || a.kind !== 'return' || rec.act !== 'investigate' || rec.found.includes(a.id)) return [];
  const c = (a.choices ?? []).find((q) => q.id === ev.choice);
  if (!c) return [];
  if (c.id === a.home) {
    rec.found.push(a.id);
    M.hintAt = rec.time + HINT_AFTER;
    M.fightAfter = rec.time + FIGHT_GRACE;
    const label = a.label?.wrong ? { says: a.label.says, truth: a.label.truth, source: a.truth?.source ?? null } : null;
    return [{ type: 'returned', id: a.id, title: a.title, home: c.text, why: a.why, source: a.truth?.source ?? null, label, n: rec.found.length, of: def.anomalies.length, load: rec.found.length / def.anomalies.length }, objective(M), SAVE];
  }
  const key = `${a.id}/${c.id}`, misses = (rec.misses ??= []);
  const charged = !misses.includes(key);
  if (charged) { misses.push(key); rec.wrongMarks += 1; rec.penalties += PENALTY.wrongMark; }
  const out = [{ type: 'wrongReturn', id: a.id, choice: c.id, title: a.title, chose: c.text, no: c.no ?? a.clue ?? a.why, source: a.truth?.source ?? null, penalty: charged ? PENALTY.wrongMark : 0, charged }];
  if (charged) out.push(SAVE);
  return out;
}

/** E at a station of the shutdown: the next step of the station whose turn it is; any other is undone. */
function station(M, ev) {
  const { rec, def } = M;
  if (rec.act !== 'restore' || !isShutdown(def)) return [];
  const list = def.restore.stations, st = list.find((q) => q.id === ev.id), done = (rec.stations ??= []);
  if (!st || done.includes(st.id)) return [];
  const next = nextStation(M);
  if (st !== next) {
    rec.penalties += PENALTY.wrongStation;
    return [{ type: 'stationWrong', id: st.id, name: st.name, text: st.early, penalty: PENALTY.wrongStation }, SAVE];
  }
  if (M.station?.id !== st.id) M.station = { id: st.id, step: 0 };
  M.station.step += 1;
  if (M.station.step < st.steps.length) return [{ type: 'stationStep', id: st.id, step: M.station.step, of: st.steps.length, text: st.steps[M.station.step] }];
  done.push(st.id);
  M.station = null;
  const out = [{ type: 'stationDone', id: st.id, name: st.name, text: st.done, n: done.length, of: list.length }];
  if (done.length >= list.length) return [...out, ...restoreDone(M)];
  return [...out, objective(M), SAVE];
}
/** What E would do at a station now: the words of its next step (its first, for a station not yet begun). Null for one that is done. */
export function stationPrompt(M, id) {
  const st = isShutdown(M.def) ? M.def.restore.stations.find((q) => q.id === id) : null;
  if (!st || (M.rec.stations ?? []).includes(st.id)) return null;
  return st.steps[M.station?.id === st.id ? M.station.step : 0] ?? null;
}

function recalled(M) {
  M.rec.recalls += 1;
  M.rec.penalties += PENALTY.recall;
  return [SAVE];
}

function leave(M) {
  const owed = uncorrected(M.rec, M.def);
  M.encounter = null; // a fight left is a fight not won: it comes round again
  if (M.rec.act === 'fight') M.rec.act = 'investigate';
  return owed.length ? [{ type: 'corrections', corrections: owed }] : [];
}

function restoreDone(M) {
  const { rec, def } = M;
  if (rec.act !== 'restore') return [];
  const before = rec.best ?? null;
  rec.state = 'healed';
  rec.act = 'done';
  M.encounter = null;
  const result = scoreOf(rec, def);
  const commendations = commendationsFor(result, before);
  if (!before || result.score > before.score) rec.best = { score: result.score, stars: result.stars, time: rec.time + rec.penalties };
  const debrief = { ...debriefOf(M), commendations };
  return [{ type: 'act', act: 'done' }, { type: 'healed', commendations }, { type: 'debrief', debrief }, objective(M), SAVE];
}

/**
 * The one way a mission's state changes. Returns the effects, in order. An event the engine does
 * not know, or one that cannot happen now, changes nothing and returns [].
 */
export function missionEvent(M, ev) {
  if (!M || !ev || typeof ev.type !== 'string') return [];
  if (ev.type === 'arrive') return arrive(M);
  if (!playing(M)) return [];
  switch (ev.type) {
    case 'tick': return tick(M, ev);
    case 'mark': return mark(M, ev);
    case 'heard': return heard(M, ev);
    case 'challenge': return challenge(M, ev);
    case 'encounterWon': return encounterWon(M, ev);
    case 'recalled': return recalled(M);
    case 'restoreDone': return isShutdown(M.def) ? [] : restoreDone(M);
    case 'return': return giveBack(M, ev);
    case 'station': return station(M, ev);
    case 'loreFound': if (typeof ev.id === 'string' && ev.id) M.loreFound.add(ev.id); return [];
    case 'leave': return leave(M);
    default: return [];
  }
}

/**
 * What the save gains when a mission is healed: the commendations of a `healed` effect (or of a
 * debrief), and the next mission opened. Returns {commendations: the new total, opened: id | null}.
 */
export function awardHealing(progress, healed) {
  const n = Number.isInteger(healed?.commendations) && healed.commendations > 0 ? healed.commendations : 0;
  progress.commendations = (progress.commendations ?? 0) + n;
  return { commendations: progress.commendations, opened: openNext(progress) };
}
