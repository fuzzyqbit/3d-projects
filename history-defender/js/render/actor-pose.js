// Which art action a body in the field shows, and how long it has been in it. Pure: no three.js,
// no DOM. (After Boarding Party's render/pose.js; nobody here dies or breaks. A Collector at
// nothing flashes out to its own time, a squadmate goes down on one knee until brought round, the
// Curator escapes, or the last time is held.)
//
// The one-shot lengths are the finished art's (art/guard.js and art/collector.js TIMING; the test
// holds them equal, since this module must not load the art).
import { strideFor } from '../core/movement.js';
import { BLASTER } from '../combat/blaster.js';

export const GUARD_T = Object.freeze({ fire: 0.4, hit: 0.4, reload: 1.2, fall: 0.9 });
export const COLLECTOR_T = Object.freeze({ fire: 0.4, hit: 0.4, flashOut: 0.6, blink: 0.5, escape: 1.6 });
/** The guard art's recharge takes this long; the blaster's own time (BLASTER.reload) is stretched onto it. */
export const GUARD_RELOAD_ART = GUARD_T.reload;
/** A shot shows as `fire` for this long (a held trigger or a burst keeps it up). */
export const FIRE_SHOWN = 0.25;
/** The Curator's call for help is held this long; the held Curator stays this long to be seen. */
export const SUMMON_FOR = 1.2, HELD_FOR = 8;
const NONE = Object.freeze({});

const gaitOf = (e, runAt) => { const v = Math.hypot(e.vel.x, e.vel.z); return v > runAt ? 'run' : v > 0.3 ? 'walk' : 'idle'; };
const at = (action, t) => ({ action, t });

/**
 * The action and its moment for entity `e` at field time `time`. `memo` is what the actors keep
 * for a figure that the field does not: {drawn (false: the blaster is at the hip, so never aim,
 * fire or recharge), reloadAt (when the recharge began), summonAt (when the Curator last called)}.
 */
export function poseFor(e, time, memo = NONE) {
  return e.team === 'collector' ? collectorPose(e, time, memo) : guardPose(e, time, memo);
}

function guardPose(e, time, memo) {
  if (e.down) {
    const since = time - (e.downAt ?? time);
    return since < GUARD_T.fall ? at('fall', since) : at('down', since - GUARD_T.fall);
  }
  const gait = gaitOf(e, 5);
  if (memo.drawn === false) return at(gait, time);
  if (time - e.lastFire < FIRE_SHOWN) return at('fire', time - e.lastFire);
  if (time - e.lastHit < GUARD_T.hit) return at('hit', time - e.lastHit);
  // Down the sights the agent goes slowly and keeps the blaster up; otherwise no pose walks and
  // aims at once: moving in a fight is walk or run with the blaster carried.
  if (e.ads && !e.reloading) return at('aim', time);
  if (gait !== 'idle') return at(gait, time);
  if (e.reloading) return at('reload', (time - (memo.reloadAt ?? time)) * GUARD_RELOAD_ART / BLASTER.reload);
  return at(e.aiming ? 'aim' : 'idle', time);
}

function collectorPose(e, time, memo) {
  if (!e.alive) {
    const since = time - e.diedAt;
    if (e.boss) return at(e.escaped === false ? 'captured' : 'escape', since);
    return at('flashOut', since);
  }
  if (e.blinkedAt != null && time - e.blinkedAt < COLLECTOR_T.blink && time >= e.blinkedAt) return at('blink', time - e.blinkedAt);
  if (memo.summonAt != null && time - memo.summonAt < SUMMON_FOR && time >= memo.summonAt) return at('summon', time - memo.summonAt);
  if (time - e.lastFire < FIRE_SHOWN) return at('fire', time - e.lastFire);
  // The Curator does not reel: with seven blasters on it, it would do nothing else.
  if (!e.boss && time - e.lastHit < COLLECTOR_T.hit) return at('hit', time - e.lastHit);
  const gait = gaitOf(e, 4);
  if (gait !== 'idle') return at(gait, time);
  if (e.aiming) return at(e.shield?.up ? 'brace' : 'aim', time);
  return at('idle', time);
}

/** How long a Collector's figure stays once it is no longer standing: its flash-out, the Curator's escape, or the held Curator. */
export function lingerFor(e) {
  if (e.boss) return e.escaped === false ? HELD_FOR : COLLECTOR_T.escape;
  return COLLECTOR_T.flashOut;
}

/** How far a walker's legs turn from its facing to step the way it is moving (radians; core/movement.js). */
export const strideOf = strideFor;
