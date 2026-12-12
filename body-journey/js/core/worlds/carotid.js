// The way up to the brain: out of the heart through the aortic arch, up the carotid artery in the neck, round the S-bends inside the
// skull, past the circle of Willis, and on into smaller and smaller arteries until the ship reaches a capillary in the brain. The path
// is about 227 units long; t = s / 227 for a distance s along it. Local coordinates: it starts at the origin heading the way the aorta
// ends (up and a little forward, joinWorlds slides it into place) and finishes heading up, the way the barrier begins.
// Each fact text is one plain sentence or two, at most 160 characters.
//
// Landmarks (s along the path): aortic arch 0 to 35, the neck (common carotid) 35 to 125, carotid sinus 98, the split into external and
// internal branches 127, the S-bends of the carotid siphon 145 to 175, the circle of Willis 185, small arteries and arterioles 195 to 227.
// render/look-carotid.js reads the same numbers.
export const carotid = {
  id: 'carotid',
  name: 'The Carotid Artery',
  tubeRadius: 6,
  speed: 3.8, // the artery is a fast road: blood is pushed up it with every beat
  path: [
    [0, 0, 0], [3.5, 8.5, 4], [7, 17, 8], [9.5, 27, 12], [11, 38, 16], [12, 50, 19.5], [13, 62, 22.5], [14.5, 75, 25], [16, 88, 27.5],
    [18, 101, 29], [20.5, 113, 29.5], [24, 124, 28], [28, 134, 26.5], [30.5, 144, 26.5], [31.5, 154, 28], [30.5, 163, 31], [28.5, 171, 32.5],
    [28.5, 179, 31], [30, 187, 29], [31.5, 196, 29.5], [31.5, 206, 31], [31, 216, 32],
  ],
  stops: [
    { t: 0.41, id: 'pulse-watch', title: 'Feel the Pulse', task: 'Dock in the carotid and watch each heartbeat send a wave of stretch up the artery wall.', stepOut: false },
  ],
  facts: [
    { t: 0.04, radius: 0.03, title: 'Arteries', text: 'Arteries carry blood away from the heart. Their thick, stretchy walls swell with each heartbeat, which is the pulse you can feel in your wrist.' },
    { t: 0.11, radius: 0.03, title: 'The aortic arch', text: 'The aortic arch is the bend at the top of the aorta. Three large arteries branch off it to feed the arms and the head.' },
    { t: 0.19, radius: 0.03, title: 'Elastic walls', text: 'Artery walls hold springy fibres called elastin and a layer of muscle. They stretch as blood rushes in, then spring back and keep it moving.' },
    { t: 0.28, radius: 0.035, title: 'The carotid arteries', text: 'A carotid artery runs up each side of your neck. You can feel the pulse in it just under your jaw, beside your windpipe.' },
    { t: 0.35, radius: 0.03, title: 'A hungry brain', text: 'Your brain is only about 2% of your weight but uses about 20% of your blood and oxygen. It cannot store energy, so it needs a steady supply.' },
    { t: 0.47, radius: 0.035, title: 'The carotid sinus', text: 'The carotid sinus is a small bulge in the artery. Stretch sensors in it, called baroreceptors, tell the brain your blood pressure.' },
    { t: 0.57, radius: 0.035, title: 'The artery splits', text: 'The carotid splits in two. The external branch feeds the face and scalp. The internal branch, which you follow, climbs into the skull.' },
    { t: 0.68, radius: 0.04, title: 'The carotid siphon', text: 'Inside the skull the artery makes tight S-shaped bends, the carotid siphon. Scientists think they soften each heartbeat before it reaches the brain.' },
    { t: 0.8, radius: 0.04, title: 'The circle of Willis', text: 'At the base of the brain the arteries join in a ring called the circle of Willis. If one is blocked, blood can often go round the other way.' },
    { t: 0.92, radius: 0.04, title: 'Smaller and smaller', text: 'The arteries divide again and again into tiny arterioles, then capillaries. Your brain has roughly 400 miles (650 km) of blood vessels.' },
  ],
  arena: null,
};
