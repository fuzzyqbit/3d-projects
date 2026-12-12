// Mission 3, in the world `classical`: the crane and the cargo (the shape is in
// docs/js/missions/index.js; the pattern is Mission 1's, docs/js/missions/nile.js). Every `why`,
// `truth`, `lost` and source line rests on the harbour's own lore (docs/data/lore/classical.json);
// the three false statements are the three sneaks' `slip.says` and are nowhere else. Places are the
// world's own (docs/js/worlds/classical.js), on ground that can be walked to from the builders' yard
// (tests/mission-classical.test.js holds every one of them).
//
// WHERE THINGS ARE, AND WHY THERE
// - The three things of the Collectors' own make stand at, or beside, the sight that teaches each: the motor
//   on the west end of the treadwheel's axle (the crane's hoisting rope, lower block and tongs are
//   off it until the place heals: the world art's own handle, as Mission 1 takes the shaduf's sweep),
//   the crates on the quay by the wine ship, the drone over a column drum at the stone yard's east end.
// - The two made of the town's own stuff have no light of the Collectors' on them (the scanner
//   shows them violet like the rest; the town says why they are wrong). The screw propped too steep stands on the
//   lower terrace beside the real pair, a few steps south of where the screws are read. The plaque
//   leans on the altar's north end, where someone coming up to the temple meets it; it is marked
//   from the altar's side, a few steps from where the temple is read, so calling out the temple
//   itself never finds it by accident.
// - Each sneak is a short walk from what corrects it: the false treader by the still wheel, with the
//   two real treaders standing in it; the false merchant in the stoa, the real one counting jars on
//   the quay outside; the false water carrier across the street from the fountain.
// - This is a busy town, so every fight is laid where nobody works in one place, and begins only
//   when the agent has walked past the last of them: the open ground west of the stone yard (not
//   the yard, where three masons kneel), the stoa's east end beyond the porters' round, the ground
//   east of the forum beyond the market, and for the Curator the west end of the quay by the
//   landing stair (not the crane, with its men in the wheel and the stone ship's master walking by).
//   No rift, rally point or post is within six metres of anyone who stays in one place.
// - The waves are larger than the plan's draft, as Missions 1 and 2's are and for the same reason
//   (docs/superpowers/plans/rulings.md).
const CRANE = {
  source: 'Vitruvius\' book on machines, the Haterii relief, and modern reckonings of the lift.',
  refs: ['~/code/InventorsHall/docs/research/workshops-ancient.md (Roman treadwheel crane with compound pulleys: How it works; History card; Fact-check)', '~/code/InventorsHall/docs/data/inventions.json (treadwheel-crane card)'],
};
const TREADER = {
  source: 'Vitruvius describes the crane; the Haterii relief shows men in the wheel.',
  refs: ['~/code/InventorsHall/docs/research/workshops-ancient.md (Roman treadwheel crane: Assembly step 8; How it works, speed; Real failure modes)'],
};
const STONE_YARD = {
  source: 'Lifting holes in surviving temple blocks; Landels\' study of ancient engineering.',
  refs: ['~/code/InventorsHall/docs/research/workshops-ancient.md (Roman treadwheel crane: Parts, tongs or lewis; Real failure modes; The look of the room; Fact-check: Greek cranes from the late 6th century BC, Parthenon architraves about 9 t)'],
};
const AMPHORAE = {
  source: 'The historian Livy records the law; shipwrecks full of amphorae lie all round the Mediterranean.',
  refs: ['~/code/Turning Points/docs/research/how-it-worked.md (5. Carthage\'s trade goods: fish sauce and wine in amphorae)', 'general history (well established): amphorae as the Roman world\'s shipping jars'],
};
const MERCHANT = {
  source: 'Wax tablets survive at Pompeii and elsewhere; Roman writers describe the sailing season.',
  refs: ['general history (well established): Roman wax writing tablets; the closed winter sailing season'],
};
const SCREWS = {
  source: 'Vitruvius, the Greek historian Diodorus, and Livy on the fall of Syracuse.',
  refs: ['~/code/InventorsHall/docs/research/workshops-ancient.md (Archimedes\' screw: How it works; History card; Fact-check)', '~/code/InventorsHall/docs/data/inventions.json (archimedes-screw card)'],
};
const TEMPLE = {
  source: 'The standing temples of Agrigento, Segesta and Paestum, and Greek writers on worship.',
  refs: ['general history (well established): Greek Doric temples of Sicily and southern Italy; altars outside the east front'],
};
const FOUNTAIN = {
  source: 'The historian Livy on the first aqueduct, and Roman aqueducts that still stand.',
  refs: ['general history (well established): Roman aqueducts running by gravity, mostly underground; street fountains'],
};

export default {
  id: 'classical', n: 3, world: 'classical',
  title: 'The crane and the cargo',
  when: 'The Roman harbour, first century AD',
  brief: 'The Collectors are in an old Greek harbour town under Rome. They have seized the crane on the quay and are looting the wine ship, and they have left things of their own about the town; two of them are made of the town\'s own timber and stone. Your scanner shows every one in violet, and the people and the sights tell you why it is wrong. Talk to the people and read the sights to learn what is true here, find the five things that do not belong, send the thieves back, and re-rig the crane.',
  par: 1500,

  anomalies: [
    {
      id: 'crane-motor', kind: 'swap', title: 'A humming motor clamped on the crane\'s axle',
      at: [-7.6, -34.2], r: 3, look: [-5.5, 1.8, -34.4], prop: 'own',
      needs: ['treadwheel-crane', 'crane-treader'],
      why: 'Two men walk inside the big wheel; the rope winds onto its axle and runs over pulleys that share the load, so a few men can lift a block of several tonnes. This crane\'s rope and lower block are gone, its wheel is chained still, and a machine that hums by itself is clamped on the axle instead.',
      truth: { lore: 'sight:treadwheel-crane', source: CRANE.source, refs: CRANE.refs },
    },
    {
      id: 'hold-crates', kind: 'intruder', title: 'Crates with glowing locks by the wine ship',
      at: [21.0, -33.8], r: 3, look: [20.6, 0.1, -36.2], prop: 'lockCrate', propOptions: { w: 1.2, h: 0.8, d: 0.78 }, ry: 2.9,
      needs: ['amphorae', 'merchant', 'porter'],
      why: 'Wine, olive oil and fish sauce travelled in amphorae: tall clay jars with two handles and a pointed foot, packed tight in a ship\'s hold. Nothing came off these ships in dark boxes with locks of light.',
      truth: { lore: 'sight:amphorae', source: AMPHORAE.source, refs: AMPHORAE.refs },
    },
    {
      id: 'lift-drone', kind: 'intruder', title: 'A hovering clamp on a column drum',
      at: [6.9, -27.4], r: 3, look: [5.2, 1.6, -25.6], prop: 'own',
      needs: ['stone-yard', 'mason'],
      why: 'To lift a block, masons cut a slot in its top, wider at the bottom than at the mouth, for an iron grip called a lewis, and the stone went up on the crane. Nothing here gripped a column drum from the air and hung there by itself.',
      truth: { lore: 'sight:stone-yard', source: STONE_YARD.source, refs: STONE_YARD.refs },
    },
    {
      // Of the town's own stuff: timber, pitch and water, as the real pair beside it. Only its slope is wrong.
      id: 'steep-screw', kind: 'intruder', title: 'A water screw propped far too steep, yet pouring',
      at: [-57.8, 49.3], r: 3, look: [-56.0, 7.0, 47.4], prop: 'own',
      needs: ['water-screws', 'screw-treader'],
      why: 'Vitruvius says to set a water screw on the slope of a 3-4-5 triangle, about 37 degrees. Set too steep, the water only sloshes back out of the bottom, so a screw standing as steep as this one could not be pouring.',
      truth: { lore: 'sight:water-screws', source: SCREWS.source, refs: SCREWS.refs },
    },
    {
      // Of the town's own stuff: a slab of cut stone like any in the town. Only what it says is wrong.
      id: 'forged-dedication', kind: 'wrong', title: 'A fresh plaque saying Rome built the temple last year',
      at: [73.6, 53.2], r: 2.8, look: [72.4, 10.21, 55.855], prop: 'signBoard', ry: Math.PI,
      propOptions: { w: 1.5, h: 0.8, style: 'stone', text: 'Rome built this temple\nlast year' },
      needs: ['doric-temple', 'priest'],
      why: 'Greek settlers built temples like this in Sicily and southern Italy in the 6th and 5th centuries BC, and many still stand. This one was old long before Rome ruled here, so the new-cut stone against the altar does not tell the truth.',
      truth: { lore: 'sight:doric-temple', source: TEMPLE.source, refs: TEMPLE.refs },
    },
  ],

  sneaks: [
    {
      // By the still wheel, a few steps from the two real treaders standing in it.
      id: 'easy-lowering', imitates: 'crane-treader', role: 'a crane treader',
      person: { who: 'roman', act: 'stand', at: [-0.4, -34.6], yaw: -2.8, cloth: 0x9a8468, looks: { hat: 'none' } },
      lines: [
        'We walk, the rope winds onto the axle, and the block climbs, very slowly.',
        'Lowering\'s the easy part: we hop out and let the wheel run.',
      ],
      slipAt: 1,
      slip: {
        says: 'Lowering\'s the easy part: we hop out and let the wheel run.',
        truth: 'Lowering is the dangerous part. It is the treaders\' legs that hold the wheel: if they stopped or jumped out with a stone hanging, the wheel would spin back and the stone would fall.',
        lore: 'person:crane-treader', source: TREADER.source, refs: TREADER.refs,
      },
    },
    {
      // In the stoa's shade; the real merchant counts jars on the quay outside.
      id: 'winter-sailor', imitates: 'merchant', role: 'a merchant',
      person: { who: 'roman', act: 'stand', item: 'palette', at: [20.5, -25.2], yaw: -0.3, cloth: 0xb8a078, looks: { mantle: 'on', hat: 'none' }, age: 0.5 },
      lines: [
        'I count every jar off the ship and scratch the tally into the wax of my tablets. Smooth the wax over and they\'re ready to use again.',
        'We sail all winter. The sea is at its calmest then.',
      ],
      slipAt: 1,
      slip: {
        says: 'We sail all winter. The sea is at its calmest then.',
        truth: 'Sailing was for the summer months. In winter the sea is too rough, and few ships risked it.',
        lore: 'person:merchant', source: MERCHANT.source, refs: MERCHANT.refs,
      },
    },
    {
      // Across the street from the fountain, where the real water carrier fills her jar.
      id: 'uphill-water', imitates: 'water-carrier', role: 'a water carrier',
      person: { who: 'stola', act: 'stand', at: [-3.4, 6.4], yaw: -0.72, cloth: 0x8a6a72 },
      lines: [
        'The fountain never stops running: the aqueduct brings it down from the hills. Rich houses have their own pipes; the rest of us carry our water home in jars.',
        'Mind you, it takes pumps to get it here: the channel runs uphill a good part of the way.',
      ],
      slipAt: 1,
      slip: {
        says: 'Mind you, it takes pumps to get it here: the channel runs uphill a good part of the way.',
        truth: 'No pumps: the water comes from the hills by the aqueduct, flowing gently downhill all the way. Most of an aqueduct ran in channels underground, and arches were built only to cross valleys.',
        lore: 'sight:fountain-and-aqueduct', source: FOUNTAIN.source, refs: FOUNTAIN.refs,
      },
    },
  ],

  encounters: [
    {
      // West of the stone yard, on the open ground between the bakery's court and the quay: the masons
      // kneel in the yard itself, and the lane down to the quay runs past its west end, so the fight
      // is beyond the lane and begins only when the agent has left the yard behind.
      // (a boy carries fish from the beach to the yard along the quay's back, south of here: the rifts
      // open north of his way, by the bakery's wall, so he is never between the agent and the Collectors)
      id: 'stone-yard', name: 'the open ground west of the stone yard', at: [-25, -19], r: 11, rally: [-14.8, -19.5, 1.52],
      trigger: { found: 2 },
      rifts: [[-29, -16.5], [-33, -21], [-25.5, -21.5]],
      waves: [{ grunt: 5, sneak: 0, heavy: 0, delay: 0 }, { grunt: 5, sneak: 0, heavy: 0, delay: 2 }, { grunt: 6, sneak: 0, heavy: 0, delay: 3 }],
      yields: { id: 'tongs', name: 'the crane\'s iron lifting tongs' },
    },
    {
      // The stoa's east end, where the quay runs out: beyond the porters' round and the merchant
      // counting his jars, and beyond the place where the stoa is read.
      id: 'stoa', name: 'the east end of the stoa', at: [50, -32.5], r: 9.5, rally: [41.5, -34.5, -1.8],
      trigger: { found: 3 },
      rifts: [[52, -34], [55, -31], [53, -37.5]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 4, sneak: 1, heavy: 0, delay: 3 }, { grunt: 5, sneak: 1, heavy: 1, delay: 3 }],
      yields: { id: 'rope', name: 'the crane\'s hoisting rope' },
    },
    {
      // East of the forum, past the cart at its edge: the market's people stand at their stalls in
      // the square, and the fight begins only when the agent has walked out of it.
      id: 'forum', name: 'the ground east of the forum', at: [67, -20], r: 10.5, rally: [57.5, -18.5, -1.41],
      trigger: { found: 4 },
      rifts: [[69, -23], [72, -19], [67, -28]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 6, sneak: 0, heavy: 0, delay: 3 }, { grunt: 5, sneak: 0, heavy: 1, delay: 3 }],
      yields: { id: 'lower-block', name: 'the crane\'s lower pulley block' },
    },
    {
      // The west end of the quay, by the landing stair: the crane has its two men in the wheel and
      // one at the block, and a sailor sits mending a sail half way along, so the Curator's fight
      // begins only when the agent has walked past him.
      // (it is kept to the quay's own paving, toward the water: the boy with the fish comes up from
      // the beach behind the quay, north of every rift and post)
      id: 'quay', name: 'the west end of the quay', at: [-45, -36], r: 10, rally: [-36, -34.5, 1.41],
      trigger: { after: ['stone-yard', 'stoa', 'forum'] },
      rifts: [[-47, -38], [-51, -35.5], [-46.5, -33.5]],
      // (the quay is open, with nothing to stand behind, so its company comes three at a time and the
      // heavy last and alone; its first post is the far one, behind where they come in, so they are met first)
      waves: [{ grunt: 3, sneak: 0, heavy: 0, delay: 0 }, { grunt: 3, sneak: 0, heavy: 0, delay: 6 }, { grunt: 0, sneak: 0, heavy: 1, delay: 6 }],
      boss: { posts: [[-54, -37], [-50, -38.5], [-44, -38]], escapes: true },
    },
  ],

  restore: {
    kind: 'invention', id: 'treadwheel-crane', bench: 'crane-bench', from: 6, needs: ['lower-block', 'rope', 'tongs'],
    title: 'Re-rig the treadwheel crane',
    brief: 'The tongs, the rope and the lower block are won back. Re-rig the crane at the crane bench in the builders\' yard, where its frame, axle and wheel already stand: lay the lower block under the upper one, tie the rope to the axle and thread it over the sheaves, hook on the tongs and fit them to the stone, then send two men into the wheel.',
  },

  lost: {
    title: 'The crane on the quay',
    text: 'Two men walk inside the big wheel; the rope winds onto its axle and runs over pulleys that share the load, so a few men can lift a block of several tonnes. The Roman architect Vitruvius described cranes like this about 25 BC. With its rope, its lower block and its tongs carried off, this crane would have lifted nothing, and the stone waiting on the quay would not have been shipped.',
    source: CRANE.source,
    refs: CRANE.refs,
  },

  casebook: {
    story: 'In the first century AD this was an old Greek town in Sicily or southern Italy, ruled by Rome for two centuries and more, where many people still spoke Greek. Ships came and went with grain, wine, oil and stone. On the quay two men walked inside the crane\'s big wheel; the rope wound onto its axle and ran over pulleys that share the load, so a few men could lift a block of several tonnes. Lowering was the dangerous part, since it was the treaders\' legs that held the wheel. To lift a block, masons cut a slot in its top, wider at the bottom than at the mouth, for an iron grip called a lewis. Wine, olive oil and fish sauce travelled in amphorae packed tight in a ship\'s hold, and sailing was for the summer months. On the hillside, water screws credited to Archimedes of Syracuse lifted water to the gardens; Vitruvius says to set one on the slope of a 3-4-5 triangle, about 37 degrees, and set too steep the water sloshes back out of the bottom. The water at the street fountain came from the hills by the aqueduct, flowing gently downhill all the way. The Doric temple on the rise was old long before Rome came: Greek settlers built temples like it in the 6th and 5th centuries BC.',
    sources: [
      'Roman writers such as Vitruvius and Strabo, carved reliefs, shipwrecks, and the ruins of towns like Pompeii.',
      CRANE.source,
      TREADER.source,
      STONE_YARD.source,
      AMPHORAE.source,
      MERCHANT.source,
      SCREWS.source,
      'Vitruvius describes the screw; modern tests and reckonings show how it behaves.',
      FOUNTAIN.source,
      TEMPLE.source,
    ],
  },
};
