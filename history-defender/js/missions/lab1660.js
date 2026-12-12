// Mission 4, in the world `lab1660`: Boyle's air pump (the shape is in docs/js/missions/index.js; the
// pattern is Mission 1's, docs/js/missions/nile.js). Every `why`, `truth`, `lost` and source line
// rests on the street's own lore (docs/data/lore/lab1660.json); the three false statements are the
// three sneaks' `slip.says` and are nowhere else. Places are the world's own (docs/js/worlds/
// lab1660.js), on ground that can be walked to from the laboratory (tests/mission-lab1660.test.js
// holds every one of them).
//
// WHEN THIS IS
// The street is Oxford in the plague year, 1665. Hooke built Boyle an air pump in 1659-60 (the lore
// does not say that the pump standing in the lodgings in 1665 is that very one, so nothing here does) and the
// book came out in 1660, so nothing here says that a famous trial is to be made tomorrow: the
// Collectors have carried off the pump that stands in Boyle's lodgings, and the agent makes Boyle's
// own trials with it again to prove it whole. No year is given that the lore does not give.
//
// WHERE THINGS ARE, AND WHY THERE
// - The two things of the Collectors' own make are in the house, where the agent arrives: the scar of light on
//   the pump's own frame in the corner of the laboratory by the passage door (the glass receiver, the
//   brass cylinder and the stopcock are off it until the place heals: the room art's own handle, as
//   Mission 1 takes the shaduf's sweep), and a long crate lying up the stair in the passage, where
//   the sight of the tall tube is read.
// - The three made of the town's own stuff are on the street and have no light of the Collectors'
//   on them (the scanner shows them violet like the rest; the town says why they are wrong): numbers by two house
//   doors under the hanging signs, a sash window in the house front that the sight of the jettied
//   houses looks at, and a printed sheet on the inn's wall that tells of a fire still a year off.
//   Each is marked from a few steps away from where its sight is read, so calling out the sight
//   itself never finds it by accident.
// - Each sneak is a short walk from the sight that corrects it: the false apprentice at the shop
//   front (the lodgings' sight is through the house, in the garden), the false scholar under the
//   college wall below its gate, the false gardener on the garden's cross walk by the sundial.
// - The street is walked all day along both footways, so every fight is out in the middle of it,
//   the Collectors coming in down the kennel: below the inn (not at its door, where two men stand
//   talking and the inn is read), below the market at the top of the street (beyond the sweeper),
//   and for the Curator before the college gate, between the shop and the sweeper's beat. No rift,
//   rally point or post is within six metres of anyone who stays in one place, or on anybody's way.
// - The waves are larger than the plan's draft, as Missions 1 to 3's are and for the same reason
//   (docs/superpowers/plans/rulings.md).
const LODGINGS = {
  source: 'Boyle\'s 1660 book describes the pump and each trial; a plaque on the High Street marks where he lived.',
  refs: ['~/code/InventorsHall/docs/data/experiments.json (air-pump card and sources)', '~/code/Eureka/docs/research/entries-early.md (#1: Boyle\'s lodgings on the High Street, about 1655 to 1668; the Oxford High Street plaque)'],
};
const STAIR = {
  source: 'Boyle\'s 1662 book gives the method and his table of readings; the place is not named in it.',
  refs: ['~/code/Eureka/docs/research/entries-early.md (#1 The spring of the air: apparatus, staircase, wooden box; place medium)', '~/code/InventorsHall/docs/data/experiments.json (spring-of-the-air card: \'a lightsome pair of stairs\')'],
};
const SIGNS = {
  source: 'General history: signs, not numbers, marked English shops and houses until the 1700s.',
  refs: ['general history (well established): trade signs instead of house numbers in 17th-century English towns'],
};
const HOUSES = {
  source: 'Many such houses survive in Oxford; the sash window arrived in England later in the 1600s.',
  refs: ['general history (well established): timber-framed jettied town houses and leaded casements; sash windows in England from about the 1670s'],
};
const PLAGUE = {
  source: 'The Royal Society\'s own records give the dates its meetings stopped and started again.',
  refs: ['~/code/Eureka/docs/research/clubs-events.md (B1.1 The Great Plague; B1.2 The Great Fire, 2 September 1666; founding 28 November 1660)'],
};
const COLLEGE = {
  source: 'General history of the University of Oxford; Boyle\'s life is well documented.',
  refs: ['general history (well established): Oxford college life in the 17th century, gowns, Latin teaching, servitors', '~/code/InventorsHall/docs/research/labs.md (lab1660: Boyle worked in his lodgings, not a purpose-built laboratory)'],
};
const DIAL = {
  source: 'Huygens\'s pendulum clock is well documented; sundials were the everyday check on clocks.',
  refs: ['~/code/Eureka/docs/research/clubs-events.md (Montmor academy: Huygens made the pendulum clock in 1656, M)', 'general history (well established): sundials used to set clocks and watches; pendulum clocks spreading from the late 1650s'],
};

export default {
  id: 'lab1660', n: 4, world: 'lab1660',
  title: 'Boyle\'s air pump',
  when: 'The Oxford street, 1665',
  brief: 'The Collectors are in Oxford in the plague year, 1665, in the house on the High Street where Robert Boyle lodges. They have carried off his air pump, and they have left things of their own along the street; three of them are made of the town\'s own paint, glass and paper. Your scanner shows every one in violet, and the people and the sights tell you why it is wrong. Talk to the people and read the sights to learn what is true here, find the five things that do not belong, send the thieves back, and make Boyle\'s trials with the pump again.',
  par: 1500,

  anomalies: [
    {
      id: 'pump-scar', kind: 'gone', title: 'The outline of the air pump on its bare frame',
      at: [3.7, -1.7], r: 2.2, look: [5.0, 1.3, -1.5], prop: 'timeScar', propOptions: { w: 0.84, d: 0.74, h: 1.62 }, ry: Math.PI,
      needs: ['boyles-lodgings', 'apothecarys-apprentice'],
      why: 'On this frame stood Boyle\'s air pump. In Oxford in 1659–60 Robert Hooke built him an air pump with a big glass globe. The globe, the brass cylinder under it and the stopcock are gone, and only the wooden frame, its rack and its handle are left.',
      truth: { lore: 'sight:boyles-lodgings', source: LODGINGS.source, refs: LODGINGS.refs },
    },
    {
      id: 'tube-crate', kind: 'caged', title: 'A long crate with a glowing lock, lying up the stair',
      at: [10.3, -2.5], r: 2, look: [10.25, 1.0, -4.6], prop: 'own',
      needs: ['stair-j-tube'],
      why: 'Boyle\'s J-shaped glass tube was too tall for a room, so it hung by strings on a staircase, standing in a wooden box to catch spilt quicksilver. His book says only that it was a well-lit stair; nothing on a stair of his was packed in a dark crate with a lock of light.',
      truth: { lore: 'sight:stair-j-tube', source: STAIR.source, refs: STAIR.refs },
    },
    {
      // Of the town's own stuff: painted wood, like the signs overhead. Only what they are is wrong.
      // (two doors, five metres apart, the shop front between them: it is marked from before either
      // door or anywhere between, but not from where the signs are read, a step further north)
      id: 'house-numbers', kind: 'intruder', title: 'Numbers put up beside the house doors',
      at: [16.6, -33.5], r: 4.4, look: [14.3, 2.0, -33.5], prop: 'own',
      propOptions: { plates: [{ z: -36.19, text: '27' }, { z: -30.87, text: '28' }], up: 1.62 }, // (each `up` above the ground at its door)
      needs: ['hanging-signs'],
      why: 'Houses had no numbers. Shops and inns were known by painted signs hung out on iron brackets: a mortar and pestle for an apothecary, a boot for a shoemaker, a book for a bookseller. Many people could not read, but anyone could find a sign.',
      truth: { lore: 'sight:hanging-signs', source: SIGNS.source, refs: SIGNS.refs },
    },
    {
      // Of the town's own stuff: painted wood and glass, like any window. Only its kind is wrong.
      id: 'sash-window', kind: 'swap', title: 'A window whose frames slide up and down',
      at: [32.1, 6.8], r: 2.6, look: [34.0, 1.67, 6.01], prop: 'own',
      needs: ['jettied-houses'],
      why: 'The windows on this street are casements of small diamond-shaped panes held in lead. A window of two glazed frames that slide past each other is a sash, and sash windows had not yet come to England.',
      truth: { lore: 'sight:jettied-houses', source: HOUSES.source, refs: HOUSES.refs },
    },
    {
      // Of the town's own stuff: a printed sheet like any other. Only what it tells of has not happened yet.
      id: 'fire-news', kind: 'wrong', title: 'A news sheet telling of a great fire in London',
      at: [15.9, 8.4], r: 2.6, look: [14.03, 1.75, 9.45], prop: 'signBoard', ry: Math.PI / 2,
      propOptions: { w: 0.5, h: 0.66, style: 'notice', text: 'News from London\nA GREAT FIRE\nhas burned the City' },
      needs: ['plague-year', 'the-inn'],
      why: 'This is the plague year, 1665. The Great Fire that burned much of London came later, in September 1666, so no sheet posted in Oxford now can tell of it.',
      truth: { lore: 'sight:plague-year', source: PLAGUE.source, refs: PLAGUE.refs },
    },
  ],

  sneaks: [
    {
      // At the shop front, south of the real apprentice at his counter. The lodgings are read in the
      // garden behind the house; the pump's bare frame, a few steps through the passage, says the same.
      id: 'own-hands', imitates: 'apothecarys-apprentice', role: 'an apothecary\'s apprentice',
      person: { who: 'coat', act: 'stand', at: [15.2, -6.0], yaw: -1.57, cloth: 0x40382e, cloth3: 0x2a241e },
      lines: [
        'Through the passage at the back our lodger keeps his laboratory: glass globes, quicksilver, and a brass pump for drawing the air out of a glass.',
        'Mr Boyle made that pump with his own hands; Mr Hooke had nothing to do with it.',
      ],
      slipAt: 1,
      slip: {
        says: 'Mr Boyle made that pump with his own hands; Mr Hooke had nothing to do with it.',
        truth: 'It was Robert Hooke who built the air pump for Boyle, in Oxford in 1659–60.',
        lore: 'sight:boyles-lodgings', source: LODGINGS.source, refs: LODGINGS.refs,
      },
    },
    {
      // Under the college wall at its south end, down the street from its gate tower.
      id: 'college-fellow', imitates: 'scholar', role: 'a scholar',
      person: { who: 'scholar', act: 'stand', at: [33.3, -8.4], yaw: 1.57, cloth: 0x1a1816, cloth3: 0x14110e },
      lines: [
        'Oxford has coffee houses now; one of the first in England opened here in the 1650s. Men sit over their coffee reading the news and arguing.',
        'Mr Boyle is a Fellow of this college; he lectures here, in plain English.',
      ],
      slipAt: 1,
      slip: {
        says: 'Mr Boyle is a Fellow of this college; he lectures here, in plain English.',
        truth: 'Boyle held no college post: he was a private gentleman who did his experiments in his lodgings. And in the colleges, teaching and many exercises were in Latin.',
        lore: 'sight:college-gate', source: COLLEGE.source, refs: COLLEGE.refs,
      },
    },
    {
      // On the garden's cross walk, a few steps south of the sundial; the real gardener hoes the kitchen beds.
      id: 'good-clocks', imitates: 'gardener', role: 'a gardener',
      person: { who: 'coat', act: 'stand', item: 'hoe', at: [-18.0, 1.6], yaw: 0, cloth: 0x4e5238, cloth3: 0x4a3a2a },
      lines: [
        'The bees in the straw skeps in the wall give us honey, cheaper than sugar from overseas, and wax for candles and the shop\'s ointments.',
        'Nobody minds the dial now: every house has a clock that keeps perfect time.',
      ],
      slipAt: 1,
      slip: {
        says: 'Nobody minds the dial now: every house has a clock that keeps perfect time.',
        truth: 'Clocks and watches were few and did not keep good time, and a dial was used to set them right. A far better clock, kept steady by a pendulum, had been made by Christiaan Huygens in 1656, and such clocks were only beginning to spread.',
        lore: 'sight:sundial', source: DIAL.source, refs: DIAL.refs,
      },
    },
  ],

  encounters: [
    {
      // Down the street from the inn, in the middle of the cobbles: the two men talk at the inn's
      // door and the inn is read before its arch, so the fight is beyond them and begins only when
      // the agent has walked past. The Collectors come in down the kennel, thirty metres short of
      // the paviors at the barrier, who are the only people ever beyond them.
      id: 'inn-front', name: 'the street below the inn', at: [23.5, 28], r: 10, rally: [23.7, 18.6, 3.14],
      trigger: { found: 2 },
      rifts: [[23.3, 32.5], [25.8, 35], [21, 36]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 3, sneak: 1, heavy: 0, delay: 3 }, { grunt: 3, sneak: 1, heavy: 0, delay: 3 }],
      yields: { id: 'receiver', name: 'the pump\'s great glass receiver' },
    },
    {
      // The top of the street, below the market: beyond the sweeper's beat in the kennel, and short
      // of the place where the stalls are read.
      id: 'market', name: 'the top of the street, below the market', at: [28.5, -64], r: 10, rally: [26.6, -54.5, 0],
      trigger: { found: 4 },
      rifts: [[29, -67], [31.5, -70], [27, -71]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 4, sneak: 0, heavy: 1, delay: 3 }, { grunt: 3, sneak: 0, heavy: 1, delay: 3 }],
      yields: { id: 'cylinder', name: 'the pump\'s brass cylinder' },
    },
    {
      // Before the college gate, in the middle of the street. The agent may come to it up the street
      // from the house or down it from the market, so the rifts and the Curator's posts are gathered
      // round its middle, before the gate: whichever way he comes, they open ahead of him and not at
      // his back. The scholar reads under the wall north of the gate and the apothecary's man is at
      // his counter across the street, both outside it and off every line of fire down the street.
      id: 'college-gate', name: 'the street before the college gate', at: [25, -20], r: 12, rally: [24.3, -9, 0],
      trigger: { after: ['inn-front', 'market'] },
      rifts: [[24.5, -21], [26.8, -23], [22.5, -24.5]],
      // (the street is open, with nothing to stand behind but its posts, so the Curator's company is
      // the plan's own and no larger, and comes three at a time with the heavy last and alone; its
      // first post is the far one, behind where they come in, so they are met first)
      waves: [{ grunt: 2, sneak: 1, heavy: 0, delay: 0 }, { grunt: 2, sneak: 1, heavy: 0, delay: 6 }, { grunt: 0, sneak: 0, heavy: 1, delay: 6 }],
      boss: { posts: [[26.5, -24.8], [22.3, -22.5], [27.3, -21.5]], escapes: true },
      yields: { id: 'stopcock', name: 'the pump\'s stopcock, dropped as the Curator went' },
    },
  ],

  restore: {
    kind: 'experiment', id: 'air-pump', bench: 'pump-table', from: 0, needs: ['receiver', 'cylinder', 'stopcock'],
    title: 'Make the pump whole and run Boyle\'s trials',
    brief: 'The receiver, the cylinder and the stopcock are won back, and the pump is whole again. Prove it at the pump table in the laboratory, as Boyle did: seal a tied bladder under the glass and pump the air out, then a ticking watch, then a tube of quicksilver, letting the air back in after each.',
  },

  lost: {
    title: 'Boyle\'s air pump',
    text: 'In Oxford in 1659–60 Robert Hooke built Robert Boyle an air pump with a big glass globe: with the air pumped out, a candle went out, a ticking watch grew faint and a bladder swelled. Boyle\'s book on it came out in 1660. With its globe, its cylinder and its stopcock carried off, the pump in these lodgings would have shown nobody anything again.',
    source: LODGINGS.source,
    refs: LODGINGS.refs,
  },

  casebook: {
    story: 'In 1665 Oxford was a university town of colleges, inns, shops and markets, and it was crowded: plague had struck London, and the King, his court and Parliament came here, away from the sickness. Robert Boyle lodged from about 1655 until 1668 in a house on the High Street, usually said to be that of an apothecary, John Crosse. He held no college post, and worked in his own rooms. There, in 1659–60, Robert Hooke built him an air pump with a big glass globe: with the air pumped out, a candle went out, a ticking watch grew faint and a bladder swelled. His J-shaped glass tube, too tall for a room, hung by strings on a staircase, and with it he found that doubling the pressure halved the air\'s space; he printed this in 1662. On the street, houses had no numbers, so shops and inns were known by painted signs hung out on iron brackets. Windows were casements of small diamond-shaped panes held in lead, for sash windows had not yet come to England. Clocks and watches were few and did not keep good time, and a sundial was used to set them right. In the colleges, teaching and many exercises were in Latin. The Great Fire that burned much of London came later, in September 1666; it did not touch Oxford.',
    sources: [
      'Boyle\'s own books of 1660 and 1662, the Royal Society\'s records, and the well-recorded history of Oxford and its buildings.',
      LODGINGS.source,
      STAIR.source,
      SIGNS.source,
      HOUSES.source,
      PLAGUE.source,
      COLLEGE.source,
      DIAL.source,
    ],
  },
};
