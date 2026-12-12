// The large intestine (colon): a wide pouched tube that rises up the right side of the belly, crosses over the top, comes down
// the left and ends at the rectum. The ride enters at the caecum, the pouch where the small intestine joins. Local coordinates:
// it starts at the origin heading +x, which is the way the small intestine ends (joinWorlds slides it into place). It is the end
// of the Journey for now: the Journey shows a finale panel when this ride ends. Each fact text is at most 160 characters.
export const largeIntestine = {
  id: 'large-intestine',
  name: 'The Large Intestine',
  tubeRadius: 7,
  path: [
    [0, 0, 0], [7, 0, 0], [14, 1.5, 0.5], [20, 6, 1],               // the caecum, then up
    [22, 14, 2], [22, 26, 3], [21, 36, 4],                           // the ascending colon
    [17, 43, 6], [8, 46, 10], [-6, 45, 15], [-22, 41, 22], [-36, 38, 30], [-46, 37, 38], // across the top: the transverse colon
    [-52, 32, 44], [-53, 22, 47], [-52, 10, 48], [-50, 0, 49],       // the descending colon
    [-45, -6, 50], [-38, -8, 48], [-34, -14, 46], [-35, -22, 46], [-37, -30, 46], // the S-bend (sigmoid) and the rectum
  ],
  stops: [
    { t: 0.46, id: 'gut-garden', title: 'The Gut Garden', task: 'Dock among the friendly bacteria and watch them feed on what you could not digest.', stepOut: false },
  ],
  facts: [
    { t: 0.03, radius: 0.03, title: 'The caecum', text: 'The large intestine starts at the caecum, a pouch low on your right. A one-way valve stops its contents flowing back into the small intestine.' },
    { t: 0.1, radius: 0.04, title: 'Wide but shorter', text: 'It is called large because it is wide, about six centimetres across. It is shorter than the small intestine, about 1.5 metres long.' },
    { t: 0.19, radius: 0.05, title: 'Haustra', text: 'The pouches around you are called haustra. The wall bulges between ridge-like folds, and the pouches slowly shift to move the contents on.' },
    { t: 0.3, radius: 0.05, title: 'Taking back water', text: 'The colon soaks up most of the leftover water, more than a litre a day. That turns the runny waste into something firmer.' },
    { t: 0.4, radius: 0.04, title: 'Gut bacteria', text: 'Trillions of bacteria live in the large intestine, about as many as your body has cells. Most are harmless or helpful.' },
    { t: 0.52, radius: 0.05, title: 'Fibre and vitamins', text: 'Bacteria ferment fibre that you cannot digest. This feeds the colon wall, and some of them make vitamin K for you.' },
    { t: 0.63, radius: 0.05, title: 'Three muscle ribbons', text: 'Three ribbons of muscle called the taeniae coli run along the colon. They are slightly short, which scrunches the wall into pouches.' },
    { t: 0.74, radius: 0.05, title: 'Mucus', text: 'Cells in the wall make slippery mucus so the drying waste slides along. The mucus also keeps most bacteria off the wall.' },
    { t: 0.85, radius: 0.05, title: 'A slow trip', text: 'Waste spends a day or more in the large intestine. A few times a day a strong squeeze pushes it toward the rectum.' },
    { t: 0.95, radius: 0.04, title: 'The rectum', text: 'The last stretch is the rectum. When it stretches, nerves tell you it is time to go to the toilet, and you decide when.' },
  ],
  arena: null,
};
