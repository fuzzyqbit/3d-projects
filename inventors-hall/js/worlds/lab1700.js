// The world round the 1700s chemist's laboratory: an English market town on a spring morning,
// about 1775 (the age of Black, Cavendish, Priestley and Lavoisier). Pure data and arithmetic: no
// drawing. The art is docs/js/render/worlds/lab1700.js, which reads the same layout from here.
//
// The map (x east, z south; y = 0 on the lab's floor):
//   the laboratory (the original room, x -6.5..6.5, z -11..0) is the ground floor of the chemist's
//   house, a Georgian brick house of three storeys and garrets whose front looks east onto the High
//   Street. The lab's two windows are in that front; a door through its east wall opens straight
//   onto the footway, and a door through its west wall into the back yard. The arch back to the hall
//   is in the lab's south wall; outside, its back is hidden in a chimney breast on the house's flank.
//   North of the lab the house holds the hall, the stair and the chemist's shop, its bow window full
//   of show globes, his sign over the footway.
//   The back yard (west): the pump and its stone trough by the lab door, a water butt, the coal and
//   charcoal bays, the furnace shed with its own stack and a fire in it, casks and carboys, herb beds,
//   an apple tree, a line of washing, the privy. A cobbled passage south of the house joins the
//   yard to the street through a pair of gates.
//   The High Street runs north to south past the house: a cobbled carriageway with a kennel down its
//   middle, flagged footways behind kerbs and posts, terraces of brick, rendered and older timber-
//   framed houses, shop fronts and signs, oil lamps on brackets (unlit: it is morning). Opposite,
//   it opens into the market place: stalls under awnings, the market house on its open arcade with a
//   clock in its cupola, the town pump and trough, carts and a carrier's waggon, and on the far side
//   the Swan, a coaching inn with its carriage arch and its sign. North, the street ends at the
//   churchyard wall below the parish church's tower; south, at the turnpike gate and its tollhouse,
//   with the road going on between hedges into the country.
// Period: no gas, no plate glass, no cast-iron gutters; sash windows of small crown-glass panes,
// bricked-up windows (the window tax, 1696-1851), hanging signs (still allowed outside London),
// oil lamps (trimmed by day, lit at dusk). People in coats, waistcoats and three-cornered hats,
// gowns, aprons and caps.

/** The chemist's house round the lab: its front faces east onto the street. */
export const HOUSE = {
  x0: -7.02, x1: 7.02, z0: -17.9, z1: 0.52,       // the outside of its walls (the lab's shell walls are 0.4 thick)
  front: 7.02,                                     // the street front's face
  eaves: 11.6, parapet: 12.4,                      // the top of the front wall and of its parapet
  floors: [0, 4.8, 8.6],                           // ground (the lab), first, second floor levels
  bays: [-2.6, -5.6, -8.6, -11.6, -14.6],          // the window bays of the upper floors (z)
};
/** The lab's doors (gates through its walls): east onto the footway, west into the yard. */
export const DOORS = { east: { side: 'x1', at: -1.2, w: 1.1, h: 2.45 }, west: { side: 'x0', at: -5.8, w: 1.1, h: 2.45 } };
/** The chimney breast on the house's south flank, round the back of the arch to the hall. */
export const STORE = { x0: -2.3, x1: 2.3, z0: 0.52, z1: 1.95, h: 5.2 };

/** The street: frontages, kerbs and the kennel; the market place opening off its east side. */
export const STREET = { z0: -101, z1: 97, west: 7.0, east: 25.0, kerbW: 9.4, kerbE: 22.6, kennel: 16.0 };
export const SQUARE = { x0: 25, x1: 44, z0: -38, z1: 16 };
/** The market house: an open arcade below, a room above, a cupola with a clock. */
export const MARKET_HOUSE = { x0: 30.0, x1: 39.0, z0: -18.5, z1: -6.5, arcade: 3.6, top: 7.4 };
/** The town pump and its horse trough in the market place. */
export const TOWN_PUMP = { x: 29.2, z: 9.0 };
/** The churchyard wall across the north end, the church beyond; the turnpike across the south end. */
export const CHURCH = { wallZ: -100.0, x: 16, tower: { z: -107, w: 6.4, h: 24 }, nave: { z0: -110.2, z1: -136, w: 9, aisle: 5 } };
export const TURNPIKE = { z: 95.6, x0: 9.2, x1: 22.8, house: { x0: 1.2, x1: 7.6, z0: 88.5, z1: 95.0 } };

/** The back yard and what is in it. */
export const YARD = { x0: -24, x1: -7.02, z0: -18, z1: 5.0, wallH: 2.5 };
export const PASSAGE = { x0: -7.02, x1: 7.3, z0: 0.52, z1: 5.0 };
export const PUMP = { x: -7.45, z: -8.6 };                           // the yard pump, its back to the house wall
export const TROUGH = { x: -8.35, z: -8.6, w: 0.75, d: 1.5 };       // its stone trough
export const BUTT = { x: -7.55, z: -0.4 };                           // the water butt under the downpipe
export const COAL = { x0: -23.6, x1: -14.0, z0: -17.6, z1: -14.6 };
export const SHED = { x0: -23.6, x1: -19.6, z0: -12.0, z1: -4.0, back: 3.9, front: 2.7 };
export const FURNACE = { x: -22.2, z: -8.0, w: 1.6, d: 1.4, h: 1.25 };
export const PRIVY = { x0: -23.6, x1: -21.6, z0: 2.6, z1: 4.6 };
export const BEDS = [
  { x0: -18.5, x1: -14.5, z0: -2.4, z1: -0.8 },
  { x0: -18.5, x1: -14.5, z0: 0.6, z1: 2.2 },
  { x0: -12.8, x1: -10.2, z0: 0.6, z1: 3.8 },
];
export const APPLE = { x: -20.8, z: -1.0 };
export const LINE = [[-20.6, 3.7], [-12.6, 3.7]];                   // the washing line's posts
export const CASKS = [{ x: -12.0, z: -16.6, w: 2.6, d: 1.6 }, { x: -9.0, z: 3.6, w: 2.4, d: 1.4 }, { x: -4.2, z: 4.1, w: 1.6, d: 1.0 }];

// ── The terraces. A plot is a house: {x0, x1, z0, z1} its footprint, face (the way its front looks:
// 'E', 'W', 'S', 'N'), a..b its run along the front, front (the front's line), h (its eaves),
// storeys, style ('brick' | 'render' | 'timber'), roof ('parapet' | 'eaves' | 'gable'), shop (a
// shop's trade or null), door (where its door is along the run), seed.
const lcg = (seed) => { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
const TRADES = ['grocer', 'draper', 'baker', 'books'];
/** A terrace of plots along a front, from a to b (along its run), each about `depth` deep. */
function terrace(face, front, a, b, seed, { depth = [11, 14], widths = [6.4, 10.5], shops = 0.35, fixed = [] } = {}) {
  const r = lcg(seed), out = [];
  let at = a;
  while (b - at > 0.5) {
    let w = widths[0] + r() * (widths[1] - widths[0]);
    if (b - at - w < widths[0]) w = b - at; // the last one takes what is left
    const k = r(), style = k < 0.52 ? 'brick' : k < 0.78 ? 'render' : 'timber';
    const storeys = style === 'timber' ? 2 + (r() < 0.4 ? 1 : 0) : 2 + (r() < 0.62 ? 1 : 0);
    const h = storeys === 3 ? 9.6 + r() * 1.4 : 6.4 + r() * 1.0;
    const roof = style === 'timber' ? (r() < 0.6 ? 'gable' : 'eaves') : storeys === 3 && r() < 0.6 ? 'parapet' : 'eaves';
    const d = depth[0] + r() * (depth[1] - depth[0]), set = r() < 0.4 ? r() * 0.35 : 0;
    const shop = r() < shops ? TRADES[Math.floor(r() * TRADES.length)] : null;
    const door = at + w / 2 + (r() - 0.5) * w * 0.4;
    out.push({ face, a: at, b: at + w, front: face === 'E' || face === 'S' ? front - set : front + set, depth: d, h, storeys, style, roof, shop, door, seed: Math.floor(r() * 1e6) });
    at += w;
  }
  for (const f of fixed) Object.assign(out[f.i], f.set);
  return out.map(footprint);
}
/** A plot's footprint from its front and run. */
function footprint(p) {
  if (p.face === 'E') return { ...p, x0: p.front - p.depth, x1: p.front, z0: p.a, z1: p.b };
  if (p.face === 'W') return { ...p, x0: p.front, x1: p.front + p.depth, z0: p.a, z1: p.b };
  if (p.face === 'S') return { ...p, x0: p.a, x1: p.b, z0: p.front - p.depth, z1: p.front };
  return { ...p, x0: p.a, x1: p.b, z0: p.front, z1: p.front + p.depth };
}
/** Where a point a little in front of a plot's front is, by its run (u) and its distance out (v). */
export function plotAt(p, u, v) {
  if (p.face === 'E') return [p.front + v, u];
  if (p.face === 'W') return [p.front - v, u];
  if (p.face === 'S') return [u, p.front + v];
  return [u, p.front - v];
}
/** Where a plot's shop window stands along its run (the other side of the door from the middle). */
export const shopAt = (p) => (p.door > (p.a + p.b) / 2 ? p.a + (p.b - p.a) * 0.3 : p.b - (p.b - p.a) * 0.3);

/** Every house round the street and the market place but the chemist's own and the inn. */
export const PLOTS = [
  // the west side, north of the chemist's house and south of the passage
  ...terrace('E', STREET.west, -101, HOUSE.z0, 1771, { fixed: [{ i: 2, set: { shop: 'books' } }] }),
  ...terrace('E', STREET.west, PASSAGE.z1, 88.5, 1772, { depth: [12, 13], fixed: [{ i: 0, set: { style: 'brick', storeys: 3, h: 10.4, roof: 'parapet', shop: null } }] }),
  // the east side, north and south of the market place
  ...terrace('W', STREET.east, -101, -50, 1773, { fixed: [{ i: 1, set: { shop: 'grocer' } }] }),
  ...terrace('W', STREET.east, 28, 91, 1774),
  // the market place's north side (facing south), its east side either side of the inn, its south side
  ...terrace('S', SQUARE.z0, STREET.east, 57, 1775, { depth: [11.5, 12], fixed: [{ i: 0, set: { shop: 'draper' } }] }),
  ...terrace('W', SQUARE.x1, SQUARE.z0, -29.5, 1776, { widths: [8.5, 8.5] }),
  ...terrace('W', SQUARE.x1, -6.5, SQUARE.z1, 1777, { widths: [7, 11.5], fixed: [{ i: 0, set: { shop: 'baker' } }] }),
  ...terrace('N', SQUARE.z1, STREET.east, 57, 1778, { depth: [11.5, 12] }),
];
/** The Swan: a coaching inn of three storeys, seven bays, its carriage arch in the middle. */
export const INN = { x0: SQUARE.x1, x1: SQUARE.x1 + 15, z0: -29.5, z1: -6.5, h: 11.2, arch: { z: -18, w: 3.4, h: 4.4 } };

/** Market stalls: {x, z, ry, w, d, goods}. In its own frame the trader stands at +z, the buyers at -z. */
export const STALLS = [
  { x: 27.6, z: -32.0, ry: Math.PI / 2, goods: 'greens' },
  { x: 27.6, z: -27.4, ry: Math.PI / 2, goods: 'apples' },
  { x: 27.6, z: -22.8, ry: Math.PI / 2, goods: 'pots' },
  { x: 33.0, z: -29.0, ry: 0, goods: 'cheese' },
  { x: 37.4, z: -29.0, ry: 0, goods: 'bread' },
  { x: 41.4, z: -22.0, ry: Math.PI / 2, goods: 'cloth' },
  { x: 41.4, z: -2.6, ry: Math.PI / 2, goods: 'baskets' },
  { x: 34.0, z: 2.2, ry: Math.PI, goods: 'eggs' },
  { x: 38.4, z: 2.2, ry: Math.PI, goods: 'greens' },
  { x: 27.6, z: -2.0, ry: Math.PI / 2, goods: 'fish' },
].map((s) => ({ w: 2.3, d: 1.0, ...s }));
/** Carts and the like, standing: {x, z, ry, kind}. In its own frame the shafts point -z. */
export const CARTS = [
  { x: 20.6, z: -44.0, ry: 0.06, kind: 'cart' },
  { x: 40.5, z: 11.0, ry: Math.PI * 0.62, kind: 'cart' },
  { x: 42.0, z: -14.5, ry: Math.PI, kind: 'waggon' },
  { x: 15.6, z: 30.0, ry: Math.PI + 0.05, kind: 'cart' },
  { x: 5.0, z: 4.0, ry: -Math.PI / 2 + 0.25, kind: 'barrow' },
  { x: 26.6, z: -12.0, ry: 0.5, kind: 'handcart' },
  { x: 42.6, z: -27.0, ry: 0, kind: 'chair' },
];
const CART_SIZE = { cart: [1.9, 4.2, 1.4], waggon: [2.3, 6.6, 3.2], barrow: [0.7, 1.5, 0.8], handcart: [1.2, 2.2, 1.0], chair: [0.8, 1.0, 1.7] };
/** The oil lamps: on iron brackets off the fronts ({x, z, face}) and on posts in the market place. */
export const LAMPS = [
  ...[-82, -58, -36, 9, 34, 58, 80].map((z) => ({ x: STREET.west, z, face: 'E' })),
  ...[-90, -66, -45, 40, 64, 86].map((z) => ({ x: STREET.east, z, face: 'W' })),
  ...[[30.5, -36.2], [42.6, -4.8], [26.2, 14.4]].map(([x, z]) => ({ x, z, face: 'post' })),
];
/** Posts along the footways' kerbs where carts come close: [x, z]. */
export const POSTS = [
  ...[-30, -26, -22, -9, -5, 6, 10, 14].map((z) => [STREET.kerbW + 0.25, z]),
  ...[-70, -66, -62, 44, 48, 52].map((z) => [STREET.kerbE - 0.25, z]),
];

const S = STREET;
export default {
  id: 'lab1700',
  bounds: { x0: YARD.x0, x1: SQUARE.x1 + 0.5, z0: CHURCH.wallZ - 0.6, z1: TURNPIKE.z + 1.2 },
  ground: {
    cell: 1,
    // the lab's floor and its doorsteps held at y = 0, easing out over the yard and onto the footway
    flat: { x0: -10.5, x1: 7.4, z0: -13, z1: 1.5, blend: { x0: 5, x1: 0.8, z0: 4, z1: 3 } },
    features: [
      { kind: 'noise', amp: 0.06, scale: 21 },
      // the street falls gently to the south and rises to the church
      { kind: 'slope', from: [0, -100], to: [0, 96], h0: 1.2, h1: -1.5 },
      // the carriageway's camber down to the kennel in its middle, and the footways up on their kerbs
      { kind: 'line', line: [[S.kennel, 130], [S.kennel, -130]], profile: [[-9.5, 0.12], [-6.95, 0.12], [-6.3, -0.03], [-4.5, 0.04], [-0.9, 0.0], [0, -0.07], [0.9, 0.0], [4.5, 0.04], [6.3, -0.03], [6.95, 0.12], [9.5, 0.12]] },
      // the market place: nearly level, a little crowned
      { kind: 'hill', x: 34, z: -12, r: 22, rz: 30, h: 0.18 },
      // the yard: level, a little lower than the floor, falling to a drain by the pump
      { kind: 'rect', x0: YARD.x0 - 2, x1: YARD.x1, z0: YARD.z0 - 2, z1: YARD.z1 + 2, h: -0.08, blend: { x0: 0, x1: 3, z0: 0, z1: 0 } },
      { kind: 'hill', x: -12, z: -6, r: 7, h: -0.06 },
    ],
  },
  gates: [DOORS.east, DOORS.west],
  solids: [
    // the chemist's house north of the lab (hall, stair and shop), its doorstep, the shop's bow window
    { x: (HOUSE.x0 + HOUSE.x1) / 2, z: (HOUSE.z0 - 11.4) / 2, w: HOUSE.x1 - HOUSE.x0, d: -11.4 - HOUSE.z0, h: 12, what: 'the chemist\'s house' },
    { x: HOUSE.front + 0.45, z: -11.6, w: 0.9, d: 2.0, h: 0.22, what: 'the front step' },
    { x: HOUSE.front + 0.3, z: -14.6, w: 0.62, d: 2.4, h: 3.4, what: 'the shop\'s bow window' },
    // the store round the back of the arch
    { x: (STORE.x0 + STORE.x1) / 2, z: (STORE.z0 + STORE.z1) / 2, w: STORE.x1 - STORE.x0, d: STORE.z1 - STORE.z0, h: STORE.h, what: 'the chimney breast behind the arch' },
    // the yard: its walls, the passage gate's piers, the pump and trough, the butt, the coal bays,
    // the furnace shed and its furnace, the privy, the casks, the apple tree, the washing posts
    { x: YARD.x0 - 0.2, z: (YARD.z0 + YARD.z1) / 2, w: 0.45, d: YARD.z1 - YARD.z0 + 0.4, h: 2.6, what: 'the yard wall' },
    { x: (YARD.x0 + HOUSE.x0) / 2, z: YARD.z0 - 0.2, w: HOUSE.x0 - YARD.x0 + 0.4, d: 0.45, h: 2.6, what: 'the yard wall' },
    { x: (YARD.x0 - 2.0) / 2, z: YARD.z1 + 0.2, w: -2.0 - YARD.x0 + 0.4, d: 0.45, h: 2.6, what: 'the yard wall' },
    ...[0.83, 4.69].map((z) => ({ x: PASSAGE.x1 - 0.1, z, w: 0.62, d: 0.62, h: 2.9, what: 'a gate pier' })),
    { x: PUMP.x, z: PUMP.z, w: 0.6, d: 0.6, h: 2.0, what: 'the pump' },
    { x: TROUGH.x, z: TROUGH.z, w: TROUGH.w, d: TROUGH.d, h: 0.62, what: 'the trough' },
    { x: BUTT.x, z: BUTT.z, w: 0.9, d: 0.9, h: 1.1, what: 'the water butt' },
    ...[0, 1, 2, 3].map((i) => ({ x: COAL.x0 + i * (COAL.x1 - COAL.x0) / 3, z: (COAL.z0 + COAL.z1) / 2 - 0.2, w: 0.36, d: COAL.z1 - COAL.z0 + 0.4, h: 1.5, what: 'a coal bay wall' })),
    { x: (COAL.x0 + COAL.x1) / 2, z: (COAL.z0 + COAL.z1) / 2 - 0.5, w: COAL.x1 - COAL.x0, d: 2.2, h: 0.7, what: 'the coal' },
    { x: (SHED.x0 + SHED.x1) / 2, z: SHED.z0 - 0.15, w: SHED.x1 - SHED.x0, d: 0.36, h: 3.4, what: 'the shed\'s end wall' },
    { x: (SHED.x0 + SHED.x1) / 2, z: SHED.z1 + 0.15, w: SHED.x1 - SHED.x0, d: 0.36, h: 3.4, what: 'the shed\'s end wall' },
    { x: SHED.x1 - 0.1, z: -9.6, w: 0.2, d: 0.2, h: 2.7, what: 'the shed\'s post' },
    { x: SHED.x1 - 0.1, z: -6.4, w: 0.2, d: 0.2, h: 2.7, what: 'the shed\'s post' },
    { x: FURNACE.x, z: FURNACE.z, w: FURNACE.w, d: FURNACE.d, h: FURNACE.h, what: 'the yard furnace' },
    { x: -22.9, z: -10.9, w: 1.1, d: 1.4, h: 0.9, what: 'the sand and the crucibles' },
    { x: -22.6, z: -5.0, w: 1.6, d: 0.8, h: 0.9, what: 'the shed\'s bench' },
    { x: (PRIVY.x0 + PRIVY.x1) / 2, z: (PRIVY.z0 + PRIVY.z1) / 2, w: PRIVY.x1 - PRIVY.x0, d: PRIVY.z1 - PRIVY.z0, h: 2.4, what: 'the privy' },
    ...CASKS.map((c) => ({ ...c, h: 1.15, what: 'casks' })),
    ...BEDS.map((b) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, w: b.x1 - b.x0, d: b.z1 - b.z0, y: -0.4, top: 0.12, what: 'a herb bed' })),
    { x: APPLE.x, z: APPLE.z, w: 0.5, d: 0.5, h: 2.5, what: 'the apple tree' },
    ...LINE.map(([x, z]) => ({ x, z, w: 0.22, d: 0.22, h: 2.4, what: 'a washing post' })),
    // the houses round the street and the market place, and the inn
    ...PLOTS.map((p) => ({ x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, w: p.x1 - p.x0, d: p.z1 - p.z0, h: p.h, what: 'a house' })),
    { x: (INN.x0 + INN.x1) / 2, z: (INN.z0 + INN.z1) / 2, w: INN.x1 - INN.x0, d: INN.z1 - INN.z0, h: INN.h, what: 'the Swan' },
    // the houses' doorsteps (low: walked over) and their shops' bow windows
    ...PLOTS.flatMap(stepsOf),
    // the market house's piers and its room; the town pump and trough; the stalls; the carts
    ...marketHouseSolids(),
    { x: TOWN_PUMP.x, z: TOWN_PUMP.z, w: 0.7, d: 0.7, h: 2.3, what: 'the town pump' },
    { x: TOWN_PUMP.x + 1.5, z: TOWN_PUMP.z, w: 2.4, d: 0.9, h: 0.75, what: 'the horse trough' },
    ...STALLS.map((s) => { const along = Math.abs(Math.cos(s.ry)) > 0.5; return { x: s.x, z: s.z, w: along ? s.w : s.d, d: along ? s.d : s.w, h: 1.0, what: `a stall (${s.goods})` }; }),
    ...CARTS.map((c) => { const [w, d, h] = CART_SIZE[c.kind]; return { x: c.x, z: c.z, w, d, ry: c.ry, h, what: `a ${c.kind}` }; }),
    { x: 43.3, z: -9.4, w: 1.4, d: 1.0, h: 0.75, what: 'the inn\'s mounting block' },
    // lamp posts and the posts along the kerbs
    ...LAMPS.filter((l) => l.face === 'post').map((l) => ({ x: l.x, z: l.z, w: 0.26, d: 0.26, h: 3.4, what: 'a lamp post' })),
    ...POSTS.map(([x, z]) => ({ x, z, w: 0.24, d: 0.24, h: 1.0, what: 'a post' })),
    // the north end: the churchyard wall, its gates shut; the south end: the turnpike gate and its house
    { x: (S.west + S.east) / 2, z: CHURCH.wallZ - 0.25, w: S.east - S.west + 4, d: 0.6, h: 1.5, what: 'the churchyard wall' },
    { x: (TURNPIKE.house.x0 + TURNPIKE.house.x1 + 0.85) / 2, z: (TURNPIKE.house.z0 + TURNPIKE.house.z1) / 2, w: TURNPIKE.house.x1 + 0.85 - TURNPIKE.house.x0, d: TURNPIKE.house.z1 - TURNPIKE.house.z0, h: 3.4, what: 'the tollhouse' },
    { x: (TURNPIKE.house.x1 + S.east + 4) / 2, z: TURNPIKE.z, w: S.east + 4 - TURNPIKE.house.x1, d: 0.3, h: 1.4, what: 'the turnpike gate' },
  ],
  edges: [
    // the end of the town by the turnpike: a hedge east of the road, a garden fence west of the tollhouse
    { line: [[S.east, 91], [S.east + 4, 91], [S.east + 4, TURNPIKE.z + 1.4]], what: 'the hedge by the turnpike' },
    { line: [[TURNPIKE.house.x0, TURNPIKE.house.z1], [TURNPIKE.house.x0, TURNPIKE.z + 1.4]], what: 'the tollhouse\'s fence' },
  ],
  light: {
    // A spring morning about eight o'clock: a low, warm sun in the east-south-east, a pale sky,
    // the town's chimneys just lit, a little haze of coal smoke and mist.
    sun: { dir: [-0.8, -0.52, -0.3], color: '#ffe2b6', intensity: 3.1 },
    hemi: { sky: '#a6bedb', ground: '#857260', intensity: 1.0 },
    sky: { zenith: '#4c79b6', horizon: '#d3d9dc', haze: '#e9dfcf', cloud: 0.3 },
    fog: { color: '#d2d2cc', density: 0.0043 },
    shadowHeight: 18,
    area: 'day',
  },
  far: 1200,
  people: townPeople(),
  lore: townLore(),
  views: [[16, -6, 0], [-15, -6, 1.2], [3, 3, 1.57], [34, -24, 2.4], [16, -82, 0], [16, 80, 3.14], [34, 8, -0.9], [16, 40, 1.0]],
};

/** A house's doorstep (low, walked over) and its shop's bow window: solids. */
function stepsOf(p) {
  const out = [], along = p.face === 'E' || p.face === 'W';
  const put = (u, v, du, dv, extra) => { const [x, z] = plotAt(p, u, v); out.push({ x, z, w: along ? dv : du, d: along ? du : dv, ...extra }); };
  put(p.door, 0.3, 1.5, 0.6, { h: 0.3, what: 'a doorstep' });
  if (p.shop) put(shopAt(p), 0.25, Math.min(2.6, (p.b - p.a) * 0.42), 0.5, { h: 3.0, what: 'a shop window' });
  return out;
}

function marketHouseSolids() {
  const M = MARKET_HOUSE, out = [];
  // the piers of the open arcade: four along each long side, one more in the middle of each end
  for (let i = 0; i < 4; i++) for (const x of [M.x0 + 0.4, M.x1 - 0.4]) out.push({ x, z: M.z0 + 0.4 + i * (M.z1 - M.z0 - 0.8) / 3, w: 0.8, d: 0.8, h: M.arcade + 0.5, what: 'a pier of the market house' });
  for (const z of [M.z0 + 0.4, M.z1 - 0.4]) out.push({ x: (M.x0 + M.x1) / 2, z, w: 0.8, d: 0.8, h: M.arcade + 0.5, what: 'a pier of the market house' });
  // the room above, carried on the piers (high: walked under)
  out.push({ x: (M.x0 + M.x1) / 2, z: (M.z0 + M.z1) / 2, w: M.x1 - M.x0, d: M.z1 - M.z0, y: M.arcade, h: M.top - M.arcade + 3, what: 'the market room' });
  return out;
}

/**
 * The people of the town at their morning's work: the maid at the yard pump, the chemist's man raking
 * the furnace and another carrying charcoal to it; in the street and the market place traders at
 * their stalls, market women with baskets, a porter with a sack, gentlemen talking under the market
 * house, the beadle with his staff, a crossing sweeper, the carrier by his waggon, the ostler.
 * who: the figures this world builds (render/worlds/lab1700.js): gent, workman, porter, maid, market.
 */
function townPeople() {
  const out = [];
  // the yard (the people who say a lore role of their own carry `talk`; see townLore)
  out.push({ who: 'maid', act: 'hoe', at: [PUMP.x - 0.2, PUMP.z - 1.25], yaw: Math.PI, phase: 0.1, cloth: 0x5a6a8a, talk: 'yard-maid' });
  out.push({ who: 'workman', act: 'hoe', item: 'hoe', at: [SHED.x1 - 0.9, FURNACE.z + 0.1], yaw: Math.PI / 2, phase: 0.4, cloth: 0x6a5a48, talk: 'chemists-man' });
  out.push({ who: 'porter', act: 'walk', path: [[-17.0, -13.4], [-16.0, -10.0], [-18.6, -8.0]], speed: 0.6, start: 2, cloth: 0x5a5046, talk: 'charcoal-porter' });
  // walking the street and the market place
  out.push({ who: 'gent', act: 'walk', item: 'staff', path: [[11.2, -96], [11.2, -60], [10.6, -40], [11.0, -20], [11.4, 20], [11.0, 84]], speed: 1.05, start: 30, cloth: 0x3a3a52 });
  out.push({ who: 'market', act: 'carry', item: 'basket', path: [[23.4, 86], [23.6, 50], [23.4, 20], [25.5, 13.0], [27.5, 6.0], [31.0, -1.0], [32.5, -6.6], [32.5, -18.6], [32.5, -24.0], [29.5, -35.0], [24.2, -37.2], [23.6, -94]], speed: 0.9, start: 10, cloth: 0x7a4a3a });
  out.push({ who: 'market', act: 'carry', item: 'basket', path: [[8.2, 80], [8.3, 30], [8.4, 8.5], [12.5, 4.0], [13.0, -3.0], [8.3, -22], [8.2, -90]], speed: 0.85, start: 70, cloth: 0x4a5a3a });
  out.push({ who: 'porter', act: 'walk', path: [[43.4, -19.5], [40.0, -21.0], [29.0, -21.5], [24.0, -12.0], [12.0, -3.0], [8.5, -3.0], [8.4, -9.4]], speed: 0.75, start: 0, cloth: 0x6a5a40 });
  out.push({ who: 'maid', act: 'walk', item: 'pot', path: [[8.4, 9.5], [13.5, 7.5], [24.0, 9.6], [27.6, 9.0]], speed: 0.8, start: 5, cloth: 0x8a4a4a });
  out.push({ who: 'gent', act: 'walk', path: [[18.0, 60], [18.6, 20], [24.0, 0], [25.6, -16], [24.2, -37.5], [23.8, -60], [23.8, -90]], speed: 1.15, start: 50, cloth: 0x4a3426 });
  out.push({ who: 'workman', act: 'walk', path: [[12.6, -70], [12.4, -30], [13.0, 0], [12.8, 60]], speed: 1.25, start: 0, cloth: 0x5a4a3a });
  out.push({ who: 'gent', act: 'walk', item: 'staff', path: [[21.4, -14], [21.0, 22], [21.6, 70]], speed: 0.55, start: 9, cloth: 0x2a2a30, cloth3: 0x101010, talk: 'beadle' });
  // standing about: a trader behind each stall, buyers, the gentlemen talking under the market
  // house, the carrier by his waggon, the ostler at the arch, the crossing sweeper with his broom
  for (const s of STALLS) {
    const c = Math.cos(s.ry), sn = Math.sin(s.ry);
    out.push({ who: s.goods === 'pots' || s.goods === 'baskets' ? 'workman' : 'market', act: 'stand', at: [+(s.x + sn * 1.0).toFixed(2), +(s.z + c * 1.0).toFixed(2)], yaw: s.ry, phase: (s.x * 7) % 1 });
  }
  out.push({ who: 'maid', act: 'stand', at: [33.0, -30.6], yaw: Math.PI, cloth: 0x6a7a9a });
  out.push({ who: 'gent', act: 'stand', at: [37.6, -30.7], yaw: Math.PI + 0.3, cloth: 0x5a3a2a });
  out.push({ who: 'market', act: 'stand', at: [26.0, -27.0], yaw: -Math.PI / 2 - 0.2, cloth: 0x7a6a4a });
  out.push({ who: 'gent', act: 'stand', at: [33.6, -12.0], yaw: 0.9, cloth: 0x2e3a4a });
  out.push({ who: 'gent', act: 'stand', at: [34.6, -11.2], yaw: -2.2, cloth: 0x5a2a2a });
  out.push({ who: 'workman', act: 'stand', at: [40.0, -18.6], yaw: 0.3, cloth: 0x4a4a3a, talk: 'carrier' });
  out.push({ who: 'workman', act: 'stand', at: [43.2, -20.2], yaw: -1.2, cloth: 0x3a3a2e, talk: 'ostler' });
  out.push({ who: 'workman', act: 'hoe', item: 'sickle', at: [15.2, -10.4], yaw: 0.9, phase: 0.7, cloth: 0x4a4038, talk: 'crossing-sweeper' });
  // the market women's short cloaks: red, grey, brown (cloth3: the cloak's colour, and a gentleman's hat's)
  const cloaks = [0x8a2a24, 0x6a6a68, 0x5a3a28, 0x9a3a2a];
  out.filter((q) => q.who === 'market').forEach((q, i) => { q.cloth3 = q.cloth3 ?? cloaks[i % cloaks.length]; });
  out.filter((q) => q.who === 'gent').forEach((q) => { q.cloth3 = q.cloth3 ?? 0x1a1816; });
  return out;
}

/**
 * Where the era lore (docs/data/lore/lab1700.json) is found: each sight's place (stand within r of
 * (x, z), facing `at`), and which of the people say which role's lines (core/lore.js). The yard's
 * maid, the chemist's man and the porter, the crossing sweeper, the beadle, the carrier and the
 * ostler carry their own `talk` (townPeople); the market women with baskets, and the woman at the
 * egg stall, are matched here.
 */
function townLore() {
  const H = HOUSE, M = MARKET_HOUSE, T = TOWN_PUMP, I = INN, C = CHURCH, K = TURNPIKE, F = FURNACE, Q = CASKS[1];
  const lamp = LAMPS.find((l) => l.face === 'post'), eggs = STALLS.find((s) => s.goods === 'eggs');
  // where a stall's trader stands, as townPeople puts one behind each stall
  const traderAt = (s) => [+(s.x + Math.sin(s.ry) * 1.0).toFixed(2), +(s.z + Math.cos(s.ry) * 1.0).toFixed(2)];
  return {
    sights: [
      // on the chemist's front, read from the footway: the shop's bow window and the blind window
      { id: 'show-globes', x: 9.0, z: H.bays[4], r: 3.5, at: [H.front + 0.4, 1.7, H.bays[4]] },
      { id: 'bricked-window', x: 8.8, z: H.bays[2] + 0.4, r: 3.5, at: [H.front + 0.05, 2.1, H.bays[2]] },
      // the yard: the pump and trough, the carboys by the casks, the fuel bays, the furnace shed (each
      // stood off from the maid and the chemist's man, who would take E first, a person beating a sight)
      { id: 'yard-pump', x: TROUGH.x - 1.25, z: TROUGH.z + 1.4, r: 3.2, at: [(TROUGH.x + PUMP.x) / 2, 0.9, PUMP.z] },
      { id: 'carboys', x: Q.x, z: 1.8, r: 3.2, at: [Q.x - 0.25, 0.6, Q.z + 0.4] },
      { id: 'coal-and-charcoal', x: (COAL.x0 + COAL.x1) / 2, z: -12.6, r: 4, at: [(COAL.x0 + COAL.x1) / 2, 0.7, (COAL.z0 + COAL.z1) / 2 - 0.5] },
      { id: 'furnace-shed', x: SHED.x1 + 1.4, z: -10.2, r: 4.5, at: [F.x + F.w / 2, 0.7, F.z] },
      // the street outside the lab's door: across the footway and the kerb to the kennel
      { id: 'street-and-footways', x: 10.0, z: -3.5, r: 4, at: [STREET.kennel, 0.25, -3.5] },
      // the market place: the lamplighter's ladder at its lamp post, the market house's clock, the
      // town pump, the Swan's carriage arch
      { id: 'oil-lamps', x: lamp.x + 0.5, z: lamp.z + 2.6, r: 3.5, at: [lamp.x, 2.2, lamp.z + 0.4] },
      { id: 'market-house', x: (M.x0 + M.x1) / 2, z: M.z1 + 2.5, r: 4.5, at: [(M.x0 + M.x1) / 2, 11.5, (M.z0 + M.z1) / 2] },
      { id: 'town-pump', x: T.x + 1.0, z: T.z + 2.2, r: 3.5, at: [T.x + 0.6, 1.0, T.z] },
      { id: 'the-swan', x: 38.0, z: -21.4, r: 4.5, at: [I.x0, 3.0, I.arch.z] },
      // the two ends of the street, read from the carriageway: the turnpike gate (its mark 1.8 m over
      // the road there, which falls to the south) and the clock on the church tower
      { id: 'turnpike', x: STREET.kennel - 3, z: K.z - 3.4, r: 4.5, at: [STREET.kennel, K.z] },
      { id: 'parish-church', x: C.x, z: C.wallZ + 3.5, r: 4.5, at: [C.x, 15.5, C.tower.z] },
    ],
    people: [
      { id: 'stallholder', who: 'market', act: 'stand', near: [...traderAt(eggs), 0.5] },
      { id: 'market-woman', who: 'market', act: 'carry', item: 'basket' },
    ],
  };
}
