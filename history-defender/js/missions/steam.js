// Mission 5, in the world `steam`: the engine at the Cornish mine (the shape is in
// docs/js/missions/index.js; the pattern is Mission 1's, docs/js/missions/nile.js). Every `why`,
// `truth`, `lost` and source line rests on the mine's own lore (docs/data/lore/steam.json); the
// three false statements are the three sneaks' `slip.says` and are nowhere else. Places are the
// world's own (docs/js/worlds/steam.js), on ground that can be walked to from the engine house
// (tests/mission-steam.test.js holds every one of them).
//
// WHERE THINGS ARE, AND WHY THERE
// - The two things of the Collectors' own make are at the engine itself, a few steps from where the agent
//   arrives: the collar round the foot of the cylinder in the engine house, where the cold-water
//   pipe went in (the injection pipe and its cock, the snifting valve and the eduction pipe are off
//   the engine until the place heals, and its beam stands still: the room art's and the world art's
//   own handles, as Mission 1 takes the shaduf's sweep), and the clamp on the pump rod over the
//   engine shaft, under the beam's outdoor end.
// - The three made of the mine's own stuff have no light of the Collectors' on them (the scanner
//   shows them violet like the rest; the mine says why they are wrong). A small engine with a winding drum stands
//   by the horse whim, off the horse's ring, turning by itself. A printed notice is pasted on the
//   count house's front at its east end, a few steps from where the count house is read. A painted
//   board stands at the foot of the coal heap by the engine house's west door, in plain sight from
//   where the stack and the coal are read, and is marked from nearer the door.
// - Each sneak is a short walk from what corrects it: the false engineman at the west door (the real
//   one is at the east door, and the beam is read by the shaft), the false miner beside the miners'
//   way up to the yard, in sight of the count house, the false captain before the count house.
// - Every fight is laid where nobody works in one place and nobody walks by, and begins only when
//   the agent has walked out to it: the open ground south of the dressing floors (not the floors,
//   where the bal maidens are), the moor north of the burrows (not the foot of the burrow, where
//   the burrows are read and the capstan is walked round), the ground behind the shops (not the
//   yard, which the miners and the captain cross all day), and for the Curator the open moor west
//   of the engine pond, in sight of the engine house, where it can keep its distance.
// - The Curator escapes here too (the owner's ruling of 2026-12-01: the last stand is at the
//   Collectors' own base, Mission 6); `epilogue` is what the debrief ends on.
// - The waves are larger than the plan's draft, as the earlier missions' are and for the same reason
//   (docs/superpowers/plans/rulings.md).
const BEAM = {
  source: 'Measured on the first engines and described by 18th-century engineers; replicas work the same way.',
  refs: ['~/code/InventorsHall/docs/research/workshops-steam-and-parts.md (Summary; Newcomen: History card; What working looks like; Fact-check 1-4)', '~/code/InventorsHall/docs/data/inventions.json (newcomen-atmospheric-engine)'],
};
const COAL = {
  source: 'Engineers\' tests of the engines and the firm\'s contracts; Cornwall\'s coal trade is well-established history.',
  refs: ['~/code/InventorsHall/docs/research/workshops-steam-and-parts.md (Watt: The story in numbers, fees; History card; Fact-check 24, 26)', '~/code/InventorsHall/docs/data/inventions.json (watt-separate-condenser-engine)', 'general history (well established): Cornish mines\' coal shipped from South Wales; first Boulton and Watt engines in Cornwall from 1777'],
};
const WHIM = {
  source: 'Well-established history of Cornish mining; whims are shown in many old drawings.',
  refs: ['general history (well established): horse whims, kibbles and headframes at Cornish mines; steam winding came only after the 1780s', '~/code/InventorsHall/docs/research/workshops-steam-and-parts.md (Candidates: the sun-and-planet gear, 1781, turned the beam\'s rocking into rotation)'],
};
const COUNT_HOUSE = {
  source: 'Well-established history of how Cornish mines were run.',
  refs: ['general history (well established): count houses, settings, tribute and tutwork, adventurers in Cornish mines'],
};

export default {
  id: 'steam', n: 5, world: 'steam',
  title: 'The engine at the mine',
  when: 'The Cornish mine, the 1770s',
  brief: 'The Collectors are at a Cornish copper and tin mine in the 1770s, where a steam engine pumps the water out of the deep workings day and night. They have stopped the engine and carried off the pipes and the valve that make it go, and they have left things of their own about the mine; three of them are made of the mine\'s own timber, paint and paper. Your scanner shows every one in violet, and the people and the sights tell you why it is wrong. Talk to the people and read the sights to learn what is true here, find the five things that do not belong, send the thieves back, and set the engine to work again.',
  par: 1800,

  anomalies: [
    {
      id: 'injection-collar', kind: 'intruder', title: 'A glowing collar clamped round the foot of the cylinder',
      at: [1.4, -10.2], r: 2.6, look: [3.75, 4.2, -13], prop: 'own',
      needs: ['the-beam', 'engineman', 'the-engine-pond'],
      why: 'In an engine of Newcomen\'s kind, steam fills the cylinder, a jet of cold water turns it back to water, and the weight of the air pushes the piston down. The pipe that brought the cold water to this cylinder is gone, and a collar of light is clamped where it went in: with no jet of cold water the engine cannot make a stroke.',
      truth: { lore: 'sight:the-beam', source: BEAM.source, refs: BEAM.refs },
    },
    {
      id: 'rod-clamp', kind: 'intruder', title: 'A device locked on the pump rod over the shaft',
      at: [13.6, -9.4], r: 3, look: [10.95, 2.3, -13], prop: 'own',
      needs: ['the-beam', 'the-engine-house', 'capstan-man'],
      why: 'The great beam reaches out through the bob wall over the shaft, the pump rod hanging from its end. As the beam rocks it lifts the pump rods and raises water from deep in the mine, and nothing of the mine\'s own was ever locked on the rod to hold it still.',
      truth: { lore: 'sight:the-beam', source: BEAM.source, refs: BEAM.refs },
    },
    {
      // Of the mine's own stuff: timber, brick, iron and rope, like the whim beside it. Only what it does is wrong.
      id: 'steam-whim', kind: 'intruder', title: 'A small engine turning a winding drum by the horse whim',
      at: [53.8, -3.9], r: 3, look: [50.2, 1.5, -5.4], prop: 'own',
      needs: ['the-horse-whim', 'whim-boy'],
      why: 'Ore and waste rock come up the whim shaft in big buckets called kibbles, wound by a horse walking round and round the whim. In the 1770s steam engines pumped; winding was still the work of horses and water wheels, so an engine that winds a rope does not belong at this shaft.',
      truth: { lore: 'sight:the-horse-whim', source: WHIM.source, refs: WHIM.refs },
    },
    {
      // Of the mine's own stuff: a printed sheet like any other. Only its date is wrong.
      id: 'watt-notice', kind: 'wrong', title: 'A notice that a Boulton and Watt engine was set to work here in 1769',
      at: [-28.4, 15.4], r: 2.8, look: [-27.93, 3.42, 18.07], prop: 'signBoard',
      propOptions: { w: 0.7, h: 0.8, style: 'notice', text: 'NOTICE\nA Boulton & Watt\nengine was set to work\nat this mine in 1769' },
      needs: ['the-stack-and-coal', 'engineman'],
      why: 'The new kind of engine was James Watt\'s, with its separate condenser, and Boulton and Watt\'s engines began to arrive in Cornwall in 1777. A notice that one was set to work at this mine in 1769 cannot be telling the truth.',
      truth: { lore: 'sight:the-stack-and-coal', source: COAL.source, refs: COAL.refs },
    },
    {
      // Of the mine's own stuff: a painted board on two posts. Only what it says is wrong.
      id: 'cornish-coal', kind: 'wrong', title: 'A painted board saying the coal comes from a Cornish pit',
      at: [-7.4, 5.3], r: 2.6, look: [-8.7, 1.25, 2.6], prop: 'signBoard', ry: 0.35,
      propOptions: { w: 1.25, h: 0.56, style: 'plank', post: 0.95, text: 'Coal from our own\nCornish pit' },
      needs: ['the-stack-and-coal', 'engineman'],
      why: 'Cornwall has no coal. The boilers burned coal brought by sea, mostly from South Wales, and the cost of it hurt, so no board at this mine could truly say its coal came from a Cornish pit.',
      truth: { lore: 'sight:the-stack-and-coal', source: COAL.source, refs: COAL.refs },
    },
  ],

  sneaks: [
    {
      // At the engine house's west door; the real engineman stands at the east one, and the beam is
      // read by the shear legs round the corner.
      id: 'steam-pushes', imitates: 'engineman', role: 'an engineman',
      person: { who: 'miner', act: 'stand', at: [-4.3, 3.3], yaw: 2.7 },
      lines: [
        'They say a new kind of engine from Birmingham does the same work on about a third of the coal. With coal coming by sea, the owners are listening.',
        'It\'s the steam that shoves the piston down, hard as you like.',
      ],
      slipAt: 1,
      slip: {
        says: 'It\'s the steam that shoves the piston down, hard as you like.',
        truth: 'Steam only fills the cylinder. A jet of cold water turns it back to water, and it is the weight of the air that pushes the piston down.',
        lore: 'sight:the-beam', source: BEAM.source, refs: BEAM.refs,
      },
    },
    {
      // Beside the miners' way up to the yard, a pick on his shoulder, in sight of the count house.
      id: 'no-ore-no-pay', imitates: 'tributer', role: 'a miner',
      person: { who: 'miner', act: 'stand', item: 'hoe', at: [-13.2, 18.4], yaw: 1.2 },
      lines: [
        'I\'m going down for my core, my shift. My partners and I took our pitch at the last setting: we get a share of what our ore is worth, so a rich lode means good money and a poor one means hardly any.',
        'It\'s the same for the tutworkers sinking the shaft: no ore, no pay.',
      ],
      slipAt: 1,
      slip: {
        says: 'It\'s the same for the tutworkers sinking the shaft: no ore, no pay.',
        truth: 'Tutworkers were paid by the fathom for sinking shafts and driving tunnels, whether they met ore or not. It was the tributers who earned a share of the value of the ore they raised.',
        lore: 'sight:the-count-house', source: COUNT_HOUSE.source, refs: COUNT_HOUSE.refs,
      },
    },
    {
      // Before the count house, west of its door; the stack and the coal are read across the yard.
      id: 'thirsty-watt', imitates: 'captain', role: 'a mine captain',
      person: { who: 'coat', act: 'stand', item: 'staff', at: [-36.5, 16.2], yaw: -2.2 },
      lines: [
        'I walk the mine\'s round every day: the shafts, the engine, the floors. At the settings in the count house the pitches underground are offered and the men bid for them.',
        'That new engine from Birmingham burns twice the coal. Nobody here will have it.',
      ],
      slipAt: 1,
      slip: {
        says: 'That new engine from Birmingham burns twice the coal. Nobody here will have it.',
        truth: 'The new engine was Watt\'s, and it was the thrifty one: with its separate condenser it burned about two-thirds less coal for the same work. Boulton and Watt\'s engines began to arrive in Cornwall in 1777.',
        lore: 'sight:the-stack-and-coal', source: COAL.source, refs: COAL.refs,
      },
    },
  ],

  encounters: [
    {
      // South of the dressing floors, beyond the cobbing shed's back wall: the bal maidens spall on
      // the floors and cob in the shed, so the fight is on the open ground behind them, the shed's
      // wall between, and begins only when the agent has walked round the ore bins.
      id: 'dressing-floors', name: 'the open ground south of the dressing floors', at: [66, 49], r: 10, rally: [57.5, 46, -1.9],
      trigger: { found: 2 },
      rifts: [[70, 52], [66, 54.5], [73, 48]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 4, sneak: 0, heavy: 0, delay: 3 }, { grunt: 3, sneak: 0, heavy: 1, delay: 3 }],
      yields: { id: 'eduction-pipe', name: 'the engine\'s eduction pipe' },
    },
    {
      // North of the burrow that stands behind the engine house: the burrows are read at its foot
      // and two men walk the capstan round there, so the fight is out on the moor beyond the heap.
      id: 'burrows', name: 'the moor north of the burrows', at: [18, -60], r: 11, rally: [22, -51, 0.4],
      trigger: { found: 3 },
      rifts: [[14, -64], [20, -67], [25, -62.5]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 3, sneak: 1, heavy: 0, delay: 3 }, { grunt: 3, sneak: 1, heavy: 1, delay: 3 }],
      yields: { id: 'snifting-valve', name: 'the engine\'s snifting valve' },
    },
    {
      // Behind the smiths' and carpenters' shops: the yard in front of them is crossed all day by the
      // miners and the captain, and the shops are read there, so the fight is on the ground at their
      // back, and begins only when the agent has walked round the range's east end.
      id: 'mine-yard', name: 'the ground behind the shops', at: [4, 47], r: 10, rally: [7, 38.5, 2.9],
      trigger: { found: 4 },
      rifts: [[4, 52], [10, 50], [-1, 49.5]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 3, sneak: 0, heavy: 1, delay: 3 }, { grunt: 2, sneak: 0, heavy: 2, delay: 4 }],
      yields: { id: 'injection-pipe', name: 'the engine\'s injection pipe and its cock' },
    },
    {
      // Out on the moor west of the engine pond, in sight of the engine house and its stack: the
      // yard round the house is the miners' and the captain's way and the engineman's place, and the
      // horse walks the whim's ring to the east, so the Curator's fight is on the open moor, where
      // nobody works or walks. It is a wide place, and the Curator keeps its distance: each of its
      // posts is twenty metres and more from where the agent comes in, at the far edge of its own
      // aim, with its company coming in between. (At thirteen metres, on open ground with nothing to
      // stand behind, the fight was a race the agent lost whenever the company was dealt with first:
      // docs/superpowers/plans/rulings.md.)
      id: 'west-moor', name: 'the moor west of the engine pond', at: [-58, -8], r: 15, rally: [-44.5, -5, 1.4],
      trigger: { after: ['dressing-floors', 'burrows', 'mine-yard'] },
      rifts: [[-58, -4], [-60, -12], [-56, -9]],
      // (its company comes two at a time, ten seconds apart, the last with a heavy; the Curator's own
      // two calls bring two more each)
      waves: [{ grunt: 2, sneak: 0, heavy: 0, delay: 0 }, { grunt: 2, sneak: 0, heavy: 0, delay: 10 }, { grunt: 1, sneak: 0, heavy: 1, delay: 10 }],
      boss: { posts: [[-70, -10], [-66, -1], [-65, -17]], escapes: true },
    },
  ],

  restore: {
    kind: 'invention', id: 'newcomen-atmospheric-engine', bench: 'valve-bench', from: 15, needs: ['injection-pipe', 'snifting-valve', 'eduction-pipe'],
    title: 'Set the engine to work again',
    brief: 'The injection pipe, the snifting valve and the eduction pipe are won back. Finish the engine at the valve bench in the engine house, where everything else of it already stands: run the injection pipe and its cock from the cistern in the roof to the bottom of the cylinder, connect the cistern pump to the beam, fit the snifting valve, run the eduction pipe down to the hot well, then fill the boiler, raise steam, blow the air out of the cylinder and work the valves.',
  },

  lost: {
    title: 'The engine that kept the mine dry',
    text: 'In an engine of Newcomen\'s kind, steam fills the cylinder, a jet of cold water turns it back to water, and the weight of the air pushes the piston down. That rocks the great beam, lifts the pump rods and raises water from deep in the mine; the first such engine, in 1712, made about 12 strokes a minute. With its cold-water pipe, its snifting valve and its eduction pipe carried off, this engine would not have made another stroke, and the mine under it would have been left to the water.',
    source: BEAM.source,
    refs: BEAM.refs,
  },

  casebook: {
    story: 'In the 1770s Cornwall was Britain\'s great source of copper and tin. As the mines went deeper they filled with water, and steam engines worked day and night to pump them dry. In an engine of Newcomen\'s kind, steam fills the cylinder, a jet of cold water turns it back to water, and the weight of the air pushes the piston down; that rocks the great beam, which reaches out through the thick bob wall of the engine house, and lifts the pump rods in the shaft. Cornwall has no coal, so the boilers burned coal brought by sea, mostly from South Wales, and Newcomen\'s engines were wasteful. Watt\'s engine, with its separate condenser, burned about two-thirds less coal for the same work, and Boulton and Watt\'s engines began to arrive in Cornwall in 1777. Steam pumped, but it did not yet wind: ore and waste rock came up the whim shaft in kibbles, wound by a horse walking round the whim. Above ground, women and girls called bal maidens broke and sorted the ore on the dressing floors. At the count house the work underground was let at settings: tributers bid for a pitch and earned a share of the value of the ore they raised, and tutworkers were paid by the fathom for sinking shafts and driving tunnels.',
    sources: [
      'Engine facts from engineers\' measurements and records; mining life from well-established Cornish history.',
      BEAM.source,
      'Engine houses still stand all over Cornwall; early engravings and museum engines show the layout.',
      COAL.source,
      WHIM.source,
      'Well-established history of Cornish ore dressing.',
      COUNT_HOUSE.source,
    ],
  },

  // What the debrief ends on (the time-guard's own story, not history: it carries no source).
  epilogue: 'The Curator got away again, but not cleanly. This time the squad held on to the rift it left by, and the six of them have traced it forward to where it came from: the Collectors have a base of their own, far in the future, and the time-guard now knows the way to it.',
};
