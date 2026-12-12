// The stomach: a stretchy muscular bag. The ride enters at the top (down from the food pipe), sweeps round the bowl and
// leaves at the pylorus, the valve to the small intestine. Local coordinates: it starts at the origin heading down, so
// joinWorlds can slide it onto the end of the mouth's path.
export const stomach = {
  id: 'stomach',
  name: 'The Stomach',
  tubeRadius: 7,
  path: [
    [0, 0, 0], [0, -6, 0.2], [1.5, -13, 2], [5, -19, 5], [11, -23, 6], [18, -24, 2], [25, -23, -4],
  ],
  stops: [
    { t: 0.45, id: 'bacteria-trap', title: 'Germs in the Acid', task: 'Step out on the stomach lining and help three white cells trap the bacteria.', stepOut: true },
  ],
  facts: [
    { t: 0.08, radius: 0.07, title: 'Stomach acid', text: 'The stomach makes hydrochloric acid, as sour as lemon juice or more. It kills most germs that arrive with your food.' },
    { t: 0.2, radius: 0.07, title: 'Pepsin', text: 'Pepsin is an enzyme that cuts proteins into smaller pieces. It only works in strong acid, so the stomach releases it asleep.' },
    { t: 0.33, radius: 0.07, title: 'Mucus lining', text: 'A thick layer of mucus coats the stomach wall so the acid and pepsin do not digest the stomach itself.' },
    { t: 0.45, radius: 0.07, title: 'A new lining', text: 'Cells on the stomach surface wear out fast, so the lining is replaced every few days.' },
    { t: 0.6, radius: 0.07, title: 'Churning', text: 'Three layers of muscle churn the stomach, mixing food and acid into a thick soup called chyme.' },
    { t: 0.75, radius: 0.07, title: 'Rugae', text: 'The stomach wall is folded into ridges called rugae. They flatten out so the stomach can stretch to hold about a litre.' },
    { t: 0.92, radius: 0.07, title: 'The pylorus', text: 'A valve called the pylorus lets the chyme out in small squirts into the small intestine, where most digesting is finished.' },
  ],
  arena: { radius: 14 },
};
