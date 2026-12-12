// The things that do not belong: what the scanner picks up, and what "this does not belong" (X) is
// pointed at. Pure. A mission's anomalies are data (docs/js/missions/index.js); finding one is an
// event to the engine (mission/mission.js: {type: 'mark', target}).
//
//   SCAN_RANGE[level]                         how far the scanner reaches, by scanner upgrade (0..3)
//   PENALTY                                   seconds added to the clock
//   scannerSignal(M, pos, level) -> {strength: 0..1, id | null}
//   markTarget(M, walker: {pos, yaw}, sights) -> {kind: 'anomaly' | 'sight', id} | null
//   wrongHere(M, walker) -> the anomaly record X would find from here, or null (X's own prompt)
//   anomalyCandidates(M) -> [{kind: 'anomaly', id, x, z, r, at, found}]   for markers and prompts
//
// The scanner glows stronger the nearer an unfound anomaly is (1 standing on it, 0 at the edge of
// its range), and it shows every one of them, at every level, whatever the player has learned (the
// owner's ruling, "Purple finds": a thing made of the place's own stuff is shown like the rest; the
// people and the sights say why it is wrong). A level is reach. The scanner says nothing in a
// fight or in a healed world.
//
// X is pointed as E is (core/lore.js's loreTarget: within reach, and facing it or right beside it).
// An anomaly in reach wins over a sight, and one already found still stands in front of its sight,
// so pressing X twice at the pump is never a wrong call on the real shadufs behind it.
import { loreTarget } from '../core/lore.js';

export const SCAN_RANGE = Object.freeze([14, 20, 26, 32]);
export const PENALTY = Object.freeze({ wrongMark: 30, wrongAccusation: 45, recall: 60, wrongStation: 10 });
const REACH = 3.5;

export function scannerSignal(M, pos, scannerLevel = 0) {
  const none = { strength: 0, id: null };
  const rec = M?.rec;
  if (!rec || !pos || rec.state !== 'active' || (rec.act !== 'investigate' && rec.act !== 'restore')) return none;
  const level = Math.max(0, Math.min(SCAN_RANGE.length - 1, Math.floor(scannerLevel) || 0));
  const range = SCAN_RANGE[level];
  let best = none;
  for (const a of M.def.anomalies) {
    if (rec.found.includes(a.id)) continue;
    const d = Math.hypot(pos.x - a.at[0], pos.z - a.at[1]);
    if (d >= range) continue;
    const strength = 1 - d / range;
    if (strength > best.strength) best = { strength, id: a.id };
  }
  return best;
}

/** A mission's anomalies as things to stand at and face: [{kind: 'anomaly', id, x, z, r, at: {x, y, z}, found}]. */
export function anomalyCandidates(M) {
  return M.def.anomalies.map((a) => ({
    kind: 'anomaly', id: a.id, x: a.at[0], z: a.at[1], r: a.r ?? REACH,
    at: { x: a.look?.[0] ?? a.at[0], y: a.look?.[1] ?? 1.2, z: a.look?.[2] ?? a.at[1] },
    found: M.rec.found.includes(a.id),
  }));
}

/**
 * What X would be pointed at from where the walker stands: an anomaly in reach (found or not: the
 * engine ignores one already found), else a sight in reach, else null. sights: the world's sight
 * anchors (core/lore.js's loreAnchors(room).sights).
 */
export function markTarget(M, walker, sights = []) {
  if (!M || !walker?.pos) return null;
  const a = loreTarget(walker, anomalyCandidates(M));
  if (a) return { kind: 'anomaly', id: a.id };
  const s = loreTarget(walker, (sights ?? []).map((c) => ({ ...c, kind: 'sight' })));
  return s ? { kind: 'sight', id: s.id } : null;
}

/**
 * The thing not yet found that X would find from where the walker stands ({pos, yaw}), or null: what
 * X's own prompt is shown for. Only while there is finding to do (the mission active, in its
 * investigating or its restoring: where the scanner speaks).
 */
export function wrongHere(M, walker) {
  const rec = M?.rec;
  if (!rec || !walker?.pos || rec.state !== 'active' || (rec.act !== 'investigate' && rec.act !== 'restore')) return null;
  const t = loreTarget(walker, anomalyCandidates(M));
  return t && !t.found ? M.def.anomalies.find((a) => a.id === t.id) ?? null : null;
}
