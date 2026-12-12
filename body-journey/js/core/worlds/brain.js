// The brain, ridden from the inside: a forest of neurons. The ship drifts through the gaps between them, past the branching dendrites and
// glowing cell bodies, helper cells (astrocytes and microglia), long axons wrapped in white myelin, with a signal travelling along one,
// and a synapse where one neuron speaks to the next. The path is about 353 units long; t = s / 353. Local coordinates: it starts at the origin
// heading the way the barrier ends (joinWorlds slides it into place). Each fact text is at most 160 characters.
//
// Landmarks (s along the path): neurons and glia 0 to 120, the long myelinated axons 100 to 210 (the signal watch at 173), a synapse at 219,
// the synapse that grows stronger at 300. render/look-brain.js reads the same numbers.
export const brain = {
  id: 'brain',
  name: 'The Brain',
  tubeRadius: 18,
  speed: 3.4,
  path: [
    [0, 0, 0], [10.6, 0.2, 5.7], [22, 0.7, 10.1], [34, 1.5, 13.5], [46.3, 2.5, 16.4],
    [58.7, 3.7, 19.4], [70.6, 5, 22.9], [81.2, 5.9, 28.5], [90.1, 6, 37], [98.3, 5.9, 46.5],
    [106, 5.5, 56.8], [113.4, 5, 67.6], [120.7, 4.2, 78.5], [128.1, 3.3, 89.3], [135.8, 2.3, 99.7],
    [144, 1.1, 109.2], [152.9, 0, 117.7], [162.4, -1.2, 125], [172.8, -2.3, 131.1], [183.9, -3.4, 136],
    [195.7, -4.3, 139.7], [208.1, -5, 142.5], [220.9, -5.6, 144.7], [233.9, -5.9, 146.5], [247, -6, 148.2],
    [259.8, -5.9, 150.4], [272.2, -5.5, 153.1], [284.1, -5, 156.8], [295.3, -4.2, 161.5],
  ],
  stops: [
    { t: 0.49, id: 'axon-watch', title: 'A Signal on the Move', task: 'Dock beside a long axon and watch a nerve signal leap from gap to gap along its white wrapping.', stepOut: false },
    { t: 0.69, id: 'synapse-carry', title: 'Cross the Gap', task: 'Step out in the tip of a neuron and carry packets of neurotransmitter to the edge of the gap, so the signal can fire.', stepOut: true },
  ],
  facts: [
    { t: 0.04, radius: 0.03, title: 'Neurons', text: 'Neurons carry messages in the brain; you have about 86 billion. Each has a cell body, the soma, and branching fibres, dendrites, that listen.' },
    { t: 0.12, radius: 0.03, title: 'Astrocytes', text: 'Astrocytes are star-shaped helper cells. They feed neurons, tidy up chemicals in the gaps and wrap the blood vessels you just crossed.' },
    { t: 0.2, radius: 0.03, title: 'Microglia', text: 'Microglia are the brain\'s own tiny white blood cells. They roam about, eat dead cells and debris, and clear away connections that are not used.' },
    { t: 0.28, radius: 0.03, title: 'The axon', text: 'The axon is a long, thin cable that carries a neuron\'s message away. Some are over a metre long, like those running down your leg.' },
    { t: 0.35, radius: 0.03, title: 'Myelin', text: 'Myelin is a fatty white wrapping around many axons. Like the plastic on a wire, it speeds the signal. The gaps in it are the nodes of Ranvier.' },
    { t: 0.42, radius: 0.03, title: 'The action potential', text: 'A message is a tiny electrical pulse called an action potential. It moves as charged particles, called ions, rush in and out of the axon.' },
    { t: 0.54, radius: 0.03, title: 'Leaping signals', text: 'In a wrapped axon the pulse jumps from one node of Ranvier to the next. This leaping can be as fast as about 100 metres each second.' },
    { t: 0.62, radius: 0.03, title: 'The synapse', text: 'A synapse is the tiny gap where one neuron talks to the next. The electrical pulse turns into a chemical message that floats across.' },
    { t: 0.76, radius: 0.035, title: 'Neurotransmitters', text: 'Neurotransmitters are chemical messengers stored in bubbles called vesicles. They are caught by receptors, proteins shaped like locks, on the next neuron.' },
    { t: 0.88, radius: 0.04, title: 'Learning', text: 'Learning strengthens synapses. Practising something makes the connection bigger and stronger, which is why repeating a thing helps you remember it.' },
  ],
  arena: { radius: 15, pulses: { every: 8, first: 4.5 } }, // the arena's neural signal lanes (core/defenders/pulses.js)
};
