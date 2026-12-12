// Saving: what the player has done, kept in the browser's localStorage so it is there next time.
// Pure apart from the storage, which can be passed in (tests use a plain object). Built on
// Inventors' Hall's save (its benches' kept work, finished pieces and era lore are unchanged), with
// the missions, the commendations they earn and the upgrades those buy.
//
//   load({storage?}) -> progress               never throws; a missing, corrupt or unreadable save is a fresh one
//   save(world, {storage?, readOnly?}) -> bool  world: the progress itself, or {progress, roomId};
//                                               readOnly (the page's ?nosave) writes nothing at all
//   freshProgress() -> progress                 mission 1 open, the rest locked
//   freshRecord() -> record                     one mission's record, locked and empty
//   missionRecord(progress, id) -> record       the live record (made if missing): hand it to createMission
//   openNext(progress) -> id | null             opens the mission after each one healed
//   replay(progress, id) -> record | null       the mission from the start again; its best score is kept
//
// What a save holds (SAVE_VERSION 1):
//   { v: 1, savedAt,
//     room: the room the player was last in,
//     settings: { muted, quality, easy },             quality only when the player chose one (?quality=)
//     commendations: n,                               earned by healing missions, spent on upgrades
//     upgrades: { blaster, scanner, squad },          each 0..3 (mission/upgrades.js)
//     missions: { [id]: record },                     one per mission of MISSION_IDS
//     done:  { [id]: { kind: 'invention'|'experiment', room, at, numbers, poses? } },
//     cards: [ { id, kind, room, at } ],              the pieces finished, in the order they were finished
//     benches: { 'room/piece' | 'mission/<id>': work }, half-built work, one entry per piece
//     lore: { [room]: [ids] } }                       the era lore found in each world (core/lore.js)
//
// A mission's record (mission/mission.js is the only thing that changes one while it is played):
//   { state: 'locked' | 'open' | 'active' | 'healed',
//     act: 'investigate' | 'fight' | 'restore' | 'done',
//     found: [anomaly ids], wrongMarks, heard: [sneak ids], caught: [sneak ids], wrongAccusations,
//     won: [encounter ids], yields: [ids], time, penalties, recalls,       time and penalties in seconds
//     misses?: ['<thing>/<choice>'], stations?: [ids],   the Vault's only: wrong choices at its plinths; the engine's stations shut down
//     best: { score, stars, time } | null }                                 the best healing so far
//
// Half-built work at a bench (kept, or cleanly reset, never a broken half-state), kept and put back
// by core/bench-save.js:
//   invention:  { kind: 'invention', id, fp, log: [{s, skip?} | {s, v}], proc, finished }
//               the steps the player did, in order, with the values they chose. Resuming starts the
//               guide afresh and does those steps again (so undo still works after a reload), lets
//               the fire or boiler run where a step waits on it, then puts the fire's own state back.
//   experiment: { kind: 'experiment', id, fp, index, sub }
//               how far through the record's steps; resuming does them again through the lab engine.
//   free lab:   { kind: 'free-lab', room, bench }   a lab bench's contents as they stood (never offered here).
// `fp` is a fingerprint of the record's steps: if the content has changed since, the bench starts
// that piece afresh rather than replaying old steps onto new ones.
//
// Rulings:
// - An unversioned save, one older than the oldest this game can upgrade, or one from a newer
//   version of the game starts fresh; the old text is kept under BACKUP_KEY (one copy), so nothing
//   is destroyed silently. MIGRATIONS upgrades older versions in turn (none yet: this is version 1).
// - A save of the right version but with fields missing or of the wrong type keeps what is sound
//   and fills in the rest (normalise); a bench whose work cannot be read is dropped alone, and a
//   mission's record that cannot be read is a fresh one. An old or broken save never blocks the game.
// - A fight in progress is not saved: a record read back in act 'fight' is in 'investigate' again
//   (the encounter was not won, so it comes round again); its penalties and recalls stay.
// - The first mission is never locked, and neither is the one after a mission that has been healed.
// - A mission healed once stays in the casebook: `best` is never cleared, by a replay or by anything else.
// - `cards` stays (Inventors' Hall's list of finished pieces): copied code writes it when a restore
//   job is finished, and nothing here reads it.

export const SAVE_KEY = 'history-defender-save';
export const BACKUP_KEY = 'history-defender-save-backup';
export const SAVE_VERSION = 1;
import { cleanLore } from './lore.js';
import { MISSION_IDS } from '../missions/index.js';

const LOG_LIMIT = 400; // steps in one bench's log (the longest invention has 30-odd)

/** Upgrades: MIGRATIONS[n](data) turns a version-n save into version n + 1. */
export const MIGRATIONS = {};

const now = () => new Date().toISOString();
const isObj = (o) => o != null && typeof o === 'object' && !Array.isArray(o);
const clone = (o) => JSON.parse(JSON.stringify(o));
const finite = (n) => typeof n === 'number' && Number.isFinite(n);

const int = (n, lo, hi, dflt = lo) => (Number.isInteger(n) ? Math.max(lo, Math.min(hi, n)) : dflt);

export const MISSION_STATES = Object.freeze(['locked', 'open', 'active', 'healed']);
export const MISSION_ACTS = Object.freeze(['investigate', 'fight', 'restore', 'done']);
export const UPGRADE_TRACKS = Object.freeze(['blaster', 'scanner', 'squad']);
export const UPGRADE_MAX = 3;

/** One mission's record: locked, nothing found, nothing fought. */
export function freshRecord() {
  return { state: 'locked', act: 'investigate', found: [], wrongMarks: 0, heard: [], caught: [], wrongAccusations: 0, won: [], yields: [], time: 0, penalties: 0, recalls: 0, best: null };
}

function freshMissions() {
  const out = {};
  for (const [i, id] of MISSION_IDS.entries()) out[id] = { ...freshRecord(), state: i === 0 ? 'open' : 'locked' };
  return out;
}

export function freshProgress() {
  return {
    v: SAVE_VERSION, savedAt: null, room: 'hq', settings: { muted: false, quality: null, easy: false },
    commendations: 0, upgrades: { blaster: 0, scanner: 0, squad: 0 }, missions: freshMissions(),
    done: {}, cards: [], benches: {}, lore: {},
  };
}

/**
 * Start afresh: every mission, commendation and upgrade, every finished piece, all the benches' kept
 * work and the lore found are cleared, in place (whatever holds this progress sees it), and the
 * settings (sound, detail, easier fights) are kept. Returns the progress.
 */
export function startAfresh(progress) {
  const settings = { ...freshProgress().settings, ...(progress?.settings ?? {}) };
  for (const k of Object.keys(progress)) delete progress[k];
  Object.assign(progress, freshProgress(), { settings });
  return progress;
}

function defaultStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

// ── Reading ──────────────────────────────────────────────────────────────────────────────────────

const vec3 = (p) => isObj(p) && finite(p.x) && finite(p.y) && finite(p.z);
const quat = (q) => isObj(q) && finite(q.x) && finite(q.y) && finite(q.z) && finite(q.w);
const KINDS = new Set(['invention', 'experiment']);

function cleanNumbers(n) {
  const out = {};
  if (!isObj(n)) return out;
  for (const [k, v] of Object.entries(n)) if (finite(v) || typeof v === 'string' || typeof v === 'boolean') out[k] = v;
  return out;
}
function cleanPoses(p) {
  if (!isObj(p)) return undefined;
  const out = {};
  for (const [ref, pose] of Object.entries(p)) if (isObj(pose) && vec3(pose.pos) && quat(pose.quat)) out[ref] = { pos: { ...pose.pos }, quat: { ...pose.quat } };
  return Object.keys(out).length ? out : undefined;
}
function cleanWork(w) {
  if (!isObj(w) || typeof w.kind !== 'string') return null;
  if (w.kind === 'invention') {
    if (typeof w.id !== 'string' || !Array.isArray(w.log) || w.log.length > LOG_LIMIT) return null;
    if (!w.log.every((e) => isObj(e) && Number.isInteger(e.s) && e.s >= 0 && (e.v === undefined || isObj(e.v)))) return null;
    return { kind: 'invention', id: w.id, fp: typeof w.fp === 'string' ? w.fp : null, log: w.log.map((e) => (e.skip ? { s: e.s, skip: true } : { s: e.s, v: e.v ? clone(e.v) : {} })), proc: isObj(w.proc) ? clone(w.proc) : null, finished: !!w.finished, at: w.at ?? null };
  }
  if (w.kind === 'experiment') {
    if (typeof w.id !== 'string' || !Number.isInteger(w.index) || w.index < 0 || !Number.isInteger(w.sub) || w.sub < 0) return null;
    return { kind: 'experiment', id: w.id, fp: typeof w.fp === 'string' ? w.fp : null, index: w.index, sub: w.sub, at: w.at ?? null };
  }
  if (w.kind === 'free-lab') {
    if (typeof w.room !== 'string' || !isObj(w.bench) || !isObj(w.bench.vessels)) return null;
    return { kind: 'free-lab', room: w.room, bench: clone(w.bench), at: w.at ?? null };
  }
  return null;
}

const ids = (list, limit = 40) => (Array.isArray(list) ? [...new Set(list.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 80))].slice(0, limit) : []);
const count = (n) => (Number.isInteger(n) && n > 0 ? Math.min(n, 9999) : 0);
const secs = (n) => (finite(n) && n > 0 ? Math.min(n, 1e7) : 0);
function cleanBest(b) {
  if (!isObj(b) || !finite(b.score) || !Number.isInteger(b.stars)) return null;
  return { score: Math.max(0, Math.round(b.score)), stars: int(b.stars, 1, 3), time: secs(b.time) };
}
/** One mission's record made sound. Anything unreadable in it is as a fresh record has it. */
function cleanRecord(r) {
  const out = freshRecord();
  if (!isObj(r)) return out;
  if (MISSION_STATES.includes(r.state)) out.state = r.state;
  if (MISSION_ACTS.includes(r.act)) out.act = r.act;
  out.found = ids(r.found); out.heard = ids(r.heard); out.caught = ids(r.caught); out.won = ids(r.won); out.yields = ids(r.yields);
  out.wrongMarks = count(r.wrongMarks); out.wrongAccusations = count(r.wrongAccusations); out.recalls = count(r.recalls);
  out.time = secs(r.time); out.penalties = secs(r.penalties);
  out.best = cleanBest(r.best);
  // The Vault's own: the wrong choices made at its plinths ('<thing>/<choice>') and the engine's stations shut down.
  if (Array.isArray(r.misses)) out.misses = ids(r.misses, 60);
  if (Array.isArray(r.stations)) out.stations = ids(r.stations, 8);
  // A fight in progress is not saved; a healed mission is done, and nothing else is.
  if (out.state === 'healed') out.act = 'done';
  else if (out.act === 'fight') out.act = 'investigate';
  else if (out.act === 'done') out.act = 'investigate';
  return out;
}
/** Whether a mission has ever been healed (it may be being replayed now). */
export const everHealed = (record) => !!record && (record.state === 'healed' || !!record.best);

/**
 * Make a parsed save sound: the right version (upgraded if older and upgradable), every field of
 * the right type. Returns the progress, or null when it has to start fresh.
 */
export function normalise(raw) {
  if (!isObj(raw) || !Number.isInteger(raw.v)) return null;
  let data = raw;
  if (data.v > SAVE_VERSION) return null;
  while (data.v < SAVE_VERSION) {
    const up = MIGRATIONS[data.v];
    if (!up) return null;
    try { data = up(clone(data)); } catch { return null; }
    if (!isObj(data) || !Number.isInteger(data.v)) return null;
  }
  const out = freshProgress();
  out.savedAt = typeof data.savedAt === 'string' ? data.savedAt : null;
  if (typeof data.room === 'string') out.room = data.room;
  if (isObj(data.settings)) {
    out.settings.muted = data.settings.muted === true;
    out.settings.quality = data.settings.quality === 'low' || data.settings.quality === 'high' ? data.settings.quality : null;
    out.settings.easy = data.settings.easy === true;
  }
  out.commendations = int(data.commendations, 0, 999, 0);
  if (isObj(data.upgrades)) for (const t of UPGRADE_TRACKS) out.upgrades[t] = int(data.upgrades[t], 0, UPGRADE_MAX, 0);
  if (isObj(data.missions)) for (const id of MISSION_IDS) if (data.missions[id] !== undefined) out.missions[id] = cleanRecord(data.missions[id]);
  if (out.missions[MISSION_IDS[0]].state === 'locked') out.missions[MISSION_IDS[0]].state = 'open';
  openNext(out);
  if (isObj(data.done)) {
    for (const [id, d] of Object.entries(data.done)) {
      if (!isObj(d) || !KINDS.has(d.kind)) continue;
      out.done[id] = { kind: d.kind, room: typeof d.room === 'string' ? d.room : null, at: typeof d.at === 'string' ? d.at : null, numbers: cleanNumbers(d.numbers), ...(cleanPoses(d.poses) ? { poses: cleanPoses(d.poses) } : {}) };
    }
  }
  if (Array.isArray(data.cards)) {
    const seen = new Set();
    for (const c of data.cards) {
      if (!isObj(c) || typeof c.id !== 'string' || seen.has(c.id)) continue;
      seen.add(c.id);
      out.cards.push({ id: c.id, kind: KINDS.has(c.kind) ? c.kind : out.done[c.id]?.kind ?? 'invention', room: typeof c.room === 'string' ? c.room : out.done[c.id]?.room ?? null, at: typeof c.at === 'string' ? c.at : null });
    }
  }
  if (isObj(data.benches)) for (const [key, w] of Object.entries(data.benches)) { const c = cleanWork(w); if (c) out.benches[key] = c; }
  out.lore = cleanLore(data.lore);
  return out;
}

/** Read the save. Anything wrong with it (no storage, bad JSON, wrong version) gives a fresh start. */
export function load({ storage = defaultStorage() } = {}) {
  let text = null;
  try { text = storage?.getItem(SAVE_KEY) ?? null; } catch { return freshProgress(); }
  if (text == null) return freshProgress();
  let raw = null;
  try { raw = JSON.parse(text); } catch { raw = undefined; }
  const p = raw === undefined ? null : normalise(raw);
  if (p) return p;
  // Keep the unreadable save aside once, rather than lose it without a trace.
  try { storage.setItem(BACKUP_KEY, text); } catch { /* no room: let it go */ }
  try { storage.removeItem(SAVE_KEY); } catch { /* nothing to do */ }
  return freshProgress();
}

/**
 * Write the save. Returns whether it was written. world: the progress, or {progress, roomId}.
 * readOnly (the page's ?nosave, which every checking tab carries) writes nothing and touches
 * nothing, so a check can never put a blank save over a real one.
 */
export function save(world, { storage = defaultStorage(), readOnly = false } = {}) {
  if (readOnly) return false;
  try {
    const p = world?.progress ?? world;
    if (!isObj(p)) return false;
    if (typeof world.roomId === 'string') p.room = world.roomId;
    p.v = SAVE_VERSION;
    p.savedAt = now();
    storage?.setItem(SAVE_KEY, JSON.stringify(p));
    return !!storage;
  } catch {
    return false;
  }
}

/** Forget everything. */
export function wipe({ storage = defaultStorage() } = {}) {
  try { storage?.removeItem(SAVE_KEY); return true; } catch { return false; }
}

// ── Missions ─────────────────────────────────────────────────────────────────────────────────────

/** A mission's live record in the save (made if it is missing), or null for an id that is no mission. */
export function missionRecord(progress, id) {
  if (!MISSION_IDS.includes(id)) return null;
  progress.missions ??= {};
  if (!isObj(progress.missions[id])) progress.missions[id] = { ...freshRecord(), state: id === MISSION_IDS[0] ? 'open' : 'locked' };
  return progress.missions[id];
}

/**
 * Open the mission after each one that has been healed (a locked one becomes open; nothing else
 * changes, so calling it again is harmless). Returns the id of the last mission it opened, or null.
 */
export function openNext(progress) {
  let opened = null;
  for (let i = 0; i + 1 < MISSION_IDS.length; i++) {
    const here = missionRecord(progress, MISSION_IDS[i]), next = missionRecord(progress, MISSION_IDS[i + 1]);
    if (everHealed(here) && next.state === 'locked') { next.state = 'open'; opened = MISSION_IDS[i + 1]; }
  }
  return opened;
}

/**
 * Play a mission from the start again: its record is reset in place (whatever holds it sees it) and
 * open, its restore job's kept work is cleared, and its best score stays. The commendations, the
 * upgrades and every other mission are untouched. Null for a locked mission or an unknown id.
 */
export function replay(progress, id) {
  const rec = missionRecord(progress, id);
  if (!rec || rec.state === 'locked') return null;
  const best = rec.best ?? null;
  for (const k of Object.keys(rec)) delete rec[k];
  Object.assign(rec, freshRecord(), { state: 'open', best });
  if (progress.benches) delete progress.benches[`mission/${id}`];
  return rec;
}

// ── Finished work and its cards ───────────────────────────────────────────────────────

/** Add a finished piece's card once. entry: {id, kind, room}. Returns true when it is new. */
export function addCard(progress, entry) {
  if (!entry?.id || progress.cards.some((c) => c.id === entry.id)) return false;
  progress.cards.push({ id: entry.id, kind: KINDS.has(entry.kind) ? entry.kind : 'invention', room: entry.room ?? null, at: entry.at ?? now() });
  return true;
}

/** The numbers worth keeping from a guided run's result: {key: value} for each measured value. */
export function runNumbers(result) {
  const out = {};
  for (const [k, m] of Object.entries(result?.measured ?? {})) {
    const v = isObj(m) ? m.value : m;
    if (finite(v) || typeof v === 'string' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}

/** Where each part of a built machine stands (placed and shown parts only). */
export function posesOf(items) {
  const out = {};
  for (const it of items ?? []) if (it?.placed && !it.hidden && vec3(it.pos) && quat(it.quat)) out[it.id] = { pos: { ...it.pos }, quat: { ...it.quat } };
  return out;
}

/**
 * A guided invention finished: its card (once), the numbers the run gave, and where its parts
 * stood. Returns {added} (true the first time).
 */
export function finishInvention(progress, id, { result = null, items = null, room = null } = {}) {
  const prev = progress.done[id];
  const poses = items ? posesOf(items) : null;
  progress.done[id] = {
    kind: 'invention', room: room ?? prev?.room ?? null, at: prev?.at ?? now(),
    numbers: result ? runNumbers(result) : prev?.numbers ?? {},
    ...(poses && Object.keys(poses).length ? { poses } : prev?.poses ? { poses: prev.poses } : {}),
  };
  return { added: addCard(progress, { id, kind: 'invention', room: progress.done[id].room }) };
}

/** A guided experiment finished. numbers: what it gave (experimentNumbers). Returns {added}. */
export function finishExperiment(progress, id, { numbers = null, room = null } = {}) {
  const prev = progress.done[id];
  progress.done[id] = { kind: 'experiment', room: room ?? prev?.room ?? null, at: prev?.at ?? now(), numbers: numbers ? cleanNumbers(numbers) : prev?.numbers ?? {} };
  return { added: addCard(progress, { id, kind: 'experiment', room: progress.done[id].room }) };
}

/** Is this guided piece finished? */
export const isDone = (progress, id) => !!progress.done[id];

// ── Half-built work at the benches ───────────────────────────────────────────────────────────────

/** A short fingerprint of a record's steps (FNV-1a over what each step needs). */
export function fingerprint(record) {
  const steps = (record?.steps ?? []).map((s) => s.needs ?? s.action ?? s.text ?? null);
  const parts = (record?.parts ?? []).map((p) => p.ref ?? p.defId ?? null);
  const text = JSON.stringify([record?.id, steps, parts]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

/** The key a bench's work is kept under. */
export const benchKey = (room, benchId) => `${room}/${benchId}`;

/** Forget a bench's work (the player cleared it, or chose something else to build). */
export function clearBench(progress, key) { delete progress.benches[key]; }

/** What is kept at a bench, or null. */
export const benchWork = (progress, key) => progress.benches[key] ?? null;
