// One difficulty curve, by mission: the Collectors of a later age hit harder, aim closer, fire
// sooner and come more at a time. "Easier fights" (a setting) takes 0.6 of the harm, whatever the mission.
//
// STRENGTH is the one place the fights are weighed against the guard's own fire: every Collector
// stands this many times its rank's strength (combat/collectors.js RANKS, or a strength of its
// own). It is 1.5 since the blaster fires every 0.09 s, not 0.14 (at sixty steps a second, ten
// bolts a second where it was six and two thirds: half as fast again), and the squad is six: a
// grunt takes three of the agent's bolts where it took two, in the same held fire, and a charge of
// 45 stuns as many as a charge of 30 did. The waves, and what a Collector does to the guard, are as they were.
const row = (damageTaken, spread, cooldown, maxUp) => Object.freeze({ damageTaken, spread, cooldown, maxUp });
/** By mission number, 1 to 5: harm to the player, the Collectors' spread and time between bursts, how many may be up at once. */
export const MISSION_DIFF = Object.freeze({ 1: row(0.8, 1.2, 1.15, 7), 2: row(0.9, 1.1, 1.1, 8), 3: row(1.0, 1.05, 1.0, 8), 4: row(1.0, 1.0, 1.0, 8), 5: row(1.15, 0.9, 0.9, 9) });
export const EASY = 0.6;
export const STRENGTH = 1.5;

/** The difficulty of mission n (1 to 5; anything else is the nearest), with the easier-fights setting. */
export function diffFor(n = 1, { easy = false } = {}) {
  const k = Math.max(1, Math.min(5, Math.round(Number(n) || 1))), d = MISSION_DIFF[k];
  return { n: k, easy: !!easy, ...d, strength: STRENGTH, damageTaken: d.damageTaken * (easy ? EASY : 1) };
}
