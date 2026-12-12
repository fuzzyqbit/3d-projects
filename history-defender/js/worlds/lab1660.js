// The world round the 1660s laboratory: a street in Oxford, about 1665
// (docs/superpowers/plans/2026-11-28-worlds.md). Pure data and arithmetic: no drawing. The art is
// docs/js/render/worlds/lab1660.js, which reads the same layout from here.
//
// Boyle lodged from about 1655 to 1668 in Deep Hall on the High Street, the house of John Crosse,
// an apothecary, and did the air-pump and J-tube work there. So the lab is a ground-floor room in
// the back wing of a big gabled town house; the street range in front holds the apothecary's
// shop, and a flagged passage runs through it from the street door to the lab's door.
//
// The map (x east, z south; y = 0 in the lab):
//   the lab (the original room, x -6..6, z -10..0), its way back to the hall in its south wall;
//   two doors cut through its side walls (gates): east into the passage through the street range
//   (x 6.4..14) and out of the front door onto the street; west into the walled garden;
//   behind the way back, the kitchen outshut; the lab's chimney stack on its north wall;
//   the walled garden west of the lab (x -30..-6.4): gravel walks, a sundial where they cross, box-
//   edged herb beds, a grass plot under a mulberry, kitchen beds with bell glasses, the sunny
//   terrace under the lab's windows with a table and a prism on it, bee boles and skeps in the
//   sunny north wall, espaliers on the west wall, an arbour; a gate in its north wall to the lane;
//   the lane north of the house, from the garden gate to the street;
//   the street, about 20 m wide (the High is a broad street), bending gently both ways: cobbles
//   falling to a central kennel, flagged footways along the houses behind a row of posts;
//   gabled and jettied houses, timber-framed and plastered, stone and a few of brick, shops with
//   their shutters let down as counters, signs on iron brackets; an inn with a carriage arch;
//   across the street a college front with its gate tower; a side lane off to the east;
//   at the north end market stalls across the street (the walk ends there), the street going on
//   beyond to a church spire; at the south end paviors relaying the cobbles behind a barrier.
// Facts: docs/research/labs.md ("lab1660: a natural philosopher's rooms, Oxford, 1660s").

/** The street: its middle line (x at a given z), half its width between the house fronts, the footway and the posts. */
export const STREET = { hw: 10, foot: 2.4, posts: 2.75, kennel: 0.9 };
export const streetX = (z) => 24 + 0.0028 * Math.max(0, -z - 24) ** 2 - 0.0022 * Math.max(0, z - 20) ** 2;
/** dx/dz of the street's middle line. */
export const streetDX = (z) => -0.0056 * Math.max(0, -z - 24) - 0.0044 * Math.max(0, z - 20);

/** The house the lab is in. The street range: x 6.4..14 (its front on the street), z -14..8.8; the passage through it. */
export const HOUSE = {
  front: 14, back: 6.4, z0: -14, z1: 8.8,
  passage: { z0: -3.4, z1: -1.6, h: 2.9 },
  // the lab's two doors (gates through the room's walls)
  eastDoor: { at: -2.55, w: 1.0, h: 2.25 },
  westDoor: { at: -4.5, w: 0.95, h: 2.25 },
  kitchen: { x0: -6.4, x1: 6.4, z0: 0.4, z1: 8.8 },
  chimney: { x: 0, w: 2.4, d: 0.85 }, // the lab's stack, outside its north wall
  storeys: [3.5, 3.0, 2.9], jetty: [0.5, 0.4],
};
/** The walled garden. */
export const GARDEN = {
  x0: -30, x1: -6.4, z0: -13.55, z1: 8.4, wall: 0.45, h: 2.7,
  gate: { x: -18, w: 1.2 },
  walk: { z: -4.5, w: 2.0 },      // east-west, from the lab's door to the arbour
  cross: { x: -18, w: 2.0 },      // north-south, from the gate
  dial: { x: -18, z: -4.5, r: 1.7 },
  mulberry: { x: -11.6, z: -9.6 },
  terrace: { x0: -11.2, x1: -6.4, z0: -3.2, z1: 6.2 },
  table: { x: -8.9, z: 1.4 },
  well: { x: -3.2, z: -12.1 },
  arbour: { x: -29.2, z: -4.5 },
};
/** Raised, box-edged beds in the garden: {x0, z0, x1, z1, kind} (herbs, kitchen stuff, bell glasses, flowers). */
export const BEDS = [
  // the physic garden: herbs in three long beds
  { x0: -29.2, z0: -12.7, x1: -19.8, z1: -11.1, kind: 'herbs' },
  { x0: -29.2, z0: -10.2, x1: -19.8, z1: -8.6, kind: 'herbs' },
  { x0: -29.2, z0: -7.7, x1: -19.8, z1: -6.3, kind: 'herbs' },
  // kitchen beds: worts, leeks, onions, and one of seedlings under bell glasses
  { x0: -29.2, z0: -2.7, x1: -26.6, z1: 7.5, kind: 'kitchen' },
  { x0: -25.6, z0: -2.7, x1: -23.0, z1: 7.5, kind: 'glasses' },
  { x0: -22.0, z0: -2.7, x1: -19.8, z1: 7.5, kind: 'kitchen' },
  // flowers by the terrace: lavender, gillyflowers, roses
  { x0: -16.2, z0: -2.7, x1: -12.4, z1: 0.6, kind: 'flowers' },
  { x0: -16.2, z0: 1.6, x1: -12.4, z1: 5.6, kind: 'flowers' },
];
/** The lane north of the house, from the street to the garden's gate and on to its end. */
export const LANE = { x0: -30, x1: 14, z0: -17, z1: -14 };

// ── The houses along the street: lots between z0 and z1 on the west ('w') or east ('e') side, their
// fronts on the street line. A tiny seeded generator gives each its height, roof and walls.
function lcg(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const WALLS = ['timber', 'render', 'timber', 'render', 'stone', 'brick', 'timber', 'render', 'timber'];
function lots(side, cuts, seed, special = {}) {
  const r = lcg(seed), out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const z0 = cuts[i], z1 = cuts[i + 1];
    const sp = special[z0];
    const storeys = r() < 0.22 ? 2 : r() < 0.8 ? 3 : 4;
    const lot = {
      side, z0, z1, i, seed: Math.floor(r() * 1e6),
      storeys, depth: +(9 + r() * 3).toFixed(2),
      roof: r() < 0.64 ? 'gable' : 'eaves',
      wall: WALLS[Math.floor(r() * WALLS.length)],
      jetty: r() < 0.72,
      shop: r() < 0.5,
      ...(typeof sp === 'object' ? sp : {}),
    };
    if (sp === 'gap') continue;
    lot.far = z1 <= -86 || z0 >= 62;
    lot.eaves = lot.storeys === 2 ? 6.2 : lot.storeys === 3 ? 8.8 : 11.2;
    out.push(lot);
  }
  return out;
}
/** A lot's frame: its front's ends a, b, the outward normal n (toward the street), length, turn ry (as localFrame and obox), middle of the front (ox, oz) and of the footprint (cx, cz). */
export function lotFrame(lot) {
  const s = lot.side === 'w' ? -1 : 1;
  const a = [streetX(lot.z0) + s * STREET.hw, lot.z0], b = [streetX(lot.z1) + s * STREET.hw, lot.z1];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len;
  const n = lot.side === 'w' ? [tz, -tx] : [-tz, tx];
  const ry = Math.atan2(-n[0], -n[1]);
  const ox = (a[0] + b[0]) / 2, oz = (a[1] + b[1]) / 2, d = lot.depth;
  return { a, b, n, len, ry, ox, oz, cx: ox - n[0] * d / 2, cz: oz - n[1] * d / 2 };
}
export const LOTS = [
  ...lots('w', [-150, -141, -132, -122, -113, -104, -96, -86, -77, -69, -60, -52, -43, -35, -26, -17], 1661),
  ...lots('w', [8.8, 23, 31, 40, 48, 56, 64, 73, 82, 91, 100, 110, 119, 128, 138, 148], 1662, { 8.8: { inn: true, storeys: 3, roof: 'eaves', wall: 'render', depth: 12, jetty: false, shop: false } }),
  ...lots('e', [-150, -140, -131, -121, -112, -104, -96, -87, -78, -70, -61, -53, -44], 1663),
  ...lots('e', [-6, 2, 10, 17, 21.5, 30, 38, 47, 55, 63, 72, 81, 90, 100, 110, 119, 129, 139, 150], 1664, { 17: 'gap' }),
];
/** The college front across the street, its gate tower in the middle. */
export const COLLEGE = { side: 'e', z0: -44, z1: -6, depth: 11, eaves: 8.4, gate: { z: -25, w: 8, h: 19.5, arch: 3.4 } };
/** The side lane off to the east (walkable a little way, to a yard gate). */
export const SIDE_LANE = { z0: 17, z1: 21.5, gateX: 41.5 };
/** Market stalls across the street at the north end, where the walk ends; the paviors' barrier at the south end. */
export const MARKET = { z: -84.5, edge: -86.2 };
export const BARRIER = { z: 60.2 };
/** The church at the end of the view up the street, its spire; a great college tower far down it. */
export const CHURCH = { x: 54, z: -182, spire: 58 };
export const FAR_TOWER = { x: -24, z: 176, h: 44 };
/** The inn's carriage arch, its trough and mounting block on the footway before it. */
export const INN = { arch: { z: 14.4, w: 3.4, h: 3.8 }, trough: { x: 16.62, z: 10.6 }, block: { x: 14.45, z: 21.7 } };

/** Posts along each footway, every so far, where there is a house front behind: [x, z, dx/dz]. */
export const POSTS = (() => {
  const out = [];
  for (const side of ['w', 'e']) {
    const s = side === 'w' ? -1 : 1;
    for (let z = -83; z < 59; z += 2.7) {
      if (side === 'w' && z > LANE.z0 - 1 && z < LANE.z1 + 1) continue;
      if (side === 'e' && z > SIDE_LANE.z0 - 1 && z < SIDE_LANE.z1 + 1) continue;
      if (side === 'w' && z > HOUSE.passage.z0 - 1.6 && z < HOUSE.passage.z1 + 1.6) continue; // clear of the front door
      if (side === 'w' && Math.abs(z - INN.arch.z) < 2.6) continue;
      if (side === 'e' && Math.abs(z - COLLEGE.gate.z) < 3) continue;
      out.push([+(streetX(z) + s * (STREET.hw - STREET.posts)).toFixed(2), +z.toFixed(2), +streetDX(z).toFixed(4)]);
    }
  }
  return out;
})();
/** Trees in the garden (solid trunks) and beyond the walls (only drawn). */
export const TREES = [
  { x: GARDEN.mulberry.x, z: GARDEN.mulberry.z, s: 0.62, kind: 'mulberry', solid: true },
];

/** The carrier's cart's round: up the street's east half, round before the market, back down the west half, round before the barrier. */
export const CART_PATH = (() => {
  const pts = [], R = 4.3, zN = -74, zS = 50;
  for (let z = zS; z >= zN; z -= 4) pts.push([streetX(z) + R, z]);
  for (let k = 1; k < 8; k++) { const a = (k / 8) * Math.PI; pts.push([streetX(zN) + Math.cos(a) * R, zN - Math.sin(a) * R * 1.1]); }
  for (let z = zN; z <= zS; z += 4) pts.push([streetX(z) - R, z]);
  for (let k = 1; k < 8; k++) { const a = (k / 8) * Math.PI; pts.push([streetX(zS) - Math.cos(a) * R, zS + Math.sin(a) * R * 1.1]); }
  return pts.map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]);
})();

const line = (pts, profile) => ({ kind: 'line', line: pts, profile });
const MID = [];
for (let z = -200; z <= 160; z += 10) MID.push([+streetX(z).toFixed(3), z]);

export default {
  id: 'lab1660',
  bounds: { x0: -31, x1: 50, z0: -87, z1: 62 },
  ground: {
    cell: 1,
    // the lab, the passage through the street range and the garden's end by the lab, held level
    flat: { x0: -9, x1: 15, z0: -12, z1: 2.2, blend: { x0: 6, x1: 3, z0: 3, z1: 4 } },
    features: [
      { kind: 'noise', amp: 0.06, scale: 30 },
      // the street climbs gently to the north and falls a little to the south
      { kind: 'slope', from: [0, -22], to: [0, -90], h0: 0, h1: 1.5 },
      { kind: 'slope', from: [0, 14], to: [0, 64], h0: 0, h1: -0.8 },
      // the cobbles fall from the house fronts to the kennel down the middle
      line(MID, [[-10, 0.14], [-7.3, 0.1], [-4, 0.03], [-1.6, -0.05], [-0.5, -0.12], [0, -0.14], [0.5, -0.12], [1.6, -0.05], [4, 0.03], [7.3, 0.1], [10, 0.14]]),
      // the garden: a very little higher to the west
      { kind: 'slope', from: [-10, 0], to: [-30, 0], h0: 0, h1: 0.25 },
    ],
  },
  gates: [
    { side: 'x1', at: HOUSE.eastDoor.at, w: HOUSE.eastDoor.w, h: HOUSE.eastDoor.h },
    { side: 'x0', at: HOUSE.westDoor.at, w: HOUSE.westDoor.w, h: HOUSE.westDoor.h },
  ],
  solids: solids(),
  edges: [
    { line: [[streetX(MARKET.edge) - 10.5, MARKET.edge], [streetX(MARKET.edge) + 10.5, MARKET.edge]], what: 'the market stalls across the street' },
    { line: [[streetX(BARRIER.z) - 10.5, BARRIER.z], [streetX(BARRIER.z) + 10.5, BARRIER.z]], what: "the paviors' barrier" },
  ],
  light: {
    // A fine afternoon after rain: the sun in the west, a soft blue sky with drifting cloud, the town's smoke a haze.
    sun: { dir: [0.95, -0.72, -0.18], color: '#fff0d8', intensity: 2.9 },
    hemi: { sky: '#b8c8dc', ground: '#6a5e4c', intensity: 0.95 },
    sky: { zenith: '#4c74a8', horizon: '#d6dde2', haze: '#cfd2cc', cloud: 0.08 },
    fog: { color: '#c4c8c6', density: 0.0042 },
    area: 'day',
    shadowHeight: 22,
  },
  far: 1500,
  people: people(),
  lore: lab1660Lore(),
  views: [[0, -2.6, 0], [-18, -6.5, -1.6], [17.5, -2.5, 1.57], [24, -40, 0], [27, -70, 0.2], [21, 40, 3.14], [-6, -15.5, 1.57], [-9.5, 4.5, -2.4]],
};

/** The solids: the house round the lab and the garden's walls, the street's houses, the college, posts, stalls, garden furniture. */
function solids() {
  const H = HOUSE, out = [];
  const rect = (x0, z0, x1, z1, h, what) => out.push({ x: +((x0 + x1) / 2).toFixed(3), z: +((z0 + z1) / 2).toFixed(3), w: +(x1 - x0).toFixed(3), d: +(z1 - z0).toFixed(3), h, what });
  // the street range either side of the passage, the kitchen behind the way back, the lab's stack
  rect(H.back, H.z0, H.front, H.passage.z0, 12, 'street range, north');
  rect(H.back, H.passage.z1, H.front, H.z1, 12, 'street range, south');
  rect(H.kitchen.x0, H.kitchen.z0, H.kitchen.x1, H.kitchen.z1, 5, 'kitchen');
  rect(H.chimney.x - H.chimney.w / 2, -10.4 - H.chimney.d, H.chimney.x + H.chimney.w / 2, -10.4, 12, 'chimney stack');
  // the garden's walls, the gate in the north one
  const G = GARDEN, t = G.wall;
  rect(G.x0 - t, G.z0 - t, G.gate.x - G.gate.w / 2, G.z0, G.h, 'garden wall, north');
  rect(G.gate.x + G.gate.w / 2, G.z0 - t, H.back, G.z0, G.h, 'garden wall, north');
  rect(G.x0 - t, G.z0 - t, G.x0, G.z1 + t, G.h, 'garden wall, west');
  rect(G.x0 - t, G.z1, G.x1, G.z1 + t, G.h, 'garden wall, south');
  // the lane's north wall and its end
  rect(LANE.x0 - t, LANE.z0 - t, 4.2, LANE.z0, 2.9, 'lane wall');
  rect(LANE.x0 - 1, LANE.z0 - t, LANE.x0 - t, G.z0, 2.9, 'lane end wall');
  // the beds (raised, edged with box: kept off), the dial, the well, the table, the arbour, the hives' bench
  for (const b of BEDS) rect(b.x0, b.z0, b.x1, b.z1, 0.55, `bed of ${b.kind}`);
  rect(G.dial.x - 0.35, G.dial.z - 0.35, G.dial.x + 0.35, G.dial.z + 0.35, 1.2, 'sundial');
  rect(G.well.x - 0.85, G.well.z - 0.85, G.well.x + 0.85, G.well.z + 0.85, 1.0, 'well');
  rect(G.table.x - 0.45, G.table.z - 0.6, G.table.x + 0.45, G.table.z + 0.6, 0.8, 'the table with the prism');
  rect(G.arbour.x - 0.8, G.arbour.z - 1.4, G.arbour.x + 0.5, G.arbour.z + 1.4, 2.4, 'arbour');
  rect(-12.5, -11.2, -10.7, -10.6, 0.5, 'bench under the mulberry');
  rect(-7.3, 5.6, -6.4, 7.0, 1.0, 'water butt');
  rect(1.5, -11.6, 5.2, -10.4, 1.3, 'woodpile');
  for (const tr of TREES) if (tr.solid) rect(tr.x - 0.35, tr.z - 0.35, tr.x + 0.35, tr.z + 0.35, 4, `${tr.kind} tree`);
  // the street's houses (and the inn), the college
  for (const lot of LOTS) {
    const f = lotFrame(lot);
    out.push({ x: +f.cx.toFixed(3), z: +f.cz.toFixed(3), w: +f.len.toFixed(3), d: lot.depth, ry: +f.ry.toFixed(5), h: lot.eaves, what: lot.inn ? 'the inn' : 'house' });
  }
  {
    const f = lotFrame(COLLEGE);
    out.push({ x: +f.cx.toFixed(3), z: +f.cz.toFixed(3), w: +f.len.toFixed(3), d: COLLEGE.depth, ry: +f.ry.toFixed(5), h: COLLEGE.eaves, what: 'college' });
  }
  // the side lane: its yard gate, and walls along its sides behind the houses' corners
  const sx = streetX(SIDE_LANE.z0) + STREET.hw;
  rect(SIDE_LANE.gateX, SIDE_LANE.z0 - 0.5, SIDE_LANE.gateX + 0.4, SIDE_LANE.z1 + 0.5, 3, 'yard gate');
  rect(sx + 0.5, SIDE_LANE.z0 - 0.3, SIDE_LANE.gateX + 0.5, SIDE_LANE.z0 + 0.05, 6, 'lane side');
  rect(sx + 0.5, SIDE_LANE.z1 - 0.05, SIDE_LANE.gateX + 0.5, SIDE_LANE.z1 + 0.3, 6, 'lane side');
  // the posts along the footways
  for (const [x, z] of POSTS) rect(x - 0.13, z - 0.13, x + 0.13, z + 0.13, 1.1, 'post');
  // market stalls across the north end
  for (let k = -2; k <= 2; k++) {
    const x = streetX(MARKET.z) + k * 3.9;
    out.push({ x: +x.toFixed(2), z: MARKET.z, w: 3.0, d: 1.3, h: 1.0, ry: +(-Math.atan(streetDX(MARKET.z))).toFixed(4), what: 'market stall' });
  }
  // the paviors' heap behind their barrier; the trough and the mounting block before the inn
  out.push({ x: +(streetX(BARRIER.z) + 3.5).toFixed(2), z: BARRIER.z + 1.6, w: 2.4, d: 1.8, h: 0.8, what: 'heap of cobbles' });
  rect(INN.trough.x - 0.35, INN.trough.z - 0.9, INN.trough.x + 0.35, INN.trough.z + 0.9, 0.75, 'horse trough');
  rect(INN.block.x - 0.42, INN.block.z - 0.45, INN.block.x + 0.42, INN.block.z + 0.45, 0.6, 'mounting block');
  return out;
}

/**
 * The people: scholars in their gowns and caps going to and from the college, a gentleman with his
 * cane, women with baskets to the market, a porter, men talking at the inn door, the apothecary's
 * man at his counter, a sweeper in the kennel, paviors ramming the new cobbles, a gardener hoeing
 * the kitchen beds and a maid watering the herbs. The carrier's cart goes up and down (the art's).
 */
function people() {
  const out = [];
  const foot = (side, z0, z1, off = 1.4) => {
    const s = side === 'w' ? -1 : 1, pts = [], step = z1 > z0 ? 6 : -6;
    for (let z = z0; step > 0 ? z <= z1 : z >= z1; z += step) pts.push([+(streetX(z) + s * (STREET.hw - off)).toFixed(2), z]);
    return pts;
  };
  const SCHOLAR = { who: 'scholar', cloth: 0x1a1816, cloth3: 0x14110e };
  const gate = [+(streetX(COLLEGE.gate.z) + 7.9).toFixed(2), COLLEGE.gate.z];
  out.push({ ...SCHOLAR, act: 'walk', path: [gate, ...foot('e', -31, -79, 1.5)], speed: 1.05, start: 0 });
  out.push({ ...SCHOLAR, act: 'walk', path: [gate, ...foot('e', -19, 53, 1.5)], speed: 0.95, start: 30 });
  out.push({ ...SCHOLAR, act: 'walk', path: foot('w', -80, 56, 1.35), speed: 1.1, start: 60 });
  out.push({ who: 'coat', act: 'walk', item: 'staff', path: foot('w', 56, -82, 1.5), speed: 0.9, cloth: 0x4a3a2c, cloth3: 0x1e1812, start: 10 });
  out.push({ who: 'coat', act: 'walk', path: foot('e', 57, -80, 1.3), speed: 1.2, cloth: 0x5a2c26, cloth3: 0x221a14, start: 50 });
  out.push({ who: 'gown', act: 'carry', item: 'basket', path: foot('w', 57, -82, 1.7), speed: 0.85, cloth: 0x7a2c22, start: 5 });
  out.push({ who: 'gown', act: 'carry', item: 'basket', path: foot('e', -82, 56, 1.75), speed: 0.8, cloth: 0x3e4a5e, start: 70 });
  out.push({ who: 'gown', act: 'walk', path: foot('w', -40, 30, 1.6), speed: 0.75, cloth: 0x5a5444, start: 20 });
  out.push({ who: 'coat', act: 'carry', item: 'basket', path: foot('e', 50, -60, 1.25), speed: 0.95, cloth: 0x6a5a44, cloth3: 0x3a2e22, start: 15 });
  // talking at the inn door; the apothecary's man at his counter with a customer; a scholar reading by the college gate
  out.push({ who: 'coat', act: 'stand', at: [15.4, 16.6], yaw: -2.3, cloth: 0x2e3a2a });
  out.push({ who: 'coat', act: 'stand', at: [16.3, 17.5], yaw: 0.85, cloth: 0x4a3026, cloth3: 0x2a2018 });
  out.push({ who: 'coat', act: 'stand', at: [15.25, -9.0], yaw: -1.4, cloth: 0x3a3632, cloth3: 0x2a241e });
  out.push({ who: 'gown', act: 'stand', at: [16.1, -10.1], yaw: 1.2, cloth: 0x4a5a3a });
  out.push({ ...SCHOLAR, act: 'stand', at: [+(streetX(-30) + 8.4).toFixed(2), -30.5], yaw: 1.3 });
  // the sweeper in the kennel, the paviors at the south end
  out.push({ who: 'coat', act: 'hoe', item: 'sickle', path: [[+(streetX(-48) + 0.4).toFixed(2), -48], [+(streetX(-36) + 0.4).toFixed(2), -36]], speed: 0.1, stride: 0.15, cloth: 0x5a4a38, cloth3: 0x3a2e24 });
  out.push({ who: 'coat', act: 'hoe', item: 'palette', at: [+(streetX(57) - 2.5).toFixed(2), 57.2], yaw: 2.6, cloth: 0x6a5a48, cloth3: 0x4a3a2a });
  out.push({ who: 'coat', act: 'hoe', item: 'palette', at: [+(streetX(57) + 1.2).toFixed(2), 57.8], yaw: -2.9, cloth: 0x4e4236 });
  out.push({ who: 'coat', act: 'carry', item: 'basket', path: [[+(streetX(55) + 6).toFixed(2), 56.5], [+(streetX(55) + 1).toFixed(2), 55.5]], speed: 0.6, cloth: 0x5e5040 });
  // in the garden: the gardener at the kitchen beds, the maid watering the herbs
  out.push({ who: 'coat', act: 'hoe', item: 'hoe', path: [[-26.1, -1.8], [-26.1, 6.8]], speed: 0.12, stride: 0.2, cloth: 0x5a5a40, cloth3: 0x5a4430 });
  out.push({ who: 'gown', act: 'pour', item: 'pot', path: [[-28.8, -10.65], [-20.2, -10.65]], speed: 0.25, stride: 0.25, cloth: 0x6a5e4c });
  // along the lane
  out.push({ who: 'gown', act: 'carry', item: 'basket', path: [[13, -15.4], [-16, -15.6], [-26, -15.4]], speed: 0.8, cloth: 0x5a3a2a, start: 40 });
  return out;
}

/**
 * Where the era lore (docs/data/lore/lab1660.json) is found: each sight's place (stand within r of
 * (x, z), facing `at`), and which of the people say which role's lines (core/lore.js).
 */
function lab1660Lore() {
  const H = HOUSE, P = H.passage, G = GARDEN, pz = (P.z0 + P.z1) / 2;
  const front = (z) => streetX(z) - STREET.hw; // the west houses' fronts on the street
  const SHOP = -11.9; // the shop's north counter, under the mortar-and-pestle sign
  const PAV = [+streetX(57).toFixed(2), 57]; // the paviors at the south end
  return {
    sights: [
      { id: 'apothecary-shop', x: H.front + 2.0, z: SHOP - 0.3, r: 3.2, at: [H.front + 0.2, 1.3, SHOP] },
      { id: 'boyles-lodgings', x: G.x1 - 3.2, z: -7.2, r: 4, at: [G.x1, 2.6, -6.5] },
      { id: 'stair-j-tube', x: 10.2, z: pz + 0.2, r: 2.5, at: [10.25, 1.0, P.z0 - 0.8] },
      { id: 'prism-table', x: G.table.x - 1.4, z: G.table.z - 0.2, r: 3, at: [G.table.x, 0.95, G.table.z] },
      { id: 'sundial', x: G.dial.x + 2.4, z: G.dial.z, r: 3.5, at: [G.dial.x, 1.4, G.dial.z] },
      { id: 'herb-beds', x: G.cross.x - 0.4, z: -9.4, r: 4, at: [-24.5, 1.0, -9.4] },
      { id: 'plague-year', x: H.front + 2.2, z: pz, r: 3.5, at: [H.front, 1.6, pz] },
      { id: 'cobbles-and-kennel', x: streetX(4.5) - 4.5, z: 4.5, r: 4, at: [streetX(4.5), 0.3, 4.5] },
      { id: 'jettied-houses', x: streetX(8) + 4.5, z: 8, r: 4.5, at: [streetX(6) + STREET.hw, 5, 6] },
      { id: 'hanging-signs', x: front(-28.5) + 1.9, z: -28.5, r: 3.8, at: [front(-25.1) + 1.4, 4.0, -25.1] },
      { id: 'the-inn', x: front(INN.arch.z) + 3.4, z: INN.arch.z - 1.4, r: 3.8, at: [front(INN.arch.z), 2.2, INN.arch.z] },
      { id: 'college-gate', x: streetX(-22) + 3, z: -22, r: 5, at: [streetX(COLLEGE.gate.z) + STREET.hw, 9, COLLEGE.gate.z] },
      { id: 'market-stalls', x: streetX(MARKET.z + 4), z: MARKET.z + 4, r: 5, at: [streetX(MARKET.z), MARKET.z] },
    ],
    people: [
      { id: 'apothecarys-apprentice', who: 'coat', act: 'stand', near: [15.25, -9.0, 0.5] },
      { id: 'traveller', who: 'coat', act: 'stand', near: [15.4, 16.6, 0.5] },
      { id: 'scholar', who: 'scholar' },
      { id: 'pavior', act: 'hoe', near: [...PAV, 6] },
      { id: 'pavior', who: 'coat', act: 'carry', item: 'basket', near: [...PAV, 7] },
      { id: 'street-sweeper', act: 'hoe', near: [streetX(-42), -42, 10] },
      { id: 'gardener', act: 'hoe', near: [-26.1, 2.5, 6] },
      { id: 'maid', act: 'pour' },
      { id: 'market-woman', who: 'gown', act: 'carry', item: 'basket' },
      { id: 'porter', who: 'coat', act: 'carry', item: 'basket' },
    ],
  };
}
