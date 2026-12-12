// What a bench offers and where its work is kept: the chooser's list for each bench in each room,
// and how a choice is mounted. Pure: no drawing, so the room flow can be tested in node.
//
//   benchMenu(roomId, bench, {progress, content}) -> {title, period, direct?, items: [item]}
//     item: {kind: 'invention'|'experiment'|'free-lab'|'free-workshop', id, name, by, done, kept, key}
//     kept: what is half-done there ('Step 4 of 9'), or null. direct: open the only item at once.
//   mountSpec(roomId, bench, item) -> {kind, room, key, id, at: {x, y, z, yaw}, stage}
//     stage: true when the piece is built in its own yard (a guided invention is full size).
//   reachableItems(content) -> every guided item with the room benches that offer it.
//   benchAt(room, pos) -> the bench whose working place `pos` stands at (within a metre), or null
//
// The work at a bench, the same for the game (scene/bench-session.js) and the tests:
//   resumeWork(spec, world, {progress, content}) -> what was put back (resumeGuide / resumeExperiment) or null
//   trackWork(spec, guideWorld, {progress, on}) -> stop()     keeps every step; on('saved'|'finished', detail)
//   labWorkEvent(spec, labWorld, name, detail, {progress, on}) a lab bench's 'result', 'undo' and 'finished'
//   closeWork(spec, {guide?, lab?}, {progress})                 keep the work as it stands on leaving
//   keepFreeBuild(progress, key, S) / resumeFreeBuild(progress, key, S)   the free workshop's floor
//
// Rulings:
// - Every bench in a room offers every guided piece of that room, so no piece hangs on one bench;
//   a lab's benches add the free lab. The hall's benches open the free workshop directly.
// - Work is kept per piece, not per bench (`room/<piece id>`): choosing the nilometer at the bench
//   where the shaduf was half built never throws the shaduf away, and the shaduf is found again at
//   either of the Nile's benches. The free lab keeps one bench per room. The free workshop has one
//   building floor in the nave (FREE_FLOOR), which every hall bench opens.
// - A guided invention is built full size (a shaduf over its river, an engine over its shaft), far
//   bigger than any bench, so it is built in its own yard: the room's floor and walls with the
//   river or pit the machine needs. Lab work happens on the room's own bench.
import { ROOMS, standPoint } from './rooms.js';
import { benchKey, finishExperiment, clearBench } from './save.js';
import { resumeGuide, resumeExperiment, trackGuide, keepGuide, keepExperiment, experimentNumbers } from './bench-save.js';

const PERIOD_ROOMS = ['smithy', 'nile', 'classical', 'lab1660', 'lab1700', 'lab1800', 'steam'];

/** Who made it, in a few words, for the chooser's second line. */
export function byline(record) {
  const c = record?.card ?? {};
  let who = String(c.who ?? '').trim();
  if (!who || /^unknown/i.test(who)) who = String(c.where ?? '').trim();
  who = who.replace(/\s*\(.*?\)/g, '').split(/;|, (?:with|backed|and then)\b/)[0].trim();
  // The date, without its brackets (never cut inside one): the maker's own where the card dates
  // several people ("Ørsted 1820; Sturgeon 1825"), else the first.
  const dates = String(c.when ?? '').split(/;|,/).map((d) => d.trim()).filter(Boolean);
  const surname = who.split(/\s+/).filter((w) => /^[A-ZÀ-Ý]/.test(w)).at(-1) ?? '';
  const own = surname && dates.find((d) => d.startsWith(`${surname} `));
  let when = own ? own.slice(surname.length).trim() : dates[0] ?? '';
  const open = (when.match(/\(/g) ?? []).length - (when.match(/\)/g) ?? []).length;
  if (open > 0) when = when.replace(/\s*\([^)]*$/, '').trim(); // "January 1746 (Kleist" -> "January 1746"
  const out = [who, when && when.length < 40 ? when : ''].filter(Boolean).join(', ');
  return out.length > 70 ? `${out.slice(0, 68).replace(/\s+\S*$/, '')}…` : out;
}

/** What is half done in a piece's kept work, in words, or null. */
export function keptWords(work, record) {
  if (!work) return null;
  if (work.kind === 'invention') {
    if (work.finished) return null;
    const n = work.log?.length ?? 0, total = record?.steps?.length ?? 0;
    return n > 0 ? `Step ${Math.min(n + 1, total)} of ${total}` : null;
  }
  if (work.kind === 'experiment') {
    const n = work.index ?? 0, total = record?.steps?.length ?? 0;
    return n > 0 || (work.sub ?? 0) > 0 ? `Step ${Math.min(n + 1, total)} of ${total}` : null;
  }
  if (work.kind === 'free-lab') return 'Your bench as you left it';
  if (work.kind === 'free-build') return 'Your build as you left it';
  return null;
}

export function benchMenu(roomId, bench, { progress, content }) {
  const room = ROOMS[roomId];
  const done = (id) => !!progress?.done?.[id];
  const work = (key) => progress?.benches?.[key] ?? null;
  if (!room || !bench) return { title: '', items: [] };
  if (roomId === 'hall') {
    const key = benchKey('hall', 'free-workshop');
    return {
      title: bench.great ? 'The great workbench' : 'A workbench', period: 'the free workshop', direct: true,
      items: [{ kind: 'free-workshop', id: 'free-workshop', name: 'The free workshop', by: 'Any part from the store; the physics decides', done: false, kept: keptWords(work(key)), key }],
    };
  }
  const items = [];
  if (room.kind === 'lab') {
    for (const e of content?.experimentsFor?.(roomId) ?? []) {
      const key = benchKey(roomId, e.id);
      items.push({ kind: 'experiment', id: e.id, name: e.name, by: byline(e), done: done(e.id), kept: keptWords(work(key), e), key });
    }
    const key = benchKey(roomId, 'free-lab');
    items.push({ kind: 'free-lab', id: 'free-lab', name: 'Free lab', by: "Every substance and tool of the period: mix, heat and test what you like", done: false, kept: keptWords(work(key)), key });
  } else {
    for (const inv of content?.inventionsFor?.(roomId) ?? []) {
      const key = benchKey(roomId, inv.id);
      items.push({ kind: 'invention', id: inv.id, name: inv.name, by: byline(inv), done: done(inv.id), kept: keptWords(work(key), inv), key });
    }
  }
  return { title: room.name, period: room.period, items };
}

/** How a chosen item is set up at a bench. */
export function mountSpec(roomId, bench, item) {
  const s = standPoint(bench);
  const at = { x: bench.x, y: 0, z: bench.z, yaw: bench.yaw ?? 0 };
  const spec = { kind: item.kind, room: roomId, key: item.key, id: item.id, bench: bench.id, at, stand: s, stage: item.kind === 'invention' };
  if (item.kind === 'free-workshop') Object.assign(spec, FREE_FLOOR);
  return spec;
}

/**
 * The free workshop's building floor: the nave between the great workbench and the first pair of
 * benches, clear of the columns, the benches, the desk and the way in. Every hall bench opens it.
 */
export const FREE_FLOOR = Object.freeze({
  origin: Object.freeze({ x: 0, y: 0, z: -10 }),
  surfaces: Object.freeze([Object.freeze({ id: 'floor', min: Object.freeze({ x: -3, y: -0.3, z: -2.8 }), max: Object.freeze({ x: 3, y: 0, z: 2.8 }) })]),
});

/** Every guided piece, and the room benches whose chooser lists it. */
export function reachableItems(content, progress = { done: {}, benches: {} }) {
  const out = [];
  for (const roomId of PERIOD_ROOMS) {
    const room = ROOMS[roomId];
    const records = room.kind === 'lab' ? content.experimentsFor(roomId) : content.inventionsFor(roomId);
    for (const r of records) {
      const benches = room.benches.filter((b) => b.kind !== 'desk' && benchMenu(roomId, b, { progress, content }).items.some((i) => i.id === r.id)).map((b) => b.id);
      out.push({ id: r.id, room: roomId, kind: room.kind === 'lab' ? 'experiment' : 'invention', benches });
    }
  }
  return out;
}

/** The bench whose working place `pos` stands at (within a metre), or null. */
export function benchAt(room, pos) {
  let best = null, bd = 1.0;
  for (const b of room.benches ?? []) {
    const s = standPoint(b), d = Math.hypot(pos.x - s.x, pos.z - s.z);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

// ── The work at a bench ─────────────────────────────────────────────────────────────────────────

/** Put back what was kept for this piece, before it is drawn. Null when nothing was kept. */
export function resumeWork(spec, world, { progress, content }) {
  if (!progress.benches[spec.key]) return null;
  if (spec.kind === 'invention') return resumeGuide(progress, spec.key, world, content);
  if (spec.kind === 'experiment' || spec.kind === 'free-lab') return resumeExperiment(progress, spec.key, world);
  return null;
}

/** Keep a guided build at every step; a finished run adds its page. on('saved', {kind}) / on('finished', {...}). */
export function trackWork(spec, world, { progress, on = () => {} }) {
  return trackGuide(progress, world, spec.key, {
    room: spec.room,
    onChange: (kind, d) => {
      on('saved', { kind });
      if (kind === 'finished') on('finished', { kind: 'invention', id: d.id, name: world.guide.inv.name, added: d.added });
    },
  });
}

/**
 * A lab bench's events: each result that went keeps the bench; the experiment finished adds its
 * page with the numbers it gave, and the bench starts afresh next time (its page holds the work).
 */
export function labWorkEvent(spec, labWorld, name, detail, { progress, on = () => {} }) {
  if (!labWorld) return;
  if ((name === 'result' || name === 'undo') && detail?.ok !== false && !(labWorld.exp?.finished)) {
    keepExperiment(progress, spec.key, labWorld);
    on('saved', { kind: 'kept' });
  } else if (name === 'finished' && labWorld.exp) {
    const r = recordFinished(spec, labWorld, progress);
    on('saved', { kind: 'finished' });
    on('finished', { kind: 'experiment', id: labWorld.exp.id, name: labWorld.exp.record.name, added: r.added });
  }
}
// The finished experiment's page and numbers, once; the bench starts afresh next time.
function recordFinished(spec, labWorld, progress) {
  const id = labWorld.exp.id;
  const r = finishExperiment(progress, id, { numbers: experimentNumbers(labWorld, id), room: spec.room });
  clearBench(progress, spec.key);
  labWorld.exp.recorded = true;
  return r;
}

/** Leaving: keep the work as it stands (each step was kept as it went; this catches the last). */
export function closeWork(spec, { guide = null, lab = null } = {}, { progress }) {
  if (guide?.guide) keepGuide(progress, spec.key, guide);
  if (lab && (lab.exp ? !lab.exp.finished : lab.free)) keepExperiment(progress, spec.key, lab);
  // Finished but its page not yet written (left the moment the last step was done): write it now.
  else if (lab?.exp?.finished && !lab.exp.recorded) recordFinished(spec, lab, progress);
}

// ── The free workshop's floor ───────────────────────────────────────────────────────────────────

const plain = (o) => JSON.parse(JSON.stringify(o));

/** Keep what stands on the free workshop's floor (a free build session, core/freebuild.js); an empty floor keeps nothing. */
export function keepFreeBuild(progress, key, S) {
  if (!S?.world) return false;
  if (!S.world.items.length && !S.sources.length) { clearBench(progress, key); return false; }
  progress.benches[key] = { kind: 'free-build', items: plain(S.world.items), joins: plain(S.world.joins), sources: plain(S.sources), seq: plain(S.seq ?? {}), at: new Date().toISOString() };
  return true;
}

/** Put the kept floor back into a fresh free build session, whole, or (if the store has changed under it) not at all. */
export function resumeFreeBuild(progress, key, S) {
  const w = progress.benches[key];
  if (!w || w.kind !== 'free-build' || !S?.world) return null;
  if (!w.items.every((it) => S.defs?.[it.defId])) { clearBench(progress, key); return { ok: false, reset: true, why: 'The store has changed since; the floor is clear again.' }; }
  S.world.items = plain(w.items);
  S.world.joins = plain(w.joins);
  S.sources = plain(w.sources);
  S.seq = plain(w.seq ?? {});
  return { ok: true, parts: w.items.length };
}
