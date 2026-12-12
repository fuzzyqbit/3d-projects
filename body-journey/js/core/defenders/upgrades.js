// Upgrades offered between waves. Each can be taken up to `max` times. Pure data plus tiny player edits.
export const UPGRADES = [
  { id: 'tough', name: 'Thick Membrane', text: 'More health, and heal 1 now.', max: 3 },
  { id: 'swift', name: 'Quick Crawl', text: 'Move faster.', max: 3 },
  { id: 'slammer', name: 'Heavy Slam', text: 'Slam hits harder.', max: 2 },
  { id: 'wide', name: 'Wide Slam', text: 'Slam reaches further.', max: 3 },
  { id: 'sprint', name: 'Fast Recovery', text: 'Dash recharges sooner.', max: 3 },
  { id: 'hungry', name: 'Big Appetite', text: 'Engulf germs with a little more health left.', max: 2 },
];

const EFFECTS = {
  tough: (p) => { p.maxHp += 1; p.hp = Math.min(p.maxHp, p.hp + 1); },
  swift: (p) => { p.stats.speed *= 1.1; },
  slammer: (p) => { p.stats.slamDamage += 1; },
  wide: (p) => { p.stats.slamRadius += 0.5; },
  sprint: (p) => { p.stats.dashCd = Math.max(0.4, p.stats.dashCd - 0.2); },
  hungry: (p) => { p.stats.engulfBonus += 1; },
};

/** Apply one level of upgrade `id` to a player ({hp, maxHp, stats}). Throws on an unknown id. */
export function applyUpgrade(player, id) {
  const fx = EFFECTS[id];
  if (!fx) throw new Error(`unknown upgrade: ${id}`);
  fx(player);
}

/**
 * Pick up to 3 distinct upgrades that are not yet maxed. `owned` is {id: level}. Deterministic for a given rng.
 * Returns fewer than 3 only when fewer than 3 are left (none when everything is maxed).
 */
export function offerUpgrades(rng, owned = {}) {
  const pool = UPGRADES.filter((u) => (owned[u.id] || 0) < u.max);
  for (let i = pool.length - 1; i > 0; i--) { // Fisher-Yates
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}
