// Half-built work at the benches, kept in the save (core/save.js) and put back: a guided invention
// (core/guide.js), a guided experiment or the free lab (core/experiment.js). Separate from save.js
// so the page can read and write the save without loading the guide and the lab engine.
//
//   keepGuide(progress, key, world) / resumeGuide(progress, key, world, content?)
//   keepExperiment(progress, key, labWorld) / resumeExperiment(progress, key, labWorld)
//   trackGuide(progress, world, key, {room, onChange}) -> stop()   keeps the bench on every step
//   experimentNumbers(labWorld, id) -> {key: value}                  the readings for the notebook
//
// The shapes kept are described in save.js. Resuming never leaves a half-done replay: the work is
// put back whole, or the bench starts that piece afresh and says why.
import { startGuide, guideAttempt, guideTick, skipStep, currentStep } from './guide.js';
import { startExperiment, experimentAct, freeLab, stepActions } from './experiment.js';
import { fingerprint, clearBench, finishInvention } from './save.js';

const now = () => new Date().toISOString();
const clone = (o) => JSON.parse(JSON.stringify(o));
const finite = (n) => typeof n === 'number' && Number.isFinite(n);

/** Keep a guided invention's progress at a bench (from its guide world: world.guide, world.items). */
export function keepGuide(progress, key, world) {
  const g = world?.guide;
  if (!g?.inv) return false;
  const log = [];
  for (const h of g.history) {
    if (h.kind === 'skip') log.push({ s: h.step, skip: true });
    else if (h.kind === 'step') log.push({ s: h.step, v: clone(g.checks[h.step] ?? {}) });
  }
  progress.benches[key] = { kind: 'invention', id: g.inv.id, fp: fingerprint(g.inv), log, proc: clone(g.proc ?? {}), finished: !!g.finished, at: now() };
  return true;
}

/** Keep a guided experiment's progress, or the free lab's bench (from a lab world). */
export function keepExperiment(progress, key, labWorld) {
  if (labWorld?.exp) {
    const e = labWorld.exp;
    progress.benches[key] = { kind: 'experiment', id: e.id, fp: fingerprint(e.record), index: e.index, sub: e.sub, at: now() };
    return true;
  }
  if (labWorld?.free && labWorld.lab?.bench) {
    const { history, ...bench } = labWorld.lab.bench;
    void history;
    progress.benches[key] = { kind: 'free-lab', room: labWorld.free.room, bench: clone(bench), at: now() };
    return true;
  }
  return false;
}

/**
 * The readings a guided experiment gives, from doing its steps again on a fresh lab world (the
 * guided run always uses the record's own amounts, so these are what the player saw):
 * gas_<id>_mL (the most of each gas caught in the jar), made_<id>_mL (given off elsewhere),
 * massBefore_g/massAfter_g, hottest_C, airLeast_mL /
 * airMost_mL (the J-tube's trapped air).
 */
export function experimentNumbers(labWorld, id) {
  const w = { data: labWorld.data, content: labWorld.content, lab: null, exp: null, free: null };
  const s = startExperiment(w, id);
  if (!s.ok) return {};
  const out = {};
  const masses = [];
  for (const step of w.exp.record.steps) {
    for (const a of stepActions(step)) {
      const r = experimentAct(w, a);
      if (!r.ok) return out;
      for (const x of r.results ?? []) {
        if (x.kind === 'gas' && finite(x.litres) && x.litres > 0 && x.cue !== 'hiss') {
          const ml = Math.round(x.litres * 1000);
          if (x.substance) { const k = `${x.vessel === 'jar' ? 'gas' : 'made'}_${x.substance}_mL`; out[k] = Math.max(out[k] ?? 0, ml); }
          else if (x.vessel === 'chamber') { out.airLeast_mL = Math.min(out.airLeast_mL ?? ml, ml); out.airMost_mL = Math.max(out.airMost_mL ?? ml, ml); }
        }
        if (x.kind === 'mass' && finite(x.grams)) masses.push(Math.round(x.grams * 100) / 100);
        if (x.kind === 'heat' && finite(x.temp)) out.hottest_C = Math.max(out.hottest_C ?? 0, x.temp);
      }
    }
  }
  if (masses.length >= 2) { out.massBefore_g = masses[0]; out.massAfter_g = masses[masses.length - 1]; } else if (masses.length) out.mass_g = masses[0];
  return out;
}

function quietly(world, fn) {
  const listener = world.onGuideEvent;
  world.onGuideEvent = null;
  try { return fn(); } finally { world.onGuideEvent = listener; }
}

/**
 * Put a bench's guided invention back as it was kept: startGuide and do the kept steps again.
 * Returns {ok, id, step} or, when the work cannot be put back (the content changed, a step will
 * not go), {ok: false, reset: true, why} with the invention started afresh (or nothing, if the
 * invention has gone): never a half-done replay.
 */
export function resumeGuide(progress, key, world, content = world.content) {
  const w = progress.benches[key];
  if (!w || w.kind !== 'invention') return { ok: false, why: 'Nothing is kept at this bench.' };
  const inv = content?.invention?.(w.id);
  const fresh = (why) => {
    clearBench(progress, key);
    if (inv) quietly(world, () => startGuide(world, w.id, content));
    return { ok: false, reset: true, id: w.id, why };
  };
  if (!inv) return fresh(`The ${w.id} is no longer in the catalogue.`);
  if (w.fp && w.fp !== fingerprint(inv)) return fresh(`The instructions for the ${inv.name} have changed since; it starts afresh.`);
  try {
    quietly(world, () => {
      startGuide(world, w.id, content);
      const g = world.guide;
      for (const e of w.log) {
        if (g.step !== e.s) throw new Error(`step ${g.step + 1} where the save had ${e.s + 1}`);
        let tries = 0;
        while (g.step === e.s && tries++ < 240) {
          if (e.skip) { if (!skipStep(world).ok) throw new Error(`step ${e.s + 1} could not be left out`); break; }
          const r = guideAttempt(world, null, { kind: 'ghost', values: e.v });
          // A step that waits on the fire, the crucible or the boiler: let it run, a minute at a time.
          if (!r.ok) guideTick(world, 60, {});
        }
        if (g.step !== e.s + 1) throw new Error(`step ${e.s + 1} would not go again`);
      }
      if (w.proc && Object.keys(w.proc).length) g.proc = clone(w.proc);
      g.finished = !!w.finished && g.ready;
      g.events.length = 0;
    });
  } catch (err) {
    return fresh(`The half-built ${inv.name} could not be put back (${err.message}); it starts afresh.`);
  }
  return { ok: true, id: w.id, step: world.guide.step, finished: world.guide.finished, current: currentStep(world) };
}

/**
 * Put a bench's experiment back: a guided one by doing its steps again up to where it was, the
 * free lab by laying its bench out again. Returns {ok, ...} or {ok: false, reset: true, why}.
 */
export function resumeExperiment(progress, key, labWorld) {
  const w = progress.benches[key];
  if (!w || (w.kind !== 'experiment' && w.kind !== 'free-lab')) return { ok: false, why: 'Nothing is kept at this bench.' };
  if (w.kind === 'free-lab') {
    try {
      freeLab(labWorld, w.room);
      const base = labWorld.lab.bench;
      if (!Object.keys(w.bench.vessels).every((v) => base.vessels[v])) throw new Error('vessels');
      labWorld.lab = { ...labWorld.lab, bench: { ...base, ...clone(w.bench), history: [] } };
      return { ok: true, kind: 'free-lab', room: w.room };
    } catch {
      clearBench(progress, key);
      try { freeLab(labWorld, w.room); } catch { /* an unknown room: leave the bench empty */ }
      return { ok: false, reset: true, why: 'The free lab bench could not be laid out as it was; it is clean again.' };
    }
  }
  const rec = labWorld.content?.experiment?.(w.id) ?? labWorld.content?.experiments?.find((e) => e.id === w.id) ?? null;
  const fresh = (why) => {
    clearBench(progress, key);
    if (rec) startExperiment(labWorld, w.id);
    return { ok: false, reset: true, id: w.id, why };
  };
  if (!rec) return fresh(`The experiment ${w.id} is no longer in the catalogue.`);
  if (w.fp && w.fp !== fingerprint(rec)) return fresh(`The steps of "${rec.name}" have changed since; it starts afresh.`);
  const s = startExperiment(labWorld, w.id);
  if (!s.ok) return fresh(s.why);
  const steps = rec.steps;
  // A kept place outside the record (an old or damaged save) is brought to a step it has: a kept
  // experiment is never finished (a finished one starts afresh), so at most its last step.
  const whole = (n) => (Number.isFinite(n) ? Math.floor(n) : 0);
  const upTo = Math.max(0, Math.min(whole(w.index), steps.length - 1));
  const subAt = upTo === whole(w.index) ? Math.max(0, Math.min(whole(w.sub), stepActions(steps[upTo]).length - 1)) : 0;
  try {
    for (let i = 0; i <= upTo && i < steps.length; i++) {
      const acts = stepActions(steps[i]);
      const n = i < upTo ? acts.length : subAt;
      for (let k = 0; k < n; k++) {
        const r = experimentAct(labWorld, acts[k]);
        if (!r.ok) throw new Error(r.why || `step ${i + 1}`);
      }
    }
  } catch (err) {
    return fresh(`"${rec.name}" could not be set out again (${err.message}); it starts afresh.`);
  }
  return { ok: true, kind: 'experiment', id: w.id, index: labWorld.exp.index, sub: labWorld.exp.sub, finished: labWorld.exp.finished };
}

/**
 * Listen to a bench's guide: every step, skip and undo keeps the bench's work, and a finished run
 * adds the card and the numbers. Keeps any listener already there. Returns a function that stops.
 * onChange(kind, detail) is told 'kept' or 'finished' ({id, added}).
 */
export function trackGuide(progress, world, key, { room = null, onChange = null } = {}) {
  const before = world.onGuideEvent;
  const listener = (ev) => {
    try { before?.(ev); } catch { /* not ours */ }
    if (!world.guide) return;
    if (ev.type === 'finished' && ev.result?.ok !== false) {
      const id = world.guide.inv.id;
      const r = finishInvention(progress, id, { result: ev.result, items: world.items, room: room ?? world.guide.inv.room });
      keepGuide(progress, key, world);
      onChange?.('finished', { id, added: r.added });
    } else if (['stepDone', 'skipped', 'undo', 'failedRun'].includes(ev.type)) {
      keepGuide(progress, key, world);
      onChange?.('kept', { id: world.guide.inv.id });
    }
  };
  world.onGuideEvent = listener;
  return () => { if (world.onGuideEvent === listener) world.onGuideEvent = before ?? null; };
}

