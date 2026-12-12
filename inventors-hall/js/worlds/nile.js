// The world round the Nile yard, Egypt, about 1300 BC: the finished example for world builders
// (docs/superpowers/plans/2026-11-28-worlds.md). Pure data and arithmetic: no drawing. The art that
// goes with it is docs/js/render/worlds/nile.js, which reads the same layout from here (LAYOUT).
//
// The map (x east, z south; the river runs along the north, y = 0 at the yard):
//   the yard (the original room, x -8..8, z -14..0) on the bank, its quay over the river; its arch
//   back to the hall in the south wall, in a mud-brick gatehouse; two gates either side of it;
//   south of it the village on its low mound, lanes between the houses, granaries, a threshing floor;
//   west, the temple: its quay and landing stair, the pylon with its flagstaffs, the court and its
//   columns, the sanctuary, a mud-brick enclosure wall; the nilometer stair down to the river by it;
//   east, shadufs working on the bank, the gardens they water, then fields of barley being reaped
//   and flax, cut by dykes and channels, palms along them;
//   south and east, a canal bounds the land; beyond it the desert rises to an old pyramid under repair
//   on its plateau, a causeway climbing to it from the edge of the fields.
// Facts: docs/research/workshops-ancient.md ("The look of the room: The Nile").

/** The river, low season: the water surface and the bank's top line (west to east). */
export const WATER_Y = -1.8;
const bankZ = (x) => -15.4 + 0.9 * Math.sin(x * 0.041 + 0.6) + 0.5 * Math.sin(x * 0.113 + 2.0);
const BANK = [];
for (let x = -150; x <= 150; x += 6) BANK.push([x, +bankZ(x).toFixed(2)]);
/** The line along the water's edge the walker may not pass, from xa to xb: about 2.4 m out from the bank's top. */
const EDGE_OUT = 2.4;
function riverRun(xa, xb) {
  const xs = [xa];
  for (let x = Math.ceil(xa / 6) * 6; x < xb; x += 6) if (x > xa) xs.push(x);
  xs.push(xb);
  return xs.map((x) => [x, +(bankZ(x) - EDGE_OUT).toFixed(2)]);
}
const at = (x) => [x, +(bankZ(x) - EDGE_OUT).toFixed(2)];

/** The canal round the land's south and east, from the river round to the temple's corner. */
export const CANAL = [[97, -24], [97, 60], [88, 97], [20, 99], [-50, 98], [-92, 92], [-92, 44]];
const CANAL_Y = -1.0;

/** The temple: its axis north-south at x = -56, facing the river. */
export const TEMPLE = {
  x: -56,
  pylon: { z: -3, w: 11, gap: 3.6, d: 5, h: 13.5 },          // two towers either side of the gate
  court: { z0: 2, z1: 24, x0: -66, x1: -46, h: 7 },          // the walled court with its colonnades
  sanct: { z0: 24, z1: 40, x0: -64, x1: -48, h: 9 },          // the sanctuary, its doors shut
  wall: { x0: -86, x1: -30, z0: -6, z1: 48, t: 2.2, h: 6 },  // the mud-brick enclosure round it
  quay: { x0: -76, x1: -36, z: -15.6 },                      // the stone quay and its landing stair
};
/** The nilometer: a stair between walls down from the quay into the river. */
export const NILOMETER = { x0: -33.6, x1: -31.0, z0: -15.2, steps: 12, rise: 0.16, run: 0.6 };
/** How many of its treads stand above the low water (the rest go under it). */
export const NILOMETER_DRY = Math.floor(-WATER_Y / NILOMETER.rise);

/** The village on its mound south of the yard: house plots {x, z, w, d, ry, h}. */
export const HOUSES = [
  { x: -16.5, z: 9.5, w: 8.5, d: 7, ry: 0.06, h: 3.6 },
  { x: -5.3, z: 12.5, w: 6.4, d: 6.5, ry: -0.04, h: 3.3 },
  { x: 10.5, z: 10.5, w: 9, d: 7.5, ry: 0.1, h: 3.8 },
  { x: 21, z: 13, w: 7.5, d: 8, ry: -0.08, h: 3.4 },
  { x: -19.5, z: 21, w: 7, d: 9, ry: 0.12, h: 3.5 },
  { x: -9.5, z: 24.5, w: 9.5, d: 7.5, ry: 0.03, h: 4.2 },
  { x: 7.5, z: 23.5, w: 8, d: 8, ry: -0.11, h: 3.2 },
  { x: 19.5, z: 26.5, w: 7, d: 7, ry: 0.05, h: 3.6 },
  { x: -18, z: 34.5, w: 8, d: 7.5, ry: -0.06, h: 3.4 },
  { x: -3.5, z: 36.5, w: 7.5, d: 6.5, ry: 0.15, h: 3.0 },
  { x: 11.5, z: 37.5, w: 9, d: 8, ry: 0.0, h: 3.9 },
  { x: 25, z: 38, w: 6.5, d: 7, ry: -0.14, h: 3.3 },
  { x: -18.5, z: 45.5, w: 7.5, d: 6.5, ry: 0.08, h: 3.5 },
  { x: 2, z: 47, w: 8.5, d: 7, ry: -0.05, h: 3.4 },
];
/** Beehive granaries behind a wall, and the threshing floor. */
export const GRANARIES = { x: 31, z: 22, n: 4, r: 1.4, h: 3.2, ry: 0.1 };
export const THRESHING = { x: 36, z: 46, r: 7 };

/** Shadufs on the east bank: their pivots, each lifting into a basin on the bank top and a channel south. */
export const SHADUFS = [24, 31.5, 39].map((x, i) => ({ x, zBank: +bankZ(x).toFixed(2), i, phase: i * 2.3 }));
/** Where a shaduf's posts stand: this far out from the bank's top (on its lip); the sweep's cycle is 7 s. */
export const SHADUF_POST = -0.5, SHADUF_CYCLE = 7;
/** The gardens they water and the fields beyond: {x0, z0, x1, z1, crop} (barley being reaped, flax, onions, fallow). */
export const FIELDS = [
  { x0: 18, z0: -9, x1: 44, z1: 2, crop: 'garden' },
  { x0: 48, z0: -10, x1: 70, z1: 6, crop: 'barley' },
  { x0: 72, z0: -9, x1: 92, z1: 10, crop: 'flax' },
  { x0: 48, z0: 10, x1: 66, z1: 30, crop: 'stubble' },
  { x0: 70, z0: 14, x1: 92, z1: 36, crop: 'barley' },
  { x0: 40, z0: 58, x1: 64, z1: 90, crop: 'flax' },
  { x0: 68, z0: 42, x1: 92, z1: 64, crop: 'fallow' },
  { x0: 68, z0: 68, x1: 92, z1: 92, crop: 'barley' },
  { x0: -24, z0: 56, x1: 2, z1: 90, crop: 'barley' },
  { x0: 6, z0: 58, x1: 34, z1: 90, crop: 'stubble' },
  { x0: -60, z0: 54, x1: -30, z1: 90, crop: 'onions' },
  { x0: -86, z0: 54, x1: -64, z1: 88, crop: 'fallow' },
];
/** Irrigation channels (water a little below the ground) and the dykes between fields. */
export const CHANNELS = [
  [[24, -14], [24, 4], [46, 4], [46, 40], [67, 40]],
  [[31.5, -14], [31.5, -2]],
  [[39, -14], [39, 4]],
  [[46, 40], [46, 56], [36, 56], [36, 92]],
  [[4, 52], [-40, 52], [-62, 52]],
];
export const DYKES = [
  [[70, -12], [70, 94]],
  [[47, 8], [93, 8]],
  [[66, 40], [93, 40]],
  [[66, 66], [93, 66]],
  [[38, 57], [38, 92]],
  [[4, 56], [4, 92]],
  [[-27, 54], [-27, 92]],
  [[-62, 54], [-62, 92]],
];
/** The causeway from the edge of the fields up to the pyramid on the desert plateau, and the pyramid. */
export const PYRAMID = { x: -150, z: 300, base: 110, built: 0.52, top: 72, y: 13 };
export const CAUSEWAY = [[-58, 118], [-90, 170], [-118, 228], [-140, 262]];

/** The hauling team's round: from the temple's quay south past the enclosure, east below the village, up past the threshing floor and back along the plaza. */
export const HAUL = [[-36, -11.5], [-28.5, -9.4], [-27.2, -3], [-27, 38], [-24, 52], [-8, 55], [16, 55], [26, 59], [44, 50], [43, 30], [42, 7], [26, 5.2], [14, 4.4], [-10, 4.6], [-20, -5.5]];

const line = (pts, profile, extra = {}) => ({ kind: 'line', line: pts, profile, ...extra });

export default {
  id: 'nile',
  bounds: { x0: -88, x1: 94, z0: -24, z1: 95 },
  ground: {
    cell: 1,
    // The yard's floor held at y = 0, easing into the land on three sides; on the river side the quay drops sheer.
    flat: { x0: -9.6, x1: 9.6, z0: -14.1, z1: 2.4, blend: { x0: 7, x1: 7, z0: 0, z1: 7 } },
    features: [
      // the flood plain: very gentle rolls, falling a little toward the river
      { kind: 'noise', amp: 0.22, scale: 46 },
      { kind: 'slope', from: [0, -14], to: [0, 90], h0: -0.15, h1: 0.25 },
      // the village mound (a kom), and a low rise under the temple
      { kind: 'hill', x: 0, z: 27, r: 34, rz: 28, h: 0.9 },
      { kind: 'hill', x: -58, z: 20, r: 36, h: 0.6 },
      // the river bank: a steep silt bank down to the water and the bed beyond
      line(BANK, [[-12, -3.4], [-6, -3.0], [-3.4, -2.0], [-2.2, -1.25], [-0.7, -0.3], [0, -0.06], [0.6, 0]]),
      // the yard's quay and the temple's: deep water right up to the stone
      { kind: 'rect', x0: -13, x1: 13, z0: -60, z1: -15.0, h: -3, blend: { x0: 3.5, x1: 3.5, z0: 0, z1: 0 } },
      { kind: 'rect', x0: -76, x1: -36, z0: -60, z1: -16.1, h: -3, blend: { x0: 3.5, x1: 3.5, z0: 0, z1: 0 } },
      // the nilometer's pit: its stair stands in it (the stair's steps are solids)
      { kind: 'rect', x0: NILOMETER.x0 - 0.6, x1: NILOMETER.x1 + 0.6, z0: -60, z1: NILOMETER.z0 - 0.3, h: -3, blend: { x0: 0, x1: 0, z0: 0, z1: 0 } },
      // the temple's paved quay and court, level
      { kind: 'rect', x0: -78, x1: -34, z0: -15.5, z1: -6.5, h: 0.05, blend: 3 },
      { kind: 'rect', x0: TEMPLE.wall.x0 + 2, x1: TEMPLE.wall.x1 - 2, z0: -6, z1: TEMPLE.wall.z1 - 2, h: 0.35, blend: 3 },
      // the canal round the south and east, with its dykes
      line(CANAL, [[-7, 0], [-5.2, 0.45], [-3.8, -0.9], [-2.8, -2.1], [2.8, -2.1], [3.8, -0.9], [5.2, 0.45], [7, 0]]),
      // the irrigation channels, with little banks either side, and the dykes between fields
      ...CHANNELS.map((c) => line(c, [[-1.7, 0], [-1.05, 0.16], [-0.45, -0.32], [0.45, -0.32], [1.05, 0.16], [1.7, 0]])),
      ...DYKES.map((c) => line(c, [[-1.2, 0], [-0.3, 0.32], [0.3, 0.32], [1.2, 0]])),
      // the threshing floor: a beaten circle, a little raised
      { kind: 'hill', x: THRESHING.x, z: THRESHING.z, r: THRESHING.r + 2, h: 0.25 },
      // beyond the canal the desert rises to the plateau the pyramid stands on
      { kind: 'slope', from: [0, 104], to: [0, 210], h0: 0, h1: 11 },
      { kind: 'slope', from: [-100, 0], to: [-190, 0], h0: 0, h1: 9 },
      { kind: 'slope', from: [105, 0], to: [190, 0], h0: 0, h1: 6 },
      line(CAUSEWAY, [[-9, 0], [-4.5, 0], [-3.2, 1.6], [3.2, 1.6], [4.5, 0], [9, 0]]),
    ],
  },
  // Gates either side of the arch back to the hall, through the yard's south wall.
  gates: [
    { side: 'z1', at: -4.6, w: 2.2, h: 2.45 },
    { side: 'z1', at: 4.4, w: 2.2, h: 2.45 },
  ],
  // What stops the walker: buildings, walls, the temple, the gatehouse round the arch, trees, the shadufs.
  solids: [
    // the gatehouse behind the arch back to the hall (the arch's recess stands inside it)
    { x: 0, z: 1.65, w: 4.8, d: 0.7, h: 4.4, y: -0.4, what: 'gatehouse, back' },
    { x: -2.1, z: 0.75, w: 0.6, d: 1.5, h: 4.4, y: -0.4, what: 'gatehouse, side' },
    { x: 2.1, z: 0.75, w: 0.6, d: 1.5, h: 4.4, y: -0.4, what: 'gatehouse, side' },
    ...HOUSES.map((h) => ({ x: h.x, z: h.z, w: h.w, d: h.d, ry: h.ry, h: h.h, what: 'house' })),
    // the granaries' yard wall and the granaries
    { x: GRANARIES.x, z: GRANARIES.z, w: 4 * 3.3 + 1, d: 4.2, ry: GRANARIES.ry, h: 2.2, what: 'granaries' },
    // the temple: pylon towers, court walls, sanctuary, enclosure (the court is open to walk in)
    ...templeSolids(),
    // the shaduf posts
    ...SHADUFS.flatMap((s) => [-0.6, 0.6].map((k) => ({ x: s.x + k, z: s.zBank + SHADUF_POST, w: 0.42, d: 0.42, h: 2.2, what: 'shaduf post' }))),
  ],
  edges: [
    // the river's edge, west of the temple quay, round the quay's front, to the nilometer's walls,
    // on to the yard's quay, along its front to the yard's walls, and on east of it
    { line: [...riverRun(-100, -77.5), [-77.5, -15.2], [-35.5, -15.2], at(-35.5), at(NILOMETER.x0 - 0.5)], what: 'the river by the temple' },
    // round the yard quay's corners the edge cuts across the bank, which the quay's cut steepens and
    // deepens there, keeping the walker on ground above the water (it once ran straight out from the
    // quay's front at x = ±13.4, and beside it he waded under the water)
    { line: [at(NILOMETER.x1 + 0.5), ...riverRun(NILOMETER.x1 + 0.6, -18), [-16.2, -16.4], [-14.6, -14.7], [-13, -14.6], [-8.2, -14.6]], what: 'the river west of the yard' },
    { line: [[8.2, -14.6], [13, -14.6], [14.6, -14.7], [16.2, -16.2], ...riverRun(18, 100)], what: 'the river east of the yard' },
    { line: offsetLine(CANAL, 4.6), what: 'the canal' },
    // across the nilometer's stair where its treads go under the water: down to the water's edge, not into it
    { line: [[NILOMETER.x0 - 0.2, NILOMETER.z0 - NILOMETER.run * NILOMETER_DRY], [NILOMETER.x1 + 0.2, NILOMETER.z0 - NILOMETER.run * NILOMETER_DRY]], what: 'the water in the nilometer' },
  ],
  light: {
    // Mid-morning in the low-water season: a hard white sun high in the south-east, a pale dusty sky.
    sun: { dir: [-0.45, -1, -0.35], color: '#fff1d8', intensity: 3.4 },
    hemi: { sky: '#9ec2e8', ground: '#c8a070', intensity: 1.05 },
    sky: { zenith: '#2c62ae', horizon: '#bcd0de', haze: '#e2d6bc', cloud: 0.05 },
    fog: { color: '#d8cdb4', density: 0.0032 },
    area: 'day',
  },
  far: 1500,
  people: nilePeople(),
  lore: nileLore(),
  // Places the budget test stands to look round (and the spawn).
  views: [[0, 6, 0], [-20, 30, 1.2], [30, -8, -1.6], [60, 20, 2.4], [-56, 10, 3.14], [-56, -10, 0], [80, 80, 0.8], [-40, 70, -0.8]],
};

/**
 * The people at work: the shadufs' men, gardeners hoeing, reapers in the barley and men carrying
 * the sheaves to the threshing floor, a winnower there, women carrying water up from the river to
 * the village, a scribe at the temple gate, a woman grinding grain, and a team hauling a block of
 * limestone on its sledge round from the temple's quay, a man pouring water before the runners.
 */
function nilePeople() {
  const out = [];
  for (const s of SHADUFS) out.push({ who: 'man', act: 'shaduf', at: [s.x - 0.75, +(s.zBank + SHADUF_POST - 1.3).toFixed(2)], yaw: -0.2, phase: s.phase / SHADUF_CYCLE });
  out.push({ who: 'man', act: 'hoe', item: 'hoe', at: [21.5, -4], yaw: 0.6 }, { who: 'man', act: 'hoe', item: 'hoe', at: [35, -6.5], yaw: -2.2 });
  for (const [z, ph] of [[-7, 0.1], [-2.5, 0.5], [1.5, 0.8], [4.5, 0.3]]) out.push({ who: 'man', act: 'reap', item: 'sickle', path: [[56.5, z - 1.2], [56.5, z + 1.2]], speed: 0.12, phase: ph, stride: 0.2 });
  out.push({ who: 'man', act: 'walk', item: 'sheaf', path: [[53, 0], [47, 7], [44, 22], [40, 37], [37.5, 41]], speed: 1.0, start: 0 });
  out.push({ who: 'man', act: 'walk', item: 'sheaf', path: [[53, 0], [47, 7], [44, 22], [40, 37], [37.5, 41]], speed: 1.05, start: 30 });
  out.push({ who: 'man', act: 'winnow', item: 'fan', at: [THRESHING.x - 2.5, THRESHING.z + 0.5], yaw: 1.2 });
  const water = [[16.6, -15.2], [15, -9], [12, 2.6], [4.6, 4.4], [2.4, 18], [1.2, 30]];
  out.push({ who: 'woman', act: 'carry', item: 'jar', path: water, speed: 0.95, start: 0 });
  out.push({ who: 'woman', act: 'carry', item: 'jar', path: water, speed: 0.9, start: 21 });
  out.push({ who: 'woman', act: 'carry', item: 'basket', path: [[-10.6, 4.6], [-10.8, 17.2], [-15.2, 18.6]], speed: 0.85, start: 6 });
  out.push({ who: 'man', act: 'sit', item: 'palette', at: [TEMPLE.x + 7.4, TEMPLE.pylon.z - 7.2], yaw: 2.2 });
  out.push({ who: 'woman', act: 'grind', at: [-3.5, 29.3], yaw: 1.4 });
  out.push({ who: 'man', act: 'walk', item: 'staff', path: [[-14, 2], [-24, -6], [-36, -10]], speed: 0.8, start: 4 });
  out.push({ team: 'sledge', n: 6, speed: 0.42, loop: true, start: 40, path: HAUL });
  return out;
}

/**
 * Where the era lore (docs/data/lore/nile.json) is found: each sight's place (stand within r of
 * (x, z), facing `at`), and which of the people say which role's lines (core/lore.js).
 */
function nileLore() {
  const T = TEMPLE, P = T.pylon, N = NILOMETER, G = GRANARIES, H = THRESHING;
  return {
    sights: [
      { id: 'river-low-water', x: 15, z: -13.6, r: 4, at: [15, WATER_Y + 0.4, -21] },
      { id: 'nilometer', x: (N.x0 + N.x1) / 2, z: N.z0 - 0.4, r: 3.6, at: [(N.x0 + N.x1) / 2, -1.6, N.z0 - 4] },
      { id: 'shadufs', x: SHADUFS[1].x + 2.5, z: -11, r: 4.5, at: [SHADUFS[1].x, 2.4, SHADUFS[1].zBank - 0.5] },
      { id: 'barley-harvest', x: 47.5, z: -4.5, r: 4.5, at: [55, 0.9, -3] },
      { id: 'flax-field', x: 71.5, z: 1, r: 4.5, at: [79, 0.8, 1] },
      { id: 'dykes-and-basins', x: 44.5, z: 22, r: 4, at: [46, 0.6, 22] },
      { id: 'threshing-floor', x: H.x + 3.5, z: H.z - 3.5, r: 5, at: [H.x, 0.9, H.z] },
      { id: 'granaries', x: G.x, z: G.z + 4.6, r: 4, at: [G.x, 2.6, G.z] },
      { id: 'mud-brick-village', x: 1.6, z: 17.5, r: 4, at: [-5.3, 2.6, 12.5] },
      { id: 'temple-pylon', x: T.x, z: P.z - P.d / 2 - 7, r: 4.5, at: [T.x, 8, P.z - P.d / 2] },
      { id: 'seated-colossi', x: T.x - (P.gap / 2 + 2.7), z: P.z - P.d / 2 - 5.2, r: 3.6, at: [T.x - (P.gap / 2 + 2.7), 3.6, P.z - P.d / 2 - 2.6] },
      { id: 'gods-house', x: T.x, z: 14, r: 5, at: [T.x, 3.4, T.sanct.z0] },
      { id: 'river-boats', x: -66, z: -13.6, r: 4.5, at: [-66, WATER_Y + 1, -26] },
      { id: 'old-pyramid', x: -40, z: 88.5, r: 6, at: [PYRAMID.x, PYRAMID.y + 30, PYRAMID.z] },
    ],
    people: [
      { id: 'shaduf-man', act: 'shaduf' },
      { id: 'gardener', act: 'hoe' },
      { id: 'reaper', act: 'reap' },
      { id: 'sheaf-carrier', act: 'walk', item: 'sheaf' },
      { id: 'winnower', act: 'winnow' },
      { id: 'water-carrier', act: 'carry', item: 'jar' },
      { id: 'basket-woman', act: 'carry', item: 'basket' },
      { id: 'scribe', act: 'sit' },
      { id: 'grinding-woman', act: 'grind' },
      { id: 'traveller', act: 'walk', item: 'staff', team: false },
      { id: 'hauler', act: 'haul' },
      { id: 'water-pourer', act: 'pour' },
      { id: 'overseer', act: 'walk', item: 'staff', team: true },
    ],
  };
}

/** A polyline moved sideways by d (+ to the right of travel). */
function offsetLine(pts, d) {
  return pts.map(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
    // right of travel on the map (x right, z down) is (-dz, dx)
    return [+(x - (dz / L) * d).toFixed(2), +(z + (dx / L) * d).toFixed(2)];
  });
}

function templeSolids() {
  const T = TEMPLE, P = T.pylon, out = [];
  const tw = P.w, half = P.gap / 2 + tw / 2;
  for (const s of [-1, 1]) out.push({ x: T.x + s * half, z: P.z, w: tw, d: P.d, h: P.h, what: 'pylon tower' });
  // the gateway's lintel over the passage
  out.push({ x: T.x, z: P.z, w: P.gap, d: P.d, y: 7.5, h: 3.5, what: 'gateway lintel' });
  // the seated colossi on their plinths before the pylon, and the offering tables
  for (const s of [-1, 1]) out.push({ x: T.x + s * (P.gap / 2 + 2.7), z: P.z - P.d / 2 - 2.6, w: 2.0, d: 3.0, h: 5, what: 'colossus' });
  for (const s of [-1, 1]) out.push({ x: T.x + s * 1.0, z: P.z - P.d / 2 - 4.6, w: 1.1, d: 0.8, h: 0.85, what: 'offering table' });
  // the court's side walls and the colonnades' column rows
  const C = T.court;
  const cz0 = P.z + P.d / 2;
  for (const x of [C.x0 - 0.6, C.x1 + 0.6]) out.push({ x, z: (cz0 + C.z1) / 2, w: 1.2, d: C.z1 - cz0, h: C.h, what: 'court wall' });
  for (const x of [C.x0 + 2.6, C.x1 - 2.6]) for (let z = C.z0 + 2.4; z < C.z1 - 1; z += 3.3) out.push({ x, z, w: 1.3, d: 1.3, h: 7, what: 'column' });
  // the sanctuary, its doors shut
  const S = T.sanct;
  out.push({ x: (S.x0 + S.x1) / 2, z: (S.z0 + S.z1) / 2, w: S.x1 - S.x0, d: S.z1 - S.z0, h: S.h, what: 'sanctuary' });
  // the enclosure wall, meeting the pylon's ends on the north
  const W = T.wall, t = W.t;
  out.push({ x: W.x0 + t / 2, z: (W.z0 + W.z1) / 2, w: t, d: W.z1 - W.z0, h: W.h, what: 'enclosure wall' });
  out.push({ x: W.x1 - t / 2, z: (W.z0 + W.z1) / 2, w: t, d: W.z1 - W.z0, h: W.h, what: 'enclosure wall' });
  out.push({ x: (W.x0 + W.x1) / 2, z: W.z1 - t / 2, w: W.x1 - W.x0, d: t, h: W.h, what: 'enclosure wall' });
  const pyl0 = T.x - half - tw / 2, pyl1 = T.x + half + tw / 2;
  out.push({ x: (W.x0 + pyl0) / 2, z: W.z0 + t / 2, w: pyl0 - W.x0, d: t, h: W.h, what: 'enclosure wall' });
  out.push({ x: (pyl1 + W.x1) / 2, z: W.z0 + t / 2, w: W.x1 - pyl1, d: t, h: W.h, what: 'enclosure wall' });
  // the nilometer's side walls, standing up out of its pit
  const N = NILOMETER, len = N.steps * N.run + 1.2, zc = N.z0 - len / 2;
  for (const x of [N.x0 - 0.3, N.x1 + 0.3]) out.push({ x, z: zc, w: 0.6, d: len, y: -3.2, top: 0.9, what: 'nilometer wall' });
  out.push({ x: (N.x0 + N.x1) / 2, z: N.z0 - len - 0.3, w: N.x1 - N.x0 + 1.2, d: 0.6, y: -3.2, top: 0.9, what: 'nilometer end wall' });
  // the nilometer's stair: each step a solid whose top is the tread
  for (let i = 0; i < N.steps; i++) out.push({ x: (N.x0 + N.x1) / 2, z: N.z0 - N.run * (i + 0.5), w: N.x1 - N.x0, d: N.run, y: -3.2, top: -N.rise * (i + 1), what: 'nilometer step' });
  return out;
}
