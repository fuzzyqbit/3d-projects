// Upgrades, bought between missions with commendations. Pure. Three tracks (blaster, scanner,
// squad), three steps each; a step costs COST[the level it leaves]. Every mission healed earns
// 2 commendations and its stars, 25 at most over the five missions, against 27 to buy everything:
// the player chooses.
//
//   TRACKS, MAX, COST
//   canBuy(progress, track) -> boolean
//   buy(progress, track) -> boolean           spends the commendations and raises the level
//   costOf(progress, track) -> n | null       what the next step costs (null at the top)
//   upgradeStats(upgrades) -> { blaster: {damage, mag}, scanner: {level, range},
//                               squad: {hp, damageMult, reviveTime} }
import { SCAN_RANGE } from './anomalies.js';

export const TRACKS = Object.freeze(['blaster', 'scanner', 'squad']);
export const MAX = 3;
export const COST = Object.freeze([2, 3, 4]);

// The cell holds half as many again as it did (30, 30, 36, 40), the blaster firing half as fast
// again; each of the six mates' bolts is four fifths of what each of three's was (0.25 to 0.4).
const BLASTER = Object.freeze({ damage: [20, 24, 28, 34], mag: [45, 45, 54, 60] });
const SQUAD = Object.freeze({ hp: [100, 120, 140, 160], damageMult: [0.2, 0.24, 0.28, 0.32], reviveTime: [1.5, 1.2, 1.0, 0.8] });

const level = (upgrades, track) => (Number.isInteger(upgrades?.[track]) ? Math.max(0, Math.min(MAX, upgrades[track])) : 0);

export function costOf(progress, track) {
  if (!TRACKS.includes(track)) return null;
  const l = level(progress?.upgrades, track);
  return l >= MAX ? null : COST[l];
}

export function canBuy(progress, track) {
  const cost = costOf(progress, track);
  return cost != null && (progress?.commendations ?? 0) >= cost;
}

export function buy(progress, track) {
  if (!canBuy(progress, track)) return false;
  progress.commendations -= costOf(progress, track);
  progress.upgrades[track] = level(progress.upgrades, track) + 1;
  return true;
}

export function upgradeStats(upgrades) {
  const b = level(upgrades, 'blaster'), sc = level(upgrades, 'scanner'), sq = level(upgrades, 'squad');
  return {
    blaster: { damage: BLASTER.damage[b], mag: BLASTER.mag[b] },
    scanner: { level: sc, range: SCAN_RANGE[sc] },
    squad: { hp: SQUAD.hp[sq], damageMult: SQUAD.damageMult[sq], reviveTime: SQUAD.reviveTime[sq] },
  };
}
