// Mission 6, in the world `vault`: the Collectors' own base, far in the future, and the last
// mission (docs/superpowers/specs/2026-12-01-the-vault-design.md; the shape is in
// docs/js/missions/index.js). It is not a place in the past and has no lore of its own and no
// people: what is true in it is what the five missions already taught.
//
// ACT 1, SEND IT HOME. Ten things stand under glass, two an era (docs/js/worlds/vault.js CASES), each
// on a return plinth. At a plinth E opens a card: the thing, what the Collectors' label says of it,
// and three choices of where and when it belongs. The gallery says which world it came from; the
// choices ask what a player of that mission knows: what the thing was for, where in that world it
// stood, and when. A right choice sends it home and loads the time engine; a wrong one costs what a
// wrong call costs, and is answered with `no` (or the thing's `clue`).
//
// THE TRUTHFULNESS RULE, here (held by mission/truth.js and tests/mission-vault.test.js): every
// sentence of a `why`, a `clue`, a `no` and a label's `truth` is word for word a sentence of that
// world's own lore (docs/data/lore/<world>.json) or of that world's mission record, and each thing
// carries the source line of the lore entry it rests on. What is false is in two places only: a
// wrong choice's `text`, which is never shown as a fact (it is an answer offered, and the casebook
// gives the right one for every thing), and a wrong label's `says` and `text`, which are shown only
// as what the Collectors wrote and are put right when the thing goes home, at the debrief and in
// the casebook. Five of the ten labels are wrong: the Collectors are thieves, not historians.
//
// ACT 2, THE FIGHTS, where nobody works or walks (there is nobody here but Collectors): the west
// service way after two returns, Gallery 3 after four, the east service way after eight, on the way
// a player takes who goes round the galleries in their order; then, with all ten sent home and the
// engine overloaded, the Curator at the engine: held this time (`escapes: false`), with more
// strength than before and heavies in its company. It keeps to the far side of the hall from the
// two doors a player comes in by (docs/superpowers/plans/rulings.md, Task 15: at thirteen metres
// the Curator is a race the agent loses), and the engine itself stands between.
//
// ACT 3, THE SHUTDOWN: the engine's three stations worked in order (open the regulator, vent the
// coolant, pull the anchor), two steps each, an E a step. The Vault folds out of time; every
// Collector is flashed home; nobody is hurt.
import { CASES, STATIONS, ENGINE } from '../worlds/vault.js';

const PLACE = { nile: 'Egypt, about 1300 BC', smithy: 'About 1500 BC', classical: 'The Roman harbour, first century AD', lab1660: 'Oxford, 1665', steam: 'The Cornish mine, the 1770s' };

// What each thing is, said in its own world's words.
const THINGS = {
  'nile-a': {
    label: { text: 'BUCKET\nFROM A SHADUF' },
    truth: { world: 'nile', lore: 'sight:shadufs', source: 'A tomb painting at Thebes shows one at work; modern field studies have measured how much water they lift.' },
    home: 'bank',
    choices: [
      { id: 'temple', text: `On an offering table in the temple's outer court. ${PLACE.nile}` },
      { id: 'bank', text: `On the long end of a shaduf's pole, at the river's edge. ${PLACE.nile}` },
      { id: 'old', text: 'On a shaduf at the river\'s edge. Egypt, about 2500 BC', no: 'It probably reached Egypt from the east around 1500 BC, and a painting of about 1250 BC shows one watering a garden.' },
    ],
    clue: 'The worker pulls the empty bucket down into the river; the weight swings it up full and he tips it into a channel.',
    why: 'A shaduf is a long pole swinging on a crossbar, with a lump of dried mud or a stone on the short end and a bucket on the long end. The worker pulls the empty bucket down into the river; the weight swings it up full and he tips it into a channel.',
  },
  'nile-b': {
    label: {
      text: 'THE GOD\'S STATUE\nFROM THE SANCTUARY', wrong: true,
      says: 'The god\'s statue, from the sanctuary.',
      truth: 'Huge seated statues of the king often sat before a temple gate, usually carved from a single block of hard stone such as granite from Aswan, far upriver.',
    },
    truth: { world: 'nile', lore: 'sight:seated-colossi', source: 'The hauling scene was painted in the tomb of the governor Djehutihotep; colossi survive before many temples.' },
    home: 'gate',
    choices: [
      { id: 'gate', text: `Before the temple gate, by the pylon. ${PLACE.nile}` },
      { id: 'sanctuary', text: `Behind the shut doors of the temple's sanctuary. ${PLACE.nile}` },
      { id: 'village', text: `At a house door in the mud-brick village. ${PLACE.nile}` },
    ],
    clue: 'Huge seated statues of the king often sat before a temple gate, usually carved from a single block of hard stone such as granite from Aswan, far upriver.',
    why: 'Huge seated statues of the king often sat before a temple gate, usually carved from a single block of hard stone such as granite from Aswan, far upriver. Behind the shut doors of the sanctuary, priests looked after the god\'s statue every day, washing, dressing and feeding it.',
  },
  'smithy-a': {
    label: {
      text: 'MOULD\nFOR AN IRON AXE', wrong: true,
      says: 'A mould for an iron axe.',
      truth: 'Copper and tin melted together are poured into a two-piece stone mould, bound tight and warmed bone-dry, since a damp mould makes the metal spit and leaves the axe full of holes.',
    },
    truth: { world: 'smithy', lore: 'sight:casting-an-axe', source: 'Casting experiments, and palstaves in the collections of Museum Wales.' },
    home: 'bronze',
    choices: [
      { id: 'crag', text: `At the miners' fire under the copper crag, for breaking the rock. ${PLACE.smithy}` },
      { id: 'iron', text: `With the smith in the village, for casting an axe of iron. ${PLACE.smithy}` },
      { id: 'bronze', text: `With the smith in the village, for casting an axe of bronze. ${PLACE.smithy}` },
    ],
    clue: 'Copper and tin melted together are poured into a two-piece stone mould, bound tight and warmed bone-dry, since a damp mould makes the metal spit and leaves the axe full of holes.',
    why: 'Copper and tin melted together are poured into a two-piece stone mould, bound tight and warmed bone-dry, since a damp mould makes the metal spit and leaves the axe full of holes. The rough axe is hammered cold along its edge to harden it, then ground sharp on a whetstone.',
  },
  'smithy-b': {
    label: { text: 'TIN\nCAST IN CAKES' },
    truth: { world: 'smithy', lore: 'sight:ore-heap', source: 'Chemical studies of ancient metal and ore; the Cornish link rests on two recent studies that disagree about the date.' },
    home: 'smith',
    choices: [
      { id: 'smith', text: `With the smith in the village, to melt with copper. ${PLACE.smithy}` },
      { id: 'crag', text: `In the green veins of the crag above the village, where it was dug. ${PLACE.smithy}`, no: 'Britain\'s tin came from Cornwall and Devon.' },
      { id: 'quern', text: `With the woman at her quern, to grind with the grain. ${PLACE.smithy}` },
    ],
    clue: 'Copper on its own makes soft tools; melted with about one part tin to nine of copper it becomes bronze, which is harder.',
    why: 'Copper on its own makes soft tools; melted with about one part tin to nine of copper it becomes bronze, which is harder. Britain\'s tin came from Cornwall and Devon.',
  },
  'classical-a': {
    label: { text: 'LIFTING TONGS\nIRON' },
    truth: { world: 'classical', lore: 'sight:treadwheel-crane', source: 'Vitruvius\' book on machines, the Haterii relief, and modern reckonings of the lift.' },
    home: 'crane',
    choices: [
      { id: 'mill', text: `At the donkey mills, to turn the millstones. ${PLACE.classical}` },
      { id: 'crane', text: `On the rope of the treadwheel crane on the quay. ${PLACE.classical}` },
      { id: 'boats', text: `In the fishing boats, to haul in the nets. ${PLACE.classical}` },
    ],
    clue: 'Two men walk inside the big wheel; the rope winds onto its axle and runs over pulleys that share the load, so a few men can lift a block of several tonnes.',
    why: 'Two men walk inside the big wheel; the rope winds onto its axle and runs over pulleys that share the load, so a few men can lift a block of several tonnes. Greek builders were already cutting holes in temple blocks for lifting tongs in the late 6th century BC.',
  },
  'classical-b': {
    label: {
      text: 'FLOWER VASE\nFROM A TEMPLE TABLE', wrong: true,
      says: 'A flower vase, from a temple table.',
      truth: 'Wine, olive oil and fish sauce travelled in amphorae: tall clay jars with two handles and a pointed foot, packed tight in a ship\'s hold.',
    },
    truth: { world: 'classical', lore: 'sight:amphorae', source: 'The historian Livy records the law; shipwrecks full of amphorae lie all round the Mediterranean.' },
    home: 'hold',
    choices: [
      { id: 'temple', text: `On a table before the temple, with flowers in it. ${PLACE.classical}` },
      { id: 'fountain', text: `At the fountain, for the water carriers to fill. ${PLACE.classical}` },
      { id: 'hold', text: `Packed tight in the hold of the wine ship at the quay. ${PLACE.classical}` },
    ],
    clue: 'Wine, olive oil and fish sauce travelled in amphorae: tall clay jars with two handles and a pointed foot, packed tight in a ship\'s hold.',
    why: 'Wine, olive oil and fish sauce travelled in amphorae: tall clay jars with two handles and a pointed foot, packed tight in a ship\'s hold. Ships were even sized by how many amphorae they could carry.',
  },
  'lab1660-a': {
    label: {
      text: 'AIR PUMP. BUILT BY\nBOYLE, LONDON, 1670', wrong: true,
      says: 'An air pump, built by Boyle in London in 1670.',
      truth: 'From about 1655 until 1668 Robert Boyle lodged in a house on the High Street, usually said to be that of an apothecary, John Crosse. In Oxford in 1659–60 Robert Hooke built him an air pump with a big glass globe: with the air pumped out, a candle went out, a ticking watch grew faint and a bladder swelled.',
    },
    truth: { world: 'lab1660', lore: 'sight:boyles-lodgings', source: 'Boyle\'s 1660 book describes the pump and each trial; a plaque on the High Street marks where he lived.' },
    home: 'lodgings',
    choices: [
      { id: 'lodgings', text: `In Robert Boyle's own rooms, in his lodgings on the High Street. ${PLACE.lab1660}` },
      { id: 'college', text: `In a college's hall, where Robert Boyle worked. ${PLACE.lab1660}`, no: 'He worked in his own rooms, not in a college.' },
      { id: 'early', text: 'In Robert Boyle\'s own rooms, in his lodgings on the High Street. Oxford, 1650', no: 'From about 1655 until 1668 Robert Boyle lodged in a house on the High Street, usually said to be that of an apothecary, John Crosse. In Oxford in 1659–60 Robert Hooke built him an air pump with a big glass globe: with the air pumped out, a candle went out, a ticking watch grew faint and a bladder swelled.' },
    ],
    clue: 'From about 1655 until 1668 Robert Boyle lodged in a house on the High Street, usually said to be that of an apothecary, John Crosse.',
    why: 'From about 1655 until 1668 Robert Boyle lodged in a house on the High Street, usually said to be that of an apothecary, John Crosse. He worked in his own rooms, not in a college. In Oxford in 1659–60 Robert Hooke built him an air pump with a big glass globe: with the air pumped out, a candle went out, a ticking watch grew faint and a bladder swelled.',
  },
  'lab1660-b': {
    label: { text: 'PRISM\nGLASS' },
    truth: { world: 'lab1660', lore: 'sight:prism-table', source: 'Newton\'s letter, printed by the Royal Society in 1672; the 1666 date and the order of his steps are his own later account.' },
    home: 'terrace',
    choices: [
      { id: 'shop', text: `On the counter of the apothecary's shop, among the syrups. ${PLACE.lab1660}` },
      { id: 'dial', text: `On the sundial in the garden, to tell the hour. ${PLACE.lab1660}` },
      { id: 'terrace', text: `On the terrace table, with a white card to catch its colours. ${PLACE.lab1660}` },
    ],
    clue: 'A glass prism on the terrace table throws a little band of colours onto a white card.',
    why: 'A glass prism on the terrace table throws a little band of colours onto a white card. Early in 1666, by his own account, a young Cambridge scholar, Isaac Newton, sent a thin sunbeam through a prism in a darkened room and found a long band of colours instead of a round spot.',
  },
  'steam-a': {
    label: { text: 'SNIFTING VALVE\nFROM AN ENGINE' },
    truth: { world: 'steam', lore: 'sight:the-beam', source: 'Measured on the first engines and described by 18th-century engineers; replicas work the same way.' },
    home: 'engine',
    choices: [
      { id: 'whim', text: `On the horse whim, where the kibbles are wound up the shaft. ${PLACE.steam}` },
      { id: 'early', text: 'On the engine that pumps the mine dry, in its engine house. The Cornish mine, 1700', no: 'The first such engine, in 1712, made about 12 strokes a minute.' },
      { id: 'engine', text: `On the engine that pumps the mine dry, in its engine house. ${PLACE.steam}` },
    ],
    clue: 'With its cold-water pipe, its snifting valve and its eduction pipe carried off, this engine would not have made another stroke, and the mine under it would have been left to the water.',
    why: 'In an engine of Newcomen\'s kind, steam fills the cylinder, a jet of cold water turns it back to water, and the weight of the air pushes the piston down. With its cold-water pipe, its snifting valve and its eduction pipe carried off, this engine would not have made another stroke, and the mine under it would have been left to the water.',
  },
  'steam-b': {
    label: {
      text: 'STEAM PIPE\nAND ITS COCK', wrong: true,
      says: 'A steam pipe and its cock.',
      truth: 'An engine needs plenty of water: to fill the boiler and, above all, for the jet of cold water that condenses the steam on every stroke.',
    },
    truth: { world: 'steam', lore: 'sight:the-engine-pond', source: 'The engines\' working is well recorded; ponds still lie beside many old engine houses.' },
    home: 'cold',
    choices: [
      { id: 'cold', text: `From the cistern in the engine house's roof to the bottom of the cylinder, to bring cold water. ${PLACE.steam}` },
      { id: 'steam', text: `From the boiler to the top of the cylinder, to bring steam. ${PLACE.steam}` },
      { id: 'floors', text: `From the engine pond to the dressing floors, to wash the ore. ${PLACE.steam}` },
    ],
    clue: 'An engine needs plenty of water: to fill the boiler and, above all, for the jet of cold water that condenses the steam on every stroke.',
    why: 'An engine needs plenty of water: to fill the boiler and, above all, for the jet of cold water that condenses the steam on every stroke. In an engine of Newcomen\'s kind, steam fills the cylinder, a jet of cold water turns it back to water, and the weight of the air pushes the piston down.',
  },
};

const STATION_WORK = {
  regulator: {
    name: 'the regulator', go: 'go to the regulator.',
    steps: ['break the seal on the regulator', 'open the regulator wide'],
    done: 'The regulator is wide open. Nothing holds the engine back now, and it races under its load.',
    early: 'The regulator comes first. Its guard drops back.',
  },
  coolant: {
    name: 'the coolant', go: 'go to the coolant station.',
    steps: ['unlock the coolant valves', 'vent the coolant'],
    done: 'The coolant is vented. The engine runs hot, and cannot be steadied again.',
    early: 'The coolant valves will not open while the regulator still holds the engine steady: they shut themselves again. Open the regulator first.',
  },
  anchor: {
    name: 'the anchor', go: 'go to the anchor.',
    steps: ['free the anchor\'s catch', 'pull the anchor'],
    done: 'The anchor is pulled. Nothing holds the Vault to its place in time.',
    early: 'The anchor will not come out while the engine is still held steady and cooled: its catch drops back. Open the regulator, then vent the coolant.',
  },
};

const SOURCES = [...new Set(Object.values(THINGS).map((t) => t.truth.source))];

export default {
  id: 'vault', n: 6, world: 'vault',
  title: 'The Vault',
  when: 'The Vault, the far future',
  brief: 'The trace of the Curator\'s last rift ends here: the Vault, the Collectors\' own base, far in the future, where what they have taken out of the past is kept under glass. Every case stands on a return plinth. Send each stolen thing home to the place and the time it belongs to, and the time engine that holds the Vault where it is will overload. Their labels are not to be trusted: they are thieves, not historians. Then stop the Curator at the engine and shut the engine down. Nobody is hurt: when the Vault folds out of time, every Collector is flashed back to their own.',
  done: 'The Vault folds out of time. History is safe.',
  // On no map and in no book until the mine is healed and the Curator's rift traced.
  secret: true,
  par: 1800,

  anomalies: CASES.map((c) => {
    const t = THINGS[c.id];
    return {
      id: c.id, kind: 'return', title: c.name, gallery: c.gallery,
      at: [c.stand[0], c.stand[1]], r: 2.4, look: [c.x, 1.5, c.z], prop: 'own',
      needs: [t.truth.lore.split(':')[1]],
      label: t.label, choices: t.choices, home: t.home, clue: t.clue, why: t.why, truth: t.truth,
    };
  }),

  sneaks: [],

  encounters: [
    {
      // Between the Nile's bridge and the village's: whoever has sent the Nile's two things home
      // and walks north to the next gallery walks into it. They come in at the way's north end.
      id: 'west-way', name: 'the west service way', at: [-33, -88], r: 13, rally: [-33, -76.5, 0],
      trigger: { found: 2 },
      rifts: [[-33, -99], [-30, -110], [-36, -95]],
      waves: [{ grunt: 5, sneak: 1, heavy: 0, delay: 0 }, { grunt: 4, sneak: 1, heavy: 1, delay: 3 }, { grunt: 3, sneak: 1, heavy: 2, delay: 3 }],
    },
    {
      // Inside Gallery 3, among its cases and display blocks: they come in before the lit wall as
      // the agent comes in at the door.
      id: 'harbour-gallery', name: 'Gallery 3, the Roman harbour', at: [0, -157], r: 13.5, rally: [0, -146, 0],
      trigger: { found: 4 },
      rifts: [[-6, -171], [6, -171], [-12, -164], [12, -164]],
      waves: [{ grunt: 4, sneak: 2, heavy: 0, delay: 0 }, { grunt: 4, sneak: 0, heavy: 2, delay: 3 }, { grunt: 3, sneak: 1, heavy: 3, delay: 4 }],
    },
    {
      // Between the street's bridge and the mine's: they come in at the way's south end.
      id: 'east-way', name: 'the east service way', at: [33, -88], r: 13, rally: [33, -99.5, Math.PI],
      trigger: { found: 8 },
      rifts: [[33, -76], [30, -66.5], [36, -72]],
      waves: [{ grunt: 5, sneak: 1, heavy: 1, delay: 0 }, { grunt: 4, sneak: 0, heavy: 2, delay: 3 }, { grunt: 3, sneak: 1, heavy: 3, delay: 4 }],
    },
    {
      // The engine hall, with every thing sent home and the engine overloaded. The fight begins in
      // the hall's south-east quarter, inside the south door or the east one (the doors a player
      // comes to from the landing or from the last gallery); the Curator's posts are across the
      // hall to the north and west, twenty-four metres and more from either door, the engine
      // between, and its company comes in on its side of the engine.
      id: 'engine-hall', name: 'the time engine', at: [10, -76], r: 18, rally: [0, -66.5, 0],
      trigger: { found: CASES.length, after: ['west-way', 'harbour-gallery', 'east-way'] },
      rifts: [[-10, -97], [-18, -91], [-4, -97.5]],
      // (three grunts first, then the heavies at its side: two and a heavy ten seconds on, one and two
      // heavies twelve seconds after that; its own two calls bring two grunts each)
      waves: [{ grunt: 3, sneak: 0, heavy: 0, delay: 0 }, { grunt: 2, sneak: 0, heavy: 1, delay: 10 }, { grunt: 1, sneak: 0, heavy: 2, delay: 12 }],
      boss: { posts: [[-14, -100], [-19, -82], [-5, -106]], escapes: false, hp: 1400 },
    },
  ],

  restore: {
    kind: 'shutdown',
    title: 'Bring the Vault down',
    brief: 'The engine is overloaded and the Curator is held. Work the engine\'s three stations in their order: open the regulator, vent the coolant, pull the anchor.',
    stations: STATIONS.map((q) => ({ id: q.id, at: [q.stand[0], q.stand[1]], r: 2.6, look: [q.x, 1.15, q.z], ...STATION_WORK[q.id] })),
  },

  // The guard's own story (no history in it, so no source): what the card of the healing says.
  lost: {
    kicker: 'The Vault folds out of time', heading: 'What it held',
    title: 'Everything in the Vault',
    text: 'Ten things out of five moments stood there under glass, and the gaps they left stood open in the past: a bucket off a shaduf, a king\'s statue, a smith\'s moulds and tin, a crane\'s tongs, a jar from a ship\'s hold, an air pump, a prism, the pipe and the valve of an engine. All of it is home again, each thing in its own place and its own time, and the Vault that held it is gone.',
    source: null,
  },

  casebook: {
    story: 'The Collectors kept what they stole in a vault of their own, far in the future, held out of the run of time by an engine. Ten things from five moments stood there under glass, each on a plinth built to send it anywhere, and half of them under labels that got them wrong: the Collectors were thieves, not historians. The squad sent every one of them home to the place and the time it was taken from, and each return loaded the engine further. With the engine overloaded and the Curator held at last, its regulator was opened, its coolant vented and its anchor pulled. The Vault folded out of time with nobody in it: every Collector was flashed back to their own time, the Curator among them.',
    sources: SOURCES,
    closing: 'History is not a collection. It is what happened, where it happened and when, to the people it happened to; and it is safe for as long as somebody takes the trouble to know what is true.',
  },

  // What the debrief ends on (the time-guard's own story, as Mission 5's is).
  epilogue: 'The Vault is gone, and the Curator with it, sent home like all the rest. At headquarters six portals stand gold, and the river on the map of history runs clear from one end to the other.',
  engine: { centre: [ENGINE.centre[0], ENGINE.centre[1]] },
};
