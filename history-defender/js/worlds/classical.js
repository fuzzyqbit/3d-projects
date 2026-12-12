// The world round the Greek and Roman builders' yard: a harbour town in Roman Sicily or Magna
// Graecia in the first century AD, an old Greek town under Rome (docs/superpowers/plans/2026-11-28-worlds.md).
// Pure data and arithmetic: no drawing. The art is docs/js/render/worlds/classical.js, which reads
// the same layout from here.
//
// The map (x east, z south; y = 0 in the yard, the sea to the north, the town rising to the south):
//   the yard (the original room, x -8..8, z -15..0), its low north wall over the quayside, its arch
//   back to the hall in the south wall with the street fountain on its back; gates either side of
//   the arch onto the main street, and a door from the portico onto the lane to the east;
//   north of the yard the quayside stone yard, blocks and drums waiting to be shipped, then the stone
//   quay: a treadwheel crane lowering a block into a merchant ship's hold, a second ship unloading
//   amphorae, mooring stones, a landing stair; beyond, the harbour, the mole and its lighthouse, the
//   open sea;
//   east of the yard the warehouse, the stoa along the waterfront and the forum with its market;
//   south of the main street the town houses and shops climbing the hill, lanes between them; on the
//   rise to the south-east the old Doric temple in its precinct;
//   west, the water mill on its race beside the stream, the race taken off at a weir upstream; the
//   terraced garden on the hillside above the race, two Archimedes screws lifting water to it; the
//   bakery with its donkey mills; fishermen's boats on the beach at the stream's mouth;
//   far off, the aqueduct striding across the valley to the south-west, the hills, the headland
//   across the bay.
// Facts: docs/research/workshops-ancient.md ("Greek and Roman engineers", "The look of the room").
import { mulberry32 } from '../core/geom.js';
import { lineDistance } from '../core/terrain.js';

/** The sea's surface; the quay's top; the yard is at 0. */
export const WATER_Y = -2.0;
export const QUAY = { x0: -62, x1: 46, face: -40, back: -30.5, y: -0.6 };
/** The landing stair down the quay's face to the water, at its west end: it runs west along the face. */
export const QUAY_STAIR = { x0: -55.2, x1: -46.6, z: QUAY.face, w: 2.52, steps: 9, rise: 0.15, run: 0.85 };
/** The quay's coping of long kerb blocks runs along its face (the walker stands on it); the mooring stones stand on it. */
export const COPING = { z0: QUAY.face - 1.0, z1: QUAY.face - 0.08, top: QUAY.y + 0.06 };
export const MOOR_Z = QUAY.face - 0.5;

/** The coast, west to east with the land on the right (south); the quay's front replaces it in the middle. */
export const COAST = [[-260, -47], [-160, -47.5], [-110, -46], [-88, -44.5], [-78, -43], [-66, -41.2], [-58, -40.6], [44, -40.6], [52, -41.6], [64, -44.5], [82, -49], [110, -58], [160, -72], [260, -86]];

/** The stream, south to north, down to the sea west of the quay. */
export const STREAM = [[-100, 150], [-90, 110], [-83, 80], [-79, 58], [-76, 36], [-74, 14], [-73.5, -4], [-74, -22], [-76, -34], [-78, -46], [-80, -60]];
/** The mill race: taken off the stream above the weir, along the hill's foot, past the mill's wheel, back to the stream. */
export const WEIR = { x: -78.6, z: 52, w: 9 };
export const RACE = [[-76.5, 57.5], [-71.6, 53], [-67.2, 46.5], [-65.6, 38], [-65.4, 24], [-65.5, 12], [-65.5, 2.5], [-68, -1.5], [-71.6, -4.5]];
export const MILL = { x: -59.4, z: 7, w: 8, d: 10, h: 4.6, wheel: { x: -65.5, z: 7, r: 1.35, w: 0.7 } };

/** The terraced garden on the hillside east of the race, two screws lifting water up to it. */
export const TERRACES = [
  { x0: -62.6, x1: -53.6, z0: 31, z1: 50, h: 5.4 },
  { x0: -53.6, x1: -44, z0: 33, z1: 52, h: 7.6 },
];
/** Each screw: its foot in the water [x, z, y] and its head over the trough [x, z, y]; r its casing's radius. */
export const SCREWS = [
  { a: [-65.6, 40, 2.45], b: [-61.0, 40, 6.25], r: 0.36, tread: 0.44 },
  { a: [-55.8, 44, 5.7], b: [-51.6, 44, 8.45], r: 0.34, tread: 0.28 },
];

/** The main street east-west below the yard's south wall (its paving), and the sidewalk on its south side. */
export const STREET = { z0: 3.3, z1: 7.7, x0: -46, x1: 58, walk: 1.9 };
/** The lanes up the hill (their middle lines) and the back lane between the rows of houses. */
export const LANES = [
  { line: [[-17, 7.7], [-17, 22], [-19, 40], [-21, 60]], w: 3.6 },
  { line: [[22, 7.7], [22, 22], [26, 36], [36, 46]], w: 3.6 },
  { line: [[-44, 22], [48, 22]], w: 3.0 },
  { line: [[10.7, 2.2], [10.7, -16], [10.7, -30.5]], w: 3.6 },
  { line: [[-10.2, 2.2], [-10.2, -14], [-10.2, -30.5]], w: 3.0 },
];

/**
 * The town's houses: {x, z, w, d, ry, h (to the eaves), upper (two storeys), shop (a taberna
 * opening on the street), balcony, roof: 'gable' | 'hip', tone (the render's colour)}. In its own
 * frame each house's front (its door, its shop) faces -z: turned by ry (pi faces south).
 */
export const HOUSES = [
  // south of the main street, facing it
  { x: -38, z: 14.6, w: 11, d: 10.2, h: 6.5, upper: true, shop: true, roof: 'hip', tone: 0xe8dcc4 },
  { x: -25.6, z: 14.4, w: 10, d: 9.8, h: 5.0, shop: true, roof: 'gable', tone: 0xd8b48a },
  { x: -9.4, z: 14.6, w: 10.4, d: 10.2, h: 6.8, upper: true, balcony: true, shop: true, roof: 'gable', tone: 0xeee4d0 },
  { x: 2.2, z: 14.5, w: 10.2, d: 10, h: 5.5, shop: true, roof: 'hip', tone: 0xd89a78 },
  { x: 13.4, z: 14.4, w: 9.6, d: 9.8, h: 6.4, upper: true, roof: 'gable', tone: 0xe0cca4 },
  { x: 30, z: 14.6, w: 10.4, d: 10.2, h: 5.4, shop: true, roof: 'hip', tone: 0xece2cc },
  { x: 42.2, z: 15.2, w: 11, d: 11, h: 6.9, upper: true, balcony: true, roof: 'gable', tone: 0xdcbc90 },
  // the second row, facing the back lane
  { x: -37, z: 29, w: 10, d: 10, h: 5.2, roof: 'gable', tone: 0xd8c09a },
  { x: -26.4, z: 30, w: 9, d: 11, h: 6.2, upper: true, roof: 'hip', tone: 0xece0c8 },
  { x: -7.5, z: 29.5, w: 11, d: 10, h: 5.4, roof: 'hip', tone: 0xe4c8a8 },
  { x: 4, z: 30, w: 9, d: 11, h: 6.4, upper: true, roof: 'gable', tone: 0xd0a07c },
  { x: 13.6, z: 29.2, w: 7.6, d: 9, h: 5.0, roof: 'gable', tone: 0xe8dcc0 },
  { x: 33, z: 29, w: 9, d: 10, h: 5.6, roof: 'hip', tone: 0xdcc4a0 },
  // scattered up the hill
  { x: -32, z: 47, w: 9, d: 8, ry: 0.08, h: 4.8, roof: 'gable', tone: 0xe0d0b0 },
  { x: -10, z: 47, w: 10, d: 9, ry: -0.05, h: 5.6, upper: true, roof: 'hip', tone: 0xeee6d4 },
  { x: 4, z: 46, w: 8.5, d: 8, ry: 0.04, h: 4.6, roof: 'gable', tone: 0xd4ac84 },
  { x: 15, z: 48, w: 8, d: 8.6, ry: -0.1, h: 5.0, roof: 'hip', tone: 0xe6d6b8 },
  { x: -4, z: 64, w: 12, d: 10, ry: 0.06, h: 5.6, roof: 'hip', tone: 0xf0e8d8 },
  { x: 16, z: 68, w: 8, d: 8, ry: -0.12, h: 4.6, roof: 'gable', tone: 0xdcc8a4 },
  { x: -26, z: 66, w: 9, d: 8, ry: 0.1, h: 4.8, roof: 'gable', tone: 0xe2c49c },
  // west, by the stream's mouth: fishermen's houses
  { x: -50, z: -8, w: 9, d: 7.6, ry: Math.PI + 0.1, h: 4.4, roof: 'gable', tone: 0xd8c8a8 },
  { x: -52.5, z: -23, w: 8, d: 7, ry: Math.PI - 0.08, h: 4.0, roof: 'gable', tone: 0xe4d8c0 },
  // east of the forum
  { x: 68, z: -8, w: 10, d: 9, ry: -Math.PI / 2 + 0.12, h: 5.0, roof: 'hip', tone: 0xe8d8b8 },
  { x: 70, z: 10, w: 9, d: 9, ry: -Math.PI / 2 - 0.06, h: 5.6, upper: true, roof: 'gable', tone: 0xd8b088 },
];

/** The bakery west of the yard: its oven house on the street and the walled court of its donkey mills. */
export const BAKERY = { x0: -42, x1: -14, z0: -12.5, z1: 0.8, split: -29, h: 5.4, court: 3.0, gate: [-24.4, -21.2] };
/** The bakery's donkey mills (hourglass lava mills) in its court. */
export const BAKERY_MILLS = [[-25.4, -7.2], [-21.2, -7.2], [-17.2, -7.0]];
/** The warehouse east of the yard (horrea), facing the main street. */
export const HORREA = { x0: 13, x1: 34, z0: -17, z1: -0.6, h: 6.0 };
/** The stoa along the waterfront: its colonnade faces the quay (north). */
export const STOA = { x0: 13, x1: 57, z0: -29.2, z1: -21, h: 4.7, step: 2.42, floor: -0.28 };
/** The forum east of the warehouse: a paved square with its market. */
export const FORUM = { x0: 36, x1: 60, z0: -19, z1: 1.2 };
/** The fountain against the back of the yard's arch, on the street. */
export const FOUNTAIN = { x: 0, z: 2.55, w: 2.2, d: 1.1, h: 0.75 };

/** The rise to the south-east and the old Doric temple on it, its front to the east. */
export const ACROPOLIS = { x: 56, z: 58, r: 48, rz: 42, h: 9 };
export const TEMPLE = { x: 54, z: 58, len: 27, wid: 13, cols: [6, 13], col: { r: 0.55, h: 6.2 }, base: 9.6, steps: 3, rise: 0.38 };
export const PRECINCT = { x0: 38, x1: 76, z0: 48, z1: 68 };
export const ALTAR = { x: 72.4, z: 58, w: 2.4, d: 4.2, h: 1.2 };

/** The crane on the quay, the ships at the quay (ry 0: the bow to the east, as the world's solids turn). */
export const CRANE = { x: -3.6, zFeet: -38.9, legs: 11.4, spread: 3.4, wheel: { x: -3.6, z: -34.4, r: 2.15, w: 1.5 }, lean: [0.07, 0.42] };
export const SHIPS = [
  { x: -3.4, z: -44.6, len: 19, beam: 6.2, ry: Math.PI, sail: 'furled', name: 'the stone ship' },
  { x: 24, z: -43.9, len: 14, beam: 4.8, ry: 0, sail: 'brailed', name: 'the wine ship' },
];
/** Mooring stones along the quay's edge. */
export const MOORINGS = [-58, -40, -26, -16, 6, 12, 18, 33, 40];
/** Stone stacked on the quay waiting for the crane: [x, z, w, d, h]. */
export const QUAY_STACKS = [[4.2, -36.6, 2.2, 1.4, 1.5], [6.8, -34.4, 1.6, 1.6, 1.1], [-11.6, -33.6, 2.4, 1.3, 0.75]];
/** Blocks, column drums and a capital in the quayside stone yard north of the yard: [x, z, w, d, h, ry]. */
export const STONE_YARD = [
  [-5.2, -21.6, 2.4, 1.3, 1.25, 0.05], [-1.6, -20.4, 1.9, 1.1, 0.95, -0.08], [2.6, -21.8, 2.6, 1.4, 1.5, 0.1],
  [5.2, -25.6, 1.1, 1.1, 0.9, 0], [-7.4, -26.2, 1.2, 1.2, 0.8, 0], [0.4, -27, 2.4, 1.2, 1.0, 0.04],
];
/** The market's stalls in the forum. */
export const FORUM_STALLS = [
  { x: 40.4, z: -14.6, w: 2.6, d: 1.4, ry: 0.1, sells: 'fish' },
  { x: 45.2, z: -15.2, w: 2.4, d: 1.3, ry: -0.06, sells: 'pots' },
  { x: 53.4, z: -12.2, w: 2.6, d: 1.4, ry: -0.2, sells: 'fruit' },
  { x: 55, z: -4.8, w: 2.4, d: 1.3, ry: -1.4, sells: 'cloth' },
];
/** The big trees whose trunks stand in the walker's way: olives, stone pines, figs. */
export const BIG_TREES = [
  { x: -46, z: 8.6, kind: 'olive' }, { x: -50, z: 18, kind: 'olive' }, { x: -40, z: 22.6, kind: 'fig' },
  { x: -56, z: 22, kind: 'olive' }, { x: -45, z: 27, kind: 'olive' }, { x: -58, z: -12, kind: 'pine' },
  { x: -36, z: 40, kind: 'olive' }, { x: -20, z: 30, kind: 'olive' }, { x: 26, z: 56, kind: 'olive' },
  { x: 34, z: 42, kind: 'olive' }, { x: 41, z: 34, kind: 'pine' }, { x: 80, z: 40, kind: 'pine' },
  { x: 82, z: 24, kind: 'olive' }, { x: 84, z: -12, kind: 'pine' }, { x: 62, z: 26, kind: 'olive' },
  { x: 2, z: 56, kind: 'fig' }, { x: -38, z: 58, kind: 'olive' }, { x: 30, z: 66, kind: 'olive' },
  { x: 74, z: -26, kind: 'pine' }, { x: -64, z: -20, kind: 'pine' },
  // stone pines on the rocks east of the forum and by the beach
  { x: 88, z: -30, kind: 'pine' }, { x: 92, z: -16, kind: 'pine' }, { x: 76, z: -38, kind: 'pine' }, { x: -60, z: -30, kind: 'pine' }, { x: 94, z: 14, kind: 'pine' },
];
/** Whether a planted tree may stand at (x, z): off the houses (m metres more), the precinct, the lanes, the race, the street, the terraces, the stream, the yard and the big trees. */
export function treeClear(x, z, m = 1.6) {
  return !HOUSES.some((h) => Math.hypot(x - h.x, z - h.z) < Math.max(h.w, h.d) / 2 + m + 1)
    && !(x > PRECINCT.x0 - 1 && x < PRECINCT.x1 + 1 && z > PRECINCT.z0 - 1 && z < PRECINCT.z1 + 1)
    && !LANES.some((l) => Math.abs(lineDistance(l.line, x, z)) < l.w / 2 + 1.5) && Math.abs(lineDistance(RACE, x, z)) > 3
    && !(z > STREET.z0 - 2 && z < STREET.z1 + 3 && x > STREET.x0 - 2 && x < STREET.x1 + 2) && !TERRACES.some((T) => x > T.x0 - 1 && x < T.x1 + 1 && z > T.z0 - 1 && z < T.z1 + 1)
    && Math.abs(lineDistance(STREAM, x, z)) > 5.5 && !(x > -9 && x < 9 && z > -16 && z < 1) && !BIG_TREES.some((t) => Math.hypot(t.x - x, t.z - z) < 6);
}
/**
 * The olives inside the walk, each {x, z, s (its size), where}: two on the slopes at each terrace's
 * ends, and the groves on the slopes at the town's edge and over the hill. Laid out here, seeded, so
 * the art draws the same trees at both qualities and every trunk has its solid.
 */
export const OLIVES = (() => {
  const r = mulberry32(2611), out = [], q = (v) => +v.toFixed(2);
  for (const T of TERRACES) for (const z of [T.z0 - 3.2, T.z1 + 3.2]) out.push({ x: q(T.x0 + 2 + r() * (T.x1 - T.x0 - 4)), z: q(z), s: 0.75, where: 'terrace' });
  for (let i = 0; i < 90; i++) {
    const zone = r();
    const [x, z] = zone < 0.35 ? [60 + r() * 34, 14 + r() * 74] : zone < 0.6 ? [-76 + r() * 50, 56 + r() * 34] : zone < 0.8 ? [20 + r() * 40, 70 + r() * 20] : [-40 + r() * 40, 74 + r() * 16];
    const s = 0.75 + r() * 0.35;
    if (!treeClear(x, z) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 6.5)) continue;
    out.push({ x: q(x), z: q(z), s: q(s), where: 'grove' });
  }
  return out;
})();
/** The cypresses inside the walk, each {x, z, h, where}: round the temple's precinct, and by the paths and the houses on the hill. */
export const CYPRESSES = (() => {
  const r = mulberry32(2612), out = [], P = PRECINCT, q = (v) => +v.toFixed(2);
  for (let i = 0; i < 14; i++) {
    const side = i % 3, t = (i + 0.5) / 14;
    const x = side === 0 ? P.x0 + 1 + t * (P.x1 - P.x0 - 2) : side === 1 ? P.x0 + 0.8 : P.x0 + 1 + t * (P.x1 - P.x0 - 2);
    const z = side === 0 ? P.z1 - 0.8 : side === 1 ? P.z0 + 2 + t * (P.z1 - P.z0 - 4) : P.z0 + 0.6;
    if (side === 2 && x > 40 && x < 70 && i % 2) continue;
    out.push({ x: q(x), z: q(z), h: q(9 + r() * 5), where: 'precinct' });
  }
  for (const [x, z, h] of [[-44, 36, 11], [-30, 58, 12], [-14, 72, 10], [20, 58, 13], [28, 44, 9], [8, 60, 11], [-46, 66, 12], [86, 6, 11], [88, 32, 12], [-60, 16, 10], [-68, 26, 11], [62, 6, 10]]) {
    const hh = h + r() * 2;
    if (treeClear(x, z, 0)) out.push({ x, z, h: q(hh), where: 'town' });
  }
  return out;
})();
/**
 * Things standing about the town that the walker bumps into, drawn by the art where they are here:
 * the cart at the forum's east edge (its shafts resting on the ground, to -z in its own frame), the
 * sundial, the well head, the votive bases round the precinct, the boats drawn up on the beach
 * ([x, z, ry, length]), the net drying on its poles, the block on its sledge in the stone yard, the
 * capital and the column base roughed out there.
 */
export const PROPS = {
  cart: { x: 58.6, z: -14.6, ry: 1.3 },
  sundial: { x: 52.6, z: -14.0 },
  well: { x: 52, z: -1.6, r: 0.6 },
  votives: [[43.4, 49.6], [49, 49.4], [64, 49.6], [68.4, 66.4]],
  boats: [[-70.6, -39.6, 0.6, 5.2], [-66.6, -38.6, 0.25, 4.6]],
  net: { x0: -64.2, x1: -59.6, z: -35.4 },
  sledge: { x: -3.2, z: -29.2 },
  capital: { x: 6.4, z: -21.4 },
  base: { x: -7.2, z: -22.8 },
};
/** The forum's statue and plane tree. */
export const STATUE = { x: 48, z: -9 };
export const PLANE = { x: 41, z: -2 };

/** The mole and its lighthouse, closing the harbour to the north-west (beyond the walk). */
export const MOLE = [[-108, -48], [-92, -76], [-66, -104], [-34, -124]];
export const LIGHTHOUSE = { x: -30, z: -127, h: 22 };
/** The aqueduct across the valley to the south-west (beyond the walk). */
export const AQUEDUCT = [[-220, 128], [-130, 112], [-70, 104], [-20, 101], [30, 104]];

const line = (pts, profile, extra = {}) => ({ kind: 'line', line: pts, profile, ...extra });

export default {
  id: 'classical',
  bounds: { x0: -80, x1: 96, z0: -45, z1: 92 },
  ground: {
    cell: 1,
    // The yard's floor held at y = 0, easing into the street and the lanes; its north wall stands over the quayside.
    flat: { x0: -9.2, x1: 9.2, z0: -15.6, z1: 2.4, blend: { x0: 5, x1: 5, z0: 6, z1: 4 } },
    features: [
      { kind: 'noise', amp: 0.22, scale: 34 },
      { kind: 'noise', amp: 0.5, scale: 140 },
      // the town rises from the waterfront to the hills in the south
      { kind: 'slope', from: [0, 0], to: [0, 92], h0: 0, h1: 5.2 },
      // the quayside falls to the quay's level
      { kind: 'slope', from: [0, -14], to: [0, -30.5], h0: 0, h1: QUAY.y },
      // the hill south-west above the race, and the rise of the temple to the south-east
      { kind: 'hill', x: -48, z: 48, r: 26, h: 5.2 },
      { kind: 'hill', x: ACROPOLIS.x, z: ACROPOLIS.z, r: ACROPOLIS.r, rz: ACROPOLIS.rz, h: ACROPOLIS.h },
      // the hills beyond the stream rise to the west, and the slopes beyond the town to the south and east
      { kind: 'slope', from: [-80, 0], to: [-150, 0], h0: 0, h1: 18 },
      { kind: 'slope', from: [0, 96], to: [0, 190], h0: 0, h1: 22 },
      { kind: 'slope', from: [98, 0], to: [180, 0], h0: 0, h1: 14 },
      // the coast: a shelving beach or a rocky shore down into the sea
      line(COAST, [[-60, -18], [-20, -7.5], [-7, -3.2], [-2.6, -1.9], [0, -1.05], [4, -0.2], [7, 0]]),
      // the stream in its bed, its banks a little raised
      line(STREAM, [[-8, 0], [-4.8, 0.16], [-3.2, -1.0], [-1.9, -1.6], [1.9, -1.6], [3.2, -1.0], [4.8, 0.16], [8, 0]]),
      // the mill race in its stone channel along the foot of the hill
      line(RACE, [[-2.6, 0], [-1.6, 0.05], [-1.1, -0.85], [1.1, -0.85], [1.6, 0.05], [2.6, 0]]),
      // the terraces, each held up by its wall on the downhill side
      ...TERRACES.map((t) => ({ kind: 'rect', ...t, blend: { x0: 0, x1: 5, z0: 5, z1: 5 } })),
      // the quay: paved, level, its face sheer into deep water
      { kind: 'rect', x0: QUAY.x0, x1: QUAY.x1, z0: QUAY.face, z1: QUAY.back, h: QUAY.y, blend: { x0: 4, x1: 5, z0: 0, z1: 6 } },
      { kind: 'rect', x0: QUAY.x0, x1: QUAY.x1, z0: -120, z1: QUAY.face - 0.02, h: -6.5, blend: { x0: 9, x1: 9, z0: 0, z1: 0 } },
      // the forum, level; the temple's precinct on the rise, level
      { kind: 'rect', x0: FORUM.x0, x1: FORUM.x1, z0: FORUM.z0, z1: FORUM.z1, h: 0.25, blend: 5 },
      { kind: 'rect', x0: PRECINCT.x0, x1: PRECINCT.x1, z0: PRECINCT.z0, z1: PRECINCT.z1, h: TEMPLE.base, blend: 8 },
      // the stoa's floor, level along the waterfront
      { kind: 'rect', x0: STOA.x0 - 0.5, x1: STOA.x1 + 0.5, z0: STOA.z0 - 0.4, z1: STOA.z1 + 0.2, h: -0.38, blend: 2.5 },
      // the main street, held level across under the yard's south wall
      { kind: 'rect', x0: -9, x1: 9, z0: 2.4, z1: 7.7, h: 0, blend: 6 },
    ],
  },
  // Two gates beside the arch back to the hall, onto the main street; a door from the portico onto the lane.
  gates: [
    { side: 'z1', at: -4.6, w: 2.2, h: 2.75 },
    { side: 'z1', at: 4.6, w: 2.2, h: 2.75 },
    { side: 'x1', at: -6.6, w: 1.3, h: 2.36 },
  ],
  solids: classicalSolids(),
  edges: classicalEdges(),
  light: {
    // Early afternoon in summer: a strong sun high in the south-west, a deep blue sky, a sea haze.
    sun: { dir: [0.5, -1, -0.45], color: '#fff0d6', intensity: 3.0 },
    hemi: { sky: '#a0c0e8', ground: '#a8906c', intensity: 0.95 },
    sky: { zenith: '#2860b4', horizon: '#bcd4e8', haze: '#dde0da', cloud: 0.08 },
    fog: { color: '#d2dade', density: 0.0019 },
    area: 'day',
  },
  far: 1600,
  people: classicalPeople(),
  views: [[0, 5.2, Math.PI], [-14, -35, 0], [30, -24, 2.4], [-60, -2, 0.4], [-58, 40, -1.4], [52, 48, 0.2], [18, 34, 3.1], [62, -30, -0.8]],
  lore: classicalLore(),
};

/**
 * Where the era lore (docs/data/lore/classical.json) is found: each sight's place (stand within r of
 * (x, z), facing `at`), and which of the people say which role's lines (core/lore.js).
 */
function classicalLore() {
  const Wh = CRANE.wheel, wine = SHIPS[1], H = HORREA, S = STOA, T = TEMPLE, M = MILL, up = SCREWS[1], F = FOUNTAIN;
  const mid = (a, b) => +((a + b) / 2).toFixed(2);
  return {
    sights: [
      // on the quay west of the crane, the wheel and its two men in front of him
      { id: 'treadwheel-crane', x: Wh.x - 4.6, z: Wh.z + 1.6, r: 4, at: [Wh.x, QUAY.y + Wh.r + 0.25, Wh.z] },
      // among the blocks and drums, between the masons
      { id: 'stone-yard', x: -1.4, z: -24.4, r: 4, at: [STONE_YARD[1][0], 1.4, STONE_YARD[1][1]] },
      // on the quay by the wine ship's gangway, her hold of amphorae before him
      { id: 'amphorae', x: wine.x + 1, z: -37.6, r: 4, at: [wine.x, QUAY.y + 0.6, wine.z] },
      // read from the quay's west end, by the landing stair: the mole and the lighthouse out across the harbour
      { id: 'mole-and-lighthouse', x: QUAY_STAIR.x0 + 4, z: QUAY.face + 2.2, r: 5, at: [LIGHTHOUSE.x, WATER_Y + LIGHTHOUSE.h, LIGHTHOUSE.z] },
      // on the street side, before the warehouse's great doorway
      { id: 'warehouse', x: mid(H.x0, H.x1), z: H.z1 + 3, r: 4, at: [mid(H.x0, H.x1), 2.6, H.z1] },
      // on the quay before the colonnade
      { id: 'stoa', x: 40, z: QUAY.back - 0.8, r: 4.5, at: [40, 2.6, S.z0 + 0.6] },
      // among the stalls, the pots stall before him
      { id: 'forum-market', x: 46.4, z: -12.2, r: 4, at: [FORUM_STALLS[1].x, 2.6, FORUM_STALLS[1].z] },
      // in the precinct, between the temple's east front and the altar
      { id: 'doric-temple', x: T.x + T.len / 2 + 3, z: T.z - 5.5, r: 4.5, at: [T.x + T.len / 2, T.base + 4, T.z] },
      // north of the mill house, by the race's tail, where the wheel shows in its pit
      { id: 'water-mill', x: -62.8, z: -1.5, r: 4.5, at: [M.wheel.x, M.wheel.z] },
      // on the lower terrace, the upper screw and its man beside him, the lower one at the terrace's edge
      { id: 'water-screws', x: -58.5, z: 43, r: 4.5, at: [mid(up.a[0], up.b[0]), mid(up.a[2], up.b[2]) + 0.6, up.a[1]] },
      // inside the bakery's mill court, through its gate
      { id: 'donkey-mills', x: BAKERY_MILLS[1][0], z: -3.4, r: 4, at: [BAKERY_MILLS[1][0], BAKERY_MILLS[1][1]] },
      // on the beach by the boats drawn up at the stream's mouth
      { id: 'fishing-boats', x: -65.4, z: -36.4, r: 4, at: [-68.6, WATER_Y + 2.6, -39.1] },
      // on the street before the fountain on the back of the arch
      { id: 'fountain-and-aqueduct', x: F.x, z: F.z + 2.1, r: 3.6, at: [F.x, 1.6, F.z - 0.45] },
    ],
    people: [
      { id: 'mason', who: 'roman', act: 'hoe', item: 'sickle' },
      { id: 'crane-treader', who: 'treader', near: [Wh.x, Wh.z, 4] },
      { id: 'screw-treader', who: 'treader' },
      { id: 'porter', who: 'roman', act: 'carry', item: 'jar' },
      { id: 'merchant', who: 'roman', act: 'stand', item: 'palette' },
      { id: 'water-carrier', who: 'stola', act: 'carry', item: 'jar' },
      { id: 'water-carrier', who: 'stola', act: 'stand', near: [F.x, F.z, 4] },
      { id: 'miller', who: 'roman', act: 'walk', item: 'sheaf' },
      { id: 'priest', who: 'roman', act: 'stand', item: 'staff', near: [ALTAR.x, ALTAR.z, 5] },
      { id: 'fisherman', who: 'sailor', act: 'sit', near: [-69.6, -36.4, 5] },
    ],
  };
}

/** A polyline moved sideways by d (+ to the right of travel). */
export function offsetLine(pts, d) {
  return pts.map(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
    return [+(x - (dz / L) * d).toFixed(2), +(z + (dx / L) * d).toFixed(2)];
  });
}
/** The part of a polyline between z = za and z = zb (it runs one way in z). */
export function clipZ(pts, za, zb) {
  const lo = Math.min(za, zb), hi = Math.max(za, zb), out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[i + 1];
    if (p[1] >= lo && p[1] <= hi) out.push(p);
    if (q) for (const zc of [za, zb]) {
      if ((p[1] - zc) * (q[1] - zc) < 0) { const t = (zc - p[1]) / (q[1] - p[1]); out.push([+(p[0] + (q[0] - p[0]) * t).toFixed(2), zc]); }
    }
  }
  return out;
}
/** The stoa's column positions along its front. */
export function stoaColumns() {
  const out = [];
  for (let x = STOA.x0 + 1.05; x < STOA.x1 - 0.8; x += STOA.step) out.push(+x.toFixed(2));
  return out;
}

function classicalEdges() {
  const out = [];
  // the quay's face (along its coping), round the landing stair, on along the rocks east of the quay
  const F = COPING.z0 + 0.15, QS = QUAY_STAIR, zs = QS.z - QS.w - 0.2;
  out.push({ line: [[-63, F], [QS.x0 - 0.2, F]], h: 8, what: 'the quay face, west' });
  out.push({ line: [[QS.x1 + 0.2, F], [QUAY.x1 + 1, F], [52, -41.4], [64, -43.9], [82, -48.2], [98, -53]], h: 8, what: 'the quay face and the shore, east' });
  out.push({ line: [[QS.x0 - 0.2, F], [QS.x0 - 0.2, zs], [QS.x1 + 0.2, zs], [QS.x1 + 0.2, F]], h: 8, what: 'the landing stair, its water side' });
  // the stream's east bank from the hills to the weir; the race's east side past the mill; its tail;
  // the stream's east bank down to its mouth; the beach's waterline round to the quay, kept a metre in
  // from where the beach meets the quay's sheer face (the 1 m height grid smears that drop, and at the
  // old line the walker could slip down it to stand under the water), and closed onto the coping's end
  out.push({ line: offsetLine(clipZ(STREAM, 96, 52.5), 4.4), what: 'the stream, above the weir' });
  out.push({ line: offsetLine(RACE.slice(0, 7), 1.5), what: 'the mill race, east side' });
  const below = offsetLine(clipZ(STREAM, -7, -34), 4.6);
  out.push({ line: [[-64, 2.5], [-63.6, -1.2], [-66.6, -4.4], [-69.4, -6.8], ...below.slice(1), [-71.2, -40.8], [-67, -40.05], [-62.5, -39.95], [-62.5, F]], what: 'the stream below the mill, the beach' });
  return out;
}

/** Something round as a solid: two squares, one turned an eighth, an octagon of inradius r. */
function round(out, x, z, r, extra) {
  for (const ry of [0, Math.PI / 4]) out.push({ x, z, w: 2 * r, d: 2 * r, ry, ...extra });
}

function classicalSolids() {
  const out = [];
  // the back of the arch back to the hall: a pier with the street fountain in front of it
  out.push({ x: 0, z: 1.65, w: 4.8, d: 0.7, h: 4.8, y: -0.4, what: 'the fountain pier' });
  for (const s of [-1, 1]) out.push({ x: s * 2.1, z: 0.75, w: 0.6, d: 1.5, h: 4.8, y: -0.4, what: 'the fountain pier, side' });
  out.push({ x: FOUNTAIN.x, z: FOUNTAIN.z, w: FOUNTAIN.w, d: FOUNTAIN.d, h: FOUNTAIN.h, what: 'the fountain basin' });
  // houses
  for (const h of HOUSES) {
    const ry = h.ry ?? 0, k = h.shop ? 0.25 : 0;
    out.push({ x: +(h.x - k * Math.sin(ry)).toFixed(3), z: +(h.z - k * Math.cos(ry)).toFixed(3), w: h.w, d: h.d + 2 * k, ry, h: h.h + 1, what: h.shop ? 'house and its shop counter' : 'house' });
  }
  // the bakery's oven house and its mill court's walls (the court is open to walk in by its gate)
  const B = BAKERY;
  // (the oven house is a shop facing the street: its counter stands half a metre out, as a house's does)
  out.push({ x: (B.x0 + B.split) / 2, z: (B.z0 + B.z1 + 0.5) / 2, w: B.split - B.x0, d: B.z1 - B.z0 + 0.5, h: B.h + 1, what: 'the bakery and its shop counter' });
  out.push({ x: (B.split + B.x1) / 2, z: B.z0 + 0.3, w: B.x1 - B.split, d: 0.6, h: B.court, what: 'the mill court wall' });
  out.push({ x: B.x1 - 0.3, z: (B.z0 + B.z1) / 2, w: 0.6, d: B.z1 - B.z0, h: B.court, what: 'the mill court wall' });
  out.push({ x: (B.split + B.gate[0]) / 2, z: B.z1 - 0.3, w: B.gate[0] - B.split, d: 0.6, h: B.court, what: 'the mill court wall' });
  out.push({ x: (B.gate[1] + B.x1) / 2, z: B.z1 - 0.3, w: B.x1 - B.gate[1], d: 0.6, h: B.court, what: 'the mill court wall' });
  for (const [x, z] of BAKERY_MILLS) out.push({ x, z, w: 1.3, d: 1.3, h: 1.8, what: 'a donkey mill' });
  // in the court: the water trough by the gate, the woodpile for the oven, the sacks of grain
  out.push({ x: B.split + 3.5, z: B.z1 - 1.6, w: 1.8, d: 0.7, h: 0.5, what: 'the bakery\'s trough' });
  out.push({ x: B.split + 1.62, z: B.z0 + 1.62, w: 0.5, d: 1.9, h: 0.55, what: 'the bakery\'s woodpile' });
  out.push({ x: B.x1 - 2.0, z: B.z0 + 1.8, w: 1.7, d: 1.6, h: 0.85, what: 'sacks of grain' });
  // the warehouse
  out.push({ x: (HORREA.x0 + HORREA.x1) / 2, z: (HORREA.z0 + HORREA.z1) / 2, w: HORREA.x1 - HORREA.x0, d: HORREA.z1 - HORREA.z0, h: HORREA.h + 1.5, what: 'the warehouse' });
  // the stoa: its back wall, its end walls, its columns (open to walk in between them)
  const S = STOA;
  out.push({ x: (S.x0 + S.x1) / 2, z: S.z1 - 0.35, w: S.x1 - S.x0, d: 0.7, h: 8, what: 'the stoa, back wall' });
  for (const x of [S.x0 + 0.35, S.x1 - 0.35]) out.push({ x, z: (S.z0 + S.z1) / 2, w: 0.7, d: S.z1 - S.z0, h: 8, what: 'the stoa, end wall' });
  for (const x of stoaColumns()) out.push({ x, z: S.z0 + 0.6, w: 0.62, d: 0.62, h: S.h + 1.2, what: 'a stoa column' });
  // its floor on its step, a little above the ground (the walker steps up onto it), and the amphorae stacked inside
  out.push({ x: (S.x0 + S.x1) / 2, z: (S.z0 + S.z1) / 2 - 0.3, w: S.x1 - S.x0 + 0.6, d: S.z1 - S.z0 + 0.6, y: S.floor - 0.6, top: S.floor, what: 'the stoa\'s floor' });
  out.push({ x: 27.95, z: S.z1 - 1.6, w: 3.6, d: 1.3, y: S.floor - 0.1, top: S.floor + 1.0, what: 'amphorae stacked in the stoa' });
  // the mill house
  out.push({ x: MILL.x, z: MILL.z, w: MILL.w, d: MILL.d, h: MILL.h + 1.5, what: 'the mill house' });
  // the screws' frames and troughs, the terraces' walls
  // (the lower screw stands in the race below its terrace's wall, out of reach; the upper one's foot
  // stands in its cistern on the lower terrace, and its man treads it a little way up)
  {
    const s = SCREWS[1];
    out.push({ x: s.a[0] - 0.1, z: s.a[1], w: 1.5, d: 1.6, h: 0.8, what: 'the upper screw\'s cistern' });
  }
  for (const s of SCREWS) out.push({ x: s.b[0] + 0.75, z: s.b[1], w: 1.0, d: 1.4, h: 0.75, what: 'a screw\'s trough' });
  for (const [k, T] of TERRACES.entries()) out.push({ x: T.x0 - 0.35, z: (T.z0 + T.z1) / 2, w: 0.7, d: T.z1 - T.z0, y: T.h - 3.6, top: T.h + 0.5, what: k ? 'the upper terrace wall' : 'the terrace wall' });
  // the quay: the crane's feet and its wheel's frame (the treaders walk inside it), mooring stones, the stair
  const Cr = CRANE, Wh = Cr.wheel;
  for (const s of [-1, 1]) out.push({ x: Cr.x + s * Cr.spread / 2, z: Cr.zFeet, w: 0.7, d: 0.7, h: 1.2, what: 'a crane foot' });
  for (const s of [-1, 1]) out.push({ x: Wh.x + s * (Wh.w / 2 + 0.12), z: Wh.z, w: 0.3, d: 2 * Wh.r + 0.4, h: 2 * Wh.r + 0.6, what: 'the treadwheel' });
  for (const s of [-1, 1]) out.push({ x: Wh.x, z: Wh.z + s * (Wh.r - 0.3), w: Wh.w, d: 0.5, h: 1.6, what: 'the treadwheel' });
  for (const x of MOORINGS) out.push({ x, z: MOOR_Z, w: 0.7, d: 0.7, y: COPING.top - 0.2, top: COPING.top + 0.7, what: 'a mooring stone' });
  const cz = (COPING.z0 + COPING.z1) / 2, cd = COPING.z1 - COPING.z0;
  out.push({ x: (QUAY.x0 - 0.5 + QUAY_STAIR.x0 - 0.2) / 2, z: cz, w: QUAY_STAIR.x0 - 0.2 - (QUAY.x0 - 0.5), d: cd, y: -6.5, top: COPING.top, what: 'the quay\'s coping' });
  out.push({ x: (QUAY_STAIR.x1 + 0.2 + QUAY.x1 + 0.5) / 2, z: cz, w: QUAY.x1 + 0.5 - (QUAY_STAIR.x1 + 0.2), d: cd, y: -6.5, top: COPING.top, what: 'the quay\'s coping' });
  for (const [x, z, w, d, h] of QUAY_STACKS) out.push({ x, z, w, d, h, what: 'stone on the quay' });
  // the wine ship's amphorae in rows on the quay, crates, sacks (as the art lays them out)
  out.push({ x: 28.84, z: -33.4, w: 3.4, d: 1.25, h: 1.0, what: 'amphorae on the quay' });
  out.push({ x: 18.6, z: -33.5, w: 1.75, d: 1.15, h: 1.0, what: 'crates on the quay' });
  out.push({ x: -25.18, z: -33.7, w: 2.25, d: 1.15, h: 0.8, what: 'sacks on the quay' });
  const QS = QUAY_STAIR;
  out.push({ x: QS.x0 - 0.3, z: QS.z - 1.6, w: 0.6, d: 2.8, y: -6.5, top: QUAY.y + 0.5, what: 'the landing stair\'s wall' });
  for (let i = 0; i < QS.steps; i++) out.push({ x: QS.x1 - QS.run * (i + 0.5), z: QS.z - 0.08 - QS.w / 2, w: QS.run, d: QS.w, y: -6.5, top: QUAY.y - QS.rise * (i + 1), what: 'a landing step' });
  // the stone yard north of the yard: blocks, drums
  for (const [x, z, w, d, h, ry] of STONE_YARD) out.push({ x, z, w, d, h, ry: ry ?? 0, what: 'stone waiting to be shipped' });
  const P = PROPS;
  out.push({ x: P.sledge.x, z: P.sledge.z, w: 1.6, d: 1.0, h: 1.1, ry: 0.04, what: 'a block on its sledge' });
  round(out, P.capital.x, P.capital.z, 0.66, { h: 0.75, what: 'a capital roughed out' });
  round(out, P.base.x, P.base.z, 0.45, { h: 0.95, what: 'a column base' });
  // the forum: the statue's base, the market stalls, the plane tree
  for (const s of FORUM_STALLS) out.push({ x: s.x, z: s.z, w: s.w, d: s.d, ry: s.ry ?? 0, h: 2.2, what: 'a market stall' });
  out.push({ x: STATUE.x, z: STATUE.z, w: 1.6, d: 1.6, h: 4.5, what: 'the statue on its base' });
  out.push({ x: PLANE.x, z: PLANE.z, w: 1.0, d: 1.0, h: 6, what: 'the plane tree' });
  // the bench round it (bumped into rather than climbed), the well head, the sundial, the cart, the amphorae by the pots stall
  round(out, PLANE.x, PLANE.z, 1.3, { h: 0.5, what: 'the bench round the plane tree' });
  round(out, P.well.x, P.well.z, P.well.r, { h: 0.9, what: 'the well head' });
  out.push({ x: P.sundial.x, z: P.sundial.z, w: 0.6, d: 0.6, h: 1.5, what: 'the sundial' });
  {
    const C = P.cart, at = (lx, lz) => [+(C.x + lx * Math.cos(C.ry) + lz * Math.sin(C.ry)).toFixed(3), +(C.z - lx * Math.sin(C.ry) + lz * Math.cos(C.ry)).toFixed(3)];
    const [bx, bz] = at(0, 0.1), [sx, sz] = at(0, -1.45);
    out.push({ x: bx, z: bz, w: 1.75, d: 2.05, ry: C.ry, h: 1.25, what: 'the cart' });
    out.push({ x: sx, z: sz, w: 0.85, d: 1.1, ry: C.ry, h: 0.75, what: 'the cart\'s shafts' });
    const st = FORUM_STALLS[1], [ax, az] = [st.x + 1.6 * Math.cos(st.ry) + 0.05 * Math.sin(st.ry), st.z - 1.6 * Math.sin(st.ry) + 0.05 * Math.cos(st.ry)];
    out.push({ x: +ax.toFixed(3), z: +az.toFixed(3), w: 0.5, d: 1.9, ry: st.ry, h: 1.0, what: 'amphorae by the pots stall' });
  }
  // the portico along the forum's west side, before the warehouse
  for (let i = 0; i < 8; i++) out.push({ x: 36.6, z: +(-18.2 + (i + 0.5) * 18.6 / 8).toFixed(3), w: 0.55, d: 0.55, h: 3.8, what: 'a portico column' });
  // the temple and its altar
  const T = TEMPLE;
  out.push({ x: T.x, z: T.z, w: T.len + 1.4, d: T.wid + 1.4, h: 12, y: T.base - 0.5, what: 'the temple' });
  out.push({ x: ALTAR.x, z: ALTAR.z, w: ALTAR.w, d: ALTAR.d, h: ALTAR.h, what: 'the altar' });
  for (const [x, z] of P.votives) out.push({ x, z, w: 0.8, d: 0.8, h: 2.8, what: 'a votive base and its bronze' });
  // the beach: the boats drawn up, the net on its poles
  for (const [x, z, ry, len] of P.boats) out.push({ x, z, w: len, d: 1.6, ry, h: 1.0, what: 'a fishing boat' });
  out.push({ x: (P.net.x0 + P.net.x1) / 2, z: P.net.z, w: P.net.x1 - P.net.x0 + 0.2, d: 0.2, h: 2.1, what: 'the net drying on its poles' });
  // trees' trunks: the big trees, the olives of the terraces and the groves, the cypresses (their foliage comes down to the ground)
  for (const t of BIG_TREES) out.push({ x: t.x, z: t.z, w: 0.7, d: 0.7, h: 3, what: t.kind });
  for (const t of OLIVES) out.push({ x: t.x, z: t.z, w: 0.7, d: 0.7, h: 3, what: 'olive' });
  for (const t of CYPRESSES) out.push({ x: t.x, z: t.z, w: 1.1, d: 1.1, h: 4, what: 'cypress' });
  return out;
}

/**
 * The people at work: masons dressing blocks in the stone yard, two men in the crane's treadwheel
 * and a man steadying the load, porters carrying amphorae from the wine ship up into the stoa,
 * sailors on the quay, a merchant with his tablets, women carrying water from the fountain, a miller
 * with a sack, men treading the screws on the hillside and gardeners hoeing the terraces, a priest
 * at the altar, a fisherman at his nets, townsfolk in the street and the market.
 * Kinds (drawn by the art): 'roman', a man in a tunic (items: jar = an amphora on the shoulder,
 * sickle = mallet and chisel, sheaf = a sack, palette = wax tablets, basket, hoe, staff); 'sailor',
 * the same in a felt cap; 'stola', a woman; 'treader', a man whose stepping is driven by his machine.
 */
function classicalPeople() {
  const out = [];
  // masons at the blocks, each bent to his work, and the master watching
  out.push({ who: 'roman', act: 'hoe', item: 'sickle', at: [-5.2, -23.1], yaw: 0.05, phase: 0.1 });
  out.push({ who: 'roman', act: 'hoe', item: 'sickle', at: [2.5, -23.4], yaw: 0.1, phase: 0.55 });
  out.push({ who: 'roman', act: 'hoe', item: 'sickle', at: [-1.6, -18.9], yaw: Math.PI, phase: 0.3 });
  out.push({ who: 'roman', act: 'stand', item: 'staff', at: [5.2, -18.6], yaw: 2.6 });
  // the crane: two men in the wheel, a man steadying the block
  out.push({ who: 'treader', act: 'stand', at: [CRANE.wheel.x - 0.36, CRANE.wheel.z], yaw: Math.PI });
  out.push({ who: 'treader', act: 'stand', at: [CRANE.wheel.x + 0.36, CRANE.wheel.z], yaw: Math.PI });
  out.push({ who: 'roman', act: 'stand', at: [-6.4, -38.4], yaw: -0.5 });
  // porters: amphorae up from the wine ship's gangway into the stoa and back for more
  const port = [[22.6, -38.6], [24.0, -34.2], [24.94, -30.2], [24.94, -26.4], [28, -24.4], [32.2, -26.4], [32.2, -30.2], [31.6, -33.6], [27.5, -38.6]];
  for (const s of [0, 14, 28]) out.push({ who: 'roman', act: 'carry', item: 'jar', path: port, loop: true, speed: 0.85, start: s, stride: 0.36 });
  // sailors on the quay: coiling a line, the master walking his ship's length, one mending a sail
  out.push({ who: 'sailor', act: 'stand', at: [18.6, -38.2], yaw: 0.6 });
  out.push({ who: 'sailor', act: 'walk', item: 'staff', path: [[-21, -37.4], [1.6, -37.6]], speed: 0.7, start: 3 });
  out.push({ who: 'sailor', act: 'sit', at: [-30.2, -37.2], yaw: -0.3 });
  // the merchant counting the amphorae
  out.push({ who: 'roman', act: 'stand', item: 'palette', at: [29.4, -35.8], yaw: 2.9, looks: { mantle: 'on', hat: 'none' }, age: 0.6 });
  // the fountain: a woman filling her jar; two carrying water home up the lanes
  out.push({ who: 'stola', act: 'stand', at: [2.2, 3.6], yaw: 0.9 });
  out.push({ who: 'stola', act: 'carry', item: 'jar', path: [[-1.6, 3.8], [-6, 4.4], [-15.8, 5.8], [-16.2, 20.2], [-18, 34]], speed: 0.8, start: 0 });
  out.push({ who: 'stola', act: 'carry', item: 'jar', path: [[2.4, 3.9], [14, 5.6], [21, 8.6], [21.6, 21], [24.4, 33]], speed: 0.85, start: 18 });
  // the miller with a sack of flour for the bakery
  out.push({ who: 'roman', act: 'walk', item: 'sheaf', path: [[-54.6, 1.4], [-48.4, 3.4], [-44, 5.2], [-30, 4.6]], speed: 0.9, start: 5 });
  // the screws' treaders, and gardeners on the terraces
  for (const s of SCREWS) out.push({ who: 'treader', act: 'stand', at: [+(s.a[0] + (s.b[0] - s.a[0]) * s.tread).toFixed(2), s.a[1]], yaw: 0 });
  out.push({ who: 'roman', act: 'hoe', item: 'hoe', at: [-58.6, 35.4], yaw: 0.4, phase: 0.2 });
  out.push({ who: 'roman', act: 'hoe', item: 'hoe', at: [-47.4, 48.6], yaw: -2.4, phase: 0.7 });
  out.push({ who: 'stola', act: 'carry', item: 'basket', path: [[-48.4, 37.6], [-48.6, 46.6], [-46, 50.2]], speed: 0.6, start: 4 });
  // the priest at the altar, a worshipper climbing to the temple
  out.push({ who: 'roman', act: 'stand', item: 'staff', at: [ALTAR.x - 2.1, ALTAR.z - 0.6], yaw: -Math.PI / 2 + 0.3, cloth: 0xf2eee4, cloth2: 0xf0ece2, looks: { mantle: 'on', hat: 'none' }, age: 0.7 });
  out.push({ who: 'stola', act: 'walk', path: [[37, 21.6], [42, 30], [45, 43], [52, 47.5], [64, 47.4]], speed: 0.6, start: 9 });
  // the fisherman at his nets on the beach, a boy with a basket of fish
  out.push({ who: 'sailor', act: 'sit', at: [-69.6, -36.4], yaw: 2.2 });
  out.push({ who: 'roman', act: 'carry', item: 'basket', path: [[-66, -37.4], [-65, -35], [-58, -32], [-46, -28], [-30, -26], [-16, -27], [-12.4, -30.6]], speed: 0.95, start: 30 });
  // townsfolk in the street and the market
  out.push({ who: 'roman', act: 'walk', path: [[-40, 5.6], [-12, 5.4], [8, 5.9], [34, 5.4], [52, 2.2]], speed: 1.0, start: 0 });
  out.push({ who: 'stola', act: 'walk', path: [[50, -4], [44, -11], [38.6, -12.6], [38.4, -3], [38, 2.6], [14, 6.0], [-8, 6.2]], speed: 0.8, start: 40 });
  out.push({ who: 'stola', act: 'stand', at: [53.8, -10.4], yaw: 2.9 });
  out.push({ who: 'roman', act: 'stand', at: [40.4, -12.6], yaw: 3.0 });
  out.push({ who: 'roman', act: 'walk', item: 'staff', path: [[11.6, -14], [11.2, -30.6], [3, -31.4], [-8, -31.6]], speed: 0.75, start: 12 });
  return out;
}
