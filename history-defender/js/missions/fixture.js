// A small complete mission on the Nile, for the tests of the mission engine and of everything built
// on it (the mission UI, the kit, headquarters, the page). It has the shape of a real record
// (docs/js/missions/index.js) and passes the truth check (mission/truth.js): its facts, sources and
// places are the Nile's own lore (docs/data/lore/nile.json) and world (docs/js/worlds/nile.js).
//
// It is the plan's first mission cut down, not the mission itself (docs/js/missions/nile.js is):
// two sneaks, small waves, and one thing that is the mission's own to make (`steel-scythes`), so
// that every path of the engine is walked here. Places are walkable ground reachable from the yard.
const SHADUFS = {
  source: 'A tomb painting at Thebes shows one at work; modern field studies have measured how much water they lift.',
  refs: ['~/code/InventorsHall/docs/research/workshops-ancient.md (Shaduf (swing-beam water lift))'],
};

export default {
  id: 'nile', n: 1, world: 'nile', fixture: true,
  title: 'The statues and the shadufs',
  when: 'The Nile, about 1300 BC',
  brief: 'The Collectors are on the Nile in the dry harvest season. Things are going missing from the temple, and something is wrong at the shadufs on the east bank. Find what does not belong, send the thieves back, and put the bank right.',
  par: 1200,

  anomalies: [
    {
      id: 'future-pump', kind: 'swap', title: 'A humming pump at the shaduf',
      at: [31.5, -12.5], r: 3.5, look: [31.5, 1.2, -14.9], prop: 'futureDevice:pump',
      needs: ['shadufs', 'shaduf-man'],
      why: 'Water was lifted here by shaduf: a long pole swinging on a crossbar, with a lump of dried mud or a stone on the short end and a bucket on the long end, worked by one man.',
      truth: { lore: 'sight:shadufs', source: SHADUFS.source, refs: SHADUFS.refs },
    },
    {
      id: 'caged-colossus', kind: 'caged', title: 'A cage of light round a seated statue',
      at: [-60.5, -10.7], r: 3.6, look: [-60.5, 3.6, -8.1], prop: 'extractionFrame',
      needs: ['seated-colossi'],
      why: 'Huge seated statues of the king often sat before a temple gate, usually carved from a single block of hard stone and dragged there on a sledge, with no wheels. The statue belongs here; the cage of light does not.',
      truth: {
        lore: 'sight:seated-colossi',
        source: 'The hauling scene was painted in the tomb of the governor Djehutihotep; colossi survive before many temples.',
        refs: ['general history (well established): colossal seated statues of the king before New Kingdom temple pylons', '~/code/InventorsHall/docs/research/workshops-ancient.md (Moving a stone block: levers, sledge, wet track and ramp)'],
      },
    },
    {
      id: 'lock-crates', kind: 'intruder', title: 'Crates with glowing locks',
      at: [-64, -12], r: 3.5, look: [-64, 0.6, -14], prop: 'lockCrate',
      needs: ['gods-house'],
      why: 'Offerings of bread, beer, flowers and oil were laid on tables at the gate or outer court of the god\'s house. Nothing here was shut in boxes with locks of light.',
      truth: {
        lore: 'sight:gods-house',
        source: 'Temple walls show the daily rites, and temple accounts on papyrus list who was paid what.',
        refs: ['general history (well established): the sanctuary closed to all but priests; the daily care of the cult statue; temple estates of land and stores'],
      },
    },
    {
      id: 'coin-chest', kind: 'intruder', title: 'A chest of stamped coins',
      at: [31, 26.6], r: 3.5, look: [32.2, 0.4, 24.9], prop: 'lockCrate',
      needs: ['granaries'],
      why: 'Egypt had no coins: taxes came in as grain and wages went out as grain, bread and beer.',
      truth: {
        lore: 'sight:granaries',
        source: 'Clay models of granaries were put in tombs, and accounts on papyrus record grain paid in and out.',
        refs: ['~/code/Turning Points/docs/research/nile/how-it-worked.md (8. Trade and expeditions: There was no money)'],
      },
    },
    {
      id: 'steel-scythes', kind: 'intruder', title: 'Long steel scythes stacked for the reapers',
      at: [47.5, -4.5], r: 3.5, look: [49.5, 0.8, -6], prop: 'own',
      needs: ['barley-harvest', 'reaper'],
      why: 'Reapers cut the stalks with wooden sickles set with flint teeth, often high up, just below the ears.',
      truth: {
        lore: 'sight:barley-harvest',
        source: 'Tomb paintings show the harvest step by step, and sickles with flint teeth have been dug up.',
        refs: ['~/code/Turning Points/docs/research/nile/how-it-worked.md (17. Daily life: A farmer (flint sickle))'],
      },
    },
  ],

  sneaks: [
    {
      id: 'north-sailor', imitates: 'traveller', role: 'a man with a staff',
      person: { who: 'man', act: 'stand', item: 'staff', at: [-58, -12.5], yaw: 0.4 },
      lines: [
        'I\'m going north, so we\'ll hoist the sail and let the wind take us down the river.',
        'Nobody walks far when there\'s a river. Grain, stone, cattle, people: everything goes by boat.',
      ],
      slipAt: 0,
      slip: {
        says: 'I\'m going north, so we\'ll hoist the sail and let the wind take us down the river.',
        truth: 'Boats drifted north with the current and sailed south on the wind, which blows mostly from the north.',
        lore: 'sight:river-boats',
        source: 'Tomb models and paintings show both kinds of boat, and a few real wooden boats have been found buried.',
        refs: ['general history (well established): travel north with the current and south under sail on the north wind; the sailing-boat sign for going south; papyrus skiffs and planked cargo boats'],
      },
    },
    {
      id: 'rain-gardener', imitates: 'gardener', role: 'a gardener',
      person: { who: 'man', act: 'hoe', item: 'hoe', at: [26, -3], yaw: 1.9 },
      lines: [
        'Onions and greens for the pot. Bread and beer fill you up, but an onion makes the bread worth eating.',
        'If the rains hold off another week, these beds are done for.',
      ],
      slipAt: 1,
      slip: {
        says: 'If the rains hold off another week, these beds are done for.',
        truth: 'Almost no rain falls in Egypt. The fields drink from the yearly flood, and a garden is watered every day by shaduf.',
        lore: 'sight:river-low-water',
        source: 'River gauge records kept before the Aswan dams show the yearly rise and fall; ancient texts name the seasons by the river.',
        refs: ['~/code/Turning Points/docs/research/nile/how-it-worked.md (1. The flood and the farming year: One river, one rain; The timetable; The three seasons)'],
      },
    },
  ],

  encounters: [
    {
      id: 'gardens', name: 'the gardens', at: [31, -6], r: 26, rally: [22, 0, -1.2],
      trigger: { found: 2 },
      rifts: [[40, -8], [28, -2]],
      waves: [{ grunt: 3, sneak: 0, heavy: 0, delay: 0 }],
      yields: { id: 'sweep', name: 'the shaduf\'s sweep and bucket' },
    },
    {
      id: 'threshing-floor', name: 'the threshing floor', at: [36, 46], r: 26, rally: [30, 40, -2.4],
      trigger: { found: 4 },
      rifts: [[40, 50], [32, 52]],
      waves: [{ grunt: 3, sneak: 1, heavy: 0, delay: 0 }],
      yields: { id: 'statuettes', name: 'the offering statuettes' },
    },
    {
      id: 'forecourt', name: 'the temple forecourt', at: [-56, -12], r: 26, rally: [-44, -11, 1.6],
      trigger: { after: ['gardens', 'threshing-floor'] },
      rifts: [[-64, -11], [-50, -13]],
      waves: [{ grunt: 2, sneak: 0, heavy: 0, delay: 0 }, { grunt: 2, sneak: 0, heavy: 0, delay: 20 }],
      boss: { posts: [[-56, -9.5], [-66, -12], [-47, -12]], escapes: true },
    },
  ],

  restore: {
    kind: 'invention', id: 'shaduf', bench: 'by-the-water', from: 0, needs: ['sweep'],
    title: 'Refit the shaduf',
    brief: 'The sweep and bucket are back. Build the shaduf again at the bench by the water, the way it was: the pole on its crossbar, the weight on the short end, the bucket on the long end.',
  },

  lost: {
    title: 'The shaduf',
    text: 'The shaduf probably reached Egypt around 1500 BC, and shadufs are still used beside the Nile today. A garden here needed water every day in the heat, and it came up by shaduf, bucket by bucket.',
    source: SHADUFS.source,
    refs: SHADUFS.refs,
  },

  casebook: {
    story: 'Egypt about 1300 BC was a land of farmers along one river. Almost no rain fell: the fields drank from the yearly flood, and in the dry harvest season, when the river was low, gardens were watered by hand with the shaduf. Taxes and wages were paid in grain, bread and beer, for there were no coins. Huge seated statues of the king often sat before a temple gate, as they do here, and offerings were laid on tables at the god\'s house.',
    sources: [
      'Tomb paintings and models, accounts and letters on papyrus, and the digging of towns, temples and fields.',
      SHADUFS.source,
    ],
  },
};
