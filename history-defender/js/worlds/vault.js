// The Vault: the Collectors' base, in the far future (docs/superpowers/specs/2026-12-01-the-vault-design.md).
// Pure data and arithmetic: no drawing. The art is docs/js/render/worlds/vault.js, which reads the
// same layout from here. It is the one world that is not a place in the past, has no lore of its own
// and no people: what is true in it is what the five missions already taught.
//
// A city of dark decks hung over a drop, under a sky of its own. The map (x east, z south; every
// deck is level at y = 0, and between the decks the ground is forty metres down):
//   the landing concourse (the room, x -10..10, z -18..0): the portal stands in its south wall;
//   the causeway north from it (x -7..7, z -48..-18), rails either side, the drop beyond them;
//   the ring (x -40..40, z -128..-48): the engine hall in its middle (x -26..26, z -114..-62,
//   walled, a door in each side) with the time engine at (0, -88) and its three stations round it;
//   between the hall's walls and the ring's rails the four service ways, 14 m wide, with cover;
//   five galleries off the ring, each 36 m deep and 32 m wide behind its own bridge, clockwise
//   from the south-west in the missions' order: the Nile, the Bronze Age village (west), the Roman
//   harbour (north), the 1660s street, the Cornish mine (east). Each is walled, with a door on its
//   bridge, a lit wall at its far end, and two glass cases on return plinths.
// Everything the mission will hang something on is exported by name: ANCHORS, CASES, STATIONS,
// GALLERIES, SERVICE_WAYS, ENGINE, LANDING, CAUSEWAY.

const PI = Math.PI;
const r2 = (v) => +v.toFixed(3);

/** The walk area: 184 m by 186 m. */
export const BOUNDS = Object.freeze({ x0: -92, x1: 92, z0: -180, z1: 6 });
/** How far below the decks the ground is, between them. */
export const DROP = 40;
/** A rail stands this far in from its deck's edge (the lip beyond it is lit, and nobody stands on it). */
export const RAIL_IN = 0.6;

export const LANDING = Object.freeze({ x0: -10, x1: 10, z0: -18, z1: 0, h: 7, centre: [0, -9] });
export const CAUSEWAY = Object.freeze({ x0: -7, x1: 7, z0: -48, z1: -18, centre: [0, -33] });
export const RING = Object.freeze({ x0: -40, x1: 40, z0: -128, z1: -48, way: 14 });
/** A gallery's floor: its depth from the door to the lit wall, its width, its walls. */
export const GALLERY = Object.freeze({ depth: 36, width: 32, wall: 1, h: 8, door: 6.8, bridge: 8, reach: 12 });
/** A case: a pedestal with the return plinth's ring round its foot, the glass on it. `tall` ones stand lower under taller glass. */
export const CASE = Object.freeze({ w: 1.3, foot: 1.05, glass: 1.15, tallFoot: 0.5, tallGlass: 2.0, ring: 1.9, lamp: 3.4, label: { w: 0.62, h: 0.2, up: 0.74, tallUp: 0.3, tilt: 0.5 } });

// ── The galleries ────────────────────────────────────────────────────────────────────────────────
// Each has its own frame: `entrance` is the middle of its door on the deck's edge, u the way in,
// v across (to the right going in, on the map). at(a, b) is a metres in and b across.
const frame = (ex, ez, ux, uz) => {
  const vx = -uz, vz = ux;
  const at = (a, b = 0) => [r2(ex + ux * a + vx * b), r2(ez + uz * a + vz * b)];
  /** A rectangle a0..a1 in, b0..b1 across, as {x, z, w, d}. */
  const rect = (a0, a1, b0, b1) => {
    const [xa, za] = at(a0, b0), [xb, zb] = at(a1, b1);
    return { x: r2((xa + xb) / 2), z: r2((za + zb) / 2), w: r2(Math.abs(xb - xa)), d: r2(Math.abs(zb - za)) };
  };
  return { at, rect, u: [ux, uz], v: [vx, vz] };
};
const PLACES = { nile: 'The Nile', smithy: 'The Bronze Age village', classical: 'The Roman harbour', lab1660: 'The 1660s street', steam: 'The Cornish mine' };
// (the periods are the rooms' own, docs/data/rooms.json; a test holds them equal)
const WHEN = {
  nile: 'Egypt, about 1300 BC', smithy: 'about 1500 BC', classical: 'about 250 BC to AD 100', lab1660: 'the 1660s', steam: 'the steam age, 1712 to 1790',
};
const gallery = (id, n, ex, ez, ux, uz) => {
  const f = frame(ex, ez, ux, uz), G = GALLERY;
  return Object.freeze({
    id, n, name: PLACES[id], when: WHEN[id], entrance: [ex, ez], u: f.u, v: f.v, at: f.at, rect: f.rect,
    centre: f.at(G.depth / 2, 0), back: f.at(G.depth - G.wall / 2, 0), panel: f.at(G.depth - G.wall, 0),
    bridge: f.at(-G.reach / 2, 0), mouth: f.at(-G.reach - 3, 0),
    // the way someone faces going in: forwardOf(yaw) = (-sin, -cos)
    yaw: Math.atan2(-ux, -uz),
  });
};
/** The five galleries, in the missions' order. */
export const GALLERIES = Object.freeze([
  gallery('nile', 1, -52, -70, -1, 0),
  gallery('smithy', 2, -52, -106, -1, 0),
  gallery('classical', 3, 0, -140, 0, -1),
  gallery('lab1660', 4, 52, -106, 1, 0),
  gallery('steam', 5, 52, -70, 1, 0),
]);
export const galleryOf = (id) => GALLERIES.find((g) => g.id === id);

// ── What is under glass ──────────────────────────────────────────────────────────────────────────
// Two things an era, each a thing of that era's mission or lore, at its real size. `object` names
// its model (render/world-kit/vault-kit.js stolenObject); `source` is where the five missions have
// it ('yield:<id>' a thing won back there, 'anomaly:<id>', 'sight:<lore id>'), and `words` are that
// source's own words for it, which the name keeps. Nothing here says where or when a thing belongs:
// that is the mission's to ask and the lore's to answer.
const THINGS = [
  ['nile', 'a', 'shaduf-bucket', "A shaduf's bucket", 'yield:sweep', 'bucket', false],
  ['nile', 'b', 'seated-statue', 'A seated statue of hard stone', 'anomaly:caged-colossus', 'seated statue', true],
  ['smithy', 'a', 'stone-moulds', 'The two halves of a stone mould for an axe', 'yield:moulds', 'stone mould', false],
  ['smithy', 'b', 'tin-cakes', 'Cakes of tin', 'yield:tin', 'cakes of tin', false],
  ['classical', 'a', 'lifting-tongs', "A crane's iron lifting tongs", 'yield:tongs', 'iron lifting tongs', false],
  ['classical', 'b', 'amphora', 'An amphora from a wine ship', 'sight:amphorae', 'amphora', false],
  ['lab1660', 'a', 'air-pump', 'An air pump', 'anomaly:pump-scar', 'air pump', true],
  ['lab1660', 'b', 'prism', 'A glass prism', 'sight:prism-table', 'prism', false],
  ['steam', 'a', 'snifting-valve', 'A snifting valve', 'yield:snifting-valve', 'snifting valve', false],
  ['steam', 'b', 'injection-cock', 'An injection pipe and its cock', 'yield:injection-pipe', 'injection pipe', false],
];
const CASE_IN = 21, CASE_ACROSS = 6.5;
/** The ten cases: {id, gallery, object, name, source, words, tall, x, z, stand: [x, z], yaw (facing the case from the stand)}. */
export const CASES = Object.freeze(THINGS.map(([gid, k, object, name, source, words, tall]) => {
  const g = galleryOf(gid), b = k === 'a' ? -CASE_ACROSS : CASE_ACROSS;
  const [x, z] = g.at(CASE_IN, b), stand = g.at(CASE_IN - 1.75, b);
  // the label's plate: on the pedestal's face toward whoever stands at the plinth, tilted up to be read (blank: the mission writes on it)
  const up = tall ? CASE.label.tallUp : CASE.label.up, [lx, lz] = g.at(CASE_IN - CASE.w / 2 - 0.05, b);
  return Object.freeze({ id: `${gid}-${k}`, gallery: gid, object, name, source, words, tall, x, z, stand, yaw: g.yaw, label: Object.freeze({ at: [lx, up, lz], ry: Math.atan2(-g.u[0], -g.u[1]) }) });
}));

// ── The engine and its hall ──────────────────────────────────────────────────────────────────────
const EX = 0, EZ = -88, HALL = 48, WALL_T = 2, DOOR = 8;
/**
 * The engine hall: a square of walls with a door in the middle of each side, the engine in the
 * middle. r: the engine's own footprint (nobody walks nearer); doors: {id, out, in}, a place to
 * stand outside and inside each.
 */
export const ENGINE = Object.freeze({
  centre: [EX, EZ], r: 6.5, hall: HALL, wall: WALL_T, wallH: 9, door: DOOR, top: 30,
  doors: Object.freeze([
    { id: 'south', out: [0, -57], in: [0, -67.5], yaw: 0 },
    { id: 'west', out: [-31.5, -88], in: [-20.5, -88], yaw: -PI / 2 },
    { id: 'north', out: [0, -119], in: [0, -109.5], yaw: PI },
    { id: 'east', out: [31.5, -88], in: [20.5, -88], yaw: PI / 2 },
  ]),
  floor: [7.5, -73],
});
/** How far from the engine's middle its stations stand. */
export const STATION_R = 12.5;
const station = (id, deg, label) => {
  // deg: round the engine from south (toward the portal), clockwise on the map
  const a = (deg * PI) / 180, ox = -Math.sin(a), oz = Math.cos(a);
  const x = r2(EX + ox * STATION_R), z = r2(EZ + oz * STATION_R), stand = [r2(x + ox * 1.25), r2(z + oz * 1.25)];
  // working it, the agent looks at the engine: forwardOf(yaw) = (-sin, -cos) = (-ox, -oz)
  return Object.freeze({ id, label, x, z, stand, out: [ox, oz], yaw: Math.atan2(ox, oz), ry: Math.atan2(ox, oz), w: 2.2, d: 0.9, h: 1.15 });
};
/** The engine's three control stations, in the order they are worked: {id, label, x, z, stand, yaw, ry, w, d, h}. */
export const STATIONS = Object.freeze([station('regulator', 45, 'REGULATOR'), station('coolant', -45, 'COOLANT'), station('anchor', 180, 'ANCHOR')]);

// ── The decks ────────────────────────────────────────────────────────────────────────────────────
const deckOf = (id, x0, x1, z0, z1) => Object.freeze({ id, x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) });
/** Every deck: {id, x0, x1, z0, z1}, on whole metres (the ground is sampled every metre). */
export const PLATFORMS = Object.freeze([
  deckOf('landing', LANDING.x0, LANDING.x1, LANDING.z0, 2),
  deckOf('causeway', CAUSEWAY.x0, CAUSEWAY.x1, CAUSEWAY.z0, CAUSEWAY.z1),
  deckOf('ring', RING.x0, RING.x1, RING.z0, RING.z1),
  ...GALLERIES.flatMap((g) => {
    const G = GALLERY, [ax, az] = g.at(0, -G.width / 2), [bx, bz] = g.at(G.depth, G.width / 2);
    const [cx, cz] = g.at(-G.reach, -G.bridge / 2), [dx, dz] = g.at(0, G.bridge / 2);
    return [deckOf(`gallery-${g.id}`, ax, bx, az, bz), deckOf(`bridge-${g.id}`, cx, dx, cz, dz)];
  }),
]);
/** Whether (x, z) is on a deck, `margin` metres or more in from the edge of the decks together (negative: that far out). */
export function onDeck(x, z, margin = 0) {
  const inAny = (px, pz) => PLATFORMS.some((p) => px >= p.x0 && px <= p.x1 && pz >= p.z0 && pz <= p.z1);
  if (margin <= 0) return PLATFORMS.some((p) => x >= p.x0 + margin && x <= p.x1 - margin && z >= p.z0 + margin && z <= p.z1 - margin);
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) if (!inAny(x + dx * margin, z + dz * margin)) return false;
  return true;
}

// ── The rails ────────────────────────────────────────────────────────────────────────────────────
// Along every deck edge that has no wall: polylines [[x, z], ...] RAIL_IN in from the edge, each
// ending inside a wall. The west side's, and their mirror images for the east.
const I = RAIL_IN, half = GALLERY.door / 2;
const WEST_RAILS = [
  // the landing's west side, the causeway's, the ring's south-west corner, up to the Nile's bridge and along it
  [[-10 + I, 0.3], [-10 + I, -18 + I], [-7 + I, -18 + I], [-7 + I, -48 - I], [-40 + I, -48 - I], [-40 + I, -70 + half], [-52.4, -70 + half]],
  // between the two western bridges
  [[-52.4, -70 - half], [-40 + I, -70 - half], [-40 + I, -106 + half], [-52.4, -106 + half]],
  // from the village's bridge round the north-west corner to the harbour's bridge and along it
  [[-52.4, -106 - half], [-40 + I, -106 - half], [-40 + I, -128 + I], [-half, -128 + I], [-half, -140.4]],
];
/** Every rail, as polylines. */
export const RAILS = Object.freeze([...WEST_RAILS, ...WEST_RAILS.map((line) => line.map(([x, z]) => [-x, z]))].map((l) => l.map(([x, z]) => [r2(x), r2(z)])));

// ── The service ways ─────────────────────────────────────────────────────────────────────────────
/**
 * The four ways round the engine hall, each with cover: {id, centre, rally: [x, z, yaw], rifts}.
 * The rally and the rifts are places that work for a fight there (a test fights one); the mission
 * may use them or its own.
 */
export const SERVICE_WAYS = Object.freeze([
  { id: 'south', centre: [0, -55], rally: [0, -50.5, 0], rifts: [[-31, -57], [31, -57], [-22, -51], [22, -51]] },
  { id: 'west', centre: [-33, -90], rally: [-33, -58, 0], rifts: [[-33, -99], [-30, -113], [-36, -93]] },
  { id: 'north', centre: [0, -121], rally: [-27, -121, -PI / 2], rifts: [[9, -121], [21, -124], [27, -117]] },
  { id: 'east', centre: [33, -90], rally: [33, -58, 0], rifts: [[33, -99], [30, -113], [36, -93]] },
]);

// ── Everything solid ─────────────────────────────────────────────────────────────────────────────
/** Cover that is not a wall: [{x, z, w, d, h, kind}] (kind: barrier | crates | pylon | mast | block | tank | desk). */
export const COVER = Object.freeze((() => {
  const out = [];
  const put = (kind, x, z, w, d, h) => out.push(Object.freeze({ kind, x, z, w, d, h }));
  const both = (kind, x, z, w, d, h) => { put(kind, -x, z, w, d, h); put(kind, x, z, w, d, h); };
  // the landing: two stacks of crates waiting to be shelved, and the gantry's feet
  both('crates', 6.4, -12.4, 2, 2, 1.6);
  both('pylon', 9.6, -17.6, 1.4, 1.4, LANDING.h);
  // the causeway: light masts along the rails, barriers staggered down the middle
  for (const z of [-23, -31, -39, -46.4]) both('mast', 6.3, z, 0.5, 0.5, 6);
  put('barrier', -3, -27, 3.2, 0.8, 1.2); put('barrier', 3.2, -35, 3.2, 0.8, 1.2); put('barrier', -3, -43, 3.2, 0.8, 1.2);
  // the south and north service ways (mirror images about the engine)
  for (const m of [0, 1]) {
    const Z = (z) => (m ? 2 * EZ - z : z);
    both('barrier', 12, Z(-53), 3.2, 0.8, 1.2);
    both('barrier', 19, Z(-58.5), 3.2, 0.8, 1.2);
    both('crates', 27, Z(-52), 2, 2, 1.6);
    both('pylon', 33, Z(-55), 2, 2, 10);
  }
  // the west and east ways: barriers across from each bridge and each side of the hall's door, crates between
  for (const z of [-70, -106]) both('barrier', 33, z, 0.8, 3.2, 1.2);
  both('barrier', 31, -80, 0.8, 3.2, 1.2);
  both('barrier', 35, -96, 0.8, 3.2, 1.2);
  both('crates', 36.4, -84, 2, 2, 1.6);
  both('crates', 29.6, -100, 2, 2, 1.6);
  // the engine hall: housings between each door and the engine, coolant tanks toward the corners
  put('block', 0, -72, 4, 1.2, 1.3); put('block', 0, -107, 4, 1.2, 1.3);
  both('block', 16, EZ, 1.2, 4, 1.3);
  for (const z of [-71, -105]) both('tank', 17, z, 2.6, 2.6, 1.6);
  // each gallery: display blocks across the way in and before the lit wall, crates by the door
  for (const g of GALLERIES) for (const s of [-1, 1]) {
    for (const [kind, a0, a1, b0, b1, h] of [['block', 9.4, 10.6, 8, 11.2, 1.25], ['block', 28.4, 29.6, 9, 12.2, 1.25], ['crates', 3, 5, 11, 13, 1.6]]) {
      const q = g.rect(a0, a1, s * b0, s * b1);
      put(kind, q.x, q.z, q.w, q.d, h);
    }
  }
  return out;
})());

function solids() {
  const out = [];
  const rect = (x0, z0, x1, z1, h, what) => out.push({ x: r2((x0 + x1) / 2), z: r2((z0 + z1) / 2), w: r2(Math.abs(x1 - x0)), d: r2(Math.abs(z1 - z0)), h, what });
  // the engine hall's walls: two lengths a side, a door between
  const h0 = HALL / 2, h1 = h0 + WALL_T, dh = DOOR / 2, H = ENGINE.wallH;
  for (const s of [-1, 1]) {
    rect(s * dh, EZ + h0, s * h1, EZ + h1, H, 'engine hall wall'); // south
    rect(s * dh, EZ - h1, s * h1, EZ - h0, H, 'engine hall wall'); // north
    for (const k of [-1, 1]) rect(s * h0, EZ + k * dh, s * h1, EZ + k * h0, H, 'engine hall wall'); // west and east
  }
  // the engine: an eight-sided foot (two squares, one turned)
  out.push({ x: EX, z: EZ, w: 9.2, d: 9.2, h: 16, what: 'the time engine' });
  out.push({ x: EX, z: EZ, w: 9.2, d: 9.2, h: 16, ry: PI / 4, what: 'the time engine' });
  for (const q of STATIONS) out.push({ x: q.x, z: q.z, w: q.w, d: q.d, h: q.h, ry: q.ry, what: `the ${q.id} station` });
  // the galleries' walls, and their cases
  const G = GALLERY, W = G.width / 2;
  for (const g of GALLERIES) {
    const wall = (a0, a1, b0, b1) => out.push({ ...g.rect(a0, a1, b0, b1), h: G.h, what: `gallery wall (${g.id})` });
    wall(G.depth - G.wall, G.depth, -W, W);
    wall(0, G.depth, -W, -W + G.wall); wall(0, G.depth, W - G.wall, W);
    wall(0, G.wall, -W, -G.door / 2); wall(0, G.wall, G.door / 2, W);
  }
  for (const c of CASES) out.push({ x: c.x, z: c.z, w: CASE.w, d: CASE.w, h: (c.tall ? CASE.tallFoot + CASE.tallGlass : CASE.foot + CASE.glass) + 0.1, what: `the case of ${c.id}` });
  for (const c of COVER) out.push({ x: c.x, z: c.z, w: c.w, d: c.d, h: c.h, what: c.kind });
  return out;
}

// ── The anchors ──────────────────────────────────────────────────────────────────────────────────
/** Every named place the mission may hang something on: {id, x, z, yaw?}, all on a deck, clear, level. */
export const ANCHORS = Object.freeze([
  { id: 'landing', x: LANDING.centre[0], z: LANDING.centre[1], yaw: 0 },
  { id: 'causeway', x: CAUSEWAY.centre[0], z: CAUSEWAY.centre[1], yaw: 0 },
  { id: 'engine', x: ENGINE.floor[0], z: ENGINE.floor[1] },
  ...ENGINE.doors.map((d) => ({ id: `engine-${d.id}`, x: d.in[0], z: d.in[1], yaw: d.yaw })),
  ...SERVICE_WAYS.map((w) => ({ id: `way-${w.id}`, x: w.centre[0], z: w.centre[1] })),
  ...GALLERIES.map((g) => ({ id: `gallery-${g.id}`, x: g.centre[0], z: g.centre[1], yaw: g.yaw })),
  ...GALLERIES.map((g) => ({ id: `bridge-${g.id}`, x: g.bridge[0], z: g.bridge[1], yaw: g.yaw })),
  ...CASES.map((c) => ({ id: `plinth-${c.id}`, x: c.stand[0], z: c.stand[1], yaw: c.yaw })),
  ...STATIONS.map((q) => ({ id: `station-${q.id}`, x: q.stand[0], z: q.stand[1], yaw: q.yaw })),
].map((a) => Object.freeze(a)));
export const anchor = (id) => ANCHORS.find((a) => a.id === id) ?? null;

// ── The signs ────────────────────────────────────────────────────────────────────────────────────
// In the Collectors' lettering (render/world-kit/vault-kit.js). They say where things are and
// nothing else: a place's own name, a number, a station. {id, at: [x, y, z], ry, w, lines}; a sign
// faces (sin ry, 0, cos ry).
export const COLLECTORS_SIGNS = Object.freeze((() => {
  const out = [];
  const put = (id, at, ry, w, lines) => out.push(Object.freeze({ id, at, ry, w, lines }));
  put('arrivals', [0, 6.62, -18.2], 0, 7, ['ARRIVALS']);
  put('collection', [0, 5.95, -46.2], 0, 9, ['THE COLLECTION']);
  const h1 = HALL / 2 + WALL_T + 0.06;
  for (const [id, x, z, ry] of [['south', 0, EZ + h1, 0], ['north', 0, EZ - h1, PI], ['west', -h1, EZ, -PI / 2], ['east', h1, EZ, PI / 2]]) put(`hall-${id}`, [x, 7.2, z], ry, 7.4, ['ENGINE HALL']);
  // (each between two of the wall's buttresses)
  for (const [id, x, z, ry] of [['south', -15, EZ + h1, 0], ['north', 15, EZ - h1, PI], ['west', -h1, EZ - 14, -PI / 2], ['east', h1, EZ + 14, PI / 2]]) put(`way-${id}`, [x, 3.1, z], ry, 3.8, ['SERVICE WAY']);
  for (const g of GALLERIES) {
    const [x, z] = g.at(-0.07, 0);
    put(`gallery-${g.id}`, [x, 7.0, z], Math.atan2(-g.u[0], -g.u[1]), 6.4, [`GALLERY ${g.n}`, g.name.toUpperCase()]);
  }
  // each gallery's number let into its bridge's deck, read walking in (flat: lying on the floor, its top toward the gallery)
  for (const g of GALLERIES) { const [x, z] = g.at(-GALLERY.reach / 2 - 1, 0); out.push(Object.freeze({ id: `deck-${g.id}`, at: [x, 0.03, z], ry: Math.atan2(-g.u[0], -g.u[1]), w: 5.2, lines: [`GALLERY ${g.n}`], flat: true })); }
  for (const q of STATIONS) put(`station-${q.id}`, [r2(q.x - q.out[0] * 0.2), 2.5, r2(q.z - q.out[1] * 0.2)], Math.atan2(q.out[0], q.out[1]), 2.2, [q.label]);
  return out;
})());

export default {
  id: 'vault',
  bounds: { ...BOUNDS },
  ground: {
    // far below, except under the decks: each a flat at y = 0 with sheer sides (the smear of a
    // sheer side on the metre grid lies outside the deck, and the rails keep everyone 0.6 m inside)
    base: -DROP, cell: 1,
    features: PLATFORMS.map((p) => ({ kind: 'rect', x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, h: 0, blend: 0 })),
    flat: { x0: LANDING.x0, x1: LANDING.x1, z0: LANDING.z0, z1: 2, blend: 0 },
  },
  // The concourse has one wall, the portal's: its sides and its far end are open (rails, and the causeway).
  gates: [
    { side: 'x0', at: (LANDING.z0 + LANDING.z1) / 2, w: LANDING.z1 - LANDING.z0 + 0.8 },
    { side: 'x1', at: (LANDING.z0 + LANDING.z1) / 2, w: LANDING.z1 - LANDING.z0 + 0.8 },
    { side: 'z0', at: 0, w: LANDING.x1 - LANDING.x0 },
  ],
  solids: solids(),
  edges: RAILS.map((line) => ({ line, what: 'rail' })),
  light: {
    // No sun: a cold light falls from the rift the engine holds open overhead. The sky is nearly
    // black, violet toward the horizon; the air is clear and dark.
    sun: { dir: [0.3, -1, 0.44], color: '#aebcff', intensity: 2.0 },
    hemi: { sky: '#3a4272', ground: '#16131f', intensity: 0.62 },
    sky: { zenith: '#03030a', horizon: '#1e1640', haze: '#33245e', ground: '#040309', cloud: 0 },
    fog: { color: '#0c0a17', density: 0.0052 },
    area: 'vault', shadowHeight: 22,
  },
  far: 1500,
  // Near-black suits on a near-black deck are not seen: here, at home, the Collectors' suits carry a
  // faint cold light of their own (art/collector.js setLit, by way of render/actors.js).
  collectorsLit: 1,
  people: [],
  views: [
    [0, -9], [0, -33], [0, -55], [0, -70], [7.5, -73], [-33, -90], [33, -90], [0, -121], [-20.5, -88], [0, -109.5],
    ...GALLERIES.flatMap((g) => [g.bridge, g.at(5, 0), g.centre]),
  ],
};
