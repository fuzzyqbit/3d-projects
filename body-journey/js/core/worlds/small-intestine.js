// The small intestine: a long narrow tube, folded back and forth in loops, carpeted with villi. The ride enters at the
// duodenum (just past the stomach's pylorus), loops through the jejunum and ends in the ileum, where the large intestine
// begins. Local coordinates: it starts at the origin heading the way the stomach ends (joinWorlds slides it into place), and
// the rows are 12 units apart, so no loop touches another (tested). Each fact text is one plain sentence, at most 160 characters.

const ROW1 = -12, ROW2 = -24, ROW3 = -36;
const path = [
  [0, 0, 0], [7, 1, -6], [15, 1.6, -10], [24, 1.8, ROW1],           // the duodenum bends out of the stomach
  [40, 1.2, ROW1], [58, 0.4, ROW1], [70, -0.4, ROW1],               // row 1 runs out to the right
  [78, -0.6, -14.2], [80, -0.6, -18], [78, -0.4, -21.8],            // turn
  [66, 0.6, ROW2], [46, 1.8, ROW2], [26, 2.4, ROW2], [10, 1.6, ROW2], // row 2 runs back
  [2, 0.8, -26.2], [0, 0.4, -30], [2, 0.2, -33.8],                  // turn
  [10, 0, ROW3], [28, -0.6, ROW3], [48, -1.6, ROW3], [66, -2, ROW3], [80, -2, ROW3], // row 3: the ileum, heading on to the right
];

export const smallIntestine = {
  id: 'small-intestine',
  name: 'The Small Intestine',
  tubeRadius: 3.4,
  path,
  stops: [
    { t: 0.412, id: 'villus-watch', title: 'Watch a Villus', task: 'Dock beside one giant villus and watch the food it is soaking up, bead by bead, into its blood vessels.', stepOut: false },
    { t: 0.7, id: 'villi-carry', title: 'The Villi Forest', task: 'Step out among the villi and help carry nutrients to the blood vessels inside them.', stepOut: true },
  ],
  facts: [
    { t: 0.04, radius: 0.04, title: 'The duodenum', text: 'The first stretch is the duodenum, about 25 centimetres long. Here the soup from the stomach meets juices from the liver and pancreas.' },
    { t: 0.1, radius: 0.05, title: 'Bile', text: 'Bile is a green-yellow liquid made by the liver. It breaks fat into tiny droplets, like washing-up liquid on a greasy pan.' },
    { t: 0.17, radius: 0.05, title: 'Pancreatic juice', text: 'The pancreas adds juice full of enzymes that cut starch, protein and fat. It also holds bicarbonate, a chemical that cancels stomach acid.' },
    { t: 0.26, radius: 0.05, title: 'Long but narrow', text: 'An adult small intestine is about six metres long. It is called small because it is narrow, only about 2.5 centimetres across.' },
    { t: 0.35, radius: 0.05, title: 'Villi', text: 'The wall is covered in millions of finger-shaped bumps called villi, each about a millimetre long. They soak up the food you have digested.' },
    { t: 0.44, radius: 0.04, title: 'A huge surface', text: 'Villi, and even tinier bumps on them, spread the wall out to about 30 square metres, roughly the floor of a big living room.' },
    { t: 0.55, radius: 0.05, title: 'Capillaries', text: 'Inside every villus is a loop of tiny blood vessels called capillaries. Sugars and amino acids pass in and the blood carries them to the liver.' },
    { t: 0.63, radius: 0.04, title: 'Lacteals', text: 'Each villus also has a tiny lymph tube called a lacteal. Fat goes in there instead of the blood, and joins the blood a little later.' },
    { t: 0.8, radius: 0.06, title: 'Mixing and pushing', text: 'Rings of muscle squeeze in turn to mix the food with the juices. Slower waves then push it onward, which takes a few hours.' },
    { t: 0.92, radius: 0.05, title: 'The ileum', text: 'In the last part, the ileum, your body takes in vitamin B12 and recycles bile. What is left carries on to the large intestine.' },
  ],
  arena: null,
};
