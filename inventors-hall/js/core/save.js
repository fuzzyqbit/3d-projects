// Saving: what the player has done, kept in the browser's localStorage so it is there next time.
// Pure apart from the storage, which can be passed in (tests use a plain object).
//
//   load({storage?}) -> progress          never throws; a missing, corrupt or unreadable save is a fresh one
//   save(world, {storage?}) -> boolean    world: the progress itself, or {progress, roomId}
//   freshProgress() -> progress
//
// What a save holds (SAVE_VERSION 2):
//   { v: 2, savedAt,                                   (a version-1 save loads as version 2, with no lore found)
//     room: the room the player was last in,
//     settings: { muted, quality },                   quality only when the player chose one (?quality=)
//     done:  { [id]: { kind: 'invention'|'experiment', room, at, numbers, poses? } },
//     cards: [ { id, kind, room, at } ],              the notebook's pages, in the order they were earned
//     benches: { 'room/bench': work },                half-built work, one entry per bench
//     machines: [ { id, name, at, parts: [{defId, params?, pos, quat}], recognised?, numbers? } ],
//     machineCards: [ the free workshop's machines' notebook pages (see addMachineCard) ],
//     lore: { [room]: [ids] } }                       the era lore found in each world (core/lore.js), since version 2
//
// Half-built work at a bench (Review Focus 4: kept, or cleanly reset, never a broken half-state),
// kept and put back by core/bench-save.js:
//   invention:  { kind: 'invention', id, fp, log: [{s, skip?} | {s, v}], proc, finished }
//               the steps the player did, in order, with the values they chose. Resuming starts the
//               guide afresh and does those steps again (so undo still works after a reload), lets
//               the fire or boiler run where a step waits on it, then puts the fire's own state back.
//   experiment: { kind: 'experiment', id, fp, index, sub }
//               how far through the record's steps; resuming does them again through the lab engine.
//   free lab:   { kind: 'free-lab', room, bench }   the lab bench's contents as they stood.
//   free build: { kind: 'free-build', items, joins, sources, seq }   the free workshop's floor as it stood.
// `fp` is a fingerprint of the record's steps: if the content has changed since, the bench starts
// that piece afresh rather than replaying old steps onto new ones.
//
// Rulings:
// - An unversioned save, one older than the oldest this game can upgrade, or one from a newer
//   version of the game starts fresh; the old text is kept under BACKUP_KEY (one copy), so nothing
//   is destroyed silently. MIGRATIONS upgrades older versions in turn: 1 -> 2 added `lore` (empty).
// - A save of the right version but with fields missing or of the wrong type keeps what is sound
//   and fills in the rest (normalise); a bench whose work cannot be read is dropped alone.
// - Cards are kept by record id; the notebook reads the text from the content, so corrections to
//   the research reach old saves. A card whose record has gone is kept but not shown.
// - At most MAX_MACHINES free-workshop machines stand on display; saving another when they are all
//   taken replaces the oldest, and says so.

export const SAVE_KEY = 'inventors-hall-save';
export const BACKUP_KEY = 'inventors-hall-save-backup';
export const SAVE_VERSION = 2;
export const MAX_MACHINES = 4;
import { cleanLore } from './lore.js';

const LOG_LIMIT = 400; // steps in one bench's log (the longest invention has 30-odd)

/** Upgrades: MIGRATIONS[n](data) turns a version-n save into version n + 1. */
export const MIGRATIONS = {
  // Version 2 keeps the era lore found in each world; a version-1 save has found none yet.
  1: (d) => ({ ...d, v: 2, lore: {} }),
};

const now = () => new Date().toISOString();
const isObj = (o) => o != null && typeof o === 'object' && !Array.isArray(o);
const clone = (o) => JSON.parse(JSON.stringify(o));
const finite = (n) => typeof n === 'number' && Number.isFinite(n);

export function freshProgress() {
  return { v: SAVE_VERSION, savedAt: null, room: 'hall', settings: { muted: false, quality: null }, done: {}, cards: [], benches: {}, machines: [], machineCards: [], lore: {} };
}

/**
 * Start a new notebook: every page, every finished piece, all the benches' kept work and the
 * machines on display are cleared, in place (whatever holds this progress sees it), and the
 * settings (sound, detail) are kept. Returns the progress.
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
  if (w.kind === 'free-build') {
    if (!Array.isArray(w.items) || !Array.isArray(w.joins) || !Array.isArray(w.sources) || w.items.length > 400) return null;
    if (!w.items.every((it) => isObj(it) && typeof it.id === 'string' && typeof it.defId === 'string' && vec3(it.pos))) return null;
    return { kind: 'free-build', items: clone(w.items), joins: clone(w.joins), sources: clone(w.sources), seq: isObj(w.seq) ? clone(w.seq) : {}, at: w.at ?? null };
  }
  return null;
}
function cleanMachine(m) {
  if (!isObj(m) || !Array.isArray(m.parts) || !m.parts.length) return null;
  const parts = [];
  for (const p of m.parts) {
    if (!isObj(p) || typeof p.defId !== 'string' || !vec3(p.pos) || !quat(p.quat)) return null;
    parts.push({ defId: p.defId, ...(isObj(p.params) ? { params: clone(p.params) } : {}), ...(typeof p.ref === 'string' ? { ref: p.ref } : {}), pos: { ...p.pos }, quat: { ...p.quat } });
  }
  return {
    id: typeof m.id === 'string' ? m.id : `machine-${Math.random().toString(36).slice(2, 9)}`,
    name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 80) : 'A machine of your own',
    at: typeof m.at === 'string' ? m.at : null, parts,
    ...(isObj(m.recognised) && typeof m.recognised.name === 'string' ? { recognised: { machineId: m.recognised.machineId ?? null, name: m.recognised.name } } : {}),
    numbers: cleanNumbers(m.numbers),
  };
}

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
  }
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
  if (Array.isArray(data.machines)) for (const m of data.machines) { const c = cleanMachine(m); if (c && out.machines.length < MAX_MACHINES) out.machines.push(c); }
  if (Array.isArray(data.machineCards)) for (const m of data.machineCards) { const c = cleanMachineCard(m); if (c && !out.machineCards.some((x) => x.id === c.id)) out.machineCards.push(c); }
  out.lore = cleanLore(data.lore);
  return out;
}

// ── The free workshop's machines in the notebook ────────────────────────────────────────────────
// A known machine built in the free workshop gets its own page in the notebook's last section,
// "Machines you built": its history card, the numbers it gave, and the parts as they stood (for the
// plate). One page a machine, the first time it is made.
//   machineCards: [{id: 'machine:<machineId>', machineId, name, headline, who, when, where, why, text, numbers, parts?, at}]
const str = (v, n = 1200) => (typeof v === 'string' ? v.slice(0, n) : '');
function cleanMachineCard(c) {
  if (!isObj(c) || typeof c.id !== 'string' || !c.id.startsWith('machine:') || typeof c.name !== 'string' || !c.name.trim()) return null;
  const model = Array.isArray(c.parts) ? cleanMachine({ parts: c.parts }) : null;
  return {
    id: c.id, machineId: str(c.machineId, 80) || c.id.slice(8), name: str(c.name, 120), headline: str(c.headline, 300),
    who: str(c.who, 300), when: str(c.when, 300), where: str(c.where, 300), why: str(c.why, 400), text: str(c.text, 2000),
    numbers: cleanNumbers(c.numbers), ...(model ? { parts: model.parts } : {}), at: typeof c.at === 'string' ? c.at : null,
  };
}
/** Write a machine's page in the notebook, once. Returns true when it is new. */
export function addMachineCard(progress, card) {
  const c = cleanMachineCard({ at: now(), ...card });
  if (!c) return false;
  progress.machineCards ??= [];
  if (progress.machineCards.some((x) => x.id === c.id)) return false;
  progress.machineCards.push(c);
  return true;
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

/** Write the save. Returns whether it was written. world: the progress, or {progress, roomId}. */
export function save(world, { storage = defaultStorage() } = {}) {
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

/** Forget everything (a fresh notebook). */
export function wipe({ storage = defaultStorage() } = {}) {
  try { storage?.removeItem(SAVE_KEY); return true; } catch { return false; }
}

// ── Finished work and the notebook's cards ───────────────────────────────────────────────────────

/** Add a notebook card once. entry: {id, kind, room}. Returns true when it is new. */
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
 * stood (for the display plinth). Returns {added} (true the first time).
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

// ── The free workshop's machines on display ─────────────────────────────────────────────────────

/**
 * Put a free-workshop machine on display. machine: {name, parts: [{defId, params?, pos, quat}],
 * recognised?: {machineId, name}, numbers?}. Returns {ok, machine, replaced?} or {ok: false, why}.
 */
export function saveMachine(progress, machine) {
  const m = cleanMachine({ ...machine, at: machine?.at ?? now() });
  if (!m) return { ok: false, why: 'There is nothing whole to put on display: a machine needs at least one part, each where it stands.' };
  let replaced = null;
  while (progress.machines.length >= MAX_MACHINES) replaced = progress.machines.shift();
  progress.machines.push(m);
  return { ok: true, machine: m, ...(replaced ? { replaced: replaced.name } : {}) };
}

/** Take a machine off display. */
export function removeMachine(progress, id) {
  const n = progress.machines.length;
  progress.machines = progress.machines.filter((m) => m.id !== id);
  return progress.machines.length < n;
}
