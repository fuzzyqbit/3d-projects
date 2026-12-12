// The mouth: lips to tongue to throat, then down the food pipe (oesophagus) to the top of the stomach. A world record is
// plain data: a path (points the ship rides through), stops (where the ship docks, t along the path), facts (shown when
// the ship is within `radius` of t) and an arena for Body Defenders (null where that mode is not played).
// Each fact text is one plain sentence a curious kid can read, at most 160 characters.
export const mouth = {
  id: 'mouth',
  name: 'The Mouth and Food Pipe',
  tubeRadius: 2.4,
  // Travel is into -z along the tongue, then the throat bends and the food pipe runs straight down (-y).
  path: [
    [0, 0, 0], [0, -0.5, -8], [0, -1, -16], [0, -2.5, -24],
    [0, -6, -30], [0, -14, -33], [0, -26, -34], [0, -40, -34.5],
  ],
  stops: [
    { t: 0.5, id: 'swallow-watch', title: 'The Swallow', task: 'Dock at the back of the throat and watch the flap close over the windpipe.', stepOut: false },
  ],
  facts: [
    { t: 0.04, radius: 0.04, title: 'Teeth', text: 'Front teeth cut and back teeth grind. Chewing breaks food into small bits so enzymes have more surface to work on.' },
    { t: 0.1, radius: 0.05, title: 'Saliva', text: 'Your mouth makes about a litre of saliva every day. It keeps food slippery and starts the digesting.' },
    { t: 0.18, radius: 0.06, title: 'Your tongue', text: 'Your tongue pushes food around as you chew. Its tiny bumps hold taste buds, and it is made of muscle.' },
    { t: 0.25, radius: 0.05, title: 'Amylase', text: 'Saliva holds amylase, an enzyme that cuts starch into sugar. Chew bread long enough and it starts to taste sweet.' },
    { t: 0.335, radius: 0.04, title: 'The uvula', text: 'The dangling bit at the back of your mouth is the uvula. It helps seal off your nose when you swallow.' },
    { t: 0.5, radius: 0.07, title: 'Swallowing', text: 'When you swallow, a flap called the epiglottis folds down over your windpipe so food goes to the stomach, not the lungs.' },
    { t: 0.75, radius: 0.08, title: 'Peristalsis', text: 'The food pipe squeezes in waves, called peristalsis. That is why you can swallow even when hanging upside down.' },
    { t: 0.93, radius: 0.06, title: 'The way to the stomach', text: 'The food pipe is about 25 centimetres long. A ring of muscle at its end opens to let food into the stomach, then closes.' },
  ],
  arena: null,
};
