// Greek and Roman engineers, about 250 BC to AD 100 (docs/research/workshops-ancient.md, "The look
// of the room"): a Roman builder's yard in Mediterranean sun. Ashlar walls; along the east side a
// portico of Tuscan columns under a lean-to roof of terracotta tiles, its back wall plastered and
// painted, sheltering amphorae, an oil lamp on its bronze stand, tools on pegs, wax tablets, sacks
// and spare basalt millstones, and a water screw's pitch-black, iron-hooped casing on trestles. In
// the north-west corner a great treadwheel crane stands on its sheer-legs with guy ropes, its
// pulley blocks hanging over a dressed block with a lewis in it. Squared timbers stacked along the
// west wall; column drums and a block of marble being worked in the yard. The far wall is low: on
// its inside runs the mill race, water from the town's conduit pouring in at one end and spilling
// over the sluice at the other; over the wall the harbour, its ships and the crane on the quay. A
// door from the portico and two gates beside the arch let out into the town round the yard, which
// is the world's (render/worlds/classical.js): the quay, the streets, the temple, the mill. Ten
// draw calls.
import * as THREE from 'three';
import {
  roomMaterials, createDresser, finish, carveShell, chance, lin, mixc2, boxGeo, cylGeo, latheGeo, lumpGeo,
  ropeCoilGeo, PROFILES, fxBy,
} from './workshop-kit.js';
const WALL_H = 2.6; // the far wall, low, with the race along its inside
const RACE = { y: 1.05, z0: -14.98, z1: -14.2, xa: -7.6, xb: 5.6, water: 1.27 };

export const SHELL = { openings: [] };

const C = {
  limestone: 0xe8dcc0, marble: 0xf4f0e8, basalt: 0x4a4846, tufa: 0xc8b48a, timber: 0x8a6a46, pitch: 0x16120e,
  rope: 0xb8a070, amphora: 0xc8845a, tile: 0xb4603c, red: 0x9a2e22, ochre: 0xd8a860, column: 0xece2cc,
};
const IRON = [0.42, 0.62, 2.1], BRONZE = [0.95, 0.78, 1.05];

export function dressRoom(scene, room, quality = 'high') {
  const low = quality === 'low';
  const r = chance(250);
  const { x0, x1, z0, z1, height: H } = room.size;

  // The shell's tall far wall goes (a low one with the race replaces it), and the benches' iron vices.
  carveShell(scene, room.id, {
    keys: ['stone', 'timber'],
    cuts: [[[x0 - 0.01, -0.01, z0 - 0.41], [x1 + 0.01, H + 0.01, z0 + 0.01]], [[x0 - 0.01, H - 0.01, z0 - 0.46], [x1 + 0.01, H + 0.13, z0 + 0.06]]],
    drop: ['iron'],
  });

  const mats = roomMaterials(['stone', 'rock', 'timber', 'clay', 'metal', 'reed', 'water', 'glow', 'plaster'], {
    water: { color: 0x3a5a5a, foam: 0xe8f0f0, speed: 0.9, scale: 1.2, rough: 0.03 },
    extra: { stone: { color: 0xfff6e8 }, metal: { roughness: 1.3 } },
  });
  const d = createDresser(mats);
  const amphorae = [];

  // ── The low far wall, and the mill race along its inside: a masonry channel on a solid base.
  {
    d.box('stone', x1 - x0 + 0.8, WALL_H, 0.4, (x0 + x1) / 2, 0, z0 - 0.2, { color: C.limestone, segs: [16, 3, 1], paint: (x, y) => (y < 0.4 ? 0.82 : 1) });
    d.box('stone', x1 - x0 + 0.9, 0.12, 0.5, (x0 + x1) / 2, WALL_H, z0 - 0.2, { color: 0xf0e6d0 });
    const { y, z0: rz0, z1: rz1, xa, xb } = RACE, len = xb - xa, mid = (xa + xb) / 2, rz = (rz0 + rz1) / 2;
    d.box('stone', len, y, rz1 - rz0, mid, 0, rz, { color: C.tufa, segs: [8, 2, 1], paint: (x, yy) => (yy < 0.3 ? 0.8 : 1) });
    d.box('stone', len, 0.25, 0.16, mid, y, rz1 - 0.08, { color: C.limestone });
    d.box('rock', len + 0.04, 0.05, 0.22, mid, y + 0.25, rz1 - 0.08, { color: 0xe0d6c0 });
    // the water, flowing east, and where it pours in from the aqueduct's conduit at the west end
    const wg = new THREE.PlaneGeometry(len, rz1 - rz0 - 0.18, 12, 1).rotateX(-Math.PI / 2);
    const uv = wg.attributes.uv, p = wg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i));
    d.add('water', wg, { x: mid, y: RACE.water, z: rz - 0.09 }, { color: 0xffffff, paint: (x) => 1, fx: 0.08 });
    d.add('water', fxBy(fallGeo(0.34, 0.5, 0.25), (x, yy) => 0.6 + 0.4 * (1 - yy / 0.5)), { x: xa + 0.12, y: RACE.water - 0.02, z: rz - 0.12, ry: Math.PI / 2 }, { color: 0xffffff });
    d.box('stone', 0.6, 0.5, 0.45, xa + 0.05, RACE.water + 0.45, rz - 0.1, { color: C.limestone });
    d.box('stone', 0.44, 0.06, 0.3, xa + 0.2, RACE.water + 0.43, rz - 0.1, { color: 0xc8bca4 });
    // the sluice at the east end: a board in grooves, water spilling over it into the pit below
    d.box('timber', 0.08, 0.7, rz1 - rz0 - 0.1, xb + 0.02, y - 0.1, rz, { color: 0x6a4e34 });
    for (const k of [-1, 1]) d.box('stone', 0.18, 0.5, 0.12, xb + 0.02, y, rz + k * 0.36, { color: C.limestone });
    d.add('water', fxBy(fallGeo(0.52, RACE.water - 0.05, 0.15), () => 1), { x: xb + 0.07, y: 0.05, z: rz - 0.02, ry: Math.PI / 2 }, { color: 0xffffff });
    d.box('stone', 1.2, 0.3, rz1 - rz0 + 0.3, xb + 0.66, 0, rz + 0.05, { color: C.tufa });
    d.add('water', fxBy(new THREE.PlaneGeometry(1.0, rz1 - rz0 + 0.05).rotateX(-Math.PI / 2), () => 0.7), { x: xb + 0.66, y: 0.31, z: rz + 0.03 }, { color: 0xffffff });
    // the sluice's lifting post and lever
    d.post('timber', 0.06, 1.5, xb - 0.1, y + 0.3, rz1 + 0.02, { color: 0x6a4e34 });
    d.rod('timber', [xb - 0.1, y + 1.7, rz1 + 0.02], [xb + 0.6, y + 1.1, rz1 + 0.02], 0.035, { color: 0x6a4e34 });
  }

  // ── The gates beside the arch: a stone lintel over each on both faces, a worn sill across it.
  for (const g of room.world?.gates ?? []) {
    if (g.side !== 'z1') continue;
    for (const zz of [z1 - 0.06, z1 + 0.46]) d.box('stone', g.w + 0.6, 0.32, 0.14, g.at, g.h, zz, { color: C.limestone });
    d.box('stone', g.w, 0.03, 0.9, g.at, 0, z1 + 0.2, { color: 0xc8bca4 });
  }

  // ── The portico along the east side: a stylobate, Tuscan columns, an architrave, a tiled lean-to roof.
  const PX = 6.45, PZ = [-13.8, -10.9, -8.0, -5.1, -2.2], AR = 3.85, ROOF_HI = 5.15;
  {
    d.box('stone', x1 - 6.05, 0.16, -1.2 - z0, (6.05 + x1) / 2, 0, (z0 - 1.2) / 2 + 0.2, { color: C.limestone });
    for (const z of PZ) {
      d.add('stone', latheGeo(column(AR - 0.16), 20, 3), { x: PX, y: 0.16, z }, { color: C.column, paint: (x, y) => (y < 0.6 ? 0.88 : 1) });
      d.box('stone', 0.62, 0.12, 0.62, PX, AR - 0.12, z, { color: 0xece2cc });
    }
    d.box('stone', 0.46, 0.46, PZ[0] - PZ[4] - 0.62 + 1.2, PX, AR, (PZ[0] + PZ[4]) / 2, { color: 0xe4d8be });
    d.box('stone', 0.56, 0.12, PZ[0] - PZ[4] + 1.4, PX - 0.02, AR + 0.46, (PZ[0] + PZ[4]) / 2, { color: 0xe8dcc4 });
    // rafters from the wall down onto the architrave, boards and tiles over them
    const zA = PZ[0] - 0.7, zB = PZ[4] + 0.7, xe = PX - 0.5, yE = AR + 0.5, rise = ROOF_HI - yE, run = x1 - xe;
    for (let z = zA + 0.15; z < zB; z += 0.55) d.beam('timber', [x1, ROOF_HI, z], [xe, yE, z], 0.09, 0.14, { color: C.timber });
    const ang = Math.atan2(rise, run), slope = Math.hypot(rise, run);
    d.block('timber', slope + 0.1, 0.03, zB - zA, { x: (x1 + xe) / 2, y: (ROOF_HI + yE) / 2 + 0.085, z: (zA + zB) / 2, rz: ang }, { color: 0x7a5a3c });
    d.block('clay', slope + 0.2, 0.035, zB - zA, { x: (x1 + xe) / 2 - 0.02, y: (ROOF_HI + yE) / 2 + 0.12, z: (zA + zB) / 2, rz: ang }, { color: C.tile });
    for (let z = zA + 0.22; z < zB - 0.1; z += 0.42) {
      const g = new THREE.CylinderGeometry(0.075, 0.09, slope + 0.2, 8, 1, true, 0, Math.PI);
      d.add('clay', g, { x: (x1 + xe) / 2 - 0.02, y: (ROOF_HI + yE) / 2 + 0.14, z, rz: Math.PI / 2 + ang, rx: 0, order: 'XYZ' }, { color: mixc2(C.tile, 0x8a4a30, r() * 0.5) });
    }
    // the back wall plastered and painted: a dark red dado, ochre above, a black band between
    // (broken where the door to the lane goes through the wall; above the door the painted wall runs on)
    const door = (room.world?.gates ?? []).find((g) => g.side === 'x1');
    const runs = door ? [[zA, door.at - door.w / 2 - 0.04], [door.at + door.w / 2 + 0.04, zB]] : [[zA, zB]];
    for (const [za, zb] of runs) {
      const wl = zb - za, zm = (za + zb) / 2;
      d.box('plaster', 0.02, 1.15, wl, x1 - 0.01, 0.16, zm, { color: C.red, segs: [1, 1, 8] });
      d.box('plaster', 0.02, 0.1, wl, x1 - 0.015, 1.31, zm, { color: 0x2a2420 });
      d.box('plaster', 0.02, ROOF_HI - 1.41, wl, x1 - 0.01, 1.41, zm, { color: C.ochre, segs: [1, 3, 8], paint: (x, y) => 1 - 0.25 * THREE.MathUtils.smoothstep(y, 3.6, ROOF_HI) });
    }
    if (door) d.box('plaster', 0.02, ROOF_HI - door.h - 0.2, door.w + 0.08, x1 - 0.01, door.h + 0.2, door.at, { color: C.ochre, paint: (x, y) => 1 - 0.25 * THREE.MathUtils.smoothstep(y, 3.6, ROOF_HI) });
    // the doorway out to the lane (into a storeroom in a room without its town): a stone frame and lintel
    const dz = door?.at ?? -6.6, dw = door?.w ?? 1.1, dh = door?.h ?? 2.3;
    if (!door) d.box('stone', 0.03, 2.3, 1.1, x1 - 0.02, 0.16, dz, { color: 0x14100c });
    d.box('stone', 0.12, 0.2, dw + 0.4, x1 - 0.06, dh, dz, { color: C.limestone });
    for (const s of [-1, 1]) d.box('stone', 0.1, dh - 0.16, 0.14, x1 - 0.05, 0.16, dz + s * (dw / 2 + 0.07), { color: C.limestone });
  }

  // ── Under the portico: amphorae, the lamp on its stand, a shelf, tools on pegs, sacks and millstones,
  // the water screw's casing on trestles.
  {
    for (let i = 0; i < 9; i++) amphorae.push({ x: x1 - 0.32, y: 0.16 + 0.02, z: -1.55 - i * 0.34, rz: -0.32, ry: (r() - 0.5) * 0.2, s: 0.95 + r() * 0.1, color: mixc2(C.amphora, 0xd8a078, r()) });
    for (let i = 0; i < 7; i++) amphorae.push({ x: x1 - 0.85, y: 0.16 + 0.02, z: -1.75 - i * 0.36, rz: -0.55, ry: (r() - 0.5) * 0.2, s: 0.92 + r() * 0.1, color: mixc2(C.amphora, 0xa86a44, r()) });
    amphorae.push({ x: 6.9, y: 0.36, z: -4.6, rz: Math.PI / 2 + 0.1, ry: 0.4, color: C.amphora });
    // the bronze lampstand, its lamp burning, by the end column
    {
      const lx = 6.62, lz = -13.0;
      d.add('metal', latheGeo([[0, 0], [0.16, 0], [0.17, 0.03], [0.05, 0.08], [0.025, 0.2], [0.02, 1.95], [0.06, 2.0], [0.1, 2.05], [0.1, 2.07], [0, 2.07]], 14, 0.4), { x: lx, y: 0.16, z: lz }, { color: BRONZE });
      d.add('clay', latheGeo([[0, 0], [0.05, 0.0], [0.06, 0.03], [0.04, 0.045], [0.0, 0.05]], 12, 0.3), { x: lx - 0.06, y: 2.23, z: lz, sx: 1.6 }, { color: 0xb8704a });
      d.add('glow', new THREE.SphereGeometry(0.018, 8, 6), { x: lx - 0.18, y: 2.31, z: lz, sy: 2.2 }, { color: lin(0xffc070, 5) });
    }
    // a shelf of oil lamps, wax tablets and rolls
    d.box('timber', 0.3, 0.04, 2.0, x1 - 0.15, 1.75, -11.6, { color: C.timber });
    for (let i = 0; i < 5; i++) d.add('clay', latheGeo([[0, 0], [0.04, 0], [0.05, 0.025], [0.035, 0.038], [0, 0.04]], 10, 0.3), { x: x1 - 0.15, y: 1.79, z: -12.4 + i * 0.22, sx: 1.5 }, { color: 0xb07048 });
    for (let i = 0; i < 3; i++) d.box('timber', 0.14, 0.02, 0.1, x1 - 0.16, 1.79 + i * 0.02, -11.05, { ry: i * 0.1, color: i % 2 ? 0x5a3a20 : 0x7a5a30 });
    for (let i = 0; i < 3; i++) d.add('reed', new THREE.CylinderGeometry(0.03, 0.03, 0.24, 10), { x: x1 - 0.12, y: 1.82, z: -10.8 + i * 0.07, rx: Math.PI / 2 }, { color: 0xe8dcb4 });
    // tools hung on pegs: a frame saw, tongs, crowbars, set squares, a plumb bob, mallets
    const tz = -9.0, ty = 2.2, wx = x1 - 0.05;
    d.box('timber', 0.04, 0.04, 3.4, wx, ty + 0.3, tz + 0.4, { color: 0x6a4a30 });
    d.box('timber', 0.03, 0.5, 0.04, wx, ty - 0.2, tz - 1.1, { color: 0x6a4a30 });
    d.box('timber', 0.03, 0.04, 0.9, wx, ty + 0.26, tz - 0.65, { color: 0x6a4a30 });
    d.box('timber', 0.03, 0.04, 0.9, wx, ty - 0.2, tz - 0.65, { color: 0x6a4a30 });
    d.box('metal', 0.01, 0.06, 0.9, wx - 0.01, ty - 0.15, tz - 0.65, { color: IRON });
    for (const k of [0, 1]) d.box('metal', 0.03, 0.9, 0.03, wx - 0.02, ty - 0.6, tz - 0.1 + k * 0.07, { rz: 0, rx: k ? 0.12 : -0.12, color: IRON });
    for (let i = 0; i < 2; i++) d.box('metal', 0.035, 1.4, 0.035, wx - 0.03, 0.17, tz + 0.4 + i * 0.12, { rx: 0.08, color: IRON });
    d.box('timber', 0.02, 0.5, 0.05, wx - 0.01, ty - 0.45, tz + 0.95, { color: 0x8a6a40 });
    d.box('timber', 0.02, 0.05, 0.35, wx - 0.01, ty - 0.45, tz + 1.12, { color: 0x8a6a40 });
    d.rod('reed', [wx - 0.05, ty + 0.3, tz + 1.5], [wx - 0.05, ty - 0.6, tz + 1.5], 0.003, { color: 0xd8c8a0 });
    d.add('metal', latheGeo([[0, 0], [0.025, 0.025], [0.032, 0.06], [0.012, 0.09], [0, 0.095]], 10, 0.3), { x: wx - 0.05, y: ty - 0.7, z: tz + 1.5 }, { color: [0.9, 1.0, 1.4] });
    // sacks of grain and a pair of spare basalt millstones by the race's end
    for (let i = 0; i < 5; i++) d.add('reed', lumpGeo(0.26, i + 3, { sx: 1.0, sy: 1.35, sz: 0.85, rough: 0.07, detail: 1 }), { x: 6.75 + (i % 2) * 0.5, y: 0.5 + (i > 3 ? 0.5 : 0), z: -14.1 + (i % 3) * 0.42, ry: r() * 3 }, { color: 0xd8c8a4 });
    for (const [x, z, rz] of [[4.9, -13.55, 1.35], [4.65, -13.7, 1.3]]) d.add('rock', cylGeo(0.42, 0.42, 0.18, 22, 1.5), { x, y: 0.42, z, rz, ry: 0.1 }, { color: C.basalt });
    // the water screw's casing, pitched black and hooped with iron, on two trestles
    const sz0 = -12.4, sz1 = -7.8, sy = 0.95, sx = x1 - 0.65;
    for (const z of [sz0 + 0.6, sz1 - 0.6]) for (const k of [-1, 1]) d.beam('timber', [sx + k * 0.45, 0.16, z], [sx, sy - 0.32, z], 0.08, 0.08, { color: 0x7a5a3c });
    for (const z of [sz0 + 0.6, sz1 - 0.6]) d.box('timber', 0.6, 0.08, 0.1, sx, sy - 0.38, z, { color: 0x7a5a3c });
    d.cyl('timber', 0.31, 0.31, sz1 - sz0, { x: sx, y: sy, z: (sz0 + sz1) / 2, rx: Math.PI / 2 }, { color: C.pitch, seg: 18 });
    for (let k = 0; k < 6; k++) d.add('metal', new THREE.TorusGeometry(0.315, 0.012, 6, 24), { x: sx, y: sy, z: sz0 + 0.2 + k * (sz1 - sz0 - 0.4) / 5 }, { color: IRON });
    d.cyl('timber', 0.05, 0.05, 0.3, { x: sx, y: sy, z: sz0 - 0.12, rx: Math.PI / 2 }, { color: 0x3a2a1a });
  }

  // ── The treadwheel crane in the north-west corner.
  {
    const wx = -6.0, wy = 2.1, wz = -13.0, R = 2.0, half = 0.62;
    // the wheel: two rims, spokes, treads between the rims, the axle and its trestles
    for (const s of [-1, 1]) {
      const rim = new THREE.TorusGeometry(R, 0.07, 6, 40);
      d.add('timber', rim, { x: wx, y: wy, z: wz + s * half }, { color: C.timber });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        d.beam('timber', [wx, wy, wz + s * half], [wx + Math.cos(a) * R, wy + Math.sin(a) * R, wz + s * half], 0.08, 0.1, { color: 0x7a5a3c });
      }
    }
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2, x = wx + Math.cos(a) * (R - 0.05), y = wy + Math.sin(a) * (R - 0.05);
      d.block('timber', 0.1, 0.035, 2 * half + 0.12, { x, y, z: wz, rz: a + Math.PI / 2 }, { color: mixc2(0x9a7a52, 0x7a5a3a, r()) });
    }
    d.cyl('timber', 0.14, 0.14, 2.9, { x: wx, y: wy, z: wz - 0.15, rx: Math.PI / 2 }, { color: 0x6a4a30 });
    d.cyl('timber', 0.2, 0.2, 0.5, { x: wx, y: wy, z: wz - 1.15, rx: Math.PI / 2 }, { color: 0x7a5a3a });
    for (const z of [wz - half - 0.25, wz + half + 0.25]) {
      for (const k of [-1, 1]) d.beam('timber', [wx + k * 0.9, 0, z], [wx, wy + 0.1, z], 0.12, 0.12, { color: 0x6a4a30 });
      d.box('timber', 1.9, 0.12, 0.14, wx, 0.25, z, { color: 0x6a4a30 });
    }
    // the sheer-legs, braced, meeting high over the block; the pulley blocks; the ropes
    const top = [-3.6, 9.6, wz], feet = [[-6.6, 0, -11.25], [-6.6, 0, -14.75]];
    for (const f of feet) { d.beam('timber', f, [top[0], top[1] + 0.2, top[2] + (f[2] - wz) * 0.04], 0.26, 0.26, { color: 0x7a5a3c }); d.box('rock', 0.5, 0.12, 0.5, f[0], 0, f[2], { color: 0xb8ac94 }); }
    for (const t of [0.35, 0.62]) {
      const a = feet.map((f) => [f[0] + (top[0] - f[0]) * t, f[1] + (top[1] - f[1]) * t, f[2] + (top[2] - f[2]) * t * 0.96]);
      d.beam('timber', a[0], a[1], 0.14, 0.16, { color: 0x7a5a3c });
    }
    const upper = [top[0] + 0.25, top[1] - 0.5, top[2]];
    d.block('timber', 0.3, 0.6, 0.3, { x: upper[0], y: upper[1], z: upper[2] }, { color: 0x6a4a30 });
    for (const k of [-0.08, 0, 0.08]) d.cyl('timber', 0.13, 0.13, 0.05, { x: upper[0] + 0.0, y: upper[1] - 0.05, z: upper[2] + k, rx: Math.PI / 2 }, { color: 0x8a6a40 });
    const blockTop = 0.8, lower = [upper[0], blockTop + 1.25, upper[2]];
    d.block('timber', 0.26, 0.42, 0.26, { x: lower[0], y: lower[1], z: lower[2] }, { color: 0x6a4a30 });
    for (const k of [-0.06, 0.06, 0.0]) d.rod('reed', [upper[0] + k, upper[1] - 0.25, upper[2] + k], [lower[0] + k, lower[1] + 0.2, lower[2] + k], 0.017, { color: C.rope, seg: 5 });
    d.rod('reed', [upper[0] - 0.12, upper[1] - 0.1, upper[2]], [wx, wy + 0.2, wz - 1.15], 0.018, { color: C.rope, seg: 5 });
    d.add('reed', ropeCoilGeo(0.21, 0.036, 3, 2), { x: wx, y: wy - 0.17, z: wz - 1.15, rx: Math.PI / 2 }, { color: C.rope });
    // the lewis in the block's top, and its shackle
    d.rod('metal', [lower[0], lower[1] - 0.21, lower[2]], [lower[0], blockTop + 0.12, lower[2]], 0.02, { color: IRON });
    d.box('metal', 0.08, 0.14, 0.04, lower[0], blockTop, lower[2], { color: IRON });
    d.add('rock', boxGeo(1.6, blockTop, 0.8, 1.5), { x: -3.6, y: blockTop / 2, z: wz }, { color: C.limestone });
    d.box('rock', 0.12, 0.012, 0.05, -3.6, blockTop - 0.008, wz, { color: 0x3a3028 });
    // guy ropes: back to the corner and forward to a stake on the race wall
    for (const a of [[-7.8, 6.5, -9.0], [-7.6, WALL_H + 0.1, -15.1], [0.4, RACE.y + 0.4, -14.25]]) d.rod('reed', [top[0], top[1] - 0.1, top[2]], a, 0.014, { color: C.rope, seg: 5 });
    d.post('timber', 0.06, 0.5, 0.4, RACE.y + 0.34, -14.25, { color: 0x5a4030 });
  }

  // ── Squared timbers stacked on bearers along the west wall; logs; a ladder.
  {
    const bx = x0 + 0.5;
    for (const z of [-9.6, -7.4, -5.2]) d.box('timber', 0.8, 0.12, 0.14, bx, 0, z, { color: 0x5a4030 });
    for (let layer = 0; layer < 4; layer++) for (let k = 0; k < 3 - (layer > 2 ? 1 : 0); k++) d.box('timber', 0.24, 0.24, 5.4, bx - 0.26 + k * 0.26 + (layer % 2) * 0.13, 0.12 + layer * 0.245, -7.4 + (r() - 0.5) * 0.3, { color: mixc2(0x9a7a52, 0x7a5a3c, r()) });
    for (let i = 0; i < 5; i++) d.cyl('timber', 0.16, 0.18, 3.2, { x: x0 + 0.4 + (i % 3) * 0.33, y: 0.17 + Math.floor(i / 3) * 0.3, z: -2.6 - (i % 3) * 0.02, rx: Math.PI / 2 }, { color: 0x6a5a44 });
    for (const k of [-0.22, 0.22]) d.beam('timber', [x0 + 0.9, 0, -10.6 + k], [x0 + 0.08, 4.6, -10.6 + k], 0.06, 0.07, { color: 0x7a5a3c });
    for (let i = 1; i < 14; i++) { const t = i / 14; d.rod('timber', [x0 + 0.9 - 0.82 * t, 4.6 * t, -10.84], [x0 + 0.9 - 0.82 * t, 4.6 * t, -10.36], 0.022, { color: 0x8a6a46 }); }
  }

  // ── Stone being worked in the yard: column drums, a marble block, a capital roughed out, chips.
  {
    d.add('rock', cylGeo(0.4, 0.4, 0.9, 24, 1.5), { x: -4.6, y: 0.4, z: -9.6, rz: Math.PI / 2, ry: 0.3 }, { color: C.limestone });
    d.add('rock', cylGeo(0.4, 0.4, 0.8, 24, 1.5), { x: -3.4, y: 0.4, z: -10.4 }, { color: 0xe0d4b8 });
    d.add('rock', boxGeo(1.3, 0.75, 0.9, 1.5), { x: -5.2, y: 0.375, z: -11.1, ry: 0.2 }, { color: C.marble });
    d.add('rock', latheGeo([[0, 0], [0.42, 0], [0.42, 0.12], [0.36, 0.16], [0.34, 0.3], [0.44, 0.42], [0.5, 0.48], [0.5, 0.6], [0, 0.6]], 18, 1.5), { x: -3.3, y: 0, z: -8.6, ry: 0.4 }, { color: C.limestone });
    for (let i = 0; i < 40; i++) d.add('rock', lumpGeo(0.03 + r() * 0.04, i, { sy: 0.4, rough: 0.4 }), { x: -4.3 + (r() - 0.5) * 2.4, y: 0.015, z: -9.8 + (r() - 0.5) * 2.2, ry: r() * 3 }, { color: C.limestone });
    // tools left on the marble: a mallet and chisels, and a square
    d.add('timber', latheGeo([[0, 0], [0.06, 0], [0.065, 0.12], [0.0, 0.13]], 10, 0.5), { x: -5.1, y: 0.82, z: -11.0, rz: Math.PI / 2 }, { color: 0x8a6a44 });
    for (let i = 0; i < 2; i++) d.box('metal', 0.015, 0.015, 0.22, -5.35 + i * 0.08, 0.75, -11.25, { ry: 0.3, color: IRON });
    d.box('timber', 0.4, 0.02, 0.04, -4.95, 0.75, -11.35, { color: 0x9a7a52 });
    d.box('timber', 0.04, 0.02, 0.3, -5.13, 0.75, -11.2, { color: 0x9a7a52 });
  }

  // ── Timber on trestles being sawn, rope coils and a plumb tripod by the crane bench's back.
  {
    for (const x of [2.8, 4.8]) for (const k of [-1, 1]) d.beam('timber', [x + k * 0.3, 0, -10.6], [x, 0.85, -10.6], 0.07, 0.07, { color: 0x6a4a30 });
    d.box('timber', 3.2, 0.26, 0.28, 3.8, 0.85, -10.6, { color: 0x9a7a52 });
    d.box('timber', 1.1, 0.26, 0.28, 3.8, 1.11, -10.55, { color: 0xa8865a });
    for (let i = 0; i < 3; i++) d.add('reed', ropeCoilGeo(0.3, 0.032, 5, 2), { x: 2.6 + i * 0.7, y: 0, z: -12.3 - (i % 2) * 0.4, ry: r() * 6 }, { color: C.rope });
  }

  d.inst('clay', latheGeo(PROFILES.amphora(1.0), 14, 0.6), amphorae, { name: 'amphorae' });
  const group = d.build('dressing-classical');
  scene.add(group);
  return finish(group, mats);
}

/** A Tuscan column's profile, h tall: a torus base, a tapering shaft with a gentle entasis, an echinus capital. */
function column(h) {
  const pts = [[0.3, 0], [0.31, 0.04], [0.3, 0.1], [0.26, 0.14], [0.25, 0.2]];
  for (let k = 1; k <= 8; k++) { const t = k / 8; pts.push([0.25 - 0.045 * t + 0.012 * Math.sin(t * Math.PI), 0.2 + t * (h - 0.62)]); }
  pts.push([0.215, h - 0.38], [0.24, h - 0.34], [0.215, h - 0.3], [0.29, h - 0.18], [0.3, h - 0.12], [0, h - 0.12]);
  return pts;
}
/** Falling water: a sheet `w` wide dropping `h`, bulging out a little as it falls (u runs down it). */
function fallGeo(w, h, out = 0.2) {
  const g = new THREE.PlaneGeometry(w, h, 1, 8);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + h / 2, t = 1 - y / h;
    p.setXYZ(i, p.getX(i), y, out * Math.sin(t * Math.PI * 0.5));
    uv.setXY(i, t * h * 2, p.getX(i));
  }
  g.computeVertexNormals();
  return g;
}
