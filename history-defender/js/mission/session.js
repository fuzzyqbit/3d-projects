// The session: one room being played. Pure: no drawing, no three.js, no DOM. It is the coordinator
// the page (main.js) and the tests (tests/mission-pilot.js) both drive: it holds the room's combat
// field (combat/field.js) and, where a mission is on in that room, the mission (mission/mission.js),
// and passes between them what each must know of the other. The page draws what it says.
//
//   createSession({progress, def, room, content, seed, lore?, squad?}) -> S
//       progress: the save; def: the mission whose world this room is (null in headquarters, a stub
//       for a mission not written yet); room: one of core/rooms.js ROOMS; content: the guided pieces
//       (core/content.js); lore: the world's lore file. squad: false for a field with the agent
//       alone (by default the squad is at his side in a world and waits at the table in `hq`).
//       S.M (the mission, or null: headquarters, a stub, a locked mission), S.field (always: the
//       player is the field's player everywhere), S.atBench (the restore is mounted: field and
//       clock frozen), S.talk (the card up: {kind: 'person' | 'sight', id, sneak, page, isNew} or
//       null), S.cowering (the people ducked: while a fight lasts and COWER_AFTER seconds after),
//       S.healed, S.live (a mission is being played here).
//       It also sets who stands in the world: room.world.people (missionPeople below).
//   stepSession(S, cmd, dt, {clock = true}) -> {fieldEvents, effects}
//       One fixed step: steps the field, ticks the mission's clock (not with `clock: false`: a talk
//       card is up), starts the field's encounter when the mission says a fight begins, and passes
//       the field's `encounterWon` and `recalled` on to the mission. Nothing at all at the bench.
//   sessionAct(S, act) -> effects            what the player does, other than move and fire:
//       {type: 'arrive'}                     he steps into the room
//       {type: 'leave'}                      he leaves it (a fight is dropped; the corrections owed)
//       {type: 'talk', kind: 'person' | 'sight', id, at?}   E: the card goes up (a person's id is a
//                                            lore person's or 'sneak:<id>'; at: where they stand now)
//       {type: 'page', page}                 the card's page n is shown (a slip shown is `heard`)
//       {type: 'close'}                      the card is put away
//       {type: 'mark', target? | walker?, sights?}          "this does not belong"
//       {type: 'challenge', at?}             "you are no local", to whoever's card is up
//       {type: 'x', walker, sights}          the X key: a challenge with a person's card up, else a mark
//       {type: 'return', id, choice}         at that thing's plinth (within its r, no fight on): the
//                                            place and time chosen for it (the Vault's returns)
//       {type: 'station', id}                at that station of the shutdown (within its r): one step
//   returnTarget(S, walker) -> anomaly | null   the thing under glass E would send home from here
//   stationTarget(S, walker) -> {station, prompt, next} | null   the station E would work here, the
//       words of the step E would do, and whether it is the one whose turn it is
//   beginRestore(S) -> spec | null           at the mission's bench with every stolen thing won
//       back: seeds the part-built work, freezes the field and both clocks, and returns what
//       scene/bench-session.js mountBench takes (core/bench-flow.js mountSpec, with `step`, `title`
//       and `brief`). Null when there is nothing to mount, or it is mounted already.
//   endRestore(S, {finished, stay}) -> effects
//       finished: the bench says the work is done; the mission heals, once (the save gains its
//       commendations and the next mission opens: mission/mission.js awardHealing). stay: he is
//       still at the bench (the field stays frozen until endRestore is called without it).
//   sessionView(S) -> what the HUD shows: {objective, at, bench, act, scanner, found, of, time, par,
//       load}                                load: the engine's overload 0..1 where the mission's
//                                            anomalies are returns (found / of), else null
//   missionPeople(room, def, rec) -> key     sets room.world.people (the world's own first, then the
//       mission's sneaks) and returns a key that changes when who stands there changes
//   forceEncounter(S, id) -> boolean         checking only: that fight, now, from its rally point
//
// WHAT THE SESSION DOES WITH AN EFFECT before handing it back (the page shows them all):
//   startEncounter   the field's encounter begins (combat/encounter.js); a card up is put away
//   exposed          a Collector stands where the sneak stood, and its skirmish begins (two beside
//                    it at once, SKIRMISH_MORE a moment after)
//   healed           the save gains the commendations and the next mission is opened, once
//
// THE TRUTHFULNESS RULE, here: lore is marked found for real entries only (an id of the world's
// lore file); a sneak's id never reaches core/lore.js markFound. In a fight nobody is spoken to
// and nothing is read (no card may open in one), and a card that is up is put away.
import { createMission, missionEvent, awardHealing, objectiveOf, hasReturns, isShutdown, nextStation, stationPrompt } from './mission.js';
import { markTarget, scannerSignal } from './anomalies.js';
import { withMissionPeople, sneakOfTalk, isSlipLine, SNEAK_TALK } from './sneaks.js';
import { restoreReady, restoreItem, seedRestore } from './restore.js';
import { upgradeStats } from './upgrades.js';
import { missionRecord } from '../core/save.js';
import { markFound, loreTarget } from '../core/lore.js';
import { mountSpec } from '../core/bench-flow.js';
import { createField, stepField, drainEvents, recall } from '../combat/field.js';
import { startEncounter, skirmish, clearEncounter } from '../combat/encounter.js';

/** How long the people stay ducked after the last Collector has gone (seconds). */
export const COWER_AFTER = 3;
/** How many more Collectors come for an exposed sneak after the two that warp in beside it (it was over in three seconds). */
export const SKIRMISH_MORE = 3;
const NOBODY = Object.freeze(new Set());
const NO_SIGNAL = Object.freeze({ strength: 0, id: null });
const whole = (def) => !!def && !def.stub && Array.isArray(def.anomalies) && Array.isArray(def.encounters);

/** Who stands in the room's world now: its own people, then the mission's sneaks. Returns a key of who. */
export function missionPeople(room, def, rec) {
  if (!room?.world) return '';
  const own = room.world.def?.people ?? [];
  const people = whole(def) && rec ? withMissionPeople(own, def, rec) : [...own];
  room.world.people = people;
  return people.slice(own.length).map((p) => p.talk).join(',');
}

export function createSession({ progress, def = null, room, content = null, seed = 1, lore = null, squad = !!room?.world } = {}) {
  const rec = whole(def) && def.world === room.id ? missionRecord(progress, def.id) : null;
  const M = rec && rec.state !== 'locked' ? createMission(def, rec, { lore, loreFound: progress.lore?.[room.id] ?? [] }) : null;
  const field = createField(room, { seed, n: def?.n ?? 1, easy: !!progress.settings?.easy, stats: upgradeStats(progress.upgrades ?? {}), squad });
  const S = {
    progress, def: M ? def : null, room, content, lore, M, field,
    atBench: false, talk: null, cowering: NOBODY, cowerT: 0, healed: rec?.state === 'healed',
    peopleKey: missionPeople(room, def, rec),
    /** A mission is being played here (arrived in, not yet healed). */
    get live() { return !!this.M && this.M.rec.state === 'active'; },
  };
  return S;
}

/** An event to the mission, and what the session itself does about the effects. opts.at: where an exposed sneak stands. */
function send(S, ev, { at = null } = {}) {
  if (!S.M) return [];
  const out = missionEvent(S.M, ev);
  for (const e of out) {
    if (e.type === 'startEncounter') {
      const enc = S.def.encounters.find((q) => q.id === e.id);
      if (enc) startEncounter(S.field, enc, S.def.n ?? 1);
      S.talk = null;
    } else if (e.type === 'exposed') {
      const p = at ?? e.at ?? [S.field.player.pos.x, S.field.player.pos.z - 2];
      e.at = [p[0], p[1]];
      skirmish(S.field, e.at, { sneak: true, more: SKIRMISH_MORE, id: `${SNEAK_TALK}${e.sneak}` });
      S.talk = null;
    } else if (e.type === 'healed') {
      awardHealing(S.progress, e);
      S.healed = true;
    }
  }
  return out;
}

export function stepSession(S, cmd, dt, { clock = true } = {}) {
  if (S.atBench) return { fieldEvents: [], effects: [] };
  const { field } = S;
  stepField(field, cmd, dt);
  const fieldEvents = drainEvents(field), effects = [];
  for (const ev of fieldEvents) {
    if (ev.type === 'encounterWon') effects.push(...send(S, { type: 'encounterWon', id: ev.id, yields: ev.yields }));
    else if (ev.type === 'recalled') effects.push(...send(S, { type: 'recalled' }));
  }
  if (clock) effects.push(...send(S, { type: 'tick', dt, pos: field.player.pos }));
  // The people near a fight duck while it lasts, and a little longer.
  if (field.cowering.size) { S.cowering = field.cowering; S.cowerT = COWER_AFTER; }
  else if (S.cowerT > 0) { S.cowerT -= dt; if (S.cowerT <= 0) S.cowering = NOBODY; }
  if (field.state === 'fight') S.talk = null; // no card in a fight
  return { fieldEvents, effects };
}

const quiet = (S) => !S.atBench && S.field.state !== 'fight';
const known = (S, kind, id) => !S.lore || (kind === 'sight' ? S.lore.sights : S.lore.people)?.some((e) => e.id === id);

function talk(S, { kind = 'person', id, at = null }) {
  if (!quiet(S) || typeof id !== 'string' || !id) return [];
  const sneaky = kind === 'person' && id.startsWith(SNEAK_TALK);
  const sneak = sneaky && S.live ? sneakOfTalk(S.def, id) : null;
  if (sneaky ? !sneak || S.M.rec.caught.includes(sneak.id) : !known(S, kind, id)) return [];
  const out = [];
  let isNew = false;
  if (!sneak) {
    // A real entry of the world's lore: found, and the mission told (its hints and the scanner use it).
    isNew = markFound(S.progress, S.room.id, id);
    out.push(...send(S, { type: 'loreFound', id }));
    if (isNew) out.push({ type: 'save' });
  }
  S.talk = { kind, id, sneak: sneak?.id ?? null, page: 0, isNew, at: at ? [at[0], at[1]] : null };
  if (sneak && isSlipLine(sneak, 0)) out.push(...send(S, { type: 'heard', sneak: sneak.id }));
  return out;
}

function page(S, { page: n }) {
  const t = S.talk;
  if (!t || !Number.isInteger(n) || n < 0) return [];
  t.page = n;
  const sneak = t.sneak ? sneakOfTalk(S.def, `${SNEAK_TALK}${t.sneak}`) : null;
  return sneak && isSlipLine(sneak, n) ? send(S, { type: 'heard', sneak: sneak.id }) : [];
}

function mark(S, act) {
  if (!S.live || !quiet(S)) return [];
  const target = act.target ?? (act.walker ? markTarget(S.M, act.walker, act.sights ?? []) : null) ?? (S.talk?.kind === 'sight' ? { kind: 'sight', id: S.talk.id } : null);
  return target ? send(S, { type: 'mark', target }) : [];
}

function challenge(S, act) {
  const t = S.talk;
  if (!S.live || !quiet(S) || t?.kind !== 'person') return [];
  const role = t.sneak ? sneakOfTalk(S.def, `${SNEAK_TALK}${t.sneak}`)?.role : S.lore?.people?.find((p) => p.id === t.id)?.role;
  const out = send(S, { type: 'challenge', person: { ...(t.sneak ? { sneak: t.sneak } : {}), role: act.role ?? role ?? null } }, { at: act.at ?? t.at });
  if (out.length) S.talk = null;
  return out;
}

const STATION_REACH = 2.6;
/** The thing under glass E would send home from where the walker stands ({pos, yaw}): an unreturned one in reach, faced (or right beside it). */
export function returnTarget(S, walker) {
  if (!S.live || !quiet(S) || S.M.rec.act !== 'investigate' || !hasReturns(S.def) || !walker?.pos) return null;
  const open = S.def.anomalies.filter((a) => !S.M.rec.found.includes(a.id));
  const t = loreTarget(walker, open.map((a) => ({ kind: 'sight', id: a.id, x: a.at[0], z: a.at[1], r: a.r ?? 2.5, at: { x: a.look[0], y: a.look[1], z: a.look[2] } })));
  return t ? open.find((a) => a.id === t.id) : null;
}
/** The station of the shutdown E would work from where the walker stands: {station, prompt, next (its turn)}, or null. */
export function stationTarget(S, walker) {
  if (!S.live || !quiet(S) || S.M.rec.act !== 'restore' || !isShutdown(S.def) || !walker?.pos) return null;
  const done = S.M.rec.stations ?? [];
  const open = S.def.restore.stations.filter((q) => !done.includes(q.id));
  const t = loreTarget(walker, open.map((q) => ({ kind: 'sight', id: q.id, x: q.at[0], z: q.at[1], r: q.r ?? STATION_REACH, at: { x: q.look[0], y: q.look[1], z: q.look[2] } })));
  const station = t ? open.find((q) => q.id === t.id) : null;
  return station ? { station, prompt: stationPrompt(S.M, station.id), next: nextStation(S.M) === station } : null;
}
const within = (S, at, r) => Math.hypot(S.field.player.pos.x - at[0], S.field.player.pos.z - at[1]) <= r + 0.5;

function giveBack(S, act) {
  if (!S.live || !quiet(S)) return [];
  const a = S.def.anomalies.find((q) => q.id === act.id && q.kind === 'return');
  return a && within(S, a.at, a.r ?? 2.5) ? send(S, { type: 'return', id: a.id, choice: act.choice }) : [];
}
function workStation(S, act) {
  if (!S.live || !quiet(S) || !isShutdown(S.def)) return [];
  const q = S.def.restore.stations.find((t) => t.id === act.id);
  return q && within(S, q.at, q.r ?? STATION_REACH) ? send(S, { type: 'station', id: q.id }) : [];
}

export function sessionAct(S, act) {
  switch (act?.type) {
    case 'arrive': return send(S, { type: 'arrive' });
    case 'leave': {
      S.talk = null; S.atBench = false; S.cowering = NOBODY; S.cowerT = 0;
      clearEncounter(S.field);
      return send(S, { type: 'leave' });
    }
    case 'talk': return talk(S, act);
    case 'page': return page(S, act);
    case 'close': S.talk = null; return [];
    case 'mark': return mark(S, act);
    case 'challenge': return challenge(S, act);
    case 'x': return S.talk?.kind === 'person' ? challenge(S, act) : mark(S, act);
    case 'return': return giveBack(S, act);
    case 'station': return workStation(S, act);
    default: return [];
  }
}

export function beginRestore(S) {
  const { M, def, room, progress, content } = S;
  if (!S.live || S.atBench || !content || M.rec.act !== 'restore' || isShutdown(def) || !restoreReady(M) || S.field.state === 'fight') return null;
  const bench = (room.benches ?? []).find((b) => b.id === def.restore.bench);
  if (!bench) return null;
  const seeded = seedRestore(progress, def, content);
  if (!seeded.ok) return null;
  S.atBench = true; S.talk = null;
  return { ...mountSpec(room.id, bench, restoreItem(def, content, progress)), step: seeded.step, title: def.restore.title, brief: def.restore.brief };
}

export function endRestore(S, { finished = false, stay = false } = {}) {
  const was = S.atBench;
  S.atBench = was && !!stay;
  return finished && was ? send(S, { type: 'restoreDone' }) : [];
}

export function sessionView(S) {
  const M = S.M;
  if (!M) return { objective: '', at: null, bench: null, act: null, scanner: NO_SIGNAL, found: 0, of: 0, time: null, par: null, load: null };
  const o = objectiveOf(M), healed = M.rec.state === 'healed';
  const scanner = !healed && quiet(S) ? scannerSignal(M, S.field.player.pos, S.field.stats?.scanner?.level ?? 0) : NO_SIGNAL;
  // In the Curator's fight the way shown is the way to the Curator (it keeps far from where the fight began).
  const boss = S.field.state === 'fight' ? S.field.encounter?.boss : null, bossAt = boss?.alive ? [boss.pos.x, boss.pos.z] : null;
  return { objective: o.text, at: bossAt ?? o.at ?? null, bench: o.bench ?? null, act: healed ? 'done' : M.rec.act, scanner, found: M.rec.found.length, of: S.def.anomalies.length, time: healed ? M.rec.best?.time ?? M.clock : M.clock, par: S.def.par ?? null, load: hasReturns(S.def) ? M.rec.found.length / S.def.anomalies.length : null };
}

/** Checking only (`?fight=<id>`, __game.startEncounter): that fight begins now, the agent and the squad at its rally point. */
export function forceEncounter(S, id) {
  const enc = S.def?.encounters?.find((e) => e.id === id), { M, field } = S;
  if (!S.live || !enc || S.atBench || M.rec.won.includes(id)) return false;
  clearEncounter(field);
  M.encounter = id; M.rec.act = 'fight'; S.talk = null;
  startEncounter(field, enc, S.def.n ?? 1);
  recall(field); // to the rally point, whole; no penalty: it is not a recall he earned
  field.recalls--;
  if (field.encounter) field.encounter.recalled = 0; // (nor one the fight goes easier for)
  field.events = field.events.filter((e) => e.type !== 'recalled');
  return true;
}
