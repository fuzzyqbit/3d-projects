// The world round the engine house, a Cornish copper and tin mine in the 1770s (Newcomen to Watt).
// Pure data and arithmetic: no drawing. The art that goes with it is docs/js/render/worlds/steam.js,
// which reads the same layout from here.
//
// The map (x east, z south; y = 0 on the engine house floor; the land falls gently north to the sea):
//   the engine house (the original room, x -7..7, z -16..0), clad in rubble stone, its bob wall on
//   the east, the great beam out over the engine shaft with its collar, bob plat and shear legs; the
//   stack against the north wall over the boiler's flue; the arch back to the hall in the south wall
//   inside a stone porch, and a door either side of it onto the mine yard; the engine pond west of it;
//   the pump's water running off down a launder into a stream, red with the mine's iron, north to
//   the cliffs;
//   east, the horse whim on its level ring, its ropes over the headframe of the whim shaft, burrows
//   (spoil heaps) round both shafts; south-east the dressing floors where the bal maidens break the
//   ore, sorted heaps, the cobbing shed, the stamps worked by an overshot wheel on a leat from the hill;
//   south-west the count house among sycamores, the smiths' and carpenters' shops on the yard; the
//   track south past them, rutted, carts on it; west along a lane the miners' cottages, their gardens
//   and the well; moorland of gorse and heather round it all, Cornish hedges round the small fields,
//   old shafts in the gorse; far off the sea cliffs to the north, a carn and other mines inland.
// Facts: docs/research/workshops-steam-and-parts.md ("The room's look") and the notes in the art module.
import { exactHeight } from '../core/terrain.js';

/** The engine house: the room and the stone round it (the shell's walls are 0.4 thick; the stone skin
 *  outside them 0.35 more), the bob wall built out on the east, the roof's ridge along x. */
export const HOUSE = { x0: -7, x1: 7, z0: -16, z1: 0, H: 11, out: 0.75, bobX: 9.3, ridge: 16.6 };
/** The porch round the back of the arch to the hall (closed: the arch's recess stands inside it). */
export const PORCH = { x: 0, w: 5.4, z0: 0.75, z1: 2.15, h: 5.3 };
/** The doors either side of the arch, through the south wall onto the yard. */
export const DOORS = [-4.6, 4.6];
/** The stack against the north wall, over the boiler's flue. */
export const STACK = { x: 1.25, z: -18.3, base: 3.0, h: 27 };
/** The engine shaft under the beam's outdoor end, its stone collar, the shear legs over it. */
export const SHAFT = { x: 10.95, z: -13, w: 2.4, d: 3.2 };
export const COLLAR = { x0: 9.5, x1: 12.7, z0: -15.0, z1: -11.0, h: 0.95 };
/** The capstan the shear legs' rope is wound on, when the pitwork is drawn. */
export const CAPSTAN = { x: 20, z: -21.5, r: 2.4 };
/** The horse whim: the horse's ring (r is the horse's walk), the whim shaft and its headframe. */
export const WHIM = { x: 42, z: 2, r: 6.2, legs: 8.2 };
export const WHIM_SHAFT = { x: 42, z: -22 };
/** The dressing floors, the cobbing shed on them and the stamps with their wheel. */
export const DRESS = { x0: 50, x1: 80, z0: 14, z1: 40 };
export const SHED = { x: 66, z: 37, w: 13, d: 4.6, h: 3.0 };
const STAMPS_X = 86;
export const STAMPS = { x: STAMPS_X, z: 27, wheel: 5.6 };
/** The ore bins west of the shed, where the dressed ore is kept by its grade. */
export const BINS = { x0: 50.5, x1: 58.5, z0: 33.2, z1: 39 };
/** The count house (two storeys, among trees), the shops on the yard, the cottages along the lane. */
export const COUNT = { x: -33, z: 22, w: 12.4, d: 7.2, ry: 0.06, h: 6.4 };
export const SHOPS = { x: -4, z: 31, w: 17, d: 6, ry: -0.04, h: 3.5 };
export const COTTAGES = [
  { x: -52, z: 63, w: 15, d: 5.6, ry: 0.03, h: 3.4, n: 3, roof: 'thatch' },
  { x: -73, z: 61, w: 6.4, d: 5.4, ry: -0.08, h: 3.2, n: 1, roof: 'slate' },
  { x: -88, z: 44, w: 6.6, d: 5.2, ry: 0.22, h: 3.1, n: 1, roof: 'thatch' },
  { x: -33, z: 70, w: 6.2, d: 5.4, ry: 0.12, h: 3.2, n: 1, roof: 'slate' },
];
export const WELL = { x: -46, z: 52 };
/** The engine pond west of the house: its water stands this far below the ground round it. */
export const POND = { x: -24, z: -5, r: 6.5, rz: 5, y: -0.55 };
/** The track up from the south to the yard and on to the floors; the lane west to the cottages. */
export const TRACK = [[-5, 112], [-7, 86], [-12, 60], [-15, 44], [-18, 22], [-13, 10], [-2, 6.5], [14, 7], [27, 11.5], [44, 15.5], [54, 22], [64, 28]];
export const LANE = [[-13, 57], [-28, 56], [-44, 57.5], [-62, 56.5], [-80, 53], [-96, 47]];
/** The pump's water: the launder from the shaft's collar, then the stream north to the sea. */
export const LAUNDER = [[12.9, -12.2], [19, -12.6]];
export const STREAM = [[19, -12.6], [26, -15.5], [33, -24], [32, -40], [38, -56], [36, -72], [42, -92]];
/** The leat along the hill to the wheel, and the tail race from it down to the stream. */
export const LEAT = [[113, 78], [106, 70], [102, 64], [101, 56], [100.5, 51]];
/** The leat's water level (it runs along the hill's contour). */
export const LEAT_Y = 6.0;
/** The launder on trestles from the leat's end to the top of the wheel. */
export const FLUME = [[100.5, 51], [93, 38], [STAMPS_X + 1.9, 28.4]];
export const TAIL = [[86, 22], [91, 8], [87, -18], [70, -46], [48, -62], [37.5, -66]];
/** Spoil heaps (burrows) round the shafts and old workings: {x, z, r, rz, h}. */
export const BURROWS = [
  { x: 14, z: -38, r: 13, rz: 10, h: 3.6 },
  { x: 60, z: -28, r: 15, rz: 12, h: 4.8 },
  { x: -46, z: -40, r: 18, rz: 13, h: 4.2 },
  { x: 102, z: -4, r: 11, rz: 14, h: 3.2 },
];
/** The coast to the north: the cliff tops (west to east). */
export const COAST = [[-900, -335], [-420, -350], [-160, -330], [60, -358], [260, -340], [520, -365], [900, -350]];
/** Old shafts on the moor, run in and fenced with a ring of stones. */
export const OLD_SHAFTS = [[-70, -18], [-62, -64], [78, -62], [-92, 2], [96, 74]];
/** Cornish hedges (stone-faced earth banks) round the small fields and the bounds: polylines. */
export const HEDGES = [
  // round the walk area, a little inside its bounds
  [[-100, -80], [-30, -82], [40, -81], [110, -80]],
  [[110, -80], [111, 10], [110, 104]],
  [[110, 104], [2, 106]],
  [[-12, 106], [-101, 104]],
  [[-101, 104], [-102, 20], [-100, -80]],
  // the cottages' fields and the crofts south-west
  [[-101, 34], [-70, 38], [-40, 41], [-21, 42]],
  [[-60, 74], [-60, 104]],
  [[-90, 76], [-20, 78]],
  [[-22, 92], [-22, 106]],
  // a field south-east of the track
  [[14, 60], [60, 58], [104, 62]],
  [[40, 60], [40, 104]],
];
/** Gateways through the hedges (gaps): [x, z] near which a hedge is broken. */
export const HEDGE_GAPS = [[-30, 40.8], [-60, 80], [-38, 77.4], [26, 59.4], [76, 59.6], [40, 84]];

const line = (pts, profile, extra = {}) => ({ kind: 'line', line: pts, profile, ...extra });

// The land before the level plots are set: rolling moor falling north to the sea, the burrows, the
// stream's bed, the leat on the hill. Each plot is then set level at the height the land has there.
const LAND = [
  { kind: 'noise', amp: 0.55, scale: 34 },
  { kind: 'noise', amp: 1.4, scale: 140 },
  { kind: 'slope', from: [0, -85], to: [0, 112], h0: -3.2, h1: 4.2 },
  { kind: 'slope', from: [-20, 0], to: [-110, 0], h0: 0, h1: 2.4 },
  // the hill to the south-east the leat runs along, and a swell to the west
  { kind: 'hill', x: 124, z: 54, r: 40, h: 14 },
  { kind: 'hill', x: -120, z: 70, r: 60, h: 4 },
  // beyond the walk area: the land falls to the cliffs and the sea to the north, rises to a carn inland
  { kind: 'slope', from: [0, -90], to: [0, -320], h0: 0, h1: -16 },
  line(COAST, [[-60, -64], [-14, -50], [-4, -14], [0, 0]]),
  { kind: 'hill', x: 420, z: 460, r: 300, h: 62 },
  { kind: 'hill', x: -380, z: 380, r: 240, h: 34 },
  { kind: 'hill', x: 640, z: -60, r: 220, h: 28 },
  ...BURROWS.map((b) => ({ kind: 'hill', ...b })),
];
const at = (x, z) => +exactHeight(LAND, x, z).toFixed(2);
// the level ring the horse walks, the dressing floors, the house plots, the yard in front of the shops
const PLOTS = [
  { kind: 'rect', x0: WHIM.x - 9, x1: WHIM.x + 9, z0: WHIM.z - 9, z1: WHIM.z + 9, h: at(WHIM.x, WHIM.z), blend: 6 },
  { kind: 'rect', x0: DRESS.x0, x1: DRESS.x1, z0: DRESS.z0, z1: DRESS.z1, h: at((DRESS.x0 + DRESS.x1) / 2, (DRESS.z0 + DRESS.z1) / 2), blend: 6 },
  { kind: 'rect', x0: COUNT.x - 9, x1: COUNT.x + 9, z0: COUNT.z - 7, z1: COUNT.z + 7, h: at(COUNT.x, COUNT.z), blend: 6 },
  { kind: 'rect', x0: SHOPS.x - 11, x1: SHOPS.x + 11, z0: SHOPS.z - 9, z1: SHOPS.z + 5, h: at(SHOPS.x, SHOPS.z), blend: 6 },
  ...COTTAGES.map((c) => ({ kind: 'rect', x0: c.x - c.w / 2 - 2, x1: c.x + c.w / 2 + 2, z0: c.z - c.d / 2 - 4, z1: c.z + c.d / 2 + 2, h: at(c.x, c.z), blend: 5 })),
  { kind: 'rect', x0: WHIM_SHAFT.x - 6, x1: WHIM_SHAFT.x + 6, z0: WHIM_SHAFT.z - 5, z1: WHIM_SHAFT.z + 6, h: at(WHIM_SHAFT.x, WHIM_SHAFT.z) + 0.6, blend: 6 },
];
/** The wheel's pit: the wheel stands in it, its floor this far down. */
export const PIT = { x0: STAMPS.x + 0.6, x1: STAMPS.x + 3.2, z0: STAMPS.z - 3.6, z1: STAMPS.z + 3.6, depth: 1.4 };
const LATE = [
  // the engine pond, dug out; the stream's bed; the leat cut along the hill; the tail race
  { kind: 'hill', x: POND.x, z: POND.z, r: POND.r + 2.2, rz: POND.rz + 2.2, h: -1.5 },
  line(STREAM, [[-3.2, 0], [-1.6, -0.45], [-0.6, -0.7], [0.6, -0.7], [1.6, -0.45], [3.2, 0]]),
  line(TAIL, [[-2.4, 0], [-1.2, -0.35], [1.2, -0.35], [2.4, 0]]),
  line(LEAT, [[-2.2, 0.25], [-1.1, 0.35], [-0.5, -0.25], [0.5, -0.25], [1.1, 0.35], [2.2, 0.25]]),
  // the track: a little worn down into the ground
  line(TRACK, [[-3.4, 0], [-2, -0.12], [2, -0.12], [3.4, 0]]),
  { kind: 'rect', x0: PIT.x0, x1: PIT.x1, z0: PIT.z0, z1: PIT.z1, h: at(STAMPS.x, STAMPS.z) - PIT.depth, blend: { x0: 0, x1: 0, z0: 0, z1: 0 } },
];
const FEATURES = [...LAND, ...PLOTS, ...LATE];
/** The ground's height before the room's own flat is set (for laying out the art). */
export const landAt = (x, z) => exactHeight(FEATURES, x, z);
/** The sea far to the north (its level), and the far scenery's places. */
export const SEA_Y = -46;
export const FAR = {
  carn: { x: 420, z: 460 },
  mines: [[330, -120, 0.9], [470, 40, 1.0], [560, -210, 0.8], [-260, 300, 0.85], [700, 160, 0.7]],
  tower: [-560, 120],
};

/** A polyline broken at the gateways near it: the runs either side of each gap. */
function broken(pts, gaps, w = 3.4) {
  const runs = [[pts[0]]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az);
    const cuts = [];
    for (const [gx, gz] of gaps) {
      const t = ((gx - ax) * (bx - ax) + (gz - az) * (bz - az)) / (L * L);
      if (t <= 0 || t >= 1) continue;
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
      if (Math.hypot(px - gx, pz - gz) < 2.5) cuts.push(t);
    }
    for (const t of cuts.sort((p, q) => p - q)) {
      const d = w / 2 / L;
      runs[runs.length - 1].push([+(ax + (bx - ax) * (t - d)).toFixed(2), +(az + (bz - az) * (t - d)).toFixed(2)]);
      runs.push([[+(ax + (bx - ax) * (t + d)).toFixed(2), +(az + (bz - az) * (t + d)).toFixed(2)]]);
    }
    runs[runs.length - 1].push(pts[i]);
  }
  return runs.filter((r) => r.length > 1);
}
/** The hedges as they are built: each run between its gateways. */
export const HEDGE_RUNS = HEDGES.flatMap((h) => broken(h, HEDGE_GAPS));

const H = HOUSE;
export default {
  id: 'steam',
  bounds: { x0: -104, x1: 113, z0: -84, z1: 108 },
  ground: {
    cell: 1,
    // the engine house's floor at y = 0, and its yard round it, easing into the land
    flat: { x0: -10, x1: 16, z0: -20, z1: 7, blend: 9 },
    features: FEATURES,
  },
  // Two doors in the south wall, either side of the arch back to the hall.
  gates: DOORS.map((at) => ({ side: 'z1', at, w: 2.0, h: 2.75 })),
  solids: [
    // the engine house's stone: the bob wall built out on the east, the porch round the arch's back
    { x: (H.x1 + 0.4 + H.bobX) / 2, z: (H.z0 + H.z1) / 2, w: H.bobX - H.x1 - 0.4, d: H.z1 - H.z0 + 2 * H.out, h: 12, y: -0.5, what: 'bob wall' },
    { x: PORCH.x, z: (PORCH.z0 + PORCH.z1) / 2 - 0.2, w: PORCH.w, d: PORCH.z1 - PORCH.z0 + 0.4, h: PORCH.h, y: -0.5, what: 'porch behind the arch' },
    { x: STACK.x, z: STACK.z, w: STACK.base, d: STACK.base, h: 12, y: -0.5, what: 'stack' },
    // the shaft's collar wall round the engine shaft, the shear legs' feet
    { x: (COLLAR.x0 + COLLAR.x1) / 2, z: (COLLAR.z0 + COLLAR.z1) / 2, w: COLLAR.x1 - COLLAR.x0, d: COLLAR.z1 - COLLAR.z0, h: COLLAR.h, what: 'engine shaft collar' },
    ...[-1, 1].map((s) => ({ x: 14.6, z: SHAFT.z + s * 2.6, w: 0.7, d: 0.7, h: 2, what: 'shear leg' })),
    { x: CAPSTAN.x, z: CAPSTAN.z, w: 1.1, d: 1.1, h: 1.6, what: 'capstan' },
    // the horse whim's post and frame, and the whim shaft's collar and headframe legs
    { x: WHIM.x, z: WHIM.z, w: 1.6, d: 1.6, h: 3, what: 'whim post' },
    ...[-1, 1].map((s) => ({ x: WHIM.x, z: WHIM.z + s * WHIM.legs, w: 0.8, d: 0.8, h: 3, what: 'whim stand leg' })),
    { x: WHIM_SHAFT.x, z: WHIM_SHAFT.z, w: 3.2, d: 3.6, h: 1.0, what: 'whim shaft collar' },
    ...[[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]].map(([dx, dz]) => ({ x: WHIM_SHAFT.x + dx, z: WHIM_SHAFT.z + dz, w: 0.5, d: 0.5, h: 3, what: 'whim headframe leg' })),
    // the dressing floor's shed, the stamps and their wheel pit
    { x: SHED.x, z: SHED.z + 0.6, w: SHED.w, d: 1.0, h: SHED.h, what: 'cobbing shed back wall' },
    ...[-1, 0, 1].map((k) => ({ x: SHED.x + k * (SHED.w / 2 - 0.3), z: SHED.z - SHED.d / 2 + 0.3, w: 0.4, d: 0.4, h: SHED.h, what: 'shed post' })),
    { x: STAMPS.x - 2.2, z: STAMPS.z, w: 4.6, d: 2.4, h: 4, what: 'stamps frame' },
    { x: (BINS.x0 + BINS.x1) / 2, z: (BINS.z0 + BINS.z1) / 2, w: BINS.x1 - BINS.x0, d: BINS.z1 - BINS.z0, h: 1.1, what: 'ore bins' },
    { x: (PIT.x0 + PIT.x1) / 2, z: STAMPS.z, w: PIT.x1 - PIT.x0 + 1.0, d: PIT.z1 - PIT.z0 + 1.0, h: 7, y: landAt(STAMPS.x, STAMPS.z) - 2, what: 'wheel pit' },
    // the houses
    { x: COUNT.x, z: COUNT.z, w: COUNT.w, d: COUNT.d, ry: COUNT.ry, h: COUNT.h, what: 'count house' },
    { x: SHOPS.x, z: SHOPS.z, w: SHOPS.w, d: SHOPS.d, ry: SHOPS.ry, h: SHOPS.h, what: 'shops' },
    ...COTTAGES.map((c) => ({ x: c.x, z: c.z, w: c.w, d: c.d, ry: c.ry, h: c.h, what: 'cottage' })),
    { x: WELL.x, z: WELL.z, w: 1.6, d: 1.6, h: 0.9, what: 'well' },
    // round the engine house (render/worlds/steam.js draws them): the coal heap by the west door (its
    // body, a little inside its foot, so its edge can be stood at), the bored elm pump trees on
    // their bearers by the east door, the stack of pitwork timbers east of the house
    { x: -11, z: 2.6, w: 3.6, d: 2.4, h: 1.0, what: 'coal heap' },
    { x: 12.8, z: 3.6, w: 4.6, d: 2.6, h: 0.9, what: 'pump trees' },
    { x: 16.25, z: -4.5, w: 1.9, d: 7.2, h: 0.8, what: 'pitwork timbers' },
  ],
  edges: [
    ...HEDGE_RUNS.map((line) => ({ line, h: 1.5, t: 1.4, what: 'hedge' })),
    // the engine pond's water's edge
    { line: ring(POND.x, POND.z, POND.r + 0.3, POND.rz + 0.3, 18), what: 'the engine pond' },
  ],
  light: {
    // A blowy afternoon off the Atlantic: the sun from the south-west through breaks in grey cloud.
    sun: { dir: [0.56, -0.84, -0.48], color: '#fff0d8', intensity: 2.7 },
    hemi: { sky: '#a6b4c2', ground: '#5a5444', intensity: 1.05 },
    sky: { zenith: '#5a7894', horizon: '#c6ccd0', haze: '#b6bcbe', ground: '#8a8c80', cloud: 0.55 },
    fog: { color: '#b0b6b8', density: 0.0036 },
    area: 'day',
  },
  far: 1600,
  people: steamPeople(),
  lore: steamLore(),
  // Places the budget test stands to look round (and the spawn).
  views: [[0, 10, 3.14], [30, 12, 1.6], [64, 24, -2.2], [-30, 32, 0.6], [-60, 50, 2.4], [24, -28, 0], [-50, -62, 0.8], [90, -40, -0.8]],
};

/** A ring of points round (x, z), radii r and rz. */
function ring(x, z, r, rz, n) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; out.push([+(x + Math.cos(a) * r).toFixed(2), +(z + Math.sin(a) * rz).toFixed(2)]); }
  return out;
}

/**
 * The people at work: miners walking up from the cottages to the whim shaft with their picks, the
 * lander at the whim shaft and the boy driving the horse, the engineman at the door, men at the shear
 * legs, the captain walking his round from the count house, bal maidens spalling and cobbing the ore
 * on the floors and carrying it to the heaps, a woman at the cottages' washing line, one fetching water.
 * The horse itself is drawn by the art module (it walks the whim's ring).
 */
function steamPeople() {
  const out = [];
  const work = [[-60, 59], [-44, 59.5], [-28, 58.5], [-14, 56], [-14, 40], [-17, 22], [-11, 9], [8, 8.6], [24, 11], [33, 8], [36, -10], [40, -17.5]];
  for (const [i, start] of [[0, 0], [1, 34], [2, 71]]) out.push({ who: 'miner', act: 'walk', item: i === 1 ? 'staff' : 'hoe', path: work, speed: 0.95 + i * 0.06, start });
  out.push({ who: 'miner', act: 'stand', at: [WHIM_SHAFT.x + 1.4, WHIM_SHAFT.z + 3.6], yaw: 2.6 });
  out.push({ who: 'miner', act: 'stand', item: 'staff', at: [WHIM.x - 2.4, WHIM.z + 0.4], yaw: -1.2 });
  out.push({ who: 'miner', act: 'stand', at: [4.6, 3.4], yaw: 0.3 });
  // two men walking the capstan round, leaning on its bars
  const cap = ring(CAPSTAN.x, CAPSTAN.z, CAPSTAN.r, CAPSTAN.r, 16).slice(0, -1).reverse();
  for (const start of [0, Math.PI * CAPSTAN.r]) out.push({ who: 'miner', act: 'haul', path: cap, loop: true, speed: 0.32, stride: 0.3, start });
  out.push({ who: 'coat', act: 'walk', item: 'staff', path: [[-30, 17.8], [-22, 12], [-6, 8.4], [20, 9.6], [40, 14.5], [52, 21], [60, 30]], speed: 0.75, start: 20 });
  // the floors: spalling the big lumps with long hammers, cobbing and bucking kneeling, carrying ore
  for (const [x, z, yaw, ph] of [[57, 20, 0.3, 0.1], [59.4, 21.6, -0.9, 0.45], [56, 23.4, 2.4, 0.8], [61.6, 19.4, 1.6, 0.3]]) out.push({ who: 'bal', act: 'hoe', item: 'hoe', at: [x, z], yaw, phase: ph });
  for (const [x, z, yaw, ph] of [[62.6, 36.0, 3.14, 0.2], [65.2, 36.1, 3.0, 0.55], [67.8, 35.9, 3.3, 0.9], [70.4, 36.0, 3.1, 0.4]]) out.push({ who: 'bal', act: 'pound', item: 'sickle', at: [x, z], yaw, phase: ph });
  out.push({ who: 'bal', act: 'walk', item: 'pot', path: [[60, 24.5], [58, 28.5], [55.5, 31.6]], speed: 0.62, start: 0 });
  out.push({ who: 'bal', act: 'walk', item: 'pot', path: [[62.4, 23.2], [60.2, 29], [57.6, 32]], speed: 0.58, start: 6 });
  out.push({ who: 'miner', act: 'hoe', item: 'hoe', at: [74.4, 18.6], yaw: 2.4, phase: 0.6 });
  // the cottages: a woman at the washing line, one carrying a pail from the well
  out.push({ who: 'gown', act: 'winnow', at: [-49, 70.2], yaw: 0.2 });
  out.push({ who: 'gown', act: 'walk', item: 'pot', path: [[WELL.x + 1.6, WELL.z + 1.2], [-47, 56.2], [-52, 58.4]], speed: 0.6, start: 3 });
  return out;
}

/**
 * Where the era lore (docs/data/lore/steam.json) is found: each sight's place (stand within r of
 * (x, z), facing `at`), and which of the people say which role's lines (core/lore.js).
 */
function steamLore() {
  const C0 = COTTAGES[0], OLD = OLD_SHAFTS[3];
  // a point h above the land at (x, z), away from the engine house's own flat yard
  const up = (x, z, h) => [x, +(landAt(x, z) + h).toFixed(2), z];
  return {
    sights: [
      // the house from the yard south-east of it, its bob wall and the beam's end over the shaft
      { id: 'the-engine-house', x: 11.5, z: 7.5, r: 4.5, at: [HOUSE.bobX + 0.4, 7, HOUSE.z1 - 4] },
      // the beam's outdoor end over the engine shaft, from by the shear legs
      { id: 'the-beam', x: 17, z: -9.5, r: 4, at: [SHAFT.x, 8.6, SHAFT.z] },
      // the coal heap by the west door, the stack rising beyond the house behind it
      { id: 'the-stack-and-coal', x: -12.5, z: 7, r: 4.5, at: [-11, 1.4, 2.6] },
      { id: 'the-engine-pond', x: POND.x + POND.r + 2.6, z: POND.z + 1.5, r: 4, at: [POND.x, 0.2, POND.z] },
      // the launder from the shaft's collar to the stream, from south of it
      { id: 'the-launder', x: 17.5, z: -16.5, r: 3.6, at: [(LAUNDER[0][0] + LAUNDER[1][0]) / 2, 0.8, (LAUNDER[0][1] + LAUNDER[1][1]) / 2] },
      { id: 'the-horse-whim', x: WHIM.x + 7.5, z: WHIM.z + 6.5, r: 4.5, at: up(WHIM.x, WHIM.z, 2.6) },
      // the burrow north of the engine shaft, from the foot of it
      { id: 'the-burrows', x: 24, z: -27, r: 5, at: [BURROWS[0].x, BURROWS[0].z] },
      { id: 'the-dressing-floors', x: 64, z: 27, r: 4.5, at: up(58.6, 21.6, 1) },
      { id: 'the-stamps', x: STAMPS.x - 6.5, z: STAMPS.z - 3, r: 4.5, at: up(STAMPS.x - 2.2, STAMPS.z, 2.5) },
      { id: 'the-count-house', x: COUNT.x, z: COUNT.z - COUNT.d / 2 - 2.5, r: 4.5, at: up(COUNT.x, COUNT.z - COUNT.d / 2 - 0.4, 2.8) },
      { id: 'the-shops', x: SHOPS.x, z: SHOPS.z - SHOPS.d / 2 - 3, r: 4.5, at: up(SHOPS.x, SHOPS.z - SHOPS.d / 2 - 0.4, 2.2) },
      { id: 'the-cottages', x: C0.x, z: C0.z - C0.d / 2 - 2, r: 4.5, at: up(C0.x, C0.z - C0.d / 2 - 0.4, 2.2) },
      // an old shaft in the west, ringed with stones, the bounds' Cornish hedge beyond it
      { id: 'the-hedges-and-old-shafts', x: OLD[0] + 5.5, z: OLD[1] + 1, r: 4.5, at: [OLD[0], OLD[1]] },
    ],
    people: [
      { id: 'lander', who: 'miner', act: 'stand', near: [WHIM_SHAFT.x, WHIM_SHAFT.z, 6] },
      { id: 'whim-boy', who: 'miner', act: 'stand', item: 'staff' },
      { id: 'engineman', who: 'miner', act: 'stand', near: [DOORS[1], HOUSE.z1 + 3.4, 3] },
      { id: 'tributer', who: 'miner', act: 'walk' },
      { id: 'capstan-man', act: 'haul' },
      { id: 'captain', who: 'coat' },
      { id: 'spalling-maiden', who: 'bal', act: 'hoe' },
      { id: 'cobbing-maiden', who: 'bal', act: 'pound' },
      { id: 'miners-wife', who: 'gown' },
    ],
  };
}
