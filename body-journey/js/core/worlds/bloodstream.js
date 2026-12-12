// The bloodstream: the Journey's "Continue: into the blood" chapter. The ship is shrunk again and rides out of a capillary (a
// vessel so narrow that red cells go through in single file), into a venule, then a vein, then the vena cava, the great vein
// that empties into the heart's right atrium. The path is 138 units long; t = s / 138 for a distance s along it. Local coordinates:
// it starts at the origin heading down (the way the large intestine ends) and finishes heading +z, which is the way the heart
// begins (joinWorlds slides it into place). Each fact text is one plain sentence, at most 160 characters.
//
// Landmarks (s along the path): capillary 0 to 30, venule 30 to 60, vein 60 to 118, vena cava 118 to 138; the cut in the wall at s 90.
export const bloodstream = {
  id: 'bloodstream',
  name: 'The Bloodstream',
  tubeRadius: 5,
  speed: 3.3, // the blood carries the ship along a little faster than the gut did
  path: [
    [0, 0, 0], [0, -5, 0.4], [1.5, -11, 2.4], [4, -17, 6], [4.5, -23, 12], [2, -28, 18], [-2, -32, 25], [-3, -36, 33],
    [0, -39, 41], [5, -40, 49], [10, -39, 57], [12, -37, 66], [11, -36, 76], [10, -36, 88], [10, -36, 100], [10, -36, 112],
  ],
  stops: [
    { t: 0.62, id: 'wound-watch', title: 'A Cut in the Wall', task: 'Dock beside a tiny cut in the vessel wall and watch platelets plug it and a mesh of fibrin seal it.', stepOut: false },
  ],
  facts: [
    { t: 0.06, radius: 0.05, title: 'Capillaries', text: 'Capillaries are the smallest blood vessels. Red cells squeeze through in single file, and oxygen and food pass through the thin walls.' },
    { t: 0.16, radius: 0.05, title: 'Red blood cells', text: 'Red blood cells carry oxygen. Each is a flexible disc with a dent in the middle, and it bends to squeeze through the narrowest vessels.' },
    { t: 0.26, radius: 0.05, title: 'Haemoglobin', text: 'Haemoglobin is the red protein packed inside red blood cells. It grabs oxygen in the lungs and lets go of it around the body.' },
    { t: 0.35, radius: 0.05, title: 'Plasma', text: 'Plasma is the pale yellow liquid the cells float in. It is mostly water and carries food, salts and chemical messages around the body.' },
    { t: 0.43, radius: 0.05, title: 'Food arrives', text: 'The sugars and amino acids you soaked up in the gut travel in the blood, first to the liver by the portal vein, then to the whole body.' },
    { t: 0.52, radius: 0.05, title: 'White blood cells', text: 'White blood cells fight germs. They are bigger than red cells but far fewer, roughly one for every 600 red cells.' },
    { t: 0.58, radius: 0.04, title: 'Platelets', text: 'Platelets are tiny pieces of cell. They stick to a cut in a vessel and to each other, plugging it. That is the first step in making a clot.' },
    { t: 0.68, radius: 0.05, title: 'Clotting', text: 'Fibrin is a sticky protein that weaves a mesh across a wound. It traps platelets and red cells, and the clot hardens into a scab.' },
    { t: 0.8, radius: 0.06, title: 'Veins', text: 'Veins carry blood back to the heart. One-way valves inside them, and the squeeze of your muscles, keep the blood moving the right way.' },
    { t: 0.92, radius: 0.06, title: 'The vena cava', text: 'The vena cava is the biggest vein. It brings blood from the whole body to the right side of the heart, which is where you are going.' },
  ],
  arena: null,
};
