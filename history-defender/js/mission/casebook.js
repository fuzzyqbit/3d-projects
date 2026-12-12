// The debrief at the end of a mission and the casebook's pages. Pure.
//
//   debriefOf(M) -> { id, title, when, score, max, stars, parts, time, par, penalties, recalls,
//                     found, of, caught, sneaks, wrongMarks, wrongAccusations,
//                     corrections: [{id, role, says, truth, source, heard, caught}],
//                     missed: [{id, title, why, source}], lost, epilogue, returns, misses }
//       returns: the mission's anomalies are things sent home (the Vault); then `corrections` also
//       holds every wrong label of the Collectors' ({kind: 'label', who, says, truth, source}) and
//       `misses` every wrong choice made ([{id, title, chose, home, why, source}])
//       epilogue: the record's own closing words (the time-guard's story, not history; null when
//       the mission has none): what the debrief ends on
//       time is the clock: the time walked plus the penalties. (The engine adds `commendations`.)
//   casebookPages(progress, MISSIONS, {room?}) -> one page a mission, in mission order:
//       healed (now or ever): { id, n, title, when, state: 'healed', story, sources,
//                               anomalies: [{id, title, why, source}],
//                               corrections: [{id, role, says, truth, source}], lost, best }
//       otherwise:            { id, n, title, state: 'locked' | 'open' }   and nothing more, but for
//                             `corrections` when the player has left that world with a slip heard
//                             and its sneak not caught (room: where he is now; default progress.room)
//   uncorrected(rec, def) -> [{id, role, says, truth, source}]
//       the slips heard in a mission not healed whose sneaks were not caught: what the player has
//       been told falsely and not yet told the truth of
//
// NOTHING FALSE LEFT STANDING. A sneak's slip is corrected for every sneak of a healed mission,
// whether or not the player heard it, challenged it or ever met the sneak: `says` is the false
// sentence, shown only as what the sneak said; `truth` and `source` are what is so and how we know.
// An anomaly never found is explained in `missed`, with its why and its source, unscored.
// A mission left part way is not healed and has no debrief, so a slip heard there is corrected when
// the player leaves that world (the engine's {type: 'leave'} gives `uncorrected`) and stays in the
// casebook from then on. While he is still in that world the page shows nothing: the casebook is
// not a lie detector to hold up to the people there.
import { scoreOf } from './score.js';
import { correctionOf } from './sneaks.js';

const correction = (s, rec = null) => ({
  id: s.id, role: s.role, ...correctionOf(s),
  ...(rec ? { heard: rec.heard.includes(s.id), caught: rec.caught.includes(s.id) } : {}),
});
const homeOf = (a) => (a.kind === 'return' ? (a.choices ?? []).find((c) => c.id === a.home)?.text ?? null : null);
const explained = (a) => ({ id: a.id, title: a.title, why: a.why, source: a.truth?.source ?? null, ...(a.kind === 'return' ? { home: homeOf(a) } : {}) });
const lowerFirst = (t) => String(t ?? '').replace(/^(The|A|An)\s/, (m) => m.toLowerCase());
/** A Collectors' label that got its thing wrong, as a correction: what it says, what is so, how we know. */
const labelCorrection = (a, rec = null) => ({
  id: `label:${a.id}`, kind: 'label', role: null, who: `The Collectors' label on ${lowerFirst(a.title)}`,
  says: a.label.says, truth: a.label.truth, source: a.truth?.source ?? null,
  ...(rec ? { heard: true, caught: rec.found.includes(a.id) } : {}),
});
/** Every wrong label of a mission's returns, corrected (none for a mission without them). */
export const labelCorrections = (def, rec = null) => (def.anomalies ?? []).filter((a) => a.kind === 'return' && a.label?.wrong).map((a) => labelCorrection(a, rec));
/** The wrong choices the record holds ('<thing>/<choice>'), each with what was chosen and what is so: [{id, title, chose, home, why, source}]. */
export function missesOf(rec, def) {
  const out = [];
  for (const key of rec?.misses ?? []) {
    const [id, choice] = String(key).split('/');
    const a = (def.anomalies ?? []).find((q) => q.id === id && q.kind === 'return'), c = a?.choices?.find((q) => q.id === choice);
    if (a && c && c.id !== a.home) out.push({ id: key, title: a.title, chose: c.text, home: homeOf(a), why: a.why, source: a.truth?.source ?? null });
  }
  return out;
}

export function debriefOf(M) {
  const { def, rec } = M;
  const result = scoreOf(rec, def);
  const sneaks = def.sneaks ?? [];
  return {
    id: def.id, title: def.title, when: def.when,
    score: result.score, max: result.max, stars: result.stars, parts: result.parts,
    time: rec.time + rec.penalties, par: def.par, penalties: rec.penalties, recalls: rec.recalls,
    found: def.anomalies.filter((a) => rec.found.includes(a.id)).length, of: def.anomalies.length,
    caught: sneaks.filter((s) => rec.caught.includes(s.id)).length, sneaks: sneaks.length,
    wrongMarks: rec.wrongMarks, wrongAccusations: rec.wrongAccusations,
    corrections: [...sneaks.map((s) => correction(s, rec)), ...labelCorrections(def, rec)],
    missed: def.anomalies.filter((a) => !rec.found.includes(a.id)).map(explained),
    // a mission of returns (the Vault): the wrong choices made, each put right
    returns: def.anomalies.some((a) => a.kind === 'return'), misses: missesOf(rec, def),
    lost: def.lost,
    epilogue: typeof def.epilogue === 'string' && def.epilogue.trim() ? def.epilogue : null,
  };
}

const everHealed = (r) => !!r && (r.state === 'healed' || !!r.best);

export function uncorrected(rec, def) {
  if (!rec || !def || def.stub || rec.state === 'healed') return [];
  return (def.sneaks ?? []).filter((s) => rec.heard.includes(s.id) && !rec.caught.includes(s.id)).map((s) => correction(s));
}

export function casebookPages(progress, MISSIONS, { room = progress?.room ?? null } = {}) {
  // (a mission that is `secret` has no page at all, not even a locked one with its title, until it is open: the Vault)
  const defs = Object.values(MISSIONS ?? {}).sort((a, b) => (a.n ?? 0) - (b.n ?? 0)).filter((def) => !(def.secret && (progress?.missions?.[def.id]?.state ?? 'locked') === 'locked'));
  return defs.map((def) => {
    const rec = progress?.missions?.[def.id] ?? null;
    const page = { id: def.id, n: def.n, title: def.title ?? null };
    if (def.stub || !everHealed(rec)) {
      const owed = room !== def.world ? uncorrected(rec, def) : [];
      return { ...page, state: !def.stub && rec && rec.state !== 'locked' ? 'open' : 'locked', ...(owed.length ? { corrections: owed } : {}) };
    }
    return {
      ...page, when: def.when, state: 'healed',
      story: def.casebook.story, sources: [...def.casebook.sources],
      anomalies: def.anomalies.map(explained),
      corrections: [...(def.sneaks ?? []).map((s) => correction(s)), ...labelCorrections(def)],
      lost: def.lost,
      best: rec.best ? { ...rec.best } : null,
      // a mission of returns (the Vault): where each thing went back to is in `anomalies[].home`;
      // the wrong choices of the play in hand, put right; the record's closing word
      ...(def.anomalies.some((a) => a.kind === 'return') ? { returns: true, misses: missesOf(rec, def), closing: def.casebook.closing ?? null } : {}),
    };
  });
}
