// The yards a guided invention is built in, dressed as the real places were. A yard is its room's
// floor, walls and light with the pit or river the machine needs (scene/workbench.js buildStage);
// this fills in the place round the build, from the rooms' own kit (render/rooms/workshop-kit.js),
// keeping clear of the build, its trestle table and the views the build camera takes:
//
// - The smithy (Bronze Age Britain, as its room and world): the hearth corner. A raised clay hearth
//   in the back corner, its charcoal glowing and its flames licking, the walls sooted black above it;
//   the clay nozzles (tuyeres) and a pair of goatskin bag bellows with their pipes; baskets and a
//   heap of charcoal, bun-shaped copper ingots and tin on a hide, crucibles, the flat anvil stone and
//   its hammerstones, bucket urns of water; on the clay bench crucibles, spare nozzles, the stone
//   moulds and whetstones.
// - The Nile: the yard's jars, baskets and drying mud bricks, and palms in its corners. For the
//   shaduf, the yard opens onto the river: a mud bank sloping into moving water, papyrus and reeds in
//   the shallows, a papyrus skiff moored, and the far bank's fields, palms and desert cliffs.
// - Greek and Roman engineers: a building site along the back wall (an ashlar wall going up course
//   by course inside its pole scaffold, blocks waiting, column drums, a mortar trough, ladders),
//   and the mill race along the east wall, a stone channel of running water with its sluice. The
//   screw's sump and the mill's own race run with water too.
// - The steam age: the engine house. Its bob wall carried back to the rear wall and up to the roof,
//   the beam's opening through it; under the cylinder floor the boiler house, brick-walled, its
//   flue to a chimney stack; and beyond the bob wall the open mine yard under the sky: the shaft's
//   collar, the headgear's shear legs over it with their sheave, a capstan, a spoil heap, a kibble.
//
//   yardPlan(roomId, inv) -> {bank, open, waters, lamps(list)}: what the stage leaves to the yard
//   dressYard(room, inv, {origin, holes, shelf, quality}) -> {group, lamps, solids, update(t), dispose(), drawCalls}
//     solids: footprints {x0, z0, x1, z1} (room coordinates) the inventor working in the yard keeps out of
// Everything is in the room's coordinates. About a dozen draw calls a yard.
import * as THREE from 'three';
import {
  roomMaterials, createDresser, finish, chance, mixc2, lin, boxGeo, latheGeo, lumpGeo, heapGeo, clumpGeo, tubeGeo,
  ropeCoilGeo, fxBy, pot, PROFILES, fullBasket, heapLumps, palm, farPaint, ridgeGeo, farPalmsGeo, ATLAS, frondGeo, atlasUV,
} from './rooms/workshop-kit.js';
import { skyDome } from './room-shell.js';

const SOOT = 0x2a1e16;

/**
 * What a yard asks of the stage under it:
 *   bank: the hole the yard draws as a riverbank (no lining, no flat water, open beyond the room)
 *   open: {x} the room is open to the sky east of x (build frame): walls low there, no roof
 *   lamps(roomLamps): the room's lamps the yard keeps (a room's hearth light goes where the yard's is)
 */
export function yardPlan(roomId, inv) {
  const id = inv?.id ?? '';
  const plan = { bank: null, open: null, waters: false, lamps: (l) => l };
  if (id === 'shaduf') plan.bank = { x0: 2.5, waterY: inv.build?.water?.y ?? -1.7 };
  if (roomId === 'steam') {
    plan.open = { x: 0.75 };
    plan.lamps = (l) => l.filter((q) => q.power < 600); // the room's boiler fire is not in the yard
  }
  if (roomId === 'classical') plan.waters = true; // the yard draws the pit's and the race's water, running
  if (roomId === 'smithy') plan.lamps = (l) => l.filter((q) => q.power < 600); // the yard's hearth has its own
  return plan;
}

/** The yard's dressing for invention `inv` in `room`, its build frame at `origin`. */
export function dressYard(room, inv, { origin, holes = [], shelf = null, quality = 'high' } = {}) {
  const o = origin ?? { x: (room.size.x0 + room.size.x1) / 2, z: (room.size.z0 + room.size.z1) / 2 };
  const fn = YARDS[room.id];
  if (!fn) return null;
  const keep = keepOut(inv, o, holes, shelf);
  return fn(room, inv, o, keep, quality === 'low', yardPlan(room.id, inv), holes);
}

// ── Keeping clear: the build's parts (with room to work round them), its holes and its table.
function keepOut(inv, o, holes, shelf) {
  const boxes = [];
  for (const p of inv?.parts ?? []) {
    if (p.ref === 'pump-rods') continue;
    const s = p.mech.size, q = p.pose.quat, yaw = Math.abs(q.y) > 0.3 ? 1 : 0;
    const hx = Math.min(6, yaw ? s.z : s.x) / 2 + 0.9, hz = Math.min(6, yaw ? s.x : s.z) / 2 + 0.9;
    boxes.push([o.x + p.pose.pos.x - hx, o.z + p.pose.pos.z - hz, o.x + p.pose.pos.x + hx, o.z + p.pose.pos.z + hz]);
  }
  for (const h of holes) boxes.push([h.x0 - 0.2, h.z0 - 0.2, h.x1 + 0.2, h.z1 + 0.2]);
  if (shelf) boxes.push([o.x + shelf.cx - shelf.D / 2 - 0.7, o.z + shelf.cz - shelf.W / 2 - 0.7, o.x + shelf.cx + shelf.D / 2 + 0.7, o.z + shelf.cz + shelf.W / 2 + 0.7]);
  const free = (x, z, r = 0.3) => !boxes.some(([a, b, c, d]) => x + r > a && x - r < c && z + r > b && z - r < d);
  return { boxes, free };
}

/** A footprint the inventor keeps out of: {x0, z0, x1, z1} about (x, z), w by d. */
const box2 = (x, z, w, d) => ({ x0: x - w / 2, z0: z - d / 2, x1: x + w / 2, z1: z + d / 2 });

// ── The smithy: the hearth corner ──────────────────────────────────────────────────────────────
function smithy(room, inv, o, keep, low) {
  const { x0, z0, x1 } = room.size, H = room.size.height, r = chance(1501);
  const mats = roomMaterials(['mud', 'earth', 'reed', 'rock', 'metal', 'clay', 'coal', 'ember', 'flame', 'glow'], { extra: { metal: { roughness: 1.6, metalness: 0.55 } } });
  const d = createDresser(mats);
  const lumps = [];
  // The corner: back left, unless the build reaches it, then back right.
  const left = keep.free(x0 + 1.4, z0 + 1.4, 1.0);
  const sx = left ? 1 : -1, cx = left ? x0 : x1;
  const hx = cx + sx * 1.05, hz = z0 + 1.05;
  const near = (x, z) => Math.max(0, 1 - Math.hypot(x - hx, z - hz) / 3.2);
  const soot = (x, y, z) => { const up = THREE.MathUtils.smoothstep(y, 0.6, 2.6), n = near(x, z); return Math.max(0.05, 1 - n * (0.55 + 0.4 * up) - up * 0.35); };
  // Soot on the two walls of the corner, a skin of render over the stage's walls.
  d.add('mud', boxGeo(3.6, H, 0.02, d.tile('mud'), [9, 8, 1]), { x: cx + sx * 1.8, y: H / 2, z: z0 + 0.012 }, { color: 0x8a7c6c, paint: soot });
  d.add('mud', boxGeo(3.6, H, 0.02, d.tile('mud'), [9, 8, 1]), { x: cx + sx * 0.012, y: H / 2, z: z0 + 1.8, ry: Math.PI / 2 }, { color: 0x8a7c6c, paint: soot });
  // The raised hearth: a block of clay burnt red round its bowl, the bed of charcoal glowing.
  const top = 0.42;
  d.box('mud', 1.4, top, 1.4, hx, 0, hz, { segs: [5, 2, 5], color: 0xffffff, paint: (x, y, z) => { const rr = Math.hypot(x - hx, z - hz); return [0.3 + 0.5 * Math.min(1, rr / 0.8), 0.22 + 0.32 * Math.min(1, rr / 0.8), 0.17 + 0.25 * Math.min(1, rr / 0.8)]; } });
  d.add('clay', latheGeo([[0.42, 0], [0.58, 0], [0.62, 0.07], [0.59, 0.12], [0.52, 0.14], [0.45, 0.1], [0.41, 0.03]], 24, d.tile('clay')), { x: hx, y: top, z: hz }, { color: 0x8a4a2e });
  d.add('ember', fxBy(heapGeo(0.47, 0.18, 0.47, 5, 0.5), (x, y) => 0.55 + 0.6 * Math.min(1, y / 0.18)), { x: hx, y: top + 0.02, z: hz }, { color: [1, 1, 1] });
  for (let i = 0; i < (low ? 24 : 50); i++) { const a = r() * 6.3, rr = 0.28 + r() * 0.2; lumps.push({ x: hx + Math.cos(a) * rr, y: top + 0.05 + (0.48 - rr) * 0.3, z: hz + Math.sin(a) * rr, rx: r() * 3, ry: r() * 3, s: 0.7 + r() * 0.7, color: 0x1a1612 }); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.3 + 0.4, rr = i ? 0.16 : 0; d.add('flame', fxBy(clumpGeo(0.2 + r() * 0.1, 0.3 + r() * 0.16, [0, 0, 1, 1], 2, 0), () => i * 0.41), { x: hx + Math.cos(a) * rr, y: top + 0.12, z: hz + Math.sin(a) * rr, ry: r() * 3 }, { color: [1, 1, 1] }); }
  // Its two clay nozzles in from the open side, pipes of hollowed elder back to a pair of bag
  // bellows: whole goatskins on the floor, the open end between two sticks. (Which kind British smiths
  // used is not known; the guided build makes the pot bellows painted in Egypt.)
  for (const s of [-1, 1]) {
    const tip = [hx + sx * 0.5, top + 0.1, hz + s * 0.22], back = [hx + sx * 1.25, 0.12, hz + s * 0.45];
    const mid = [(tip[0] + back[0]) / 2, top * 0.7, (tip[2] + back[2]) / 2];
    d.add('clay', tubeGeo([tip, mid], 0.035, 8, 0.3), {}, { color: 0x9a5a3a });
    d.add('reed', tubeGeo([mid, back], 0.02, 6, 0.3), {}, { color: 0x8a7a5a });
    const bx = back[0] + sx * 0.22, bz = back[2];
    d.add('clay', lumpGeo(0.22, 7 + s, { sx: 1.1, sy: 0.5, sz: 0.7, rough: 0.12, detail: 1 }), { x: bx, y: 0.1, z: bz }, { color: s < 0 ? 0x6a4428 : 0x7a5434 });
    for (const h of [0.1, 0.2]) d.add('reed', tubeGeo([[bx + sx * 0.24, h, bz - 0.14], [bx + sx * 0.24, h, bz + 0.14]], 0.014, 5, 0.3), {}, { color: 0x6a5032 });
  }
  // Charcoal: baskets and a heap against the side wall; bun ingots of copper and tin on a hide; crucibles.
  const along = (k) => z0 + 2.3 + k;
  for (const [k, s] of [[0, 1.0], [0.62, 0.9]]) if (keep.free(cx + sx * 0.4, along(k), 0.3)) fullBasket(d, cx + sx * 0.4, along(k), s, r, lumps);
  if (keep.free(cx + sx * 0.6, along(1.5), 0.6)) {
    d.add('coal', heapGeo(0.6, 0.32, 0.5, 3, 0.5), { x: cx + sx * 0.6, y: 0, z: along(1.5) }, { color: 0x1a1612 });
    heapLumps(lumps, cx + sx * 0.6, along(1.5), 0.6, 0.32, 0.5, low ? 20 : 45, r, 0x201a16);
  }
  const mx = hx + sx * 1.9, mz = z0 + 0.5;
  if (keep.free(mx, mz, 0.5)) {
    d.box('reed', 1.1, 0.012, 0.6, mx, 0, mz, { color: 0x8a6a4a });
    for (let i = 0; i < 3; i++) d.add('metal', bunIngot(0.9 + i * 0.1), { x: mx - 0.32 + i * 0.32, y: 0.012, z: mz - 0.05 + (i % 2) * 0.12, ry: r() * 6 }, { color: [1.0, 0.58, 1.1] });
    for (let i = 0; i < 4; i++) d.add('metal', lumpGeo(0.05, i, { sy: 0.45, rough: 0.2 }), { x: mx - 0.4 + i * 0.25, y: 0.03, z: mz + 0.2 }, { color: [0.95, 1.6, 5] });
    for (let i = 0; i < 3; i++) pot(d, 'clay', PROFILES.crucible(1.1), { x: mx + 0.75, y: 0, z: mz - 0.15 + i * 0.16 }, { color: mixc2(0xc89a6a, 0x5a4232, r() * 0.7) });
  }
  // The flat anvil stone and its hammerstones, and a water jar to quench in.
  const ax = hx + sx * 1.2, az = hz + 1.5;
  if (keep.free(ax, az, 0.45)) {
    d.add('rock', lumpGeo(0.28, 11, { sy: 0.45, rough: 0.1, detail: 1 }), { x: ax, y: 0.1, z: az }, { color: 0x6e6a62 });
    for (let i = 0; i < 3; i++) d.add('rock', lumpGeo(0.06 + i * 0.012, 20 + i, { sy: 0.8, rough: 0.12, detail: 1 }), { x: ax + 0.3 + i * 0.12, y: 0.05, z: az - 0.2 + i * 0.1 }, { color: i % 2 ? 0x5a5a56 : 0x8a7a64 });
  }
  if (keep.free(cx + sx * 0.35, z0 + 4.8, 0.3)) pot(d, 'clay', bucketUrn(1.6), { x: cx + sx * 0.35, z: z0 + 4.8 }, { color: 0xb08a64 });
  // The clay bench along the other side wall: crucibles, spare nozzles, the stone moulds, whetstones,
  // small bucket urns of water at its end.
  const lx = left ? x1 - 0.26 : x0 + 0.26, la = z0 + 1.2, lb = z0 + 6.2, ledgeSolids = [];
  if (keep.free(lx, (la + lb) / 2, 0.35)) {
    d.box('mud', 0.5, 0.42, lb - la, lx, 0, (la + lb) / 2, { color: 0xa88a6a });
    for (let i = 0; i < 6; i++) pot(d, 'clay', PROFILES.crucible(1.05), { x: lx + (r() - 0.5) * 0.14, y: 0.42, z: la + 0.3 + i * 0.22, ry: r() * 6 }, { color: mixc2(0xc89a6a, 0x8a6a50, r() * 0.6) });
    for (let i = 0; i < 4; i++) d.add('clay', latheGeo([[0.03, 0], [0.032, 0.17], [0.04, 0.18], [0.018, 0.18], [0.012, 0]], 10, d.tile('clay')), { x: lx, y: 0.455, z: la + 1.8 + i * 0.08, rz: Math.PI / 2 }, { color: mixc2(0xb4643c, 0x5a4030, i * 0.2) });
    for (const [z, ry] of [[la + 2.5, 0.1], [la + 2.8, -0.15]]) d.box('rock', 0.1, 0.045, 0.21, lx, 0.42, z, { ry, color: 0x8a9080 });
    for (let i = 0; i < 3; i++) d.box('rock', 0.05 - i * 0.005, 0.022, 0.13 - i * 0.015, lx + (i - 1) * 0.06, 0.42, la + 3.4 + i * 0.18, { ry: (r() - 0.5) * 0.8, color: i % 2 ? 0x6a6660 : 0x9a948a });
    for (let i = 0; i < 2; i++) pot(d, 'clay', bucketUrn(1.0), { x: lx, y: 0.42, z: lb - 0.3 - i * 0.45 }, { color: 0xb08a64 });
    ledgeSolids.push(box2(lx, (la + lb) / 2, 1.0, lb - la + 0.4));
  }
  // The doorway onto the sunlit lane in the front wall, bright beyond.
  const dx = left ? x1 - 2.2 : x0 + 2.2, dzf = room.size.z1 - 0.02;
  d.box('glow', 1.05, 2.05, 0.02, dx, 0, dzf, { color: lin(0xfff0d8, 2.4) });
  d.box('mud', 1.3, 0.2, 0.1, dx, 2.05, dzf - 0.04, { color: 0x6a5240 });
  d.inst('coal', lumpGeo(0.035, 2, { rough: 0.35 }), lumps, { name: 'lumps' });
  const group = d.build('yard-smithy');
  const lamps = [{ x: hx, y: top + 0.45, z: hz, color: 0xff8a40, power: 700, range: 9, flicker: 0.22 }];
  const solids = [box2(hx, hz, 1.6 + 1.2, 1.6), box2(cx + sx * 0.6, z0 + 3.4, 1.4, 2.6), box2(mx + 0.3, mz, 1.8, 0.9), box2(ax + 0.2, az, 1.0, 0.8), ...ledgeSolids];
  return finish(group, mats, { lamps, solids });
}
/** A bun (plano-convex) copper ingot, about 25 cm across at s = 1: rounded beneath, flat on top. */
function bunIngot(s = 1) {
  return latheGeo([[0, 0], [0.05, 0.004], [0.09, 0.016], [0.115, 0.034], [0.126, 0.052], [0.122, 0.062], [0.08, 0.06], [0, 0.056]].map(([rr, y]) => [rr * s, y * s]), 18, 0.3);
}
/** A coarse flat-based bucket urn (Middle Bronze Age Britain, an original shape), about 25 cm tall at s = 1. */
const bucketUrn = (s = 1) => [[0, 0], [0.075, 0], [0.084, 0.012], [0.1, 0.17], [0.108, 0.19], [0.104, 0.2], [0.106, 0.24], [0.11, 0.25], [0.098, 0.252], [0.094, 0.24], [0.078, 0.025], [0, 0.02]].map(([rr, y]) => [rr * s, y * s]);

// ── The Nile ──────────────────────────────────────────────────────────────────────────────────
function nile(room, inv, o, keep, low, plan) {
  const { x0, x1, z0, z1 } = room.size, r = chance(1300), look = room.look, SUN = room.sun?.dir ?? [-0.45, -1, -0.35];
  const mats = roomMaterials(['mud', 'earth', 'reed', 'clay', 'timber', 'foliage', 'water', 'glow'], {
    water: { color: 0x5a4a30, foam: 0xe0d8c4, speed: 0.3, scale: 0.45, rough: 0.1, sky: { sky: look.sky, haze: look.haze, ground: 0x4a4028 }, envK: 0.75 },
  });
  const d = createDresser(mats);
  // Water jars and baskets by the walls, mud bricks drying, palms in the corners.
  const spots = [[x0 + 0.6, z0 + 0.7], [x0 + 1.15, z0 + 0.6], [x0 + 0.6, z0 + 1.3], [x1 - 0.7, z1 - 0.7], [x0 + 0.6, z1 - 1.6], [x0 + 0.65, z1 - 2.2]];
  for (const [x, z] of spots) if (keep.free(x, z, 0.3)) pot(d, 'clay', r() < 0.5 ? PROFILES.storeJar(1.2 + r() * 0.2) : PROFILES.waterJar(1.2 + r() * 0.2), { x, z, ry: r() * 6 }, { color: mixc2(0xb4724a, 0xc89a6a, r()) });
  for (const [x, z] of [[x0 + 1.7, z0 + 0.6], [x0 + 2.25, z0 + 0.75]]) if (keep.free(x, z, 0.3)) pot(d, 'reed', PROFILES.basket(1.1), { x, z, ry: r() * 6 }, { color: mixc2(0xc8b080, 0x9a8458, r()) });
  const bx = (x0 + x1) / 2 - 3.5, bz = z0 + 0.9;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 8; i++) {
    const x = bx + i * 0.4 + (row % 2) * 0.1, z = bz + row * 0.32;
    if (keep.free(x, z, 0.15)) d.box('earth', 0.36, 0.09, 0.18, x, 0, z, { ry: (r() - 0.5) * 0.06, tile: 0.8, color: row === 0 ? 0x7a6048 : 0x9a8264 });
  }
  // A shade along the west wall: palm-trunk posts, a beam, poles back to the wall, fronds laid over;
  // under it the yard's stores: storage jars, coils of palm-fibre rope, sacks.
  const shade = { x: x0 + 1.9, za: z0 + 4.2, zb: z0 + 9.4, top: 2.4 };
  const shadeSolids = [];
  if (keep.free((x0 + shade.x) / 2, (shade.za + shade.zb) / 2, 1.0) && keep.free(shade.x, shade.za, 0.4) && keep.free(shade.x, shade.zb, 0.4)) {
    const zs = [shade.za, (shade.za * 2 + shade.zb) / 3, (shade.za + shade.zb * 2) / 3, shade.zb];
    for (const z of zs) { const g = new THREE.CylinderGeometry(0.1, 0.11, shade.top + 0.1, 10, 1, true); atlasUV(g, ATLAS.trunk); d.add('foliage', g, { x: shade.x, y: (shade.top + 0.1) / 2, z }, { color: 0xc8b8a0 }); }
    d.rod('timber', [shade.x, shade.top + 0.08, shade.za - 0.4], [shade.x, shade.top + 0.08, shade.zb + 0.4], 0.08, { color: 0x6a4e34 });
    for (let z = shade.za - 0.3; z < shade.zb + 0.4; z += 0.55) d.rod('timber', [shade.x + 0.2, shade.top + 0.18, z], [x0, shade.top + 0.32, z + (r() - 0.5) * 0.1], 0.035, { color: mixc2(0x6a4e34, 0x6a5038, r()) });
    for (let i = 0; i < (low ? 22 : 40); i++) { const z = shade.za - 0.3 + r() * (shade.zb - shade.za + 0.6); d.add('foliage', frondGeo(2.0 + r() * 0.4, 1.2, 0.12, i), { x: shade.x + 0.4, y: shade.top + 0.24, z, ry: Math.PI + 0.1 + (r() - 0.5) * 0.5, rz: -0.06 }, { color: lin(mixc2(0xf0e4c0, 0xd8c8a0, r()), 1.35), fx: 0 }); }
    for (let i = 0; i < 6; i++) pot(d, 'clay', PROFILES.storeJar(0.95 + r() * 0.25), { x: x0 + 0.35 + (i % 2) * 0.42, z: shade.za + 0.3 + i * 0.42, ry: r() * 6 }, { color: mixc2(0xb4724a, 0xd8b088, r()) });
    for (let i = 0; i < 3; i++) d.add('reed', ropeCoilGeo(0.3 + r() * 0.08, 0.035, 6, 2), { x: x0 + 1.1, y: 0, z: shade.zb - 0.4 - i * 0.7, ry: r() * 6 }, { color: 0xa48c60 });
    for (let i = 0; i < 3; i++) d.add('reed', lumpGeo(0.24, i, { sx: 1.1, sy: 1.3, sz: 0.9, rough: 0.08, detail: 1 }), { x: x0 + 0.4, y: 0.26 + (i > 1 ? 0.4 : 0), z: shade.zb - 0.2 - (i % 2) * 0.48, ry: r() * 3 }, { color: 0xd8c8a0 });
    shadeSolids.push({ x0: x0 - 0.2, z0: shade.za - 0.5, x1: shade.x + 0.35, z1: shade.zb + 0.5 });
  }
  const palms = [[x0 + 0.9, z0 + 2.4, 8.5], [x0 + 1.0, z1 - 0.9, 7.2]];
  if (!plan.bank) palms.push([x1 - 0.9, z0 + 0.9, 9]);
  for (const [x, z, h] of palms) if (keep.free(x, z, 0.4)) palm(d, x, z, h, r, { lean: 0.2 + r() * 0.2, fronds: low ? 14 : 20, dates: r() < 0.5 });
  if (plan.bank) river(d, room, o, plan.bank, r, low, look, SUN);
  const group = d.build('yard-nile');
  const solids = palms.map(([x, z]) => box2(x, z, 0.6, 0.6)).concat([box2(bx + 1.5, bz + 0.3, 3.6, 1.1)], shadeSolids);
  return finish(group, mats, { solids });
}

/** The shaduf's river: the bank sloping from the yard's edge into moving water, the far bank beyond. */
function river(d, room, o, bank, r, low, look, SUN) {
  const { z0, z1 } = room.size, W = bank.waterY, X0 = o.x + bank.x0, zc = (z0 + z1) / 2;
  // The bank: the yard's edge cut steep down to the water (the shaduf's bucket drops just clear of
  // it), a muddy shelf under the water, shelving away into the river.
  const prof = [[0, 0], [0.08, -0.08], [0.18, -0.6], [0.3, -1.2], [0.38, W + 0.06], [0.55, W - 0.25], [1.6, W - 0.7], [4.5, W - 1.4]];
  const g = new THREE.PlaneGeometry(1, 120, prof.length - 1, 60).rotateX(-Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const k = Math.round((p.getX(i) + 0.5) * (prof.length - 1)), z = p.getZ(i);
    const wob = Math.sin(z * 0.37) * 0.25 + Math.sin(z * 1.3) * 0.08;
    p.setX(i, prof[k][0] + (k > 3 ? wob : k > 1 ? wob * 0.12 : 0)); p.setY(i, prof[k][1] + (k > 0 ? Math.sin(z * 2.1 + k) * 0.03 : 0));
    uv.setXY(i, p.getX(i) / 1.5, z / 1.5);
  }
  g.computeVertexNormals();
  d.add('earth', g, { x: X0, y: 0, z: zc }, { color: 0x8a7050, paint: (x, y) => (y < W + 0.15 ? 0.45 : y < W + 0.6 ? 0.62 : 0.85 + 0.15 * Math.min(1, -y)) });
  // The water, moving downstream (north), wide to the far bank.
  const wg = new THREE.PlaneGeometry(260, 300, 4, 4).rotateX(-Math.PI / 2);
  const wp = wg.attributes.position, wuv = wg.attributes.uv;
  for (let i = 0; i < wuv.count; i++) wuv.setXY(i, -wp.getZ(i), wp.getX(i));
  d.add('water', wg, { x: X0 + 1.0 + 130, y: W, z: zc }, { color: 0xffffff, fx: 0 });
  // Papyrus and reeds in the shallows, up and down from the shaduf (not between it and the view).
  for (let i = 0; i < (low ? 26 : 55); i++) {
    const z = o.z + (r() < 0.5 ? -3.5 - r() * 22 : 9 + r() * 22), x = X0 + 0.7 + r() * 1.6, h = (r() < 0.6 ? 2.4 + r() * 1.2 : 1.6 + r());
    d.add('foliage', clumpGeo(h * 0.55, h, r() < 0.6 ? ATLAS.papyrus : ATLAS.reeds, 3, 1), { x, y: W - 0.1, z, ry: r() * 3 }, { color: mixc2(0xffffff, 0xd8e0b8, r()) });
  }
  // A papyrus skiff moored below the bank upstream, its pole stuck in the mud.
  {
    const by = W + 0.05, bxk = X0 + 2.0, bz = o.z - 4.6;
    for (const k of [-0.22, 0, 0.22]) d.add('reed', tubeGeo([[bxk + k * 0.5, by + 0.85, bz - 3.6], [bxk + k, by + 0.2, bz - 2.4], [bxk + k * 1.1, by + 0.05, bz], [bxk + k, by + 0.2, bz + 2.4], [bxk + k * 0.4, by + 0.95, bz + 3.4]], 0.13 - Math.abs(k) * 0.14, 8, 0.5, 40), {}, { color: 0xb8a060 });
    d.add('reed', tubeGeo([[X0 + 0.3, -0.1, bz - 3.0], [X0 + 0.9, W + 0.4, bz - 3.3], [bxk, by + 0.6, bz - 3.4]], 0.012), {}, { color: 0xa48c60 });
    d.rod('timber', [X0 + 0.25, -0.6, bz - 2.9], [X0 + 0.2, 1.1, bz - 2.95], 0.04, { color: 0x6a5a40 });
  }
  // Far off across the water: the far bank's fields and groves, palms, and the desert cliffs.
  const far = (geo, albedo, k = 0.0042, vary = null, flat = null) => d.add('glow', farPaint(geo, { albedo, haze: look.haze, sun: 0xfff1d8, dir: SUN, k, from: [o.x, o.z], hazeK: 1.3, vary, flat }));
  const across = (geo) => geo.rotateY(-Math.PI / 2).translate(o.x, 0, zc);
  const bankX = 170, n1 = (z) => Math.sin(z * 0.051) * 0.5 + Math.sin(z * 0.137 + 2) * 0.3 + Math.sin(z * 0.31 + 5) * 0.2;
  far(new THREE.PlaneGeometry(130, 700, 4, 70).rotateX(-Math.PI / 2).translate(o.x + bankX + 65, W + 0.4, zc), 0x8a8a52);
  far(across(ridgeGeo(-360, 360, -(bankX + 9), W + 0.3, (z) => Math.max(0.4, 2.6 + 2.4 * n1(z) + 0.8 * Math.abs(Math.sin(z * 0.9)) ** 0.5), 500, 8, [[0, 0.3], [0.8, 0.1], [1, -0.2], [0.6, -1]])), 0x3a4a28, 0.0042, (x, y, z) => 0.8 + 0.4 * (0.5 + 0.5 * Math.sin(z * 0.7) * Math.sin(z * 0.23)));
  const fp = [];
  for (let i = 0; i < (low ? 120 : 260); i++) { const z = -330 + r() * 660; if (n1(z) < -0.35) continue; fp.push([z, W + 0.3, -(bankX + 6 + r() * 30), 9 + r() * 8, r() * 10]); }
  far(across(farPalmsGeo(fp)), 0x2e3a22, 0.0042);
  const cliff = (z) => 40 + 6 * Math.sin(z * 0.008 + 0.4) + 3 * Math.sin(z * 0.027) - 10 * Math.abs(Math.sin(z * 0.021 + 1.3)) ** 10 - 6 * Math.abs(Math.sin(z * 0.057)) ** 12;
  far(across(ridgeGeo(-420, 420, -330, -2, cliff, 400, 60, [[0, 0.45], [0.3, 0.22], [0.45, 0.08], [1, 0]])), 0x9a7452, 0.0019, (x, y, z) => (0.8 + 0.25 * (0.5 + 0.5 * Math.sin(z * 0.13) * Math.sin(z * 0.041 + 1))) * (0.75 + 0.45 * Math.min(1, Math.max(0, (y - 8) / 36))), 0.55);
  // Palms along this bank beyond the yard's walls, up and down the river.
  for (let i = 0; i < (low ? 4 : 8); i++) { const z = o.z + (i % 2 ? -1 : 1) * (10 + r() * 18); palm(d, X0 - 1.5 - r() * 5, z, 7 + r() * 5, r, { lean: 0.25, fronds: low ? 12 : 16 }); }
}

// ── Greek and Roman engineers ─────────────────────────────────────────────────────────────────
function classical(room, inv, o, keep, low, plan, holes) {
  const { x0, x1, z0, z1 } = room.size, r = chance(250);
  const mats = roomMaterials(['stone', 'rock', 'timber', 'clay', 'rope', 'water', 'earth'], {
    water: { color: 0x3a5a5a, foam: 0xe8f0f0, speed: 0.9, scale: 1.2, rough: 0.03, sky: { sky: room.look.sky, haze: room.look.haze, ground: 0x6a6048 }, envK: 0.8 },
    extra: { stone: { color: 0xfff4e0 } },
  });
  const d = createDresser(mats);
  // The water in the build's own pit or race, running (the screw's sump slowly, the mill's race fast).
  for (const h of holes) {
    if (h.water == null) continue;
    const w = h.x1 - h.x0, dd = h.z1 - h.z0, g = new THREE.PlaneGeometry(w, dd, 1, Math.max(1, Math.round(dd / 0.5))).rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getZ(i) * (w < 1 ? 1 : 0.35), p.getX(i));
    d.add('water', g, { x: (h.x0 + h.x1) / 2, y: h.water - 0.01, z: (h.z0 + h.z1) / 2 }, { color: w < 1 ? 0xffffff : 0x8a9488, fx: w < 1 ? 0.12 : 0.04 });
  }
  // The mill race along the east wall: a stone channel of running water, a sluice, a footbridge.
  const rx = x1 - 0.75, rw = 0.7, wall = 0.22, rh = 0.62, wy = 0.48;
  {
    for (const s of [-1, 1]) d.box('stone', wall, rh, z1 - z0 + 0.4, rx + s * (rw / 2 + wall / 2), 0, (z0 + z1) / 2, { segs: [1, 1, 16], color: 0xd8ccb0, paint: (x, y) => (y < 0.12 ? 0.72 : 1) });
    d.box('stone', rw, 0.1, z1 - z0 + 0.4, rx, 0, (z0 + z1) / 2, { color: 0x6a6458 });
    const g = new THREE.PlaneGeometry(rw, z1 - z0 + 0.4, 1, 24).rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getZ(i) * 1.0, p.getX(i));
    d.add('water', g, { x: rx, y: wy, z: (z0 + z1) / 2 }, { color: 0xffffff, fx: 0.08 });
    // the sluice: two grooved posts, a plank drawn half up on its rope
    const sz = z0 + 3.2;
    for (const s of [-1, 1]) d.box('timber', 0.12, 1.3, 0.12, rx + s * (rw / 2 + 0.02), 0, sz, { color: 0x6a4e34 });
    d.box('timber', rw + 0.2, 0.12, 0.14, rx, 1.3, sz, { color: 0x6a4e34 });
    d.box('timber', rw - 0.02, 0.5, 0.05, rx, wy + 0.08, sz, { color: 0x5a4430 });
    d.add('water', boxGeo(rw - 0.04, 0.02, 0.6, 1).translate(0, 0, 0), { x: rx, y: wy + 0.005, z: sz + 0.32 }, { color: 0xffffff, fx: 0.9 });
    // a plank footbridge
    d.box('timber', rw + 0.8, 0.07, 0.6, rx, rh, z1 - 3.0, { color: 0x7a5a3a });
  }
  // The building site along the back wall: an ashlar wall going up inside its scaffold.
  const sx0 = x0 + 0.4, sx1 = Math.min(rx - rw - 0.8, x0 + 9.5), wz = z0 + 0.45, course = 0.5, block = 1.1;
  for (let c = 0; c < 4; c++) {
    let x = sx0 + (c % 2) * block * 0.5;
    const end = sx1 - c * 1.6; // the courses step down: higher at the west end, still going up
    while (x + 0.2 < end) {
      const l = Math.min(block - 0.01, end - x);
      d.box('stone', l, course - 0.012, 0.62, x + l / 2, c * course, wz, { color: mixc2(0xe8dcc4, 0xd8c8a8, r()), paint: (xx, y) => (y < 0.1 ? 0.85 : 1) });
      x += block;
    }
  }
  // the scaffold: standards and ledgers of poles lashed together, boards on the putlogs
  const fz = wz + 0.75;
  for (let x = sx0 + 0.3; x < sx1; x += 1.8) {
    d.rod('timber', [x, 0, fz], [x + 0.02, 3.4, fz], 0.055, { color: 0x7a6248, r1: 0.045 });
    d.rod('timber', [x, 0, wz + 0.4], [x, 3.2, wz + 0.4], 0.05, { color: 0x7a6248, r1: 0.04 });
  }
  for (const y of [1.15, 2.25]) {
    d.rod('timber', [sx0 + 0.2, y, fz], [sx1 - 0.3, y, fz], 0.045, { color: 0x806a50 });
    for (let x = sx0 + 0.5; x < sx1 - 0.4; x += 1.25) d.box('timber', 0.28, 0.04, 0.6, x, y + 0.04, (wz + fz) / 2 + 0.05, { color: 0x8a7050 });
    for (let x = sx0 + 0.3; x < sx1; x += 1.8) d.add('rope', ropeCoilGeo(0.07, 0.012, 2, 1, 0.1), { x, y, z: fz, rx: Math.PI / 2 }, { color: 0xa48c60 });
  }
  // a ladder up to it, blocks waiting on bearers, column drums, a mortar trough, stone chips
  const lx = sx1 - 0.6;
  for (const s of [-1, 1]) d.rod('timber', [lx + s * 0.22, 0, fz + 0.65], [lx + s * 0.2, 2.6, fz + 0.1], 0.03, { color: 0x7a6248 });
  for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7; d.rod('timber', [lx - 0.22, t * 2.6, fz + 0.65 - t * 0.55], [lx + 0.22, t * 2.6, fz + 0.65 - t * 0.55], 0.016, { color: 0x8a7050 }); }
  const props = [
    (x, z) => { d.box('timber', 0.12, 0.12, 1.4, x - 0.4, 0, z, { color: 0x5a4430 }); d.box('timber', 0.12, 0.12, 1.4, x + 0.4, 0, z, { color: 0x5a4430 }); d.box('stone', 1.1, 0.55, 0.6, x, 0.12, z - 0.3, { ry: 0.04, color: 0xe8dcc4 }); d.box('stone', 1.05, 0.55, 0.6, x, 0.12, z + 0.35, { ry: -0.05, color: 0xdcd0b8 }); },
    (x, z) => { for (let i = 0; i < 2; i++) d.add('stone', latheGeo([[0, 0], [0.36, 0], [0.36, 0.55], [0, 0.55]], 22, 1), { x: x + i * 0.85, y: 0.36, z, rz: Math.PI / 2, ry: 0.3 + i * 0.2 }, { color: 0xeae2d0 }); },
    (x, z) => { d.box('timber', 1.3, 0.28, 0.7, x, 0, z, { color: 0x5a4430 }); d.add('earth', heapGeo(0.55, 0.06, 0.25, 4, 0.5), { x, y: 0.2, z }, { color: 0xd8d2c4 }); d.rod('timber', [x + 0.3, 0.25, z], [x + 0.9, 1.0, z + 0.1], 0.02, { color: 0x7a6248 }); },
    (x, z) => { const list = []; heapLumps(list, x, z, 0.8, 0.3, 0.6, low ? 18 : 40, r, 0xb8ac94); d.add('rock', heapGeo(0.8, 0.28, 0.6, 9, 1), { x, y: 0, z }, { color: 0xa89c86 }); d.inst('rock', lumpGeo(0.06, 3, { rough: 0.4 }), list, { name: 'chips' }); },
  ];
  const where = [[sx0 + 1.4, wz + 2.2], [sx0 + 4.2, wz + 2.0], [sx1 - 1.2, wz + 2.3], [x0 + 1.2, z1 - 2.2], [x0 + 3.2, z1 - 1.5]];
  let k = 0;
  const used = [];
  for (const [x, z] of where) if (keep.free(x, z, 0.9) && k < props.length) { props[k++](x, z); used.push([x, z]); }
  // Amphorae of water and wine leaning on the race's wall.
  for (let i = 0; i < 3; i++) { const z = z0 + 5.5 + i * 0.4, x = rx - rw / 2 - wall - 0.25; if (keep.free(x, z, 0.2)) pot(d, 'clay', PROFILES.amphora(1.0), { x, y: 0.05, z, rz: 0.25, ry: r() * 0.4 }, { color: mixc2(0xb4724a, 0xc89a6a, r()) }); }
  const group = d.build('yard-classical');
  const solids = [box2(rx, (z0 + z1) / 2, rw + 2 * wall + 0.2, z1 - z0), box2((sx0 + sx1) / 2, (wz + fz) / 2 + 0.2, sx1 - sx0 + 0.4, fz - wz + 1.4), ...used.map(([x, z]) => box2(x, z, 2.0, 1.6))];
  return finish(group, mats, { solids });
}

// ── The steam age: the engine house, the boiler house under the cylinder floor, the mine yard ──
function steam(room, inv, o, keep, low, plan) {
  const { x0, x1, z0, z1 } = room.size, H = room.size.height, r = chance(1712);
  const mats = roomMaterials(['brick', 'stone', 'rock', 'timber', 'iron', 'earth', 'coal', 'rope', 'glow'], { extra: { iron: { roughness: 0.8, metalness: 0.7 } } });
  const d = createDresser(mats);
  const ox = o.x, oz = o.z, xo = ox + plan.open.x; // the bob wall's outer face
  const part = (ref) => inv?.parts.find((p) => p.ref === ref);
  const bob = part('bob-wall'), beam = part('beam');
  const bw = bob?.mech.size ?? { x: 1.5, y: 6.2, z: 2.4 }, py = beam?.pose.pos.y ?? bw.y;
  const ashlar = (x, y, z) => 0.82 + 0.18 * Math.sin(x * 3.1 + y * 5.3) * Math.sin(z * 2.7 + y * 1.3);
  // The bob wall carried back to the house's rear wall and up to the roof (the house is drawn cut
  // away in front of the beam, so the engine can be seen).
  const back = z0 + 0.2, front = oz - bw.z / 2, solids = [box2(ox, (back + front) / 2, bw.x, front - back)];
  d.box('stone', bw.x, H, front - back, ox, 0, (back + front) / 2, { segs: [1, 10, 8], color: 0xb8ac98, paint: ashlar });
  // The house's roof: boards over the beams on the house's side, none over the yard.
  d.box('timber', xo - 0.75 - x0, 0.06, z1 - z0 + 0.6, (x0 + xo - 0.75) / 2, H - 0.02, (z0 + z1) / 2, { color: 0x3a2a1e });
  // Two tall windows in the rear wall of the house, daylight in them.
  for (const wx of [x0 + 1.6, ox - 1.9]) {
    if (wx > ox - 1.2) continue;
    d.box('stone', 1.2, 0.18, 0.3, wx, 5.4, z0 + 0.1, { color: 0xc8bca8 });
    d.box('glow', 0.9, 2.2, 0.04, wx, 5.6, z0 + 0.02, { color: lin(0xd8dce4, 1.6) });
    d.box('timber', 0.06, 2.2, 0.06, wx, 5.6, z0 + 0.06, { color: 0x2a2018 });
    d.box('timber', 0.9, 0.05, 0.06, wx, 6.7, z0 + 0.06, { color: 0x2a2018 });
  }
  // The cylinder floor: oak boards on joists and posts behind the cylinder, a ladder up; under it
  // the boiler house, brick-walled, the boiler's flue running back to the chimney stack.
  const cyl = part('cylinder'), boiler = part('boiler');
  const fy0 = cyl ? cyl.pose.pos.y - cyl.mech.size.y / 2 - 0.02 : 0;
  if (cyl && boiler && fy0 < 1.5) {
    // Watt's engine: its cylinder stands on the floor and its boiler in a house of its own by the
    // west wall, a brick wall behind it, the flue to a stack in the corner, coal heaped by it.
    const bx = ox + boiler.pose.pos.x, bz = oz + boiler.pose.pos.z, half = boiler.mech.size.x / 2 + 0.45, wz = bz - half - 0.18;
    d.box('brick', bx + half - x0, 2.8, 0.36, (x0 + bx + half) / 2, 0, wz, { segs: [6, 3, 1], color: 0x8a4a32, paint: (x, y) => Math.max(0.2, 0.55 + 0.45 * Math.min(1, Math.abs(x - bx) / 1.6) - (y > 2 ? 0.2 : 0)) });
    d.box('brick', 0.7, 0.55, wz - (z0 + 0.75), x0 + 0.75, 0, (wz + z0 + 0.75) / 2, { color: 0x6a3a28 });
    d.box('brick', 1.1, H + 1.5, 1.1, x0 + 0.75, 0, z0 + 0.75, { segs: [2, 12, 2], color: 0x7a4030, paint: (x, y) => (y > H - 0.5 ? 0.45 : 0.8 + 0.2 * Math.sin(y * 2.3)) });
    solids.push(box2((x0 + bx + half) / 2, wz, bx + half - x0, 0.5), box2(x0 + 0.75, (wz + z0) / 2, 1.3, wz - z0));
    const coal = [], cxk = bx + half + 0.8, czk = bz + 0.3;
    if (keep.free(cxk, czk, 0.6)) { d.add('coal', heapGeo(0.7, 0.36, 0.55, 7, 0.5), { x: cxk, y: 0, z: czk }, { color: 0x161412 }); heapLumps(coal, cxk, czk, 0.7, 0.36, 0.55, low ? 25 : 55, r, 0x1e1c1a); solids.push(box2(cxk, czk, 1.5, 1.2)); }
    d.inst('coal', lumpGeo(0.05, 5, { rough: 0.4 }), coal, { name: 'coal' });
  } else if (cyl && boiler) {
    const cx = ox + cyl.pose.pos.x, cz = oz + cyl.pose.pos.z, fy = fy0;
    const fz0 = cz - 2.6, fz1 = cz - 0.55, fx0 = cx - 2.0, fx1 = Math.min(cx + 2.0, ox - bw.x / 2);
    d.box('timber', fx1 - fx0, 0.08, fz1 - fz0, (fx0 + fx1) / 2, fy - 0.08, (fz0 + fz1) / 2, { color: 0x5a4430 });
    for (let x = fx0 + 0.3; x < fx1; x += 0.9) d.box('timber', 0.14, 0.18, fz1 - fz0, x, fy - 0.26, (fz0 + fz1) / 2, { color: 0x4a3626 });
    for (const x of [fx0 + 0.15, fx1 - 0.15]) d.box('timber', 0.2, fy - 0.26, 0.2, x, 0, fz1 - 0.15, { color: 0x4a3626 });
    // a handrail along its open edge
    for (let x = fx0 + 0.1; x < fx1; x += 1.0) d.rod('timber', [x, fy, fz1 - 0.05], [x, fy + 1.0, fz1 - 0.05], 0.03, { color: 0x3a2a1e });
    d.rod('timber', [fx0 + 0.1, fy + 1.0, fz1 - 0.05], [fx1 - 0.1, fy + 1.0, fz1 - 0.05], 0.03, { color: 0x3a2a1e });
    // the boiler house: its back wall and its west wall under the floor, sooted round the fire
    const bh = fy - 0.26, soot = (x, y, z) => Math.max(0.15, 1 - 0.75 * Math.max(0, 1 - Math.hypot(x - cx, y - 0.5) / 2.2));
    d.box('brick', fx1 - fx0, bh, 0.36, (fx0 + fx1) / 2, 0, fz0 + 0.18, { segs: [8, 3, 1], color: 0x8a4a32, paint: soot });
    solids.push(box2((fx0 + fx1) / 2, fz0 + 0.18, fx1 - fx0, 0.5), box2(fx0 + 0.18, (fz0 + fz1) / 2, 0.5, fz1 - fz0), box2(fx0 - 0.7, z0 + 0.75, 1.3, 1.3), box2(fx0 + 0.6, cz + 1.9, 1.6, 1.3));
    d.box('brick', 0.36, bh, fz1 - fz0, fx0 + 0.18, 0, (fz0 + fz1) / 2, { segs: [1, 3, 4], color: 0x8a4a32, paint: soot });
    // the flue from under the boiler back through the wall to the stack in the corner
    const sxk = fx0 - 0.7, szk = z0 + 0.75;
    d.box('brick', 0.7, 0.6, fz0 - szk + 0.2, cx, 0, (fz0 + szk) / 2 - 0.1, { color: 0x6a3a28, paint: () => 0.7 });
    d.box('brick', fx0 - sxk + 0.3, 0.6, 0.7, (sxk + fx0) / 2 + 0.1, 0, szk, { color: 0x6a3a28, paint: () => 0.7 });
    d.box('brick', 1.1, H + 1.5, 1.1, sxk, 0, szk, { segs: [2, 12, 2], color: 0x7a4030, paint: (x, y) => (y > H - 0.5 ? 0.45 : 0.8 + 0.2 * Math.sin(y * 2.3)) });
    // coal for the fire, a shovel in it, and the stoker's rake against the wall
    const coal = [];
    if (keep.free(fx0 + 0.9, cz + 1.6, 0.4)) { d.add('coal', heapGeo(0.75, 0.38, 0.6, 7, 0.5), { x: fx0 + 0.6, y: 0, z: cz + 1.9 }, { color: 0x161412 }); heapLumps(coal, fx0 + 0.6, cz + 1.9, 0.75, 0.38, 0.6, low ? 25 : 60, r, 0x1e1c1a); }
    d.inst('coal', lumpGeo(0.05, 5, { rough: 0.4 }), coal, { name: 'coal' });
    d.rod('iron', [fx0 + 0.45, 0.05, fz0 + 0.45], [fx0 + 0.55, 1.9, fz0 + 0.4], 0.015, { color: 0x3a3836 });
  }
  // The yard beyond the bob wall: rough ground, the shaft's collar, the headgear, a capstan.
  const ground = (ax, bx, az, bz) => { if (bx - ax > 0.01 && bz - az > 0.01) d.box('earth', bx - ax, 0.02, bz - az, (ax + bx) / 2, 0.002, (az + bz) / 2, { color: 0x8a7c66, segs: [Math.ceil((bx - ax) / 1.5), 1, Math.ceil((bz - az) / 1.5)], paint: (x, y, z) => 0.75 + 0.25 * Math.sin(x * 1.7) * Math.sin(z * 1.3) }); };
  const sh = inv?.build?.shaft ? { x: ox + inv.build.shaft.x, z: oz } : null;
  const gx0 = ox + bw.x / 2, gx1 = x1 + 0.4;
  if (sh) {
    const cx0 = sh.x - 0.75, cx1 = sh.x + 0.75, cz0 = sh.z - 0.75, cz1 = sh.z + 0.75;
    ground(gx0, gx1, z0 - 0.4, cz0); ground(gx0, gx1, cz1, z1 + 0.4); ground(gx0, cx0, cz0, cz1); ground(cx1, gx1, cz0, cz1);
    // the collar: dressed stone round the shaft's mouth
    for (const [w, dd, x, z] of [[1.5, 0.25, sh.x, sh.z - 0.625], [1.5, 0.25, sh.x, sh.z + 0.625], [0.25, 1.0, sh.x - 0.625, sh.z], [0.25, 1.0, sh.x + 0.625, sh.z]]) d.box('stone', w, 0.22, dd, x, 0, z, { color: 0x9a948a });
    // Behind it, the winding shaft: its collar, the shear legs over it with the sheave at their head
    // and a back stay, and the capstan whose rope runs up over the sheave and down the shaft. (It
    // stands back by the far wall, clear of the engine's beam and the camera's view of it.)
    const ws = { x: Math.min(x1 - 1.6, sh.x + 1.2), z: z0 + 3.2 };
    for (const [w, dd, x, z] of [[1.6, 0.25, ws.x, ws.z - 0.675], [1.6, 0.25, ws.x, ws.z + 0.675], [0.25, 1.1, ws.x - 0.675, ws.z], [0.25, 1.1, ws.x + 0.675, ws.z]]) d.box('stone', w, 0.22, dd, x, 0, z, { color: 0x9a948a });
    d.box('coal', 1.1, 0.01, 1.1, ws.x, 0.005, ws.z, { color: 0x050404 });
    const top = [ws.x, 8.2, ws.z];
    for (const s of [-1, 1]) d.rod('timber', [ws.x + s * 1.5, 0, ws.z + 0.4], top, 0.13, { r1: 0.1, color: 0x5a4632 });
    d.rod('timber', [ws.x, 0, ws.z - 2.5], [top[0], top[1] - 0.2, top[2] - 0.05], 0.11, { r1: 0.09, color: 0x5a4632 });
    d.rod('timber', [ws.x - 1.0, 3.2, ws.z + 0.25], [ws.x + 1.0, 3.2, ws.z + 0.25], 0.07, { color: 0x5a4632 });
    d.add('iron', new THREE.TorusGeometry(0.42, 0.05, 6, 24), { x: top[0], y: top[1] - 0.45, z: top[2] + 0.05 }, { color: 0x3a3836 });
    d.add('iron', new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8), { x: top[0], y: top[1] - 0.45, z: top[2] + 0.05, rx: Math.PI / 2 }, { color: 0x3a3836 });
    const cp = [ws.x - 3.2, ws.z - 0.6];
    solids.push(box2(ws.x, ws.z, 3.4, 2.0), box2(cp[0], cp[1], 2.8, 2.8), box2(ws.x, ws.z - 2.5, 0.6, 0.6));
    d.post('timber', 0.26, 1.15, cp[0], 0, cp[1], { color: 0x5a4632 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; d.beam('timber', [cp[0] - Math.cos(a) * 1.25, 1.0, cp[1] - Math.sin(a) * 1.25], [cp[0] + Math.cos(a) * 1.25, 1.0, cp[1] + Math.sin(a) * 1.25], 0.1, 0.1, { color: 0x4a3626 }); }
    d.add('rope', tubeGeo([[cp[0] + 0.3, 0.6, cp[1]], [top[0] - 0.4, top[1] - 0.5, top[2] + 0.05]], 0.02), {}, { color: 0x8a7650 });
    d.add('rope', tubeGeo([[top[0] + 0.42, top[1] - 0.45, top[2] + 0.05], [ws.x + 0.42, 0.95, ws.z + 0.05]], 0.02), {}, { color: 0x8a7650 });
    // a kibble for the ore hung ready at the shaft's mouth
    d.add('iron', latheGeo([[0, 0], [0.3, 0], [0.36, 0.35], [0.4, 0.62], [0.37, 0.64], [0.33, 0.36], [0.0, 0.04]], 18, 0.5), { x: ws.x + 0.42, y: 0.3, z: ws.z + 0.05 }, { color: 0x4a4440 });
  } else ground(gx0, gx1, z0 - 0.4, z1 + 0.4);
  // a spoil heap of grey rock in the far corner, a kibble and a barrow
  const sp = [x1 - 1.8, z1 - 2.4];
  if (keep.free(sp[0], sp[1], 1.2)) {
    solids.push(box2(sp[0], sp[1], 4.0, 3.2));
    d.add('rock', heapGeo(2.0, 1.3, 1.6, 12, 1), { x: sp[0], y: 0, z: sp[1] }, { color: 0x56524c });
    const rocks = [];
    heapLumps(rocks, sp[0], sp[1], 2.0, 1.3, 1.6, low ? 30 : 70, r, 0x4a4844);
    d.inst('rock', lumpGeo(0.12, 7, { rough: 0.4 }), rocks, { name: 'spoil' });
  }
  const group = d.build('yard-steam');
  // The sky over the open yard (the house's roof keeps it off the engine).
  const sky = skyDome(room.look, room.sun?.dir ?? [0.6, -1, 0.3]);
  group.add(sky);
  // The overcast day over the open yard (the engine house's bob wall shades it from the low sun).
  const lamps = [{ x: (xo + x1) / 2 + 0.5, y: 9.5, z: (z0 + z1) / 2, color: 0xc8d0dc, power: 520, range: 18, flicker: 0 }];
  return finish(group, mats, { lamps, solids });
}

const YARDS = { smithy, nile, classical, steam };
