// The restore job: the third act, done at a bench of the world with the builds and experiments the
// game already has (core/guide.js, core/experiment.js). Pure. A mission's `restore` names the piece,
// the bench, the stolen things it needs back (`needs`, won in the fights as `yields`) and, for a
// machine the Collectors only part-wrecked, how many steps still stand (`from`).
//
//   restoreKey(def) -> 'mission/<id>'         where the job's half-done work is kept in the save
//                                             (apart from the world's own 'room/piece' benches)
//   restoreItem(def, content, progress?) -> {kind, id, name, by, done, kept, key, bench, title, brief}
//                                             a chooser item, as core/bench-flow.js's benchMenu makes
//                                             them: hand it to mountSpec(def.world, bench, item)
//   seedRestore(progress, def, content) -> {ok, step, seeded, why?}
//       For an invention with from > 0: builds the first `from` steps in a scratch world, as the
//       player would (guideAttempt(world, null, {kind: 'ghost'}), letting a fire or boiler run with
//       guideTick where a step waits on it), and keeps that under restoreKey with keepGuide, so the
//       bench opens with those steps standing and the player's first step is step from + 1. Does
//       nothing when work is already kept there (stepping away half done and coming back, a reload
//       mid-build), and nothing for from 0 or an experiment.
//   restoreReady(M) -> boolean                every `needs` yield is held
import { startGuide, guideAttempt, guideTick } from '../core/guide.js';
import { keepGuide } from '../core/bench-save.js';
import { byline, keptWords } from '../core/bench-flow.js';

export const restoreKey = (def) => `mission/${def.id}`;

const recordOf = (def, content) => (def.restore.kind === 'experiment' ? content?.experiment?.(def.restore.id) : content?.invention?.(def.restore.id)) ?? null;

export function restoreItem(def, content, progress = null) {
  const r = def.restore, record = recordOf(def, content), key = restoreKey(def);
  return {
    kind: r.kind, id: r.id, name: record?.name ?? r.title, by: record ? byline(record) : null,
    done: progress?.missions?.[def.id]?.state === 'healed',
    kept: keptWords(progress?.benches?.[key] ?? null, record),
    key, bench: r.bench, title: r.title, brief: r.brief,
  };
}

export function seedRestore(progress, def, content) {
  const r = def.restore, key = restoreKey(def);
  const kept = progress.benches?.[key];
  if (kept) return { ok: true, seeded: false, step: kept.kind === 'invention' ? kept.log.length : kept.index ?? 0 };
  const from = Number.isInteger(r.from) && r.from > 0 ? r.from : 0;
  if (r.kind !== 'invention' || from === 0) return { ok: true, seeded: false, step: 0 };
  const inv = content?.invention?.(r.id);
  if (!inv) return { ok: false, seeded: false, step: 0, why: `There is no "${r.id}" to build.` };
  if (from >= inv.steps.length) return { ok: false, seeded: false, step: 0, why: `The ${inv.name} has ${inv.steps.length} steps; nothing would be left to do from step ${from + 1}.` };
  const world = startGuide({ content }, r.id, content);
  const g = world.guide;
  while (g.step < from) {
    const at = g.step;
    for (let tries = 0; g.step === at && tries < 240; tries++) {
      // A step that waits on the fire, the crucible or the boiler: let it run, a minute at a time.
      if (!guideAttempt(world, null, { kind: 'ghost' }).ok) guideTick(world, 60, {});
    }
    if (g.step === at) return { ok: false, seeded: false, step: at, why: `Step ${at + 1} of the ${inv.name} would not go.` };
  }
  progress.benches ??= {};
  keepGuide(progress, key, world);
  return { ok: true, seeded: true, step: g.step };
}

export function restoreReady(M) {
  return (M.def.restore?.needs ?? []).every((id) => M.rec.yields.includes(id));
}
