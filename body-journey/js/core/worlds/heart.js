// The heart, ridden from the inside: in through the vena cava into the right atrium, through the tricuspid valve into the right
// ventricle, out through the pulmonary valve to the lungs (a glimpse of the oxygen coming in), back by the pulmonary veins into
// the left atrium, through the mitral valve into the left ventricle, and out through the aortic valve into the aorta. In the body
// the two sides are side by side; here the chambers are laid along one path. The path is about 405 units long; look modules scale their landmarks by length / 390, so the numbers below are for a 390 path.
// Local coordinates: it starts at the origin heading +z (the way the bloodstream ends; joinWorlds slides it into place).
// Each fact text is one plain sentence, at most 160 characters.
//
// Landmarks (s along the path): vena cava 0 to 14, right atrium 14 to 44, tricuspid valve 50, right ventricle 58 to 106, pulmonary
// valve 114, pulmonary artery 120 to 162, lungs 168 to 232, pulmonary veins 232 to 246, left atrium 246 to 286, mitral valve 291,
// left ventricle 297 to 334, aortic valve 342, aorta 346 to 390. render/look-heart.js reads the same numbers.
export const heart = {
  id: 'heart',
  name: 'The Heart',
  tubeRadius: 8,
  speed: 4.2, // chambers are wide: the ride is quicker here, so the whole heart is about a minute and a half
  path: [
    [0, 0, 0], [0, 0, 10], [0, 0, 20], [0.5, -1, 30], [1, -6, 38], [1, -13, 43],                    // the vena cava, the right atrium, the tricuspid valve
    [1, -23, 49], [2, -33, 53], [6, -42, 52], [14, -45, 57], [22, -40, 63], [25, -31, 66],          // the right ventricle and the pulmonary valve
    [28, -19, 67], [31, -8, 63], [38, -1, 55], [48, 1, 46],                                          // the pulmonary artery
    [58, 0, 36], [66, -4, 26], [72, -10, 16], [74, -17, 8], [70, -22, -2], [60, -26, -9], [48, -28, -11], // the lungs, then the pulmonary veins
    [36, -30, -9], [26, -32, -6], [17, -34, -4],                                                     // the left atrium and the mitral valve
    [8, -40, -3], [1, -47, -2], [-4, -54, -3], [-11, -60, -8],                                       // the left ventricle (the apex turns in a wide curve, so the wall never pinches)
    [-20, -58, -16], [-24, -48, -23], [-22, -33, -24], [-15, -17, -18], [-8, 0, -10],               // the aortic valve and the aorta
  ],
  stops: [
    { t: 0.108, id: 'heart-valve', title: 'Open the Valve', task: 'Step out in the right atrium and push red cells up to the tricuspid valve until the weight of blood opens it.', stepOut: true },
    { t: 0.856, id: 'valve-watch', title: 'Watch a Valve', task: 'Dock below the aortic valve and watch its three flaps open and shut with every heartbeat.', stepOut: false },
  ],
  facts: [
    { t: 0.067, radius: 0.03, title: 'The right atrium', text: 'Blood from the body, low in oxygen, arrives in the right atrium. An atrium is a collecting room that squeezes blood on into the chamber below.' },
    { t: 0.092, radius: 0.03, title: 'The pacemaker', text: 'A small patch of cells called the sinoatrial node starts every heartbeat with a tiny electric pulse, about once a second.' },
    { t: 0.128, radius: 0.03, title: 'The tricuspid valve', text: 'The tricuspid valve has three flaps. It lets blood flow from the right atrium down into the right ventricle, then shuts so none flows back.' },
    { t: 0.2, radius: 0.04, title: 'The right ventricle', text: 'A ventricle is a pumping chamber. The right ventricle only has to push blood to the lungs next door, so its wall is fairly thin.' },
    { t: 0.245, radius: 0.04, title: 'Muscle ridges and cords', text: 'Ridges of muscle called trabeculae line the ventricle. Thin cords, the chordae tendineae, hold the valve flaps so they cannot flip backwards.' },
    { t: 0.292, radius: 0.03, title: 'The pulmonary valve', text: 'The pulmonary valve opens as the right ventricle squeezes and sends blood up the pulmonary artery to the lungs, then shuts behind it.' },
    { t: 0.52, radius: 0.06, title: 'Oxygen in the lungs', text: 'In the lungs blood passes air sacs. It drops off carbon dioxide and picks up oxygen, and the red cells turn from dark red to bright red.' },
    { t: 0.69, radius: 0.04, title: 'The left atrium and mitral valve', text: 'Oxygen-rich blood returns by the pulmonary veins to the left atrium, then flows through the two-flapped mitral valve into the left ventricle.' },
    { t: 0.8, radius: 0.04, title: 'The left ventricle', text: 'The left ventricle has the thickest wall of all. It squeezes hard enough to push blood around the whole body, from your head to your toes.' },
    { t: 0.877, radius: 0.04, title: 'The aortic valve and lub-dub', text: 'The aortic valve lets blood into the aorta, the body\'s biggest artery. The lub-dub sound is the valves snapping shut: lub, then dub.' },
  ],
  arena: { radius: 15 },
};
