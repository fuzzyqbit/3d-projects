// The world round the smithy, about 1500 BC (docs/superpowers/plans/2026-11-28-worlds.md). Pure data and
// arithmetic: no drawing. The art that goes with it is docs/js/render/worlds/smithy.js, which reads the
// same layout from here.
//
// A hillside village of the Atlantic Bronze Age, in the manner of the settlements by the copper mines
// of north Wales (the Great Orme's workings were at their busiest about 1500 BC): the ground rises to
// the north to a crag of grey rock stained green with copper ore, worked in an open cut, its spoil
// tipped below; the village's roundhouses stand on platforms cut into the slope, their doors to the
// south-east; the smithy (the original room, x -6..6, z -11..0) on its own terrace, its yard to the
// west with the smelting furnace, the slag and the charcoal; a stream along the valley bottom to the
// south, crossed by stepping stones and a log bridge, with a burnt mound beside it; small fields
// beyond it being reaped, pens for the cattle and the pigs to the east, sheep on the knoll beyond, a
// charcoal-burners' clamp smoking in the wood to the north-west, and the woods closing round.
// Late afternoon in late summer (harvest), the sun low in the south-west.
//
// (x east, z south; y = 0 on the smithy's floor.)
import { exactHeight } from '../core/terrain.js';

/** The smithy's doorway onto its yard, in the west wall (the room's dressing frames it). */
export const DOOR = { z: -3.0, w: 1.4, h: 2.05 };
/** The yard west of the smithy, held level with its floor. */
export const YARD = { x0: -18, x1: 7.5, z0: -12.8, z1: 3.5 };

/** The stream's course along the valley bottom, west to east (it falls that way), before its meanders. */
const COURSE = [[-180, 26], [-130, 30], [-95, 35], [-62, 41], [-30, 45.5], [0, 46.5], [26, 45], [52, 48], [80, 53], [112, 59], [180, 68]];
const courseZ = (x) => {
  if (x <= COURSE[0][0]) return COURSE[0][1];
  for (let i = 1; i < COURSE.length; i++) if (x <= COURSE[i][0]) { const [ax, az] = COURSE[i - 1], [bx, bz] = COURSE[i]; return az + (bz - az) * (x - ax) / (bx - ax); }
  return COURSE[COURSE.length - 1][1];
};
/** The stream itself, wandering either side of its course, every 6 m. */
export const STREAM = [];
for (let x = -180; x <= 180; x += 6) STREAM.push([x, +(courseZ(x) + 1.9 * Math.sin(x * 0.083 + 0.7) + 0.8 * Math.sin(x * 0.21 + 2.1)).toFixed(2)]);
/** Across the stream (+ to the south): its bed and banks. The water stands BED_WATER above the bed. */
const STREAM_PROFILE = [[-7, 0], [-4.2, -0.15], [-2.4, -0.75], [-1.3, -1.1], [1.3, -1.1], [2.4, -0.75], [4.2, -0.15], [7, 0]];
export const BED_WATER = 0.42;
/** How far out from the stream's middle the walker may go (the water's edge, a little in). */
export const BANK_EDGE = 3.1;
/** The stream's middle at x (it runs west to east). */
export function streamZ(x) {
  const S = STREAM;
  if (x <= S[0][0]) return S[0][1];
  for (let i = 1; i < S.length; i++) if (x <= S[i][0]) { const [ax, az] = S[i - 1], [bx, bz] = S[i]; return az + (bz - az) * (x - ax) / (bx - ax); }
  return S[S.length - 1][1];
}
/** The crossings: stepping stones south of the village, a log bridge to the east pasture. */
export const STONES_X = -14, BRIDGE_X = 48;

/**
 * The roundhouses: {x, z, r (the wall's radius), h (the wall's height), door (the doorway's bearing on
 * the map, radians from east toward south: about south-east), thatch (straw, reed or heather)}.
 */
export const HOUSES = [
  { x: -28, z: -6, r: 4.7, h: 1.95, door: 0.78, thatch: 'straw' },
  { x: -41, z: 9, r: 4.0, h: 1.75, door: 0.95, thatch: 'reed' },
  { x: -24, z: 17, r: 3.8, h: 1.7, door: 0.55, thatch: 'heather' },
  { x: -53, z: -13, r: 4.3, h: 1.8, door: 0.9, thatch: 'reed' },
  { x: -38, z: -27, r: 3.6, h: 1.6, door: 0.62, thatch: 'straw' },
  { x: -60, z: 13, r: 3.3, h: 1.55, door: 1.1, thatch: 'heather' },
  { x: 21, z: 15, r: 4.2, h: 1.8, door: 0.72, thatch: 'straw' },
  { x: 25, z: -11, r: 3.8, h: 1.7, door: 0.86, thatch: 'reed' },
];
/** A four-post granary on legs, its floor clear of rats and damp. */
export const GRANARY = { x: -47, z: -1, w: 2.6, d: 2.6, ry: 0.2 };
/** The smelting furnace in the yard, the slag heap, the ore heap, the woodpile against the smithy, the trough. */
export const FURNACE = { x: -12, z: -7.2 };
export const SLAG = { x: -16.2, z: -9.4, r: 1.5 };
export const ORE = { x: -15.2, z: -3.4 };
export const WOODPILE = { x: -7.15, z0: -10.2, z1: -5.2 };
export const TROUGH = { x: -8.6, z: 1.2, ry: 0.1 };
export const CHARCOAL = { x: -8.9, z: -12.0 };
/** The lean-to of hurdles and thatch against the smithy's south wall, round the arch's back. */
export const LEANTO = { x0: -3.4, x1: 3.4, z0: 0.4, z1: 2.7 };

/** The copper crag: its foot along the south face, the open cut in it, and the spoil heaps below. */
export const CRAG = { x0: 28, x1: 60, z: -60, cut: { x0: 41.5, x1: 46, depth: 7 } };
export const SPOIL = [{ x: 37, z: -50, r: 6.5, h: 2.2 }, { x: 51, z: -51, r: 5.5, h: 1.7 }, { x: 45, z: -44, r: 4.5, h: 1.2 }, { x: 31, z: -54, r: 4, h: 1.1 }];
/** The charcoal-burners' clamp in the wood to the north-west, and its stacked cordwood. */
export const CLAMP = { x: -56, z: -63, r: 3.2, h: 1.5 };
/** The burnt mound by the stream: a crescent of fire-cracked stone round a timber trough. */
export const BURNT = { x: -38, z: 39 };

/** Hurdle pens: the cattle's and the pigs' east of the smithy, the sheepfold on the knoll. gate: the gap's middle. */
export const PENS = [
  { x0: 33, x1: 47, z0: 0, z1: 11, gate: [33, 4.5], kind: 'cattle' },
  { x0: 23, x1: 29, z0: 23, z1: 28, gate: [26, 23], kind: 'pigs' },
  { x0: 72, x1: 82, z0: -6, z1: 3, gate: [72, -1.5], kind: 'fold' },
];
/** Fields {x0, z0, x1, z1, crop, reaped (the fraction cut, from x0)}, and garden plots by the houses. */
export const FIELDS = [
  { x0: -64, x1: -32, z0: 55, z1: 76, crop: 'barley', reaped: 0.42 },
  { x0: -27, x1: 3, z0: 57, z1: 78, crop: 'wheat', reaped: 0.18 },
  { x0: 8, x1: 37, z0: 56, z1: 76, crop: 'stubble' },
  { x0: 58, x1: 90, z0: 58, z1: 78, crop: 'barley', reaped: 0.3 },
  { x0: -95, x1: -68, z0: 50, z1: 72, crop: 'fallow' },
  { x0: -30, x1: -10, z0: -52, z1: -36, crop: 'wheat', reaped: 0 },
  { x0: -72, x1: -48, z0: -47, z1: -31, crop: 'stubble' },
];
export const GARDENS = [
  { x0: -36, x1: -30, z0: 15, z1: 22, crop: 'beans' },
  { x0: -51, x1: -45, z0: 17, z1: 24, crop: 'flax' },
  { x0: 9, x1: 15, z0: 23, z1: 29, crop: 'beans' },
  { x0: -18, x1: -13, z0: 8, z1: 13, crop: 'greens' },
];

/** The tracks, worn to the bare earth: yard to the mine, yard to the clamp, the village lanes, down to the crossings. */
export const TRACKS = [
  [[-11, -12], [-6, -18], [4, -24], [18, -32], [30, -41], [38, -48], [43.5, -54]],
  [[-15, -11], [-24, -20], [-34, -33], [-44, -45], [-52, -58]],
  [[-17, 0], [-24, 4], [-33, 3], [-45, 0], [-55, -6]],
  [[-17, 2], [-18, 12], [-16, 26], [-14.5, 38], [-14, 54], [-12, 60]],
  [[-24, 4], [-31, 14], [-38, 30], [-38, 36]],
  [[6, 2], [14, 6], [21, 9]],
  [[8, -2], [18, 2], [28, 4], [29, 14], [40, 28], [47, 39], [48, 56], [52, 62]],
  [[-17, -2], [-30, -14], [-36, -22]],
  [[6, -6], [16, -8], [21, -8]],
];

/** The herd's round on the knoll (the sheep go ahead of the herdsman along it: the art moves them). */
export const HERD = [[60, -14], [70, -18], [84, -14], [90, -2], [88, 14], [76, 22], [64, 18], [58, 4]];

/** The walk area: the woods close it on every side. */
const BOUNDS = { x0: -100, x1: 100, z0: -88, z1: 82 };

const line = (pts, profile, extra = {}) => ({ kind: 'line', line: pts, profile, ...extra });
/** The land before the house platforms and the stream are cut into it. */
const LAND = [
  { kind: 'noise', amp: 0.38, scale: 37 },
  // the hillside rising north out of the valley, the valley falling a little to the east
  { kind: 'slope', from: [0, 42], to: [0, -100], h0: -4.6, h1: 11 },
  { kind: 'slope', from: [-150, 0], to: [150, 0], h0: 1.8, h1: -1.8 },
  // the far side of the valley rising south to the woods
  { kind: 'slope', from: [0, 47], to: [0, 125], h0: 0, h1: 9 },
  // the spur the crag stands on, the west shoulder of the hill, the east knoll where the sheep graze
  { kind: 'hill', x: 44, z: -60, r: 36, rz: 26, h: 4.5 },
  { kind: 'hill', x: -100, z: -38, r: 58, h: 6 },
  { kind: 'hill', x: 88, z: 2, r: 34, rz: 30, h: 3.2 },
  { kind: 'noise', amp: 0.6, scale: 90 },
];
/** The lie of the land before anything is cut into it. */
export const land = (x, z) => exactHeight(LAND, x, z);
/** Each roundhouse, the granary and the pens on its own level platform cut into the slope. */
const PLATFORMS = [
  ...HOUSES.map((h) => { const m = h.r + 2.6; return { kind: 'rect', x0: h.x - m, x1: h.x + m, z0: h.z - m, z1: h.z + m, h: +land(h.x, h.z).toFixed(2), blend: 3.5 }; }),
  { kind: 'rect', x0: GRANARY.x - 2.6, x1: GRANARY.x + 2.6, z0: GRANARY.z - 2.6, z1: GRANARY.z + 2.6, h: +land(GRANARY.x, GRANARY.z).toFixed(2), blend: 3 },
  ...PENS.map((p) => ({ kind: 'rect', x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, h: +land((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2).toFixed(2), blend: 5 })),
];
/** The crag's foot cut back, the floor of the open cut, the spoil tipped below, the clamp's mound, the burnt mound. */
export const CRAG_FLOOR = +(land(44, CRAG.z + 2) - 0.3).toFixed(2);
const WORKINGS = [
  { kind: 'rect', x0: CRAG.x0 + 2, x1: CRAG.x1 - 2, z0: CRAG.z - 2, z1: CRAG.z + 4, h: CRAG_FLOOR, blend: 6 },
  { kind: 'rect', x0: CRAG.cut.x0, x1: CRAG.cut.x1, z0: CRAG.z - CRAG.cut.depth - 2, z1: CRAG.z, h: +(CRAG_FLOOR - 0.2).toFixed(2), blend: { x0: 0.5, x1: 0.5, z0: 0, z1: 3 } },
  ...SPOIL.map((s) => ({ kind: 'hill', x: s.x, z: s.z, r: s.r, h: s.h })),
  { kind: 'hill', x: CLAMP.x, z: CLAMP.z, r: CLAMP.r, h: CLAMP.h },
  { kind: 'hill', x: BURNT.x, z: BURNT.z, r: 4.5, h: 0.8 },
];
/** Where the harvest's lore is read from: the near (north) edge of the barley across the stream. */
const HARVEST_VIEW = { x: -44, z: FIELDS[0].z0 - 1.2 };
/**
 * The field banks: a low lynchet along each field's downhill edge, where the soil crept down by the
 * plough piles up. The fields across the stream fall north to it, so theirs is the north edge; the two
 * up the hill fall south. Each is {z, out (-1: on the field's north edge, +1: its south), runs: [[xa,
 * xb], ...] (the bank stops short where the stream's own bank comes up to it), gaps: [x, ...] (where a
 * track or the harvest's reading spot crosses it: the art's hedge or fence is open there)}.
 */
export const FIELD_BANKS = FIELDS.map((f) => {
  let lowN = 0, lowS = 0;
  for (let x = f.x0; x <= f.x1; x += 1) { lowN += land(x, f.z0); lowS += land(x, f.z1); }
  const out = lowN < lowS ? -1 : 1, z = out < 0 ? f.z0 - 0.6 : f.z1 + 0.6;
  // clear of the stream: the bank's foot (2.4 m out) beyond the top of the stream's bank (4.2 m from its middle)
  const clear = (x) => (out < 0 ? z - 2.4 >= streamZ(x) + 4.2 : z + 2.4 <= streamZ(x) - 4.2);
  const runs = [];
  let a = null;
  for (let x = f.x0 - 1; x <= f.x1 + 1 + 1e-9; x += 1) {
    if (clear(x)) { if (a === null) a = x; continue; }
    if (a !== null && x - 1 - a >= 4) runs.push([a, x - 1]);
    a = null;
  }
  if (a !== null && f.x1 + 1 - a >= 4) runs.push([a, f.x1 + 1]);
  const gaps = [];
  for (const t of TRACKS) for (let i = 1; i < t.length; i++) {
    const [ax, az] = t[i - 1], [bx, bz] = t[i];
    if ((az - z) * (bz - z) > 0 || az === bz) continue;
    const x = ax + (bx - ax) * (z - az) / (bz - az);
    if (runs.some(([xa, xb]) => x >= xa && x <= xb)) gaps.push(+x.toFixed(2));
  }
  if (Math.abs(HARVEST_VIEW.z - z) < 4 && runs.some(([xa, xb]) => HARVEST_VIEW.x >= xa && HARVEST_VIEW.x <= xb)) gaps.push(HARVEST_VIEW.x);
  return { z, out, runs, gaps };
});
const LYNCHETS = FIELD_BANKS.flatMap((b) => b.runs.map(([xa, xb]) => line([[xa, b.z], [xb, b.z]], [[-2.4, 0], [-0.5, 0.45], [0.5, 0.45], [2.4, 0]])));
const FEATURES = [...LAND, ...PLATFORMS, ...WORKINGS, ...LYNCHETS, line(STREAM, STREAM_PROFILE)];
const ground = (x, z) => exactHeight(FEATURES, x, z);

/** The stream's bed at its middle at x. */
export function streamBed(x) { return ground(x, streamZ(x)); }

/** The stepping stones: each a solid whose top is the tread, across the water from bank to bank. */
export const STEPS = (() => {
  const x = STONES_X, zc = streamZ(x), water = streamBed(x) + BED_WATER, out = [];
  for (let d = -2.625; d <= 2.63; d += 0.75) out.push({ x, z: +(zc + d).toFixed(3), top: +(water + 0.2).toFixed(3), y: +(water - 1.2).toFixed(3) });
  return out;
})();
/** The log bridge: its deck from bank to bank, a solid every metre along it. */
export const BRIDGE = (() => {
  const x = BRIDGE_X, zc = streamZ(x), za = zc - 4.6, zb = zc + 4.6, ya = ground(x, za) + 0.24, yb = ground(x, zb) + 0.24, out = [];
  for (let z = za; z < zb - 0.01; z += 1) {
    const t = (z + 0.5 - za) / (zb - za);
    out.push({ x, z: +(z + 0.5).toFixed(3), top: +(ya + (yb - ya) * t).toFixed(3) });
  }
  return { x, za, zb, ya, yb, segs: out };
})();

/** The line inside the trees the walker may not pass, all round (the bounds' backstop is just beyond). */
export function woodsEdge() {
  const pts = [], wob = (t, k) => Math.sin(t * 0.09 + k) * 2.2 + Math.sin(t * 0.23 + 2 * k) * 1.1;
  for (let x = -96; x < 96; x += 8) pts.push([x, +(-84 + wob(x, 1)).toFixed(2)]);
  for (let z = -84; z < 78; z += 8) pts.push([+(96 + wob(z, 2)).toFixed(2), z]);
  for (let x = 96; x > -96; x -= 8) pts.push([x, +(78 + wob(x, 3)).toFixed(2)]);
  for (let z = 78; z > -84; z -= 8) pts.push([+(-96 + wob(z, 4)).toFixed(2), z]);
  pts.push(pts[0]);
  return pts;
}

/** The stream's two banks as edges, open at the crossings, with the crossings walled along their sides. */
function streamEdges() {
  const out = [];
  const bank = (side, xa, xb) => {
    const pts = [];
    for (let x = xa; x < xb; x += 4) pts.push([x, +(streamZ(x) + side * BANK_EDGE).toFixed(2)]);
    pts.push([xb, +(streamZ(xb) + side * BANK_EDGE).toFixed(2)]);
    return pts;
  };
  const gaps = [[STONES_X, 0.8], [BRIDGE_X, 0.75]];
  for (const side of [-1, 1]) {
    let a = BOUNDS.x0 - 2;
    for (const [gx, gw] of gaps) { out.push({ line: bank(side, a, gx - gw), what: 'the stream' }); a = gx + gw; }
    out.push({ line: bank(side, a, BOUNDS.x1 + 2), what: 'the stream' });
  }
  for (const [gx, gw] of gaps) for (const s of [-1, 1]) {
    const x = gx + s * gw;
    out.push({ line: [[x, +(streamZ(x) - BANK_EDGE).toFixed(2)], [x, +(streamZ(x) + BANK_EDGE).toFixed(2)]], what: gx === BRIDGE_X ? 'the bridge side' : 'beside the stepping stones' });
  }
  return out;
}

/** A roundhouse's wall as a ring of short straight pieces (the walker meets the wall, not a square round it), and its porch posts. */
function ringSolids(h) {
  const n = 12, out = [], chord = 2 * h.r * Math.tan(Math.PI / n) + 0.2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push({ x: +(h.x + Math.cos(a) * (h.r - 0.1)).toFixed(3), z: +(h.z + Math.sin(a) * (h.r - 0.1)).toFixed(3), w: 0.5, d: +chord.toFixed(3), ry: +(-a).toFixed(4), h: h.h + 0.4, what: 'roundhouse wall' });
  }
  out.push({ x: h.x, z: h.z, w: h.r * 1.3, d: h.r * 1.3, h: h.h, what: 'roundhouse' });
  for (const p of porchPosts(h)) out.push({ x: p[0], z: p[1], w: 0.26, d: 0.26, h: 2.2, what: 'porch post' });
  return out;
}
/** Where a roundhouse's two porch posts stand, before its door. */
export function porchPosts(h) {
  const dx = Math.cos(h.door), dz = Math.sin(h.door), px = -dz, pz = dx;
  return [-1, 1].map((s) => [+(h.x + dx * (h.r + 1.35) + px * s * 0.95).toFixed(3), +(h.z + dz * (h.r + 1.35) + pz * s * 0.95).toFixed(3)]);
}

/** The hurdle fences of the pens as edges, a gap at each gate. */
function penEdges() {
  const out = [];
  for (const p of PENS) {
    const [gx, gz] = p.gate;
    const sides = [[[p.x0, p.z0], [p.x1, p.z0]], [[p.x1, p.z0], [p.x1, p.z1]], [[p.x1, p.z1], [p.x0, p.z1]], [[p.x0, p.z1], [p.x0, p.z0]]];
    for (const [[ax, az], [bx, bz]] of sides) {
      const onIt = Math.abs((bx - ax) * (gz - az) - (bz - az) * (gx - ax)) < 1e-6 && gx >= Math.min(ax, bx) && gx <= Math.max(ax, bx) && gz >= Math.min(az, bz) && gz <= Math.max(az, bz);
      if (!onIt) { out.push({ line: [[ax, az], [bx, bz]], h: 1.2, what: `the ${p.kind} pen` }); continue; }
      const a2 = ax === bx ? [ax, gz - Math.sign(bz - az) * 1.1] : [gx - Math.sign(bx - ax) * 1.1, az];
      const b2 = ax === bx ? [ax, gz + Math.sign(bz - az) * 1.1] : [gx + Math.sign(bx - ax) * 1.1, az];
      out.push({ line: [[ax, az], a2], h: 1.2, what: `the ${p.kind} pen` }, { line: [b2, [bx, bz]], h: 1.2, what: `the ${p.kind} pen` });
    }
  }
  return out;
}

/** Trees inside the walk area that stand in the walker's way (the art plants the rest of the wood round them). */
export const TREES = [
  [-14, -22, 1.1, 'oak'], [-46, 24, 1.0, 'oak'], [-66, -2, 1.2, 'oak'], [6, 30, 0.9, 'ash'], [34, -24, 1.0, 'oak'],
  [-70, 30, 1.0, 'ash'], [62, -18, 1.1, 'oak'], [12, -44, 0.9, 'ash'], [-8, 36, 0.8, 'alder'], [-27, 41, 0.75, 'alder'],
  [18, 41, 0.8, 'alder'], [36, 42.5, 0.75, 'willow'], [-50, 36.5, 0.8, 'willow'], [66, 47, 0.8, 'alder'], [-82, 32, 0.9, 'alder'],
  [-4, 40.5, 0.7, 'willow'], [85, 50, 0.8, 'alder'], [-70, -58, 1.1, 'oak'], [-20, -62, 1.0, 'oak'], [8, -66, 1.2, 'oak'],
  [70, -50, 1.0, 'ash'], [-88, -20, 1.1, 'oak'], [-86, 8, 1.0, 'ash'], [90, -40, 1.1, 'oak'], [-36, -60, 0.9, 'birch'],
  [-6, -76, 1.1, 'oak'], [28, -76, 1.0, 'oak'], [-62, -76, 1.1, 'oak'], [76, -72, 1.0, 'ash'], [-90, -64, 1.0, 'oak'],
  [-84, 66, 1.0, 'oak'], [-46, 80, 1.1, 'oak'], [-8, 81, 1.0, 'ash'], [44, 80, 1.1, 'oak'], [80, 74, 1.0, 'oak'],
  [92, 30, 1.0, 'ash'], [56, 12, 0.9, 'oak'], [-76, 46, 0.85, 'birch'], [20, -58, 0.8, 'birch'], [-46, -70, 0.85, 'birch'],
].map(([x, z, s, kind]) => ({ x, z, s, kind }));

/**
 * The women breaking ore by the crag: each kneels on the level floor before the open cut (not on the
 * spoil heaps' slopes) at her anvil stone, which lies in front of her, `yaw` the way she faces (0 is
 * north, toward the crag); undyed and brown wool.
 */
export const ORE_CRUSHERS = [
  { x: 39.8, z: CRAG.z + 4.4, yaw: -1.2, cloth: 0x6a5e4c, phase: 0 },
  { x: 47.8, z: CRAG.z + 4.5, yaw: 1.25, cloth: 0x5a4e3e, phase: 0.3 },
];
/** Where a crusher's anvil stone lies: in front of her knees. */
export const anvilOf = (c) => ({ x: +(c.x - Math.sin(c.yaw) * 0.62).toFixed(3), z: +(c.z - Math.cos(c.yaw) * 0.62).toFixed(3) });

/**
 * The people at work: a man at the furnace's bellows and one tending it, charcoal carried down from
 * the clamp in back-baskets, ore carried down from the crag, miners breaking the rock with stone
 * mauls, women crushing ore by the spoil, women grinding grain at saddle querns by their doors,
 * water fetched from the stream, a herdsman with the sheep, reapers in the barley and a woman
 * carrying sheaves, a gardener hoeing, an old man sitting at his door.
 */
function smithyPeople() {
  const F = FURNACE, out = [];
  out.push({ who: 'bronzeman', act: 'bellows', at: [F.x - 1.25, F.z - 0.55], yaw: -2.0, cloth: 0x6a5a44, phase: 0.1 });
  out.push({ who: 'bronzeman', act: 'stand', at: [F.x + 1.5, F.z + 0.6], yaw: 2.4, cloth: 0x8a7a5a });
  // charcoal from the clamp, down the track to the yard
  const clamp = [[-50.5, -57.5], [-44, -45], [-34, -33], [-24, -20], [-15, -11.9], [-11, -11.6]];
  out.push({ who: 'bronzeman', act: 'walk', item: 'basket', path: clamp, speed: 0.9, start: 0, cloth: 0x5a4a38 });
  out.push({ who: 'bronzeman', act: 'walk', item: 'basket', path: clamp, speed: 0.85, start: 55, cloth: 0x7a6448 });
  out.push({ who: 'bronzewoman', act: 'walk', item: 'basket', path: clamp, speed: 0.8, start: 30 });
  // ore down from the crag
  const mine = [[42, -52.5], [38, -47.5], [30, -40.5], [18, -31.5], [4, -23.5], [-6, -17.5], [-10.5, -12.6]];
  out.push({ who: 'bronzeman', act: 'walk', item: 'basket', path: mine, speed: 0.85, start: 20, cloth: 0x6e5e48 });
  out.push({ who: 'bronzeman', act: 'walk', item: 'staff', path: mine, speed: 0.75, start: 80 });
  // miners in the open cut, swinging their mauls at the face; women breaking the ore on anvil stones
  const cz = CRAG.z;
  out.push({ who: 'bronzeman', act: 'hoe', item: 'palette', at: [43.2, cz - 5.2], yaw: 0.15, cloth: 0x5e5040 });
  out.push({ who: 'bronzeman', act: 'hoe', item: 'palette', at: [44.6, cz - 4.0], yaw: -0.3, cloth: 0x6a5a48, phase: 0.45 });
  for (const c of ORE_CRUSHERS) out.push({ who: 'bronzewoman', act: 'pound', item: 'stone', at: [c.x, c.z], yaw: c.yaw, cloth: c.cloth, phase: c.phase });
  // grinding grain by their doors, an old man sitting at his
  const door = (h, k = 1.0) => [+(h.x + Math.cos(h.door) * (h.r + 1.9) + Math.sin(h.door) * k * 1.6).toFixed(2), +(h.z + Math.sin(h.door) * (h.r + 1.9) - Math.cos(h.door) * k * 1.6).toFixed(2)];
  out.push({ who: 'bronzewoman', act: 'grind', at: door(HOUSES[0]), yaw: -2.2 });
  out.push({ who: 'bronzewoman', act: 'grind', at: door(HOUSES[6], -1), yaw: -2.6, phase: 0.6 });
  out.push({ who: 'bronzeman', act: 'sit', at: door(HOUSES[1], -1), yaw: -2.4, hair: 0xb8b0a4, cloth: 0x7a6a58 });
  // water from the stream, up past the stepping stones to the village
  const water = [[-14.6, +(streamZ(-14.6) - BANK_EDGE - 0.6).toFixed(2)], [-14.5, 38], [-16, 26], [-18, 12], [-17.5, 4], [-23, 3.6]];
  out.push({ who: 'bronzewoman', act: 'walk', item: 'jar', path: water, speed: 0.8, start: 0 });
  out.push({ who: 'bronzewoman', act: 'walk', item: 'jar', path: water, speed: 0.85, start: 40 });
  // the herdsman walking behind the sheep on the knoll
  out.push({ who: 'bronzeman', act: 'walk', item: 'staff', path: HERD, loop: true, speed: 0.55, start: 0, stride: 0.34, cloth: 0x4e4434 });
  // reapers in the barley west of the crossing, a woman carrying the sheaves to the stooks
  const B = FIELDS[0], cut = B.x0 + (B.x1 - B.x0) * B.reaped;
  for (const [z, ph] of [[59, 0.1], [63.5, 0.55], [68, 0.3], [72, 0.8]]) out.push({ who: 'bronzeman', act: 'reap', item: 'sickle', path: [[cut + 0.6, z - 1.4], [cut + 0.6, z + 1.4]], speed: 0.1, phase: ph, stride: 0.2 });
  out.push({ who: 'bronzewoman', act: 'walk', item: 'sheaf', path: [[cut - 1.5, 58], [cut - 4, 64], [cut - 8, 70], [cut - 2, 74]], speed: 0.7, start: 10 });
  // a woman reaping the wheat
  const Wf = FIELDS[1], cw = Wf.x0 + (Wf.x1 - Wf.x0) * Wf.reaped;
  out.push({ who: 'bronzewoman', act: 'reap', item: 'sickle', path: [[cw + 0.6, 62], [cw + 0.6, 66]], speed: 0.09, phase: 0.2, stride: 0.2 });
  // the gardener hoeing her beans
  out.push({ who: 'bronzewoman', act: 'hoe', item: 'hoe', at: [-33, 18.5], yaw: 0.9 });
  return out;
}

/**
 * Where the era lore (docs/data/lore/smithy.json) is found: each sight's place (stand within r of
 * (x, z), facing `at`), and which of the people say which role's lines (core/lore.js). Each place to
 * stand is clear of anyone with lines (a person in reach takes E first), and the narrow people
 * anchors come first: the bellows man before the women at their querns, the ore crushers by the crag
 * before them; the charcoal carriers by where their path starts at the clamp (not the ore carrier
 * on the mine track), the herdsman by his round on the knoll (not the man walking the mine track).
 */
function smithyLore() {
  const F = FURNACE, cut = CRAG.cut, cutX = (cut.x0 + cut.x1) / 2, H0 = HOUSES[0], B = FIELDS[0];
  // the bellows, before the kneeling man at the furnace (as the art lays them: render/worlds/smithy.js yard)
  const bel = [F.x - 1.25 + Math.sin(2.0) * 0.55, F.z - 0.55 - Math.cos(2.0) * 0.55];
  return {
    sights: [
      // read from below the open cut, looking up at its mouth in the green-stained face
      { id: 'copper-crag', x: cutX, z: CRAG.z + 4.5, r: 5, at: [cutX, CRAG_FLOOR + 4, CRAG.z - 1] },
      { id: 'spoil-heaps', x: 40, z: -46.5, r: 4.5, at: [SPOIL[0].x, SPOIL[0].z] },
      { id: 'ore-heap', x: ORE.x + 2.3, z: ORE.z + 1.1, r: 3, at: [ORE.x, 0.9, ORE.z] },
      { id: 'smelting-furnace', x: F.x + 2, z: F.z + 2.3, r: 3.5, at: [F.x, F.z] },
      { id: 'bellows', x: F.x - 1.6, z: F.z + 2.8, r: 3.6, at: [bel[0], 0.5, bel[1]] },
      { id: 'charcoal-clamp', x: CLAMP.x + 1, z: CLAMP.z + 7, r: 4.5, at: [CLAMP.x, CLAMP.z] },
      // inside the smithy: the stone axe moulds and the whetstones on the mud ledge by the west wall
      { id: 'casting-an-axe', x: -4.75, z: -7.9, r: 2.5, at: [-5.76, 0.75, -7.9] },
      // the first house past the yard, seen from the lane to its south-east, its door toward you
      { id: 'roundhouses', x: H0.x + 1.7, z: H0.z + 8.8, r: 4.5, at: [H0.x, +land(H0.x, H0.z).toFixed(2) + H0.h + 1.6, H0.z] },
      { id: 'granary', x: GRANARY.x + 2.5, z: GRANARY.z + 4, r: 4, at: [GRANARY.x, GRANARY.z] },
      // from the near edge of the barley, across the stream, looking at the reapers
      { id: 'harvest-fields', x: HARVEST_VIEW.x, z: HARVEST_VIEW.z, r: 5, at: [B.x0 + (B.x1 - B.x0) * B.reaped, 64] },
      // between the beans and the flax by the houses, west of the gardener
      { id: 'garden-plots', x: -40.5, z: 19.5, r: 4.5, at: [GARDENS[0].x0 + 1.5, (GARDENS[0].z0 + GARDENS[0].z1) / 2] },
      { id: 'burnt-mound', x: BURNT.x + 0.5, z: BURNT.z - 3, r: 4, at: [BURNT.x + 0.4, BURNT.z + 1.3] },
      // on the track between the pigs' pen and the cattle's
      { id: 'cattle-and-pigs', x: 30.5, z: 16.5, r: 4.5, at: [PENS[0].x0 + 5, (PENS[0].z0 + PENS[0].z1) / 2] },
    ],
    people: [
      { id: 'bellows-worker', who: 'bronzeman', act: 'bellows' },
      { id: 'ore-crusher', who: 'bronzewoman', act: 'pound', near: [cutX, CRAG.z + 8, 6] },
      { id: 'quern-grinder', who: 'bronzewoman', act: 'grind' },
      { id: 'miner', act: 'hoe', item: 'palette' },
      { id: 'gardener', act: 'hoe', item: 'hoe' },
      { id: 'charcoal-carrier', act: 'walk', item: 'basket', near: [CLAMP.x, CLAMP.z, 10] },
      { id: 'herdsman', act: 'walk', item: 'staff', near: [HERD[0][0], HERD[0][1], 4] },
      { id: 'reaper', act: 'reap' },
      { id: 'water-carrier', act: 'walk', item: 'jar' },
    ],
  };
}

export default {
  id: 'smithy',
  bounds: BOUNDS,
  ground: {
    cell: 1,
    // the smithy's floor and its yard held level, easing into the hillside round them
    flat: { ...YARD, blend: { x0: 6, x1: 5, z0: 6, z1: 6 } },
    features: FEATURES,
  },
  // the smithy's doorway onto its yard, in the west wall
  gates: [{ side: 'x0', at: DOOR.z, w: DOOR.w, h: DOOR.h }],
  solids: [
    // the lean-to round the arch's back, against the south wall
    { x: (LEANTO.x0 + LEANTO.x1) / 2, z: (LEANTO.z0 + LEANTO.z1) / 2, w: LEANTO.x1 - LEANTO.x0, d: LEANTO.z1 - LEANTO.z0, h: 4.4, what: 'the lean-to' },
    // the yard: the furnace, the slag heap, the woodpile, the ore, the trough
    { x: FURNACE.x, z: FURNACE.z, w: 1.5, d: 1.5, h: 1.3, what: 'the smelting furnace' },
    { x: FURNACE.x - 0.2, z: FURNACE.z - 2.45, w: 3.4, d: 0.2, ry: 0.088, h: 1.3, what: 'the windbreak' },
    { x: SLAG.x, z: SLAG.z, w: SLAG.r * 2, d: SLAG.r * 1.7, h: 0.7, what: 'the slag heap' },
    { x: WOODPILE.x, z: (WOODPILE.z0 + WOODPILE.z1) / 2, w: 1.1, d: WOODPILE.z1 - WOODPILE.z0, h: 1.4, what: 'the woodpile' },
    { x: ORE.x, z: ORE.z, w: 2.0, d: 1.6, h: 0.6, what: 'the ore heap' },
    { x: TROUGH.x, z: TROUGH.z, w: 2.2, d: 0.7, h: 0.6, ry: TROUGH.ry, what: 'the trough' },
    { x: CHARCOAL.x, z: CHARCOAL.z, w: 2.0, d: 1.3, h: 0.6, what: 'the charcoal heap' },
    ...HOUSES.flatMap(ringSolids),
    { x: GRANARY.x, z: GRANARY.z, w: GRANARY.w + 0.6, d: GRANARY.d + 0.6, ry: GRANARY.ry, h: 3.5, what: 'the granary' },
    // the crag: its masses either side of the open cut, and the cut's back
    { x: (CRAG.x0 + CRAG.cut.x0) / 2, z: CRAG.z - 5.6, w: CRAG.cut.x0 - CRAG.x0, d: 9, h: 6, what: 'the crag' },
    { x: (CRAG.cut.x1 + CRAG.x1) / 2, z: CRAG.z - 5.6, w: CRAG.x1 - CRAG.cut.x1, d: 9, h: 6, what: 'the crag' },
    { x: (CRAG.cut.x0 + CRAG.cut.x1) / 2, z: CRAG.z - CRAG.cut.depth - 2.5, w: CRAG.cut.x1 - CRAG.cut.x0 + 1, d: 5, h: 7, what: 'the face of the cut' },
    { x: CLAMP.x, z: CLAMP.z, w: CLAMP.r * 1.7, d: CLAMP.r * 1.7, h: 1.6, what: 'the charcoal clamp' },
    { x: CLAMP.x + 5.2, z: CLAMP.z + 1.5, w: 3.2, d: 1.3, h: 1.3, ry: 0.4, what: 'cordwood' },
    { x: BURNT.x + 0.4, z: BURNT.z + 1.3, w: 2.3, d: 1.0, h: 0.5, what: 'the trough of the burnt mound' },
    // the stepping stones and the bridge's deck
    ...STEPS.map((s) => ({ x: s.x, z: s.z, w: 0.95, d: 0.76, y: s.y, top: s.top, what: 'stepping stone' })),
    ...BRIDGE.segs.map((s) => ({ x: s.x, z: s.z, w: 1.5, d: 1.02, y: s.top - 1.6, top: s.top, what: 'the bridge' })),
    // trees in the way
    ...TREES.map((t) => ({ x: t.x, z: t.z, w: 0.6 * t.s + 0.15, d: 0.6 * t.s + 0.15, h: 4, what: 'tree' })),
  ],
  edges: [...streamEdges(), ...penEdges(), { line: woodsEdge(), h: 2.6, what: 'the wood' }],
  light: {
    // Late afternoon, late summer: a low warm sun in the south-west, long shadows, a hazy sky going gold.
    sun: { dir: [0.66, -0.46, -0.6], color: '#ffd9a8', intensity: 3.1 },
    hemi: { sky: '#a8bcd8', ground: '#6a5a38', intensity: 1.0 },
    sky: { zenith: '#4470ac', horizon: '#ecd4b2', haze: '#e4c49e', cloud: 0.07 },
    fog: { color: '#d4bf9e', density: 0.0034 },
    area: 'day',
    shadowHeight: 22,
  },
  far: 1500,
  people: smithyPeople(),
  lore: smithyLore(),
  // Places the budget test stands to look round (and the spawn).
  views: [[-12, -1, 1.6], [-30, 4, -0.8], [-14, 40, 0], [42, -46, 0.2], [48, 38, 3.14], [-40, 66, 2.4], [70, 10, -1.2], [-50, -52, 0.6]],
};
