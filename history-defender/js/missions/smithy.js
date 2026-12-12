// Mission 2, in the world `smithy`: the moulds and the tin (the shape is in docs/js/missions/index.js;
// the pattern is Mission 1's, docs/js/missions/nile.js). Every `why`, `truth`, `lost` and source
// line rests on the village's own lore (docs/data/lore/smithy.json); the three false statements are
// the three sneaks' `slip.says` and are nowhere else. Places are the world's own
// (docs/js/worlds/smithy.js), on ground that can be walked to from the smithy
// (tests/mission-smithy.test.js holds every one of them).
//
// WHERE THINGS ARE, AND WHY THERE
// - Each of the four things of the Collectors' own make stands at, or beside, the sight that teaches it: the
//   cage over the moulds on the smithy's ledge (casting an axe), the canister by the ore heap, the
//   blower at the furnace in front of the bellows, the picks on the floor before the crag, above the
//   spoil (clear of the fire the miners have set against the rock).
//   The fifth, the quern that turns, is stone and wood (the scanner shows it violet like the
//   rest): only the woman grinding at her door teaches why it is wrong
//   (there is no sight), and it stands a few steps from her, on the lane into the village.
// - The smith's tin is kept in the smithy, small cakes on a hide by the east wall (the room's own
//   art); the mission's dressing takes them off the hide until the place heals, as Mission 1 takes
//   the shaduf's sweep. The moulds stay on their ledge, inside the cage, which opens when the fight
//   at the stream is won.
// - Two sneaks stand a short walk from the sight that corrects them (the man idle by the bellows,
//   the carrier resting on the path from the clamp); the third, by the spoil, is corrected by the
//   ore heap, which the agent passes on his way out of the yard.
// - Rifts, rally points and the Curator's posts are six metres or more from anyone who works in one
//   place, and the Curator's fight is the lane west of the first house, past the woman at her quern
//   (the plan's (-26, 3) would have put her inside it).
// - A fight begins when the agent comes within its r, so each arena ends short of whoever works on
//   the way to it: the heaps' on the track below them, the stream's below the garden plots.
// - The waves are larger than the plan's draft (5; 4 and a heavy; the Curator with 4 and a heavy), as
//   Mission 1's are, and for the same reason; measured as Mission 1's were, each fight runs a little
//   longer than its fellow on the Nile (docs/superpowers/plans/rulings.md).
const ORE_HEAP = {
  source: 'Chemical studies of ancient metal and ore; the Cornish link rests on two recent studies that disagree about the date.',
  refs: ['general history (well established): malachite ore at the Great Orme; Cornwall and Devon as Britain\'s tin source', '~/code/InventorsHall/docs/research/workshops-ancient.md (Casting a bronze axe: bronzeRecipe; Fact-check: one part tin to nine of copper)'],
};
const BELLOWS = {
  source: 'Experiments with bellows hearths, and a wall painting in the tomb of Rekhmire at Thebes.',
  refs: ['~/code/InventorsHall/docs/research/workshops-ancient.md (Pot bellows and charcoal hearth: How it works; History card; Fact-check)', '~/code/InventorsHall/docs/data/inventions.json (pot-bellows-hearth card)'],
};
const CASTING = {
  source: 'Casting experiments, and palstaves in the collections of Museum Wales.',
  refs: ['~/code/InventorsHall/docs/research/workshops-ancient.md (Casting a bronze axe: Assembly steps; Real failure modes; Fact-check: palstaves 1400-1275 BC)', '~/code/InventorsHall/docs/data/inventions.json (bronze-axe-casting card)'],
};
const SPOIL_SOURCE = 'Stone hammers and bone tools found in the Great Orme mines by archaeologists.';
const QUERN_SOURCE = 'Saddle querns from many Bronze Age sites, and the worn teeth of ancient people.';

export default {
  id: 'smithy', n: 2, world: 'smithy',
  title: 'The moulds and the tin',
  when: 'The Bronze Age village, about 1500 BC',
  brief: 'The Collectors are in a copper-mining village of the Bronze Age. They are after the smith\'s stone moulds and his tin, so that no bronze is ever cast here, and they have left things of their own in the yard, at the mine and among the houses. Talk to the people and read the sights to learn what belongs here, find the five things that do not, send the thieves back, and cast the axe.',
  par: 1500,

  anomalies: [
    {
      id: 'mould-cage', kind: 'caged', title: 'A cage of light over the smith\'s stone moulds',
      at: [-4.4, -8.0], r: 3, look: [-5.76, 0.75, -8.05], prop: 'own',
      needs: ['casting-an-axe'],
      why: 'An axe is poured into a two-piece stone mould, bound tight and warmed bone-dry, since a damp mould makes the metal spit and leaves the axe full of holes. The smith\'s moulds belong on this ledge; the cage of light over them, and the crate waiting beside it, do not.',
      truth: { lore: 'sight:casting-an-axe', source: CASTING.source, refs: CASTING.refs },
    },
    {
      id: 'tin-canister', kind: 'swap', title: 'A sealed canister by the ore heap',
      at: [-13.2, 1.0], r: 3, look: [-14.7, 0.45, -1.2], prop: 'own', ry: 0.9,
      needs: ['ore-heap'],
      why: 'Copper on its own makes soft tools; melted with about one part tin to nine of copper it becomes bronze, which is harder. Britain\'s tin came from Cornwall and Devon, so every cake of it here was carried a long way. The smith\'s tin is gone from its hide in the smithy, and this sealed thing stands by the ore instead.',
      truth: { lore: 'sight:ore-heap', source: ORE_HEAP.source, refs: ORE_HEAP.refs },
    },
    {
      id: 'steel-picks', kind: 'intruder', title: 'Steel picks left for the miners',
      at: [51.2, -55.4], r: 3.5, look: [52.6, 11.2, -57.9], prop: 'own', ry: -0.51,
      needs: ['spoil-heaps', 'miner'],
      why: 'The miners had no metal to spare for picks: they pounded the rock with rounded cobbles carried up from the beach and scraped out the soft ore with tools made of animal bone. Picks of bright steel are no tool of theirs.',
      truth: { lore: 'sight:spoil-heaps', source: SPOIL_SOURCE, refs: ['general history (well established): stone hammers (beach cobbles) and bone tools from the Great Orme mines'] },
    },
    {
      id: 'fan-blower', kind: 'intruder', title: 'A humming blower at the furnace',
      at: [-14.5, -5.0], r: 2.8, look: [-13.35, 0.4, -6.15], prop: 'own',
      needs: ['bellows', 'bellows-worker'],
      why: 'Without forced air charcoal only glows red; pumped steadily with bellows, the bed in front of the clay nozzle reaches about 1,200 °C, hotter than the 1,085 °C at which copper melts. That blast was made by people working bellows, not by a machine that hums and blows by itself.',
      truth: { lore: 'sight:bellows', source: BELLOWS.source, refs: BELLOWS.refs },
    },
    {
      // Stone and wood, with no light of the Collectors' on it. Only the woman at her quern teaches why it is wrong.
      id: 'turning-quern', kind: 'intruder', title: 'A quern that turns round on a handle',
      at: [-19.6, 0.6], r: 3.2, look: [-21.9, 1.0, -0.1], prop: 'own', ry: 0.5,
      needs: ['quern-grinder'],
      why: 'Flour was made here by pushing one stone forward and back on another, and grinding enough for the family took a good part of every day. A pair of round stones turned by a handle is no quern of this village.',
      truth: {
        lore: 'person:quern-grinder', source: QUERN_SOURCE,
        refs: ['general history (well established): saddle querns in Bronze Age Britain; tooth wear from gritty flour', '~/code/InventorsHall/docs/data/inventions.json (vitruvian-water-mill card: grinding grain by hand took hours every day)'],
      },
    },
  ],

  sneaks: [
    {
      id: 'idle-bellows', imitates: 'bellows-worker', role: 'a bellows worker',
      person: { who: 'bronzeman', act: 'stand', at: [-16.6, -7.0], yaw: -1.35, cloth: 0x6e5c46 },
      lines: [
        'The clay nozzle keeps the fire off the pipes. Push it too deep into the coals and its tip glazes and slumps, so we always keep spares.',
        'No need to pump so hard. Charcoal melts copper by itself if you leave it be.',
      ],
      slipAt: 1,
      slip: {
        says: 'No need to pump so hard. Charcoal melts copper by itself if you leave it be.',
        truth: 'Without forced air charcoal only glows red. Pumped steadily with bellows, the bed in front of the nozzle reaches about 1,200 °C, hotter than the 1,085 °C at which copper melts; stop pumping and the copper will not melt.',
        lore: 'sight:bellows', source: BELLOWS.source, refs: BELLOWS.refs,
      },
    },
    {
      id: 'half-and-half', imitates: 'ore-crusher', role: 'an ore crusher',
      person: { who: 'bronzewoman', act: 'stand', item: 'basket', at: [35.6, -55.4], yaw: -2.2, cloth: 0x64584a },
      lines: [
        'I break the ore on a flat stone and pick out the green bits by hand. The grey rock goes on the heap; the green goes down to the furnace in baskets.',
        'Half tin, half copper: that\'s how our smith likes his bronze.',
      ],
      slipAt: 1,
      slip: {
        says: 'Half tin, half copper: that\'s how our smith likes his bronze.',
        truth: 'Bronze is about one part tin to nine of copper. Copper on its own makes soft tools, and that much tin is enough to make it harder.',
        lore: 'sight:ore-heap', source: ORE_HEAP.source, refs: ORE_HEAP.refs,
      },
    },
    {
      id: 'local-tin', imitates: 'charcoal-carrier', role: 'a charcoal carrier',
      person: { who: 'bronzeman', act: 'stand', item: 'basket', at: [-20.6, -14.8], yaw: -2.4, cloth: 0x5e4e3a },
      lines: [
        'The tin? We dig it out of this same crag, beside the copper.',
        'It takes a great deal of wood to make a little charcoal, so we are always cutting trees.',
      ],
      slipAt: 0,
      slip: {
        says: 'The tin? We dig it out of this same crag, beside the copper.',
        truth: 'The green stones of the crag are copper ore. Tin is not found beside it: Britain\'s tin came from Cornwall and Devon.',
        lore: 'sight:ore-heap', source: ORE_HEAP.source, refs: ORE_HEAP.refs,
      },
    },
  ],

  encounters: [
    {
      // Below the heaps, on the track's side of them: the women breaking ore kneel north of the heaps,
      // at the foot of the crag, with the heaps between them and the fight; no rift opens within
      // twelve metres of them, or on the carriers' track.
      id: 'spoil-heaps', name: 'the spoil heaps', at: [42, -45], r: 20, rally: [27.5, -38, -1.12],
      trigger: { found: 2 },
      rifts: [[40, -43], [50, -43], [45, -39.5]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 5, sneak: 0, heavy: 0, delay: 2 }, { grunt: 6, sneak: 0, heavy: 0, delay: 3 }],
      yields: { id: 'tin', name: 'the smith\'s cakes of tin' },
    },
    {
      // Below the garden plots: the gardener hoes on the path down (-33, 18.5), and the fight begins only
      // when the agent is past her, with the Collectors coming in by the water beyond.
      id: 'stream-crossing', name: 'the stream by the burnt mound', at: [-38, 36], r: 16, rally: [-27, 26, 2.31],
      trigger: { found: 4 },
      rifts: [[-44, 37], [-48, 32], [-30, 38]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 5, sneak: 0, heavy: 0, delay: 3 }, { grunt: 5, sneak: 0, heavy: 1, delay: 3 }],
      yields: { id: 'moulds', name: 'the stone moulds, let out of their cage' },
    },
    {
      // The lane west of the first house: the woman grinds at that house's door (-22.2, -2.5), and the
      // fight begins only when the agent has walked past her, so nobody fires across someone on the ground.
      id: 'village', name: 'the lane between the houses', at: [-44, -4], r: 16, rally: [-31, 2, 1.14],
      trigger: { after: ['spoil-heaps', 'stream-crossing'] },
      rifts: [[-50, -6], [-46, -10], [-52, 2]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 3, sneak: 0, heavy: 1, delay: 6 }],
      // (its first post is the far one, behind where its company comes in, so the company is met first)
      boss: { posts: [[-55, -5], [-46, 5], [-43, -10]], escapes: true },
    },
  ],

  restore: {
    kind: 'invention', id: 'bronze-axe-casting', bench: 'casting-bench', from: 0, needs: ['moulds', 'tin'],
    title: 'Recast the bronze axe',
    brief: 'The tin and the moulds are won back. Cast the axe at the casting bench in the smithy, the way it was done: the moulds oiled and warmed bone-dry, the copper melted under the bellows, one part tin to nine of copper, poured in one steady stream.',
  },

  lost: {
    title: 'Bronze in this valley',
    text: 'Copper on its own makes soft tools; melted with about one part tin to nine of copper it becomes bronze, which is harder. The copper was dug from the crag above, but Britain\'s tin came from Cornwall and Devon. Without the smith\'s moulds and his tin, no bronze axe would have been cast here.',
    source: ORE_HEAP.source,
    refs: ORE_HEAP.refs,
  },

  casebook: {
    story: 'About 1500 BC this was a hillside village of Bronze Age Britain, like those by the copper mines of the Great Orme in north Wales. On the crag miners dug green copper ore. They had no metal to spare for picks: they pounded the rock with rounded cobbles from the beach and scraped out the soft ore with tools of bone. Charcoal only glows red until it is blown; pumped steadily with bellows it burns hotter than the 1,085 °C at which copper melts. Few smelting places of this age have been found in Britain, so how the ore was smelted here is partly guesswork, probably in a small clay furnace like the one in the yard. Copper on its own makes soft tools; melted with about one part tin to nine of copper it becomes bronze, which is harder, and Britain\'s tin came from Cornwall and Devon. The smith poured the bronze into a two-piece stone mould, bound tight and warmed bone-dry, hammered the axe\'s edge cold to harden it and ground it sharp. At the house doors flour was made by pushing one stone forward and back on another, a good part of every day.',
    sources: [
      'No one here could write: we know them from their mines, house sites, fields and bronze tools, and from modern experiments.',
      SPOIL_SOURCE,
      'The scarcity of smelting sites is a known puzzle; the method is worked out from experiments and finds elsewhere.',
      BELLOWS.source,
      ORE_HEAP.source,
      CASTING.source,
      QUERN_SOURCE,
    ],
  },
};
