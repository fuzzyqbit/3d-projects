// On the Nile, Egypt, about 1300 BC (docs/research/workshops-ancient.md, "The look of the room"):
// a riverbank work yard in hard sunlight with deep shadows. Mud-brick walls plastered pale; a shade
// roof of palm fronds on palm-trunk posts along the east wall over the store rooms, the jars, the
// rope and the tools (copper chisels, mallets, dolerite pounders, cubit rods, a plumb bob, a
// scribe's palette). The yard's river side is a waist-high parapet over a stone quay, and beyond it
// the brown Nile itself, flowing, papyrus and reeds at its edge, the far bank's fields and palms and
// the pale cliffs of the desert behind. On the quay a shaduf dips its bucket into the river and
// pours into a mud channel that waters a garden plot; the nilometer's stair runs down into the water
// with the cubits cut in its wall. In the yard: a limestone block on its wooden sledge at the foot of
// a mud-brick ramp, the track up it wet, hauling ropes, levers and a water jar; mud bricks drying in
// rows; date palms. Ten draw calls. Everything beyond the yard's walls (the river, its banks, the
// village, the fields, the temple, the far bank) is the world round it: render/worlds/nile.js.
import * as THREE from 'three';
import {
  roomMaterials, createDresser, finish, carveShell, chance, lin, mixc2, boxGeo, cylGeo, latheGeo, lumpGeo, heapGeo,
  clumpGeo, ropeCoilGeo, tubeGeo, frondGeo, pot, PROFILES, palm, ATLAS,
} from './workshop-kit.js';

const WATER_Y = -1.8; // the river in the low season, below the quay
const CUBIT = 0.524;

export const SHELL = { openings: [] };

const C = {
  render: 0xc8aa80, mudDark: 0x8a6c4a, sand: 0xb4946c, limestone: 0xd8ccb0, timber: 0x9a7a52, palmPost: 0x8a7a64,
  rope: 0xb09460, clay: 0xc08458, clayRed: 0xa85a38, bucket: 0x7a5a3a, silt: 0x6a5238,
};
const COPPER = [1.0, 0.6, 1.15];

export function dressRoom(scene, room, quality = 'high') {
  const low = quality === 'low';
  const r = chance(1300);
  const { x0, x1, z0, z1, height: H } = room.size, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;

  // The shell's far wall goes: the yard opens over a parapet onto the river. Its iron vices go too.
  carveShell(scene, room.id, {
    keys: ['mud', 'timber'],
    cuts: [[[x0 - 0.01, -0.01, z0 - 0.41], [x1 + 0.01, H + 0.01, z0 + 0.01]], [[x0 - 0.01, H - 0.01, z0 - 0.46], [x1 + 0.01, H + 0.13, z0 + 0.06]]],
    drop: ['iron'],
  });

  const mats = roomMaterials(['mud', 'earth', 'stone', 'rock', 'timber', 'reed', 'clay', 'metal', 'foliage', 'water'], {
    water: { color: 0x5a4a30, foam: 0xe0d8c4, speed: 0.3, scale: 0.45, rough: 0.1, sky: { sky: room.look.sky, haze: room.look.haze, ground: 0x4a4028 }, envK: 0.75 },
    extra: { metal: { roughness: 1.5 }, stone: { color: 0xfff4e0 } },
  });
  const d = createDresser(mats);

  // ── The yard's floor: sand and beaten earth, pale in the sun, damp along the channel and the track.
  {
    const g = new THREE.PlaneGeometry(W, D, 32, 28).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 3, -p.getZ(i) / 3);
    d.add('earth', g, { x: cx, y: 0.004, z: cz }, {
      color: C.sand,
      paint: (x, y, z) => {
        const ch = Math.max(0, 1 - Math.abs(x - 7.3) / 0.9) * (z < -1 ? 1 : 0), track = Math.max(0, 1 - Math.abs(x + 7.15) / 0.7) * (z < -3.6 && z > -6.8 ? 1 : 0);
        return [1 - 0.38 * Math.max(ch, track) + Math.sin(x * 0.9 + z * 0.4) * 0.04, 1 - 0.42 * Math.max(ch, track), 1 - 0.48 * Math.max(ch, track)];
      },
    });
  }

  // ── The parapet over the river and the quay below it, the wall ends dressed where they stop.
  {
    const pz = z0 - 0.2, stairX0 = -7.5, stairX1 = -5.7;
    const seg = (a, b, h) => {
      d.box('mud', b - a, h, 0.4, (a + b) / 2, 0, pz, { color: C.render, segs: [Math.ceil((b - a) / 0.6), 2, 1], paint: (x, y) => (y < 0.2 ? 0.86 : 1) });
      d.box('mud', b - a + 0.04, 0.07, 0.46, (a + b) / 2, h, pz, { color: 0xb08e66 });
    };
    // (the parapet runs unbroken past the nilometer's head: the collision wall stands all along it)
    seg(x0 - 0.4, stairX0, 0.85); seg(stairX0, stairX1, 0.85); seg(stairX1, x1 + 0.4, 0.85);
    // the stone quay face, down past the water
    d.box('stone', 26, 3.6, 0.5, 0, WATER_Y - 1.8, z0 - 0.65, { color: C.limestone, paint: (x, y) => (y < WATER_Y + 0.4 ? 0.55 : y < WATER_Y + 0.9 ? 0.75 : 1) });
    d.box('stone', 26, 0.12, 0.62, 0, -0.06, z0 - 0.7, { color: 0xf0e4c8 });
    // bollards for mooring
    for (const x of [-2.6, 2.2]) d.post('rock', 0.11, 0.5, x, 0, z0 - 0.75, { top: 0.09, color: 0xb8ac94 });
  }

  // ── Papyrus and reeds at the quay's foot. (The river itself, its banks and everything beyond the
  // yard's walls are the world's: render/worlds/nile.js.)
  {
    for (let i = 0; i < 22; i++) {
      const x = -12 + r() * 24, z = z0 - 1.5 - r() * 2.5, kind = r() < 0.7 ? 'papyrus' : 'reeds';
      const h = (kind === 'papyrus' ? 2.4 + r() * 1.4 : 1.6 + r() * 1.0) * 1.3;
      d.add('foliage', clumpGeo(h * 0.55, h, ATLAS[kind], 3, 1), { x, y: WATER_Y - 0.1, z, ry: r() * 3 }, { color: mixc2(0xffffff, 0xd8e0b8, r()) });
    }
  }

  // ── The gates through the south wall into the village: palm-log lintels on both faces.
  for (const g of room.world?.gates ?? []) {
    if (g.side !== 'z1') continue;
    for (const zz of [z1 - 0.08, z1 + 0.48]) d.add('timber', cylGeo(0.1, 0.11, g.w + 0.7, 9, 1), { x: g.at, y: g.h + 0.1, z: zz, rz: Math.PI / 2 }, { color: 0x7a6a54 });
    d.box('earth', g.w, 0.02, 1.2, g.at, 0.002, z1 + 0.2, { color: 0x8a7050 });
  }

  // ── The nilometer: a stone stair going down into the river between walls, the cubits cut in the wall.
  {
    const xa = -7.5, xb = -5.7, top = z0 - 0.4, steps = 14, rise = 0.25, run = 0.33;
    for (let i = 0; i < steps; i++) {
      const y = -rise * (i + 1), z = top - run * i;
      d.box('stone', xb - xa, rise + 0.02, run + 0.02, (xa + xb) / 2, y, z - run / 2, { color: i * rise > -WATER_Y ? 0xa89c84 : C.limestone, paint: (x, yy) => (yy < WATER_Y + 0.3 ? 0.6 : 1) });
    }
    const len = steps * run + 0.6, zc = top - len / 2;
    for (const [x, w] of [[xa - 0.25, 0.5], [xb + 0.25, 0.5]]) d.box('stone', w, 4.3, len, x, -3.9, zc, { color: C.limestone, paint: (xx, yy) => (yy < WATER_Y + 0.4 ? 0.58 : 1) });
    d.box('stone', xb - xa + 1, 4.3, 0.5, (xa + xb) / 2, -3.9, top - len - 0.25, { color: C.limestone, paint: (xx, yy) => (yy < WATER_Y + 0.4 ? 0.58 : 1) });
    // the scale on the west wall's inner face: a line, the cubits, the palms between them
    const fx = xa + 0.004;
    d.box('rock', 0.01, 3.6, 0.025, fx, -3.4, top - 1.2, { color: 0x4a3a28 });
    for (let k = 0; k <= 6; k++) {
      const y = -3.4 + k * CUBIT;
      d.box('rock', 0.01, 0.022, 0.3, fx, y, top - 1.2 + 0.15, { color: 0x3a2e20 });
      if (k < 6) for (let p = 1; p < 7; p++) d.box('rock', 0.01, 0.012, 0.1, fx, y + (p * CUBIT) / 7, top - 1.2 + 0.05, { color: 0x5a4a36 });
    }
  }

  // ── The shaduf on the quay, its bucket down in the river; its basin and the channel it fills.
  {
    const sx = 5.9, sz = z0 + 0.45;
    for (const px of [sx - 0.55, sx + 0.55]) {
      d.box('mud', 0.36, 1.95, 0.36, px, 0, sz, { color: C.render, segs: [1, 3, 1], paint: (x, y) => (y < 0.25 ? 0.8 : 1) });
      d.box('mud', 0.42, 0.06, 0.42, px, 1.95, sz, { color: 0xc8a478 });
    }
    d.rod('timber', [sx - 0.75, 2.07, sz], [sx + 0.75, 2.07, sz], 0.055, { color: C.timber });
    const piv = [sx, 2.12, sz], th = -0.24, ca = Math.cos(th), sa = Math.sin(th);
    const tip = [sx, piv[1] + 3.2 * sa, sz - 3.2 * ca], butt = [sx, piv[1] - 0.8 * sa, sz + 0.8 * ca];
    d.rod('timber', butt, tip, 0.06, { r1: 0.04, color: 0x8a6a46, seg: 10 });
    // the counterweight: a lump of dried Nile mud lashed to the short end
    d.add('mud', lumpGeo(0.22, 3, { sy: 1.1, rough: 0.12, detail: 1 }), { x: butt[0], y: butt[1] - 0.18, z: butt[2] }, { color: 0x6a5038 });
    for (const k of [-0.07, 0.07]) d.rod('reed', [butt[0] + k, butt[1], butt[2]], [butt[0] + k * 1.6, butt[1] - 0.12, butt[2]], 0.012, { color: C.rope });
    // the bucket rope and the bucket, under water to its rim
    const by = WATER_Y - 0.12;
    d.rod('reed', tip, [tip[0], by + 0.32, tip[2]], 0.011, { color: C.rope });
    d.add('clay', latheGeo([[0, 0], [0.11, 0], [0.14, 0.1], [0.16, 0.26], [0.15, 0.3], [0.14, 0.27], [0.12, 0.1], [0, 0.02]], 14, 0.6), { x: tip[0], y: by, z: tip[2] }, { color: C.bucket });
    for (const k of [-1, 1]) d.rod('reed', [tip[0] + k * 0.15, by + 0.29, tip[2]], [tip[0], by + 0.5, tip[2]], 0.006, { color: C.rope });
    // the basin inside the parapet, and the channel to the garden along the east wall
    d.box('mud', 0.8, 0.22, 0.6, sx - 0.95, 0, sz + 0.65, { color: 0x9a7a56 });
    d.add('water', boxGeo(0.62, 0.02, 0.44, 1), { x: sx - 0.95, y: 0.19, z: sz + 0.65 }, { color: 0xb8a888, fx: 0.15 });
    const ch = { x: 7.3, za: sz + 0.4, zb: -1.6 };
    d.box('mud', 0.9, 0.12, 0.18, (sx - 0.95 + ch.x) / 2 + 0.2, 0, sz + 0.62, { color: 0x8a6a48 });
    for (const k of [-1, 1]) d.box('mud', 0.16, 0.13, ch.za - ch.zb, ch.x + k * 0.24, 0, (ch.za + ch.zb) / 2, { color: 0x8a6a48, segs: [1, 1, 12], paint: (x, y, z) => 0.9 + Math.sin(z * 3.1) * 0.06 });
    const wg = new THREE.PlaneGeometry(0.32, ch.za - ch.zb, 1, 8).rotateX(-Math.PI / 2);
    const wuv = wg.attributes.uv, wp = wg.attributes.position;
    for (let i = 0; i < wuv.count; i++) wuv.setXY(i, wp.getZ(i) * 1.5, wp.getX(i) * 1.5);
    d.add('water', wg, { x: ch.x, y: 0.07, z: (ch.za + ch.zb) / 2 }, { color: 0xa89878, fx: 0.25 });
    // the garden plot it waters: beds of leeks and onions
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const bx = 6.0 + i * 0.62, bz = -1.15 + j * -0.62;
      if (bx > 7.0) continue;
      d.box('earth', 0.52, 0.05, 0.52, bx, 0, bz, { color: 0x6a4c30 });
      d.add('foliage', clumpGeo(0.5, 0.42, ATLAS.crop, 2, 0.4), { x: bx, y: 0.04, z: bz, ry: r() * 3 }, { color: 0xe8f0d0 });
    }
  }

  // ── The shade roof along the east wall: palm-trunk posts, a beam, poles to the wall, fronds over.
  {
    const px = 6.05, zs = [-10.7, -7.7, -4.7, -2.3], top = 2.5;
    for (const z of zs) d.add('foliage', atlasCylinder(0.11, top + 0.1, ATLAS.trunk), { x: px, y: (top + 0.1) / 2, z }, { color: 0xc8b8a0 });
    d.rod('timber', [px, top + 0.08, zs[0] - 0.4], [px, top + 0.08, zs[3] + 0.4], 0.08, { color: C.timber });
    for (let z = zs[0] - 0.3; z < zs[3] + 0.4; z += 0.55) d.rod('timber', [px - 0.2, top + 0.18, z], [x1, top + 0.32, z + (r() - 0.5) * 0.1], 0.035, { color: mixc2(C.timber, 0x6a5038, r()) });
    for (let i = 0; i < (low ? 30 : 56); i++) {
      const z = zs[0] - 0.3 + r() * (zs[3] - zs[0] + 0.7);
      d.add('foliage', frondGeo(2.1 + r() * 0.4, 1.25, 0.12, i), { x: px - 0.4, y: top + 0.24, z, ry: -0.1 + (r() - 0.5) * 0.5, rz: -0.06 }, { color: lin(mixc2(0xf0e4c0, 0xd8c8a0, r()), 1.35), fx: 0 });
    }
    // the store rooms' doorways in the wall behind, dark against the sun
    for (const z of [-9.2, -5.6]) {
      d.box('mud', 0.02, 1.9, 0.92, x1 - 0.01, 0, z, { color: 0x2a1e16 });
      d.box('timber', 0.06, 0.14, 1.2, x1 - 0.03, 1.9, z, { color: 0x6a4a2e });
      for (const s of [-1, 1]) d.box('timber', 0.06, 1.9, 0.1, x1 - 0.03, 0, z + s * 0.5, { color: 0x6a4a2e });
    }
    // jars along the wall, baskets, sacks, coils of palm-fibre rope
    for (let i = 0; i < 7; i++) pot(d, 'clay', PROFILES.storeJar(0.95 + r() * 0.25), { x: x1 - 0.32 - (i % 2) * 0.42, z: -12.6 + i * 0.36 + (i > 3 ? 1.3 : 0), ry: r() * 6 }, { color: mixc2(C.clay, 0xd8b088, r()) });
    for (let i = 0; i < 4; i++) d.add('reed', ropeCoilGeo(0.32 + r() * 0.1, 0.035, 6, 2), { x: 6.9 + (i % 2) * 0.55, y: 0, z: -7.0 + Math.floor(i / 2) * 0.75, ry: r() * 6 }, { color: C.rope });
    for (let i = 0; i < 3; i++) pot(d, 'reed', PROFILES.basket(0.85), { x: 6.85 + (i % 2) * 0.5, z: -4.1 + i * 0.4 }, { color: mixc2(0xc8b080, 0x9a8458, r()) });
    for (let i = 0; i < 4; i++) d.add('reed', lumpGeo(0.24, i, { sx: 1.1, sy: 1.3, sz: 0.9, rough: 0.08, detail: 1 }), { x: 7.45, y: 0.26 + (i > 2 ? 0.4 : 0), z: -3.2 + (i % 3) * 0.48, ry: r() * 3 }, { color: 0xd8c8a0 });
    // a scribe's mat: a palette, a papyrus roll, a pot of water; tools laid out on another
    d.box('reed', 0.9, 0.012, 0.7, 6.95, 0.004, -11.55, { color: 0xc0a870 });
    d.box('timber', 0.32, 0.02, 0.06, 6.9, 0.016, -11.6, { ry: 0.3, color: 0xa88a5a });
    d.add('reed', new THREE.CylinderGeometry(0.03, 0.03, 0.26, 10), { x: 7.15, y: 0.045, z: -11.4, rz: Math.PI / 2, ry: 0.4 }, { color: 0xe8dcb0 });
    pot(d, 'clay', PROFILES.bowl(0.55), { x: 6.7, z: -11.35 }, { color: C.clayRed });
    d.box('reed', 0.8, 0.012, 0.6, 7.15, 0.004, -8.1, { color: 0xb8a068 });
    for (let i = 0; i < 4; i++) d.box('metal', 0.018, 0.018, 0.2 + i * 0.03, 6.9 + i * 0.1, 0.012, -8.1, { ry: 0.1 * i, color: COPPER });
    for (let i = 0; i < 2; i++) { d.add('timber', latheGeo([[0, 0], [0.07, 0], [0.08, 0.1], [0.075, 0.2], [0.0, 0.22]], 12, 0.5), { x: 7.35 + i * 0.12, y: 0.07, z: -8.25 + i * 0.25, rz: Math.PI / 2, ry: 1 }, { color: 0x8a6a44 }); }
    for (let i = 0; i < 3; i++) d.add('rock', lumpGeo(0.075, i * 5, { rough: 0.1, detail: 1 }), { x: 7.5, y: 0.07, z: -7.9 + i * 0.16 }, { color: 0x3a3a3c });
    // cubit rods hung on pegs, a plumb bob on its string from the beam
    for (let i = 0; i < 2; i++) d.box('timber', 0.03, 0.524, 0.03, x1 - 0.05, 1.1, -6.6 + i * 0.1, { color: 0x5a4430 });
    d.rod('reed', [px, top + 0.02, -6.2], [px, 1.25, -6.2], 0.003, { color: 0xd8c8a0 });
    d.add('rock', latheGeo([[0, 0], [0.025, 0.02], [0.03, 0.05], [0.012, 0.08], [0, 0.085]], 10, 0.3), { x: px, y: 1.17, z: -6.2 }, { color: 0x6a5a48 });
  }

  // ── The ramp of mud brick up the west wall, its track wet, and the block on its sledge at the foot.
  {
    const xa = x0 + 0.05, xb = x0 + 1.65, za = -6.6, zb = -12.6, hTop = 0.9;
    const s = new THREE.Shape().moveTo(za, 0).lineTo(zb, 0).lineTo(zb, hTop).lineTo(za, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: xb - xa, bevelEnabled: false });
    g.rotateY(-Math.PI / 2); // shape x -> world z, the extrusion -> world -x
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getZ(i) + p.getX(i)) / 3, (p.getY(i) - p.getZ(i) * 0.2) / 3);
    d.add('mud', g, { x: xb, z: 0 }, { color: C.mudDark, paint: (x, y, z) => (Math.abs(x - (xa + xb) / 2) < 0.45 && y > 0.02 ? [0.62, 0.6, 0.58] : 1) });
    // a course of limestone blocks at the top of the ramp, one more being dressed
    for (let i = 0; i < 2; i++) d.add('rock', boxGeo(1.6, 0.9, 0.7, 1.5), { x: (xa + xb) / 2, y: 0.45, z: zb - 0.36 - i * 0.7 }, { color: C.limestone });
    d.add('rock', boxGeo(1.2, 0.65, 0.8, 1.5), { x: -4.4, y: 0.325, z: -13.2, ry: 0.08 }, { color: C.limestone });
    // the sledge: two runners turned up at the front, crosspieces, the block lashed on
    const sx = (xa + xb) / 2, sz0 = -3.9, sz1 = -5.9;
    for (const k of [-0.36, 0.36]) {
      d.box('timber', 0.12, 0.14, sz0 - sz1 - 0.3, sx + k, 0, (sz0 + sz1) / 2 + 0.15, { color: 0x7a5a3a });
      d.beam('timber', [sx + k, 0.07, sz1 + 0.15], [sx + k, 0.3, sz1 - 0.15], 0.12, 0.14, { color: 0x7a5a3a });
    }
    for (let i = 0; i < 5; i++) d.box('timber', 0.92, 0.06, 0.1, sx, 0.14, sz0 - 0.15 - i * 0.4, { color: 0x8a6a44 });
    d.add('rock', boxGeo(0.8, 0.65, 1.2, 1.5), { x: sx, y: 0.2 + 0.325, z: (sz0 + sz1) / 2 }, { color: C.limestone });
    for (const k of [-0.3, 0.3]) d.add('reed', tubeGeo([[sx - 0.42, 0.2, (sz0 + sz1) / 2 + k], [sx - 0.41, 0.86, (sz0 + sz1) / 2 + k], [sx + 0.41, 0.86, (sz0 + sz1) / 2 + k], [sx + 0.42, 0.2, (sz0 + sz1) / 2 + k]], 0.018), {}, { color: C.rope });
    // the hauling ropes up the wet track, coiled at the top; levers leaning on the block; the water jar
    for (const k of [-0.22, 0.22]) d.add('reed', tubeGeo([[sx + k, 0.3, sz1 - 0.15], [sx + k * 1.2, 0.05, sz1 - 0.9], [sx + k * 1.4, (0.9 * 2.5) / 6 + 0.05, -9.1], [sx + k, 0.83, zb + 0.4]], 0.02), {}, { color: C.rope });
    d.add('reed', ropeCoilGeo(0.3, 0.04, 5, 2), { x: sx, y: hTop, z: zb + 0.35 }, { color: C.rope });
    for (const k of [0, 1]) d.rod('timber', [sx + 0.55 + k * 0.15, 0, sz0 + 0.4], [sx + 0.3 + k * 0.1, 1.95, sz0 - 0.6], 0.04, { color: 0x6a4a2e });
    d.add('timber', lumpGeo(0.14, 9, { sx: 1.4, sy: 0.9, rough: 0.05 }), { x: sx + 0.7, y: 0.11, z: sz0 + 0.45 }, { color: 0x6a5038 });
    pot(d, 'clay', PROFILES.waterJar(1.2), { x: sx + 0.85, z: sz1 - 0.35 }, { color: C.clayRed });
    // a pounder and a mallet by the block on the quay
    d.add('rock', lumpGeo(0.12, 4, { sy: 0.9, rough: 0.08, detail: 1 }), { x: -3.5, y: 0.1, z: -12.6 }, { color: 0x3a3836 });
    d.add('timber', latheGeo([[0, 0], [0.08, 0], [0.09, 0.08], [0.085, 0.18], [0.0, 0.2]], 12, 0.5), { x: -3.85, y: 0.08, z: -12.45, rz: Math.PI / 2 }, { color: 0x8a6a44 });
  }

  // ── Mud bricks drying in rows on the quay, the mould beside them, a heap of mud and straw.
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) d.box('earth', 0.36, 0.09, 0.18, 1.3 + i * 0.4 + (row % 2) * 0.1, 0, -12.2 - row * 0.32, { ry: (r() - 0.5) * 0.06, tile: 0.8, color: row === 0 ? 0x7a6048 : 0x9a8264 });
  d.box('timber', 0.4, 0.09, 0.22, 0.6, 0, -12.55, { color: 0x7a5a3a });
  d.add('earth', heapGeo(0.6, 0.35, 0.5, 4, 1), { x: 0.1, y: 0, z: -13.1 }, { color: 0x6a4e34 });

  // ── Water jars by the quay; a papyrus skiff moored below it.
  for (let i = 0; i < 3; i++) pot(d, 'clay', PROFILES.waterJar(1.05 + r() * 0.2), { x: -1.0 + i * 0.5, z: z0 + 0.55 + (i % 2) * 0.15 }, { color: mixc2(C.clay, C.clayRed, r()) });
  {
    const bz = z0 - 2.4, by = WATER_Y + 0.05;
    for (const k of [-0.22, 0, 0.22]) d.add('reed', tubeGeo([[-6.2, by + 0.9, bz + k * 0.5], [-5, by + 0.2, bz + k], [-1.8, by + 0.05, bz + k * 1.1], [1.2, by + 0.2, bz + k], [2.3, by + 1.0, bz + k * 0.4]], 0.14 - Math.abs(k) * 0.15, 8, 0.5, 40), {}, { color: 0xb8a060 });
    d.add('reed', tubeGeo([[2.2, 0.6, z0 - 0.75], [1.6, 0.1, z0 - 1.3], [1.4, by + 0.5, bz + 0.1]], 0.012), {}, { color: C.rope });
    d.rod('timber', [-2.2, by + 0.2, bz], [-2.15, by + 3.2, bz - 0.05], 0.035, { color: 0x8a6a46 });
  }

  // ── Date palms in the yard (the groves outside are the world's).
  const palms = [[-7.1, -1.1, 7.5], [-5.6, -11.9, 9.5], [7.45, -12.75, 8.5]];
  for (const [x, z, h] of palms) palm(d, x, z, h, r, { lean: 0.15 + r() * 0.35, fronds: low ? 14 : 20, dates: r() < 0.4 });
  // a tamarisk by the west wall near the way in: a crooked trunk, feathery grey-green crowns
  d.rod('timber', [-7.3, 0, -3.3], [-7.0, 1.4, -3.5], 0.11, { r1: 0.08, color: 0x5a4a3a });
  d.rod('timber', [-7.0, 1.4, -3.5], [-6.6, 2.3, -3.2], 0.07, { r1: 0.05, color: 0x5a4a3a });
  d.rod('timber', [-7.0, 1.4, -3.5], [-7.4, 2.4, -3.9], 0.06, { r1: 0.04, color: 0x5a4a3a });
  for (let i = 0; i < 4; i++) d.add('foliage', clumpGeo(2.6, 2.2, ATLAS.tamarisk, 3, 0.6), { x: -7.0 + (r() - 0.5) * 0.9, y: 1.2 + r() * 0.5, z: -3.5 + (r() - 0.5) * 0.9, ry: r() * 3 }, { color: 0xe8f0e0 });

  const group = d.build('dressing-nile');
  scene.add(group);
  return finish(group, mats);
}

/** A palm-trunk post with the trunk texture: an open cylinder about its centre. */
function atlasCylinder(r, h, reg) {
  const g = new THREE.CylinderGeometry(r * 0.95, r, h, 10, 1, true);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, reg[0] + uv.getX(i) * reg[2], reg[1] + uv.getY(i) * reg[3] * Math.min(1, h / 2.4));
  return g;
}
