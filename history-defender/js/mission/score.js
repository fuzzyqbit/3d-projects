// The score of a mission, its stars, and the commendations a healing earns. Pure.
//
//   SCORE
//   maxScore(def) -> n                    everything found, every sneak caught, no wrong call, on par
//   scoreOf(rec, def) -> {score, max, stars, parts: {base, found, caught, wrongMarks, wrongAccusations, overPar}}
//   starsFor(score, max) -> 1 | 2 | 3     3 at 85% of max, 2 at 65%
//   commendationsFor(result, best) -> n   a first healing: 2 and its stars; a better replay: the stars gained
//
// The clock is the time walked plus the penalties (a wrong mark 30 s, a wrong accusation 45 s, a
// recall 60 s: mission/anomalies.js's PENALTY). Over par it costs a point for every 3 s, 300 at
// most. A wrong mark or accusation also costs points of its own; a recall costs only its time.
// Unfound anomalies and uncaught sneaks cost nothing but the points they would have earned.
export const SCORE = Object.freeze({ base: 1000, found: 100, caught: 150, wrongMark: -75, wrongAccusation: -100, overPar: Object.freeze({ per: 3, cap: 300 }) });
export const STARS = Object.freeze({ three: 0.85, two: 0.65 });

export function maxScore(def) {
  return SCORE.base + SCORE.found * (def.anomalies?.length ?? 0) + SCORE.caught * (def.sneaks?.length ?? 0);
}

export const starsFor = (score, max) => (score >= STARS.three * max ? 3 : score >= STARS.two * max ? 2 : 1);

export function scoreOf(rec, def) {
  const ids = new Set(def.anomalies.map((a) => a.id)), sneaks = new Set((def.sneaks ?? []).map((s) => s.id));
  const found = new Set(rec.found.filter((id) => ids.has(id))).size, caught = new Set(rec.caught.filter((id) => sneaks.has(id))).size;
  const over = Math.max(0, (rec.time ?? 0) + (rec.penalties ?? 0) - (def.par ?? Infinity));
  const parts = {
    base: SCORE.base,
    found: SCORE.found * found,
    caught: SCORE.caught * caught,
    wrongMarks: SCORE.wrongMark * (rec.wrongMarks ?? 0),
    wrongAccusations: SCORE.wrongAccusation * (rec.wrongAccusations ?? 0),
    overPar: -Math.min(SCORE.overPar.cap, Math.floor(over / SCORE.overPar.per)),
  };
  for (const k of Object.keys(parts)) if (parts[k] === 0) parts[k] = 0; // no -0
  const max = maxScore(def);
  const score = Math.max(0, Object.values(parts).reduce((a, b) => a + b, 0));
  return { score, max, stars: starsFor(score, max), parts };
}

export function commendationsFor(result, best = null) {
  if (!result) return 0;
  if (!best) return 2 + result.stars;
  return Math.max(0, result.stars - (best.stars ?? 0));
}
