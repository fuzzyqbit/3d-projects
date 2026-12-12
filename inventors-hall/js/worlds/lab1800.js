// The world round the 1800s electrical laboratory: a gas-lit street in the West End of London at
// dusk, about 1826 (docs/superpowers/plans/2026-11-28-worlds.md). Pure data and arithmetic: no
// drawing. The art is docs/js/render/worlds/lab1800.js, which reads the same layout from here.
//
// The map (x east, z south; y = 0 is the laboratory's floor, the institution's ground floor):
//   the laboratory (the room, x -6.5..6.5, z -11..0) is the front room of a learned institution on
//   the north side of the street, its way back to the hall the great middle door of the front; two
//   side doors beside it open onto a flagged terrace and steps down to the pavement. The front is a
//   giant order of twelve engaged columns; the lecture-night crowd gathers at the steps;
//   the street runs east-west, paved with granite setts, with flagged pavements, kerbs and gutters,
//   gas lamps along both kerbs, terraces of stock brick and stucco on both sides with their areas,
//   railings and front steps, a few houses' ground floors built out as shops with bow windows;
//   a hackney coach and its pair at a stand by the north kerb, a gentleman's carriage waiting by the
//   steps, a cab going round; west, the street ends at a church's portico, its steeple against the
//   afterglow; east, it widens into a little place before the estate's gates, shut for the night;
//   south, a lane leads to a mews of stables and coach houses.
// Period: gas lighting reached Pall Mall in 1807 and most West End streets by the early 1820s; the
// cab (cabriolet) came to London in 1823; Faraday began the Friday Evening Discourses in 1826.

/** The levels: the institution's floor and terrace (0), the pavements, the carriageway at the kerb and its crown, the areas. */
export const Y = Object.freeze({ floor: 0, pave: -0.6, road: -0.75, crown: -0.66, area: -3.0, lane: -0.68, mews: -0.82 });
/**
 * The street's lines (z): the north row's fronts, the north areas' wall (its top flush with the
 * pavement), the kerbs, the south wall, the south fronts. Every edge of a level lies on a whole
 * metre, so the 1 m height grid keeps it sharp (the smear between grid lines hides under a wall or a kerb).
 */
export const STREET = Object.freeze({
  x0: -118, x1: 99,                        // the church's front .. the estate's gates
  faceN: -0.5, wallN: [2, 3], kerbN: 9,
  kerbS: 19, wallS: [25, 26], faceS: 28.5,
  crown: 14, roadX0: -111,
});
/** The institution: its front, the giant order, the terrace and steps before the doors. */
export const INST = Object.freeze({
  x0: -24.6, x1: 24.6, face: 1.4, back: -34, h: 17.4,
  cols: [-23.7, -19.8, -15.9, -12, -8.1, -4.2, 4.2, 8.1, 12, 15.9, 19.8, 23.7], colR: 0.55, colTop: 11,
  terrace: { x0: -8, x1: 8, z0: 1.4, z1: 2.6 }, steps: { z0: 2.6, run: 0.35, n: 3 }, cheek: 0.6,
});
/** The doors through the laboratory's front wall beside the way back (the room's gates). */
export const DOORS = Object.freeze([-2.65, 2.65]);
/** The east end: a little place before the gates, its rows set back. */
export const PLACE = Object.freeze({ x0: 84, x1: 99, faceN: -3.5, wallN: [-1, 0], kerbN: 4, kerbS: 24, wallS: [29, 30], faceS: 32.5, kerbX: 87 });
/** The lane south to the mews (its carriageway between footways), and the mews court with its arch. */
export const LANE = Object.freeze({ x0: -42, x1: -32, z1: 41, walk: [-40.5, -33.5] });
export const MEWS = Object.freeze({ x0: -58, x1: -16, z0: 46, z1: 58, arch: [-38.5, -35.5], north: [41, 46], south: [58, 64], west: [-64, -58], east: [-16, -10] });
/** The church across the west end: its front wall, portico and steps, the tower and spire behind. */
export const CHURCH = Object.freeze({ front: -118, z0: -2, z1: 30, zc: 14, back: -150, floor: 0.3, portico: { x0: -118, x1: -113, z0: 6, z1: 22 }, steps: { x0: -113, n: 5, run: 0.4 }, cols: [7.2, 11.1, 16.9, 20.8], tower: { x: -124.5, w: 7.2, h: 26 }, spire: 64 });

/** A seeded random, so the houses are the same every time (the data and the art read the same list). */
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The shops: ground floors built out over the area to the pavement, a bow window or two, a fascia. Keyed by row and a point in the house. */
const SHOPS = [
  ['s', -6, 'books'], ['s', 2, 'chemist'], ['s', 9.5, 'prints'], ['s', 17, 'grocer'], ['s', 40, 'clocks'],
  ['s', -75, 'pastry'], ['s', -46, 'tavern'], ['n', 63, 'hosier'], ['n', -70, 'tobacco'],
];

/**
 * The houses of the terraces, west to east along each row: {side 'n'|'s', x0, x1, face, depth, kind
 * ('brick' | 'stucco' | 'grand'), storeys (above the ground floor), bays, door ('l' | 'r' | 'm'),
 * shop, eaves (the parapet's top, above the floor), seed}. The rows break at the institution, the lane and the place.
 * A London street was built a few houses at a time by different builders: each run of one to four
 * houses shares its face (brick or stucco), its height and its cornice line, and the next run
 * differs, two to four storeys over the ground floor. Here and there between runs a gated passage
 * runs back between the houses to the yards and stables behind (PASSAGES).
 */
const ROWS = (() => {
  const r = seeded(1826), houses = [], passages = [];
  const row = (side, x0, x1, face, depth) => {
    let x = x0, run = 0, kind = 'brick', storeys = 3, base = 0;
    while (x < x1 - 0.5) {
      if (run === 0) {
        // a new builder's run: its face, its height, how many houses
        run = 1 + Math.floor(r() * 4);
        const t = r();
        kind = t < 0.18 ? 'grand' : t < 0.52 ? 'stucco' : 'brick';
        storeys = kind === 'grand' ? 3 : (() => { const u = r(); return u < 0.28 ? 2 : u < 0.82 ? 3 : 4; })();
        base = 3.6 + 4.0 + (storeys - 1) * 3.0 + 1.0 + (r() - 0.5) * 0.8;
        // a passage before it now and then, where the row has room and no shop stands
        const pw = 2.8 + r() * 0.8;
        if (x > x0 + 1 && x1 - x > 14 && r() < 0.3 && !SHOPS.some(([sd, at]) => sd === side && at >= x - 1 && at < x + pw + 1)) {
          passages.push({ side, x0: +x.toFixed(2), x1: +(x + pw).toFixed(2), face, depth });
          x += pw;
        }
      }
      const left = x1 - x;
      let w = [5.6, 6.2, 6.8, 7.4, 8.2][Math.floor(r() * 5)];
      if (kind === 'grand' && w < 6.8) w = 6.8;
      if (left - w < 5.4) w = left; // the last house takes up the rest
      const shop = SHOPS.find(([sd, at]) => sd === side && at >= x && at < x + w)?.[2] ?? null;
      const eaves = base + (r() - 0.5) * 0.1;
      const door = w < 6 ? (r() < 0.5 ? 'l' : 'r') : r() < 0.7 ? (r() < 0.5 ? 'l' : 'r') : 'm';
      houses.push({ side, x0: +x.toFixed(2), x1: +(x + w).toFixed(2), face, depth, kind, storeys, bays: w < 6 ? 2 : 3, door, shop, eaves: +eaves.toFixed(2), seed: Math.floor(r() * 1e6) });
      x += w; run--;
    }
  };
  row('n', STREET.x0, INST.x0, STREET.faceN, 14);
  row('n', INST.x1, PLACE.x0, STREET.faceN, 14);
  row('n', PLACE.x0, PLACE.x1 + 7, PLACE.faceN, 12);
  row('s', STREET.x0, LANE.x0, STREET.faceS, 12);
  row('s', LANE.x1, PLACE.x0, STREET.faceS, 12);
  row('s', PLACE.x0, PLACE.x1 + 7, PLACE.faceS, 12);
  return { houses, passages };
})();
export const HOUSES = ROWS.houses;
/** The gated passages between runs of houses, back to the yards behind: {side, x0, x1, face, depth}. */
export const PASSAGES = ROWS.passages;

/** Where a shop's front stands: on the area wall's street side, at the pavement's back. */
export const shopFront = (h) => (h.side === 'n' ? (h.face === STREET.faceN ? STREET.wallN[1] : PLACE.wallN[1]) : (h.face === STREET.faceS ? STREET.wallS[0] : PLACE.wallS[0]));

/** The gas lamps on posts along the kerbs: [x, z]. (The institution's steps, the church and the gates have their own.) */
export const LAMPS = Object.freeze([
  ...[-104, -78, -52, -30, 14, 36, 58, 80].map((x) => [x, STREET.kerbN - 0.55]),
  ...[-91, -65, -43.4, -20, 1, 24, 47, 70].map((x) => [x, STREET.kerbS + 0.55]),
  [PLACE.kerbX + 6, PLACE.kerbN - 0.55], [PLACE.kerbX + 6, PLACE.kerbS + 0.55],
]);

/** The estate's gate piers across the east end (z): either side of the pavements and the carriageway. */
export const GATE_PIERS = Object.freeze([PLACE.wallN[1] + 0.5, PLACE.kerbN - 0.5, STREET.kerbN - 0.4, STREET.kerbS + 0.4, PLACE.kerbS + 0.5, PLACE.wallS[0] - 0.5]);

/** The hackney coach stand by the north kerb (the coach and its pair), the gentleman's carriage by the steps. Facing west. */
export const STAND = Object.freeze({ x: 46, z: 10.6, ry: Math.PI / 2 });
export const CARRIAGE = Object.freeze({ x: 17, z: 10.6, ry: Math.PI / 2 });
/** The waterman's trough and pump at the stand, by the kerb; the watchman's box. */
export const TROUGH = Object.freeze({ x: 56, z: 7.9 });
export const WATCH_BOX = Object.freeze({ x: 71.5, z: 7.4 });

/**
 * The cab's round: out of the mews, up the lane, east along the street past the institution, round
 * the place before the gates, back west, down the lane, round the mews court and in again. Points.
 */
export const CAB_ROUTE = (() => {
  const pts = [];
  const arc = (cx, cz, r, a0, a1, n) => { for (let i = 1; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); pts.push([+(cx + Math.cos(a) * r).toFixed(2), +(cz + Math.sin(a) * r).toFixed(2)]); } };
  pts.push([-37.3, 49], [-37.3, 44], [-37.3, 30], [-37.3, 23.6]);
  arc(-30.6, 23.6, 6.7, Math.PI, Math.PI * 1.5, 7);        // turning east into the street
  pts.push([20, 16.6], [60, 16.6], [86, 16.6], [90, 19.4], [94, 19.8], [96.6, 16.6], [96.6, 11.2], [94, 7.8], [90, 7.8], [86.4, 10.6], [80, 12.9]);
  pts.push([40, 12.9], [-28.2, 12.9]);
  arc(-28.2, 21.4, 8.5, -Math.PI / 2, -Math.PI, 7);      // turning south into the lane
  pts.push([-36.7, 30], [-36.7, 44], [-34.4, 49.4], [-26, 51.2], [-24.4, 54], [-30, 55.6], [-46, 55.6], [-51, 53], [-46, 50.4], [-40, 50.2]);
  return pts;
})();

const line = (pts, profile) => ({ kind: 'line', line: pts, profile });
const rect = (x0, z0, x1, z1, h) => ({ kind: 'rect', x0, z0, x1, z1, h, blend: 0 });

export default {
  id: 'lab1800',
  bounds: { x0: -117.5, x1: 99, z0: -12, z1: 58.4 },
  ground: {
    cell: 1,
    // The institution's floor, its terrace and the laboratory held at y = 0, dropping sheer to the street.
    flat: { x0: -8, x1: 8, z0: -13, z1: 2.6, blend: 0 },
    features: [
      // the pavements' level everywhere (the town is flat)
      rect(-400, -400, 400, 400, Y.pave),
      // the carriageway: a kerb's height down, a crown along its middle; on east beyond the gates
      rect(STREET.roadX0, STREET.kerbN, 400, STREET.kerbS, Y.road),
      rect(PLACE.kerbX, PLACE.kerbN, 400, PLACE.kerbS, Y.road),
      line([[-400, STREET.crown], [400, STREET.crown]], [[-5, 0], [0, Y.crown - Y.road], [5, 0]]),
      // the areas: sunk light-wells before the fronts (under the houses too), stopped at the lane and the institution
      rect(STREET.x0, -20, INST.x0 - 0.5, STREET.wallN[0] + 0.5, Y.area),
      rect(INST.x1 + 0.5, -20, PLACE.x0, STREET.wallN[0] + 0.5, Y.area),
      rect(PLACE.x0 + 1, -20, PLACE.x1 + 30, PLACE.wallN[0] + 0.5, Y.area),
      rect(STREET.x0, STREET.wallS[1] - 0.5, LANE.x0 - 0.5, 40.4, Y.area),
      rect(LANE.x1 + 0.5, STREET.wallS[1] - 0.5, PLACE.x0, 40.4, Y.area),
      rect(PLACE.x0 + 1, PLACE.wallS[1] - 0.5, PLACE.x1 + 30, 45, Y.area),
      // the lane and the mews court: cobbled, a little below the pavement, a gutter down the court's middle
      rect(LANE.walk[0], STREET.wallS[0], LANE.walk[1], MEWS.north[1], Y.lane),
      rect(MEWS.x0, MEWS.z0, MEWS.x1, MEWS.z1, Y.mews),
      line([[MEWS.x0, 52], [MEWS.x1, 52]], [[-3, 0], [0, -0.07], [3, 0]]),
    ],
  },
  // The two doors beside the way back, through the laboratory's front wall onto the terrace.
  gates: DOORS.map((at) => ({ side: 'z1', at, w: 1.3, h: 2.6 })),
  solids: [
    ...institutionSolids(),
    ...houseSolids(),
    ...churchSolids(),
    ...laneAndMewsSolids(),
    ...streetSolids(),
  ],
  edges: [
    // the area railings along both rows (the shops stand on them; the institution's front breaks them)
    { line: [[STREET.x0, STREET.wallN[0] + 0.15], [INST.x0, STREET.wallN[0] + 0.15], [INST.x0, INST.face]], what: 'railings, north-west' },
    { line: [[INST.x1, INST.face], [INST.x1, STREET.wallN[0] + 0.15], [PLACE.x0 + 1, STREET.wallN[0] + 0.15], [PLACE.x0 + 1, PLACE.wallN[0] + 0.15], [PLACE.x1 + 1, PLACE.wallN[0] + 0.15]], what: 'railings, north-east' },
    { line: [[STREET.x0, STREET.wallS[1] - 0.15], [LANE.x0, STREET.wallS[1] - 0.15], [LANE.x0, STREET.faceS + 0.5]], what: 'railings, south-west' },
    { line: [[LANE.x1, STREET.faceS + 0.5], [LANE.x1, STREET.wallS[1] - 0.15], [PLACE.x0 + 1, STREET.wallS[1] - 0.15], [PLACE.x0 + 1, PLACE.wallS[1] - 0.15], [PLACE.x1 + 1, PLACE.wallS[1] - 0.15]], what: 'railings, south-east' },
    // the estate's gates, shut for the night, across the east end
    { line: [[PLACE.x1 - 0.4, PLACE.wallN[0] - 2], [PLACE.x1 - 0.4, PLACE.wallS[1] + 2]], h: 3, what: 'the gates' },
  ],
  light: {
    // Just after sunset in early summer: the last of the sun low in the west, almost along the
    // street, behind the steeple; a violet sky overhead deepening to blue in the east; coal smoke.
    sun: { dir: [0.97, -0.21, 0.07], color: '#ff9f6e', intensity: 0.95 },
    hemi: { sky: '#7a88bc', ground: '#4a3c34', intensity: 1.15 },
    sky: { zenith: '#1e2a56', horizon: '#c08870', haze: '#8a6a6c', cloud: 0.3 },
    fog: { color: '#5c5262', density: 0.0048 },
    area: 'lamp',
    shadowHeight: 18,
  },
  far: 1400,
  people: streetPeople(),
  lore: streetLore(),
  views: [[0, 12, 0], [0, 6, Math.PI], [-60, 6, Math.PI / 2], [50, 22, -Math.PI / 2], [-37, 50, 0.4], [-100, 14, Math.PI / 2], [92, 14, -Math.PI / 2], [-36.8, 32, Math.PI]],
};

/** The institution: its body round the laboratory, the strip of front before the room's wall, the columns, terrace, steps and cheeks. */
function institutionSolids() {
  const I = INST, out = [], T = 0.4, rx = 6.5 + T;
  out.push({ x: (I.x0 - rx) / 2, z: (I.back + I.face) / 2, w: -rx - I.x0, d: I.face - I.back, h: I.h, what: 'the institution, west' });
  out.push({ x: (rx + I.x1) / 2, z: (I.back + I.face) / 2, w: I.x1 - rx, d: I.face - I.back, h: I.h, what: 'the institution, east' });
  out.push({ x: 0, z: (I.back - 11 - T) / 2, w: 2 * rx, d: -11 - T - I.back, h: I.h, what: 'the institution, behind the laboratory' });
  // the front's thickness before the laboratory's wall, cut by the two doors; the great door's back in the middle
  const d0 = DOORS.map((x) => [x - 0.65, x + 0.65]);
  for (const [a, b] of [[-rx, d0[0][0]], [d0[0][1], d0[1][0]], [d0[1][1], rx]]) out.push({ x: (a + b) / 2, z: (T + I.face) / 2, w: b - a, d: I.face - T, h: I.h, what: 'the institution front' });
  for (const x of I.cols) out.push({ x, z: I.face + I.colR / 2, w: I.colR * 2, d: I.colR, h: I.colTop + 1, what: 'column' });
  // the terrace before the doors (flush with the floor) and the steps down to the pavement, with their cheeks
  const T0 = I.terrace, sEnd = I.steps.z0 + I.steps.n * I.steps.run;
  out.push({ x: 0, z: (T0.z0 + T0.z1) / 2, w: T0.x1 - T0.x0, d: T0.z1 - T0.z0, y: -0.8, top: 0, what: 'terrace' });
  for (let i = 0; i < I.steps.n; i++) out.push({ x: 0, z: I.steps.z0 + I.steps.run * (i + 0.5), w: T0.x1 - T0.x0, d: I.steps.run, y: -0.8, top: -0.15 * (i + 1), what: 'step' });
  for (const s of [-1, 1]) out.push({ x: s * (T0.x1 + I.cheek / 2), z: (T0.z0 + sEnd) / 2, w: I.cheek, d: sEnd - T0.z0, h: 1.5, what: 'cheek wall and lamp' });
  return out;
}

/** The terraces: each house's body, and the shops built out to the pavement (with their bow windows); the passages' gates. */
function houseSolids() {
  const out = [];
  for (const p of PASSAGES) {
    // its gates stand at the pavement's back, over the area's wall (as the shops' fronts do); behind them the way runs back
    const n = p.side === 'n', g = shopFront(p);
    out.push({ x: (p.x0 + p.x1) / 2, z: n ? g - 0.25 : g + 0.25, w: p.x1 - p.x0, d: 0.5, y: Y.area - 0.2, h: 6.4, what: 'the gates of a passage' });
    out.push({ x: (p.x0 + p.x1) / 2, z: n ? p.face - p.depth / 2 : p.face + p.depth / 2, w: p.x1 - p.x0, d: p.depth, h: 4, what: 'the way behind a passage' });
  }
  for (const h of HOUSES) {
    const n = h.side === 'n', z0 = n ? h.face - h.depth : h.face, z1 = n ? h.face : h.face + h.depth;
    out.push({ x: (h.x0 + h.x1) / 2, z: (z0 + z1) / 2, w: h.x1 - h.x0, d: z1 - z0, h: h.eaves, what: `house${h.shop ? `, ${h.shop}` : ''}` });
    if (h.shop) {
      const f = shopFront(h), a = n ? h.face : f, b = n ? f : h.face;
      out.push({ x: (h.x0 + h.x1) / 2, z: (a + b) / 2, w: h.x1 - h.x0, d: b - a, y: Y.area - 0.2, h: 7.6, what: `shop, ${h.shop}` });
      // the bow windows standing out over the pavement
      out.push({ x: (h.x0 + h.x1) / 2, z: n ? f + 0.36 : f - 0.36, w: h.x1 - h.x0 - 0.6, d: 0.72, h: 3.4, what: 'bow windows' });
    }
  }
  return out;
}

function churchSolids() {
  const C = CHURCH, P = C.portico, out = [];
  out.push({ x: (C.back + C.front) / 2, z: (C.z0 + C.z1) / 2, w: C.front - C.back, d: C.z1 - C.z0, h: 16, what: 'the church' });
  // the portico's floor (up five steps), its columns and the walls closing its ends, the steps
  out.push({ x: (P.x0 + P.x1) / 2, z: (P.z0 + P.z1) / 2, w: P.x1 - P.x0, d: P.z1 - P.z0, y: -1, top: C.floor, what: 'portico floor' });
  for (let i = 0; i < C.steps.n; i++) out.push({ x: C.steps.x0 + C.steps.run * (i + 0.5), z: (P.z0 + P.z1) / 2, w: C.steps.run, d: P.z1 - P.z0, y: -1, top: C.floor - 0.15 * (i + 1), what: 'church step' });
  for (const z of C.cols) out.push({ x: P.x1 - 0.7, z, w: 1.1, d: 1.1, h: 10, what: 'portico column' });
  for (const z of [P.z0 + 0.4, P.z1 - 0.4]) out.push({ x: (P.x0 + P.x1) / 2 - 0.4, z, w: P.x1 - P.x0 - 0.8, d: 0.8, h: 10, what: 'portico wall' });
  return out;
}

function laneAndMewsSolids() {
  const L = LANE, M = MEWS, out = [];
  // the lane between the houses' yard walls
  for (const [a, b] of [[L.x0, L.walk[0]], [L.walk[1], L.x1]]) out.push({ x: (a + b) / 2, z: (STREET.faceS + 0.5 + M.north[0]) / 2, w: b - a, d: M.north[0] - STREET.faceS - 0.5, h: 3, what: 'yard wall by the lane' });
  // the mews: stables and coach houses round the court, the arch through the north range
  out.push({ x: (M.west[0] + M.arch[0]) / 2, z: (M.north[0] + M.north[1]) / 2, w: M.arch[0] - M.west[0], d: M.north[1] - M.north[0], h: 7, what: 'mews, north range' });
  out.push({ x: (M.arch[1] + M.east[1]) / 2, z: (M.north[0] + M.north[1]) / 2, w: M.east[1] - M.arch[1], d: M.north[1] - M.north[0], h: 7, what: 'mews, north range' });
  out.push({ x: (M.arch[0] + M.arch[1]) / 2, z: (M.north[0] + M.north[1]) / 2, w: M.arch[1] - M.arch[0], d: M.north[1] - M.north[0], y: 3.4, h: 3.6, what: 'the mews arch' });
  out.push({ x: (M.west[0] + M.east[1]) / 2, z: (M.south[0] + M.south[1]) / 2, w: M.east[1] - M.west[0], d: M.south[1] - M.south[0], h: 7, what: 'mews, south range' });
  out.push({ x: (M.west[0] + M.west[1]) / 2, z: (M.north[1] + M.south[0]) / 2, w: M.west[1] - M.west[0], d: M.south[0] - M.north[1], h: 7, what: 'mews, west range' });
  out.push({ x: (M.east[0] + M.east[1]) / 2, z: (M.north[1] + M.south[0]) / 2, w: M.east[1] - M.east[0], d: M.south[0] - M.north[1], h: 7, what: 'mews, east range' });
  // in the court: the pump and trough, the dung pit, a cart with its shafts down, hay
  out.push({ x: -30, z: 47.2, w: 2.4, d: 0.8, h: 0.8, what: 'mews trough' }, { x: -28.4, z: 46.75, w: 0.5, d: 0.5, h: 2, what: 'mews pump' });
  out.push({ x: -54.8, z: 48.6, w: 2.2, d: 3.4, h: 1.3, what: 'the dung pit' });
  out.push({ x: -20.6, z: 54.4, w: 2.0, d: 4.4, ry: 0.25, h: 1.6, what: 'a cart' });
  out.push({ x: -46, z: 47.2, w: 2.6, d: 1.4, h: 1.2, what: 'hay' });
  return out;
}

/** The street's furniture: lamp posts, the coaches standing, the trough and pump, the watchman's box, the gates' piers, posts. */
function streetSolids() {
  const out = [];
  for (const [x, z] of LAMPS) out.push({ x, z, w: 0.36, d: 0.36, h: 3.6, what: 'lamp post' });
  for (const v of [STAND, CARRIAGE]) out.push({ x: v.x - 1.6, z: v.z, w: 10.4, d: 1.9, h: 2.4, what: 'a coach and its horses' });
  out.push({ x: TROUGH.x, z: TROUGH.z, w: 2.6, d: 0.8, h: 0.9, what: 'horse trough' }, { x: TROUGH.x + 1.8, z: TROUGH.z - 0.1, w: 0.45, d: 0.45, h: 2.1, what: 'pump' });
  out.push({ x: WATCH_BOX.x, z: WATCH_BOX.z, w: 1.1, d: 1.1, h: 2.4, what: "the watchman's box" });
  for (const z of GATE_PIERS) out.push({ x: PLACE.x1 + 0.2, z, w: 1.0, d: 1.0, h: 3.4, what: 'gate pier' });
  // the kerbs and the areas' walls: standing on them keeps the feet on the pavement's level (the 1 m height grid smears the drop)
  const strip = (x0, x1, z0, z1, what) => out.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: Y.area - 0.2, top: Y.pave + 0.02, what });
  strip(STREET.roadX0, PLACE.kerbX, STREET.kerbN - 1, STREET.kerbN, 'north kerb');
  strip(STREET.roadX0, PLACE.kerbX, STREET.kerbS, STREET.kerbS + 1, 'south kerb');
  strip(PLACE.kerbX - 1, PLACE.kerbX, PLACE.kerbN, STREET.kerbN, 'kerb, the place');
  strip(PLACE.kerbX - 1, PLACE.kerbX, STREET.kerbS, PLACE.kerbS, 'kerb, the place');
  strip(PLACE.kerbX, PLACE.x1 + 2, PLACE.kerbN - 1, PLACE.kerbN, 'kerb, the place');
  strip(PLACE.kerbX, PLACE.x1 + 2, PLACE.kerbS, PLACE.kerbS + 1, 'kerb, the place');
  strip(STREET.x0, INST.x0, STREET.wallN[0], STREET.wallN[1], 'area wall');
  strip(INST.x1, PLACE.x0 + 1, STREET.wallN[0], STREET.wallN[1], 'area wall');
  strip(PLACE.x0, PLACE.x1 + 2, PLACE.wallN[0], PLACE.wallN[1], 'area wall');
  strip(STREET.x0, LANE.x0, STREET.wallS[0], STREET.wallS[1], 'area wall');
  strip(LANE.x1, PLACE.x0 + 1, STREET.wallS[0], STREET.wallS[1], 'area wall');
  strip(PLACE.x0, PLACE.x1 + 2, PLACE.wallS[0], PLACE.wallS[1], 'area wall');
  // posts (old cannon) at the lane's mouth, keeping wheels off the corners
  for (const x of [LANE.x0 + 0.7, LANE.x1 - 0.7]) out.push({ x, z: STREET.wallS[0] + 0.4, w: 0.34, d: 0.34, h: 1, what: 'post' });
  return out;
}

/**
 * The people out at dusk: gentlemen in tailcoats and top hats and ladies in pelisses and bonnets
 * arriving for the evening's discourse and gathering by the steps; the institution's porter; a
 * lamplighter going his round with his ladder; a crossing-sweeper at work; a muffin man with his
 * tray on his head; servants on errands; the watchman by his box; coachmen; in the mews, a groom at
 * the pump and a stable lad with a truss of hay.
 * who: 'coat' (a gentleman), 'gown' (a lady), 'work' (a working man), 'maid' (a working woman):
 * the art supplies their cut (render/worlds/lab1800.js).
 */
function streetPeople() {
  const out = [];
  const pn = 6.2, ps = 21.6; // the pavements' walking lines
  // arriving for the discourse: along the north pavement from both ends to the steps, and away again
  out.push({ who: 'coat', act: 'walk', item: 'staff', path: [[-96, pn], [-12, pn], [-6, 4.4]], speed: 1.05, start: 10 });
  out.push({ who: 'gown', act: 'walk', path: [[-95, pn - 0.7], [-12, pn - 0.7], [-5.4, 4.1]], speed: 1.0, start: 9 });
  out.push({ who: 'coat', act: 'walk', path: [[80, pn], [12, pn], [6.5, 4.4]], speed: 1.1, start: 30 });
  out.push({ who: 'gown', act: 'walk', item: 'basket', path: [[81, pn - 0.6], [12, pn - 0.6], [5.9, 4.1]], speed: 1.05, start: 31 });
  out.push({ who: 'coat', act: 'walk', item: 'staff', path: [[-40, 7.4], [40, 7.4]], speed: 0.95, start: 55 });
  // standing by the steps, talking before they go in
  out.push({ who: 'coat', act: 'stand', at: [-10.6, 5.0], yaw: -1.9 }, { who: 'gown', act: 'stand', at: [-11.6, 4.6], yaw: 1.3 }, { who: 'coat', act: 'stand', at: [-11.2, 6.0], yaw: 2.8, item: 'staff' });
  out.push({ who: 'gown', act: 'stand', at: [10.8, 4.4], yaw: -1.2 }, { who: 'coat', act: 'stand', at: [11.9, 4.9], yaw: 1.7 });
  // the porter at the door, in his livery
  out.push({ who: 'coat', act: 'stand', at: [-5.4, 2.1], yaw: Math.PI * 0.95, cloth: 0x2a3a5a, cloth3: 0x1a1a1a, talk: 'porter' });
  // the lamplighter, his ladder on his shoulder, along the south pavement
  out.push({ who: 'work', act: 'walk', item: 'hoe', path: [[-100, ps + 0.9], [80, ps + 0.9]], speed: 1.2, start: 20, cloth: 0x4a4436 });
  // a crossing-sweeper at work on the crossing before the institution
  out.push({ who: 'work', act: 'hoe', item: 'sickle', at: [-2.5, 10.6], yaw: 0.3, cloth: 0x5a4a38, cloth3: 0x2a2018 });
  // the muffin man, his tray on his head
  out.push({ who: 'work', act: 'carry', item: 'basket', path: [[70, ps], [-30, ps], [-31, 24]], speed: 0.8, start: 5, cloth: 0x6a5a48 });
  // a coal heaver with his sack, servants on errands, a gentleman and a lady walking west on the south side
  out.push({ who: 'work', act: 'walk', item: 'sheaf', path: [[-28, ps - 1.0], [-100, ps - 1.0]], speed: 0.85, start: 40, cloth: 0x2e2a26, cloth3: 0x1a1612 });
  out.push({ who: 'maid', act: 'walk', item: 'basket', path: [[20, ps + 0.4], [76, ps + 0.4]], speed: 1.15, start: 3 });
  out.push({ who: 'maid', act: 'walk', item: 'jar', path: [[-90, ps], [-46, ps], [-44.5, 23.8]], speed: 1.0, start: 17 });
  out.push({ who: 'coat', act: 'walk', path: [[60, ps - 0.6], [-20, ps - 0.6]], speed: 1.0, start: 60 });
  out.push({ who: 'gown', act: 'walk', path: [[60, ps - 1.3], [-20, ps - 1.3]], speed: 1.0, start: 60.4 });
  // the watchman by his box with his staff; the waterman at the trough
  out.push({ who: 'work', act: 'stand', item: 'staff', at: [70.1, 6.8], yaw: 2.4, cloth: 0x3a3428 });
  out.push({ who: 'work', act: 'pour', item: 'pot', at: [55.4, 9.2], yaw: 0, cloth: 0x4a3c2e });
  // the carriage's coachman standing by his horses' heads
  out.push({ who: 'work', act: 'stand', at: [10.2, 8.3], yaw: 1.5, cloth: 0x3a2a22, cloth3: 0x1a1612 });
  // the gatekeeper before the gates
  out.push({ who: 'work', act: 'stand', item: 'staff', at: [96.5, 6.2], yaw: -1.6, cloth: 0x3a3a4a });
  // in the mews: a groom at the pump, a stable lad with a truss of hay, a maid going down the lane
  out.push({ who: 'work', act: 'pour', item: 'pot', at: [-28.6, 48.3], yaw: 0.3, cloth: 0x5a4a36 });
  out.push({ who: 'work', act: 'walk', item: 'sheaf', path: [[-50, 57.0], [-26, 57.0]], speed: 0.7, start: 2, cloth: 0x6a5840 });
  out.push({ who: 'maid', act: 'walk', item: 'jar', path: [[-37, 26], [-37, 47], [-31, 50.6]], speed: 0.9, start: 12 });
  return out;
}

/**
 * Where the era lore (docs/data/lore/lab1800.json) is found: each sight's place (stand within r of
 * (x, z), facing `at`), and which of the people say which role's lines (core/lore.js).
 */
function streetLore() {
  const I = INST, pave = Y.pave, lamp = LAMPS.find(([x, z]) => x === 14 && z < STREET.crown);
  const bay = (a, b) => (I.cols[a] + I.cols[b]) / 2; // the middle of a bay between two columns
  const mewsMid = [(MEWS.x0 + MEWS.x1) / 2, (MEWS.z0 + MEWS.z1) / 2];
  return {
    sights: [
      // the front of columns and its frieze, from the pavement before the steps
      { id: 'the-institution', x: 0, z: 7, r: 4.5, at: [0, 12, I.face] },
      // the east of the two bills in their frames beside the side doors (the porter stands by the west one)
      { id: 'the-discourse-bill', x: bay(6, 7), z: I.terrace.z1 - 0.3, r: 2.5, at: [bay(6, 7), 2.0, I.face + 0.1] },
      // the lit first-floor windows, from the north pavement west of the steps
      { id: 'the-lecture-theatre', x: bay(1, 2), z: 5.5, r: 4, at: [bay(1, 2), 7.2, I.face] },
      { id: 'the-gas-lamps', x: lamp[0], z: lamp[1] - 2, r: 3.5, at: [lamp[0], pave + 3.4, lamp[1]] },
      { id: 'the-carriage-by-the-steps', x: CARRIAGE.x + 2, z: STREET.kerbN - 1.4, r: 4, at: [CARRIAGE.x, pave + 1.6, CARRIAGE.z] },
      { id: 'the-hackney-stand', x: STAND.x, z: STREET.kerbN - 2.2, r: 4.5, at: [STAND.x - 1.6, pave + 1.6, STAND.z] },
      // the cab is read where its round turns between the street and the lane, from the south pavement
      { id: 'the-cab', x: LANE.x1 + 6, z: STREET.kerbS + 2.6, r: 4.5, at: [LANE.x1 + 1, pave + 0.8, STREET.kerbS - 2] },
      // a north area and its railings, east of the institution, from the pavement over its coal holes
      { id: 'the-areas', x: 30, z: STREET.wallN[1] + 1.4, r: 3.5, at: [30, Y.area + 1.2, (STREET.faceN + STREET.wallN[0]) / 2] },
      { id: 'the-terraces', x: 28, z: STREET.kerbS + 3.5, r: 4, at: [28, 7, STREET.faceS] },
      // the bookseller's and the chemist's bow windows, across from the institution
      { id: 'the-bow-windows', x: -3.4, z: STREET.wallS[0] - 2.5, r: 3.5, at: [-3.4, pave + 1.6, STREET.wallS[0]] },
      { id: 'the-watch-box', x: WATCH_BOX.x + 1.1, z: WATCH_BOX.z - 1.8, r: 3.2, at: [WATCH_BOX.x, pave + 1.4, WATCH_BOX.z] },
      // the portico and the steeple, from the street's west end
      { id: 'the-church-portico', x: CHURCH.portico.x1 + 4, z: CHURCH.zc, r: 5, at: [CHURCH.front, 9, CHURCH.zc] },
      // the court, from just inside the arch
      { id: 'the-mews', x: (MEWS.arch[0] + MEWS.arch[1]) / 2, z: MEWS.z0 + 3, r: 4, at: [(MEWS.arch[0] + MEWS.arch[1]) / 2, 2.5, MEWS.z1 - 2] },
    ],
    people: [
      // (the porter carries his own talk)
      { id: 'lamplighter', act: 'walk', item: 'hoe' },
      { id: 'crossing-sweeper', act: 'hoe' },
      { id: 'muffin-man', act: 'carry', item: 'basket' },
      { id: 'watchman', act: 'stand', item: 'staff', near: [WATCH_BOX.x, WATCH_BOX.z, 4] },
      { id: 'waterman', act: 'pour', near: [TROUGH.x, TROUGH.z, 4] },
      { id: 'groom', act: 'pour', near: [...mewsMid, 14] },
      { id: 'coachman', who: 'work', act: 'stand', item: null, near: [CARRIAGE.x, CARRIAGE.z, 8] },
      { id: 'lecture-goer', act: 'stand', who: 'gown' },
      { id: 'lecture-goer', act: 'stand', who: 'coat', near: [0, 5, 14] },
    ],
  };
}
