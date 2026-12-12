// The blood-brain barrier: the Journey rides along the inside of a brain capillary, watches what the wall lets through and what it
// keeps out, then slips out of the vessel between the helper cells that wrap it, into the brain. The path is about 120 units long;
// t = s / 120. Local coordinates: it starts at the origin heading the way the carotid ends (up) and finishes heading across, the way
// the brain begins (joinWorlds slides it into place). Each fact text is at most 160 characters.
//
// Landmarks (s along the path): capillary with tightly joined cells 0 to 55; the cut-away window onto the wall and the cells beyond it
// from about 35; the ship slips out between the astrocyte feet from 85 on. render/look-barrier.js reads the same numbers.
export const barrier = {
  id: 'barrier',
  name: 'The Blood-Brain Barrier',
  tubeRadius: 3,
  speed: 2.6, // slower: this is a place to look closely
  path: [
    [0, 0, 0], [-0.5, 8, 0.8], [-1, 16, 1.8], [-1.5, 24, 2.6], [-1, 32, 3.8], [0.5, 40, 5.5], [3, 48, 8], [7, 55, 12], [12, 61, 17.5],
    [18, 66, 24], [25, 70, 31], [33, 73, 38], [41, 75, 44], [49, 75, 49],
  ],
  stops: [
    { t: 0.4, id: 'barrier-watch', title: 'Who Gets Through?', task: 'Dock at the wall and watch oxygen and sugar pass the barrier while a germ and a toxin are turned away.', stepOut: false },
  ],
  facts: [
    { t: 0.05, radius: 0.035, title: 'The blood-brain barrier', text: 'The blood-brain barrier is a wall of tightly joined cells around the brain\'s blood vessels. It lets in what the brain needs and keeps out most else.' },
    { t: 0.13, radius: 0.035, title: 'Endothelial cells', text: 'Endothelial cells line every blood vessel. In the brain they are packed edge to edge with almost no gaps, unlike in most of the body.' },
    { t: 0.21, radius: 0.035, title: 'Tight junctions', text: 'Tight junctions are protein seals between neighbouring cells, like the zip on a coat. They stop things from slipping through the gaps.' },
    { t: 0.29, radius: 0.035, title: 'Oxygen gets through', text: 'Oxygen and carbon dioxide are small enough to pass straight through the cell walls, so the brain still gets the air it needs.' },
    { t: 0.36, radius: 0.03, title: 'Glucose transporters', text: 'Glucose, the brain\'s main fuel, is carried across by special transporter proteins. Each is like a door that opens only for sugar.' },
    { t: 0.55, radius: 0.04, title: 'What is kept out', text: 'Most germs, many drugs and large molecules cannot cross. That protects the brain, but it also makes brain infections hard to treat.' },
    { t: 0.65, radius: 0.04, title: 'Astrocytes', text: 'Astrocytes are star-shaped helper cells. Their feet wrap around the vessel, help keep the seal tight and pass fuel from the blood to neurons.' },
    { t: 0.74, radius: 0.04, title: 'Pericytes', text: 'Pericytes are small cells that hug the capillary. They help keep the barrier strong and can squeeze the vessel to change the blood flow.' },
    { t: 0.87, radius: 0.04, title: 'Sneaking past', text: 'A few germs, such as the bacteria behind meningitis, have tricks to get past the barrier. That is when the brain needs its own defenders.' },
  ],
  arena: null,
};
