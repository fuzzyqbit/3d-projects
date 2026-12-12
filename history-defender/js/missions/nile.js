// Mission 1, in the world `nile`: the statues and the shadufs (the shape is in docs/js/missions/index.js).
// The exemplar the other four follow. Every `why`, `truth`, `lost` and source line rests on the
// Nile's own lore (docs/data/lore/nile.json); the three false statements are the three sneaks'
// `slip.says` and are nowhere else. Places are the world's own (docs/js/worlds/nile.js), on ground
// that can be walked to from the gate (tests/mission-nile.test.js holds every one of them).
//
// WHERE THINGS ARE, AND WHY THERE
// - Each anomaly stands at, or beside, the sight that teaches it, so the player who reads the sight
//   is looking at the thing: the pump at the shadufs, the cage at the colossi, the crates on the
//   quay by the boats, the coins at the granaries, the scythes at the barley.
// - Each sneak stands within a short walk of the sight that corrects him, and near real people of
//   the role he is playing (two gardeners hoe either side of the false one).
// - Rifts, rally points and the Curator's posts are six metres or more from anyone who works in
//   one place (the scribe at the gate, the men at the shadufs, the hoers, the winnower).
// - The waves are larger than the plan's draft (4; 5 and a sneak; 2 + 2): a grunt goes down to two
//   bolts, and with the draft's numbers a fight was over in ten seconds (docs/superpowers/plans/rulings.md).
const SHADUFS = {
  source: 'A tomb painting at Thebes shows one at work; modern field studies have measured how much water they lift.',
  refs: ['~/code/InventorsHall/docs/research/workshops-ancient.md (Shaduf (swing-beam water lift))', '~/code/InventorsHall/docs/data/inventions.json (shaduf: card, sources)'],
};
const BOATS = {
  source: 'Tomb models and paintings show both kinds of boat, and a few real wooden boats have been found buried.',
  refs: ['general history (well established): travel north with the current and south under sail on the north wind; the sailing-boat sign for going south; papyrus skiffs and planked cargo boats'],
};
const PYRAMID_SOURCE = 'The pyramids still stand, and inscriptions of Khaemwaset survive on some of them.';

export default {
  id: 'nile', n: 1, world: 'nile',
  title: 'The statues and the shadufs',
  when: 'The Nile, about 1300 BC',
  brief: 'The Collectors are on the Nile in the dry harvest season. They are taking what they can sell from the temple, and they have left things of their own along the bank and in the fields. Talk to the people and read the sights to learn what belongs here, find the five things that do not, send the thieves back, and put the bank right.',
  par: 1200,

  anomalies: [
    {
      id: 'future-pump', kind: 'swap', title: 'A humming pump where a shaduf worked',
      at: [33.6, -12.2], r: 3.5, look: [33.2, 0.6, -14.3], prop: 'futureDevice:pump', propOptions: { size: 1.25 }, ry: 0.12,
      needs: ['shadufs', 'shaduf-man'],
      why: 'Water was lifted here by shaduf: a long pole swinging on a crossbar, with a lump of dried mud or a stone on the short end and a bucket on the long end, worked by one man. The middle shaduf\'s pole and bucket are gone, and a machine hums in their place.',
      truth: { lore: 'sight:shadufs', source: SHADUFS.source, refs: SHADUFS.refs },
    },
    {
      id: 'caged-colossus', kind: 'caged', title: 'A cage of light round a seated statue',
      at: [-60.5, -11.6], r: 3.6, look: [-60.5, 3.6, -8.1], prop: 'extractionFrame', propOptions: { w: 3.2, d: 4.2, h: 6.6, opensAfter: 'forecourt' },
      needs: ['seated-colossi'],
      why: 'Huge seated statues of the king often sat before a temple gate, usually carved from a single block of hard stone and dragged there on a sledge, with no wheels. The statue belongs here; the cage of light round it does not.',
      truth: {
        lore: 'sight:seated-colossi',
        source: 'The hauling scene was painted in the tomb of the governor Djehutihotep; colossi survive before many temples.',
        refs: ['general history (well established): colossal seated statues of the king before New Kingdom temple pylons', '~/code/InventorsHall/docs/research/workshops-ancient.md (Moving a stone block: levers, sledge, wet track and ramp)'],
      },
    },
    {
      id: 'lock-crates', kind: 'intruder', title: 'Crates with glowing locks on the quay',
      at: [-70.2, -11.6], r: 3.5, look: [-70.6, 0.6, -13.7], prop: 'lockCrate', ry: 0.2,
      needs: ['river-boats', 'gods-house'],
      why: 'Planked boats with a square sail carried grain, cattle and stone to quays like the temple\'s. Nothing on this river was packed in dark boxes with locks of light.',
      truth: { lore: 'sight:river-boats', source: BOATS.source, refs: BOATS.refs },
    },
    {
      id: 'coin-chest', kind: 'intruder', title: 'A chest of stamped coins',
      at: [31.4, 26.9], r: 3.5, look: [32.4, 0.4, 24.9], prop: 'own', ry: 0.3,
      needs: ['granaries'],
      why: 'Egypt had no coins: taxes came in as grain and wages went out as grain, bread and beer, so a granary was a treasury and a pay chest at once. A chest of stamped metal is nobody\'s wages here.',
      truth: {
        lore: 'sight:granaries',
        source: 'Clay models of granaries were put in tombs, and accounts on papyrus record grain paid in and out.',
        refs: ['~/code/Turning Points/docs/research/nile/how-it-worked.md (8. Trade and expeditions: There was no money)', '~/code/Turning Points/docs/research/nile/how-it-worked.md (4. Granaries and the state: Grain was the state; Grain as wages)'],
      },
    },
    {
      id: 'steel-scythes', kind: 'intruder', title: 'Long steel scythes stacked for the reapers',
      at: [46.2, -3.4], r: 3.5, look: [48.7, 0.9, -3.1], prop: 'own', ry: -1.45,
      needs: ['barley-harvest', 'reaper'],
      why: 'Reapers cut the stalks with wooden sickles set with flint teeth, often high up, just below the ears, and left the rest standing as straw. Long steel blades that mow a field to the ground are no tool of theirs.',
      truth: {
        lore: 'sight:barley-harvest',
        source: 'Tomb paintings show the harvest step by step, and sickles with flint teeth have been dug up.',
        refs: ['~/code/Turning Points/docs/research/nile/how-it-worked.md (17. Daily life: A farmer (flint sickle))', 'general history (well established): wooden sickles set with flint blades; reaping high below the ears in tomb scenes; barley for bread and beer, the everyday drink'],
      },
    },
  ],

  sneaks: [
    {
      id: 'north-sailor', imitates: 'traveller', role: 'a man with a staff',
      person: { who: 'man', act: 'stand', item: 'staff', at: [-63, -14.2], yaw: 0.4 },
      lines: [
        'I\'m going north, so we\'ll hoist the sail and let the wind take us down the river.',
        'Nobody walks far when there\'s a river. Grain, stone, cattle, people: everything goes by boat.',
      ],
      slipAt: 0,
      slip: {
        says: 'I\'m going north, so we\'ll hoist the sail and let the wind take us down the river.',
        truth: 'Boats drifted north with the current and sailed south on the wind, which blows mostly from the north. Going north you let the river carry you; the sail went up to come back south.',
        lore: 'sight:river-boats', source: BOATS.source, refs: BOATS.refs,
      },
    },
    {
      id: 'rain-gardener', imitates: 'gardener', role: 'a gardener',
      person: { who: 'man', act: 'hoe', item: 'hoe', at: [27.5, -3.2], yaw: 1.9 },
      lines: [
        'Onions and greens for the pot. Bread and beer fill you up, but an onion makes the bread worth eating.',
        'If the rains hold off another week, these beds are done for.',
      ],
      slipAt: 1,
      slip: {
        says: 'If the rains hold off another week, these beds are done for.',
        truth: 'Almost no rain falls in Egypt. The fields drink once a year from the flood, and a garden is watered every day by shaduf; nobody here waits for rain.',
        lore: 'sight:river-low-water',
        source: 'River gauge records kept before the Aswan dams show the yearly rise and fall; ancient texts name the seasons by the river.',
        refs: ['~/code/Turning Points/docs/research/nile/how-it-worked.md (1. The flood and the farming year: One river, one rain; The timetable; The three seasons)'],
      },
    },
    {
      id: 'pyramid-overseer', imitates: 'overseer', role: 'an overseer',
      person: { who: 'man', act: 'stand', item: 'staff', at: [-35.5, 86], yaw: 2.6 },
      lines: [
        'Every man\'s work is counted, and so is every loaf he\'s given. The scribes write it all down, and I answer for it.',
        'The king\'s builders began that pyramid only last year.',
      ],
      slipAt: 1,
      slip: {
        says: 'The king\'s builders began that pyramid only last year.',
        truth: 'By 1300 BC the great pyramids were already more than a thousand years old, and no king was building one: kings were now buried in tombs cut into the cliffs at Thebes. Old pyramids were sometimes repaired.',
        lore: 'sight:old-pyramid', source: PYRAMID_SOURCE,
        refs: ['general history (well established): the Giza pyramids built about 2600-2500 BC; New Kingdom kings buried in rock-cut tombs in the Valley of the Kings at Thebes; Prince Khaemwaset, son of Ramesses II, left restoration inscriptions on old pyramids in the Memphis region'],
      },
    },
  ],

  encounters: [
    {
      id: 'gardens', name: 'the gardens', at: [31, -6], r: 26, rally: [15.5, -2.5, -1.5],
      trigger: { found: 2 },
      rifts: [[42.5, -10.5], [35.5, 1.8], [29.5, 1.8]],
      waves: [{ grunt: 3, sneak: 0, heavy: 0, delay: 0 }, { grunt: 4, sneak: 0, heavy: 0, delay: 2 }, { grunt: 5, sneak: 0, heavy: 0, delay: 3 }],
      yields: { id: 'sweep', name: 'the shaduf\'s sweep and bucket' },
    },
    {
      id: 'threshing-floor', name: 'the threshing floor', at: [36, 46], r: 26, rally: [25, 45, -1.5],
      trigger: { found: 4 },
      rifts: [[42, 50.5], [37, 53.8], [43.5, 42]],
      waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }, { grunt: 4, sneak: 1, heavy: 0, delay: 3 }, { grunt: 5, sneak: 1, heavy: 0, delay: 3 }],
      yields: { id: 'gods-statue', name: 'the god\'s statue, taken from the sanctuary' },
    },
    {
      // The west half of the forecourt: the scribe sits at the gate's east side (-48.6, -10.2), and the
      // fight begins only when the agent has walked past him, so nobody fires across a man on the ground.
      id: 'forecourt', name: 'the temple forecourt', at: [-66, -12], r: 16, rally: [-54.5, -12.5, 1.57],
      trigger: { after: ['gardens', 'threshing-floor'] },
      rifts: [[-70, -11], [-74, -13.5], [-67.5, -12]],
      waves: [{ grunt: 3, sneak: 0, heavy: 0, delay: 0 }, { grunt: 3, sneak: 0, heavy: 0, delay: 10 }],
      boss: { posts: [[-75, -10.5], [-71.5, -13], [-66, -10.5]], escapes: true },
    },
  ],

  restore: {
    kind: 'invention', id: 'shaduf', bench: 'by-the-water', from: 0, needs: ['sweep'],
    title: 'Refit the shaduf',
    brief: 'The sweep and bucket are won back. Build the shaduf again at the bench by the water, the way it was: the pole on its crossbar, the weight on the short end, the bucket on the long end.',
  },

  lost: {
    title: 'The shaduf',
    text: 'A pole on a crossbar, a lump of dried mud and a bucket, worked by one man. The shaduf probably reached Egypt from the east around 1500 BC, a painting of about 1250 BC shows one watering a garden, and shadufs are still used beside the Nile today.',
    source: SHADUFS.source,
    refs: SHADUFS.refs,
  },

  casebook: {
    story: 'Egypt about 1300 BC was a land of farmers along one river. Almost no rain fell: the fields drank from the yearly flood, and in the dry harvest season, when the river was low, gardens were watered by hand with the shaduf. Barley was cut with wooden sickles set with flint teeth. Taxes and wages were paid in grain, bread and beer, for there were no coins. Boats drifted north with the current and sailed south on the wind. Huge seated statues of the king often sat before a temple gate, as they do here, and behind the shut doors of the sanctuary priests looked after the god\'s statue every day. The great pyramids were already more than a thousand years old.',
    sources: [
      'Tomb paintings and models, accounts and letters on papyrus, and the digging of towns, temples and fields.',
      SHADUFS.source,
      BOATS.source,
      'Temple walls show the daily rites, and temple accounts on papyrus list who was paid what.',
      PYRAMID_SOURCE,
    ],
  },
};
