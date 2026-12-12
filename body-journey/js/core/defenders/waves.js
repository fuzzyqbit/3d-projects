// Waves for each organ's arena. A wave is {germs:[{kind,count}], boss?:true}; the last wave is always the boss.
// The stomach: acid-tolerant bacteria first, then fast viruses, then spores, ending with a giant H. pylori
// (the real stomach bacterium that burrows into the mucus lining).
const STOMACH = [
  { germs: [{ kind: 'bacterium', count: 5 }] },
  { germs: [{ kind: 'bacterium', count: 5 }, { kind: 'virus', count: 3 }] },
  { germs: [{ kind: 'virus', count: 4 }, { kind: 'spore', count: 3 }, { kind: 'bacterium', count: 4 }] },
  { germs: [{ kind: 'bacterium', count: 6 }, { kind: 'virus', count: 5 }, { kind: 'spore', count: 4 }] },
];
// The heart: streptococci first (they really can settle on heart valves), then staphylococci that spit toxin from a distance, then
// loose blood clots that drift in the current, ending with a colony of bacteria growing on a valve (endocarditis).
const HEART = [
  { germs: [{ kind: 'strep', count: 5 }] },
  { germs: [{ kind: 'strep', count: 4 }, { kind: 'staph', count: 2 }] },
  { germs: [{ kind: 'clot', count: 2 }, { kind: 'strep', count: 4 }, { kind: 'staph', count: 2 }] },
  { germs: [{ kind: 'staph', count: 4 }, { kind: 'clot', count: 3 }, { kind: 'strep', count: 6 }] },
];
// The brain: meningococci that pounce, then toxoplasma-like parasites that leave poison clouds, then prion clumps that throw off seeds
// (kill them first), ending with a giant meningococcus. Neural signal pulses help throughout (see pulses.js).
const BRAIN = [
  { germs: [{ kind: 'meningo', count: 5 }] },
  { germs: [{ kind: 'meningo', count: 4 }, { kind: 'toxo', count: 2 }] },
  { germs: [{ kind: 'prion', count: 2 }, { kind: 'meningo', count: 4 }, { kind: 'toxo', count: 1 }] },
  { germs: [{ kind: 'toxo', count: 3 }, { kind: 'prion', count: 2 }, { kind: 'meningo', count: 6 }] },
];
const TABLES = { stomach: { table: STOMACH, boss: 'boss' }, heart: { table: HEART, boss: 'colony' }, brain: { table: BRAIN, boss: 'meningitis' } };

/** makeWaves(world) -> [{germs, boss?}, ...]. Unknown worlds get the stomach pattern. Returns fresh copies. */
export function makeWaves(world) {
  const { table, boss } = TABLES[world?.id] ?? TABLES.stomach;
  const waves = table.map((w) => ({ germs: w.germs.map((g) => ({ ...g })) }));
  waves.push({ germs: [{ kind: boss, count: 1 }], boss: true });
  return waves;
}
