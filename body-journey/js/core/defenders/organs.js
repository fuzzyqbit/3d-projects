// The places Body Defenders is played, in the order the hub's organ picker shows them. Plain data: which world each uses for its
// arena and waves, what to call it, and what it takes to unlock. The brain opens once the heart has been cleared.
export const ORGANS = [
  {
    id: 'stomach', world: 'stomach', ready: true, unlockedBy: null, icon: '🧪',
    title: 'The Stomach', blurb: 'A bowl of acid and folds. Bacteria, viruses and spores, then a giant H. pylori.',
    bossName: 'Giant H. pylori', bossHint: 'Dodge the red circle, slam it, then engulf the small germs it throws', intro: ['Defend the stomach', 'Dash, slam and swallow the germs'],
    winTitle: 'Stomach defended!', winText: 'You beat the giant H. pylori and cleared every wave. Score {score}. White blood cells really do swallow germs this way, which is called phagocytosis.',
  },
  {
    id: 'heart', world: 'heart', ready: true, unlockedBy: 'stomach', icon: '🫀',
    title: 'The Heart', blurb: 'A pulsing chamber of blood. Strep, toxin-spitting staph and loose clots, then a colony growing on a valve.',
    bossName: 'The Valve Colony', bossHint: 'Step out of the red circles, slam the colony, and engulf the germs it sheds', intro: ['Defend the heart', 'Watch for the green toxin circles'],
    winTitle: 'Heart defended!', winText: 'You cleared the colony off the valve. Score {score}. Bacteria that stick to heart valves cause endocarditis, which doctors treat with antibiotics.',
  },
  {
    id: 'brain', world: 'brain', ready: true, unlockedBy: 'heart', icon: '🧠',
    title: 'The Brain', blurb: 'A glowing clearing among neurons. Pouncing bacteria, poison clouds and prion clumps, then a giant meningococcus.',
    bossName: 'Giant Meningococcus', bossHint: 'Step out of the red circles and purple clouds, slam it, and stand in a signal lane to charge your slam',
    intro: ['Defend the brain', 'Stand in a glowing signal lane to charge your slam'],
    winTitle: 'Brain defended!', winText: 'You beat the giant meningococcus. Score {score}. Bacteria like it cause meningitis, swelling around the brain; doctors treat it fast with antibiotics, and vaccines protect against it.',
  },
];

export const organById = (id) => ORGANS.find((o) => o.id === id) ?? null;
