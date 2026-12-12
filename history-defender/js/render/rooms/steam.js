// An engine house, the steam age, 1712 to 1790 (docs/research/workshops-steam-and-parts.md, "The
// room's look"): a tall, narrow brick house only as wide as its engine. The east wall is the bob
// wall, built out far thicker than the others; the great oak beam rests on it and runs out through a
// high opening over the shaft, its in-house arch head hanging the piston chain over the cylinder.
// The engine runs across the house, so its beam is seen in profile from the way in. The cylinder
// (dull brass, as in 1712) stands on its masonry bed, open at the top within the working floor, the
// plug tree hanging beside it; by the far wall the haystack boiler of copper with its lead dome sits
// in its brick setting, the fire glaring through the open fire door, its steam pipe crossing to the
// cylinder; a heap of coal and a shovel, ash, smoke-black walls. A lead-lined cistern high in the
// roof feeds the injection pipe; the eduction pipe runs down to the hot well. Light comes from small
// high windows, the fire and lanterns. In the front corner by the way in, Watt's workshop: a long
// cluttered bench under a low window, a vice, the little model Newcomen engine on the bench, shelves
// of jars, tools, drawings pinned up, a cast-iron stove, a candle burning. Twelve draw calls (the
// twelfth: the engine's pipes and snifting valve, which a mission can take).
import * as THREE from 'three';
import {
  roomMaterials, createDresser, finish, chance, lin, mixc2, boxGeo, cylGeo, latheGeo, lumpGeo, heapGeo,
  slabGeo, tubeGeo, fxBy, pot, PROFILES, heapLumps,
} from './workshop-kit.js';

const SUN = [0.6, -1, 0.3];
// The engine runs across the house: the east wall is the bob wall, the beam rests on it and runs
// out through a high opening over the shaft; its in-house arch head hangs the piston chain over the
// cylinder, which stands on its masonry bed at the back of the house.
const BZ = -13.0;
const BEAM = { y: 8.6, pivotX: 7.35, half: 3.6, w: 0.6 };
const CYL = { x: BEAM.pivotX - BEAM.half, z: BZ, bed: 3.95, len: 2.39, r: 0.33 };
/** The engine's beam and cylinder (in the world the beam works: render/worlds/steam.js draws it rocking). */
export const ENGINE = Object.freeze({ BZ, BEAM, CYL });
const FLOOR_Y = CYL.bed + CYL.len - 0.01;
// Windows: high ones down the west side and the far gable, a low one over Watt's bench, one high in
// the bob wall, and the beam's opening.
const WIN = [
  { side: 'x0', at: -5.5, y: 4.3, w: 1.1, h: 2.0 }, { side: 'x0', at: -10.5, y: 4.3, w: 1.1, h: 2.0 },
  { side: 'x0', at: -1.7, y: 1.2, w: 0.9, h: 1.2 },
  { side: 'x1', at: -5.5, y: 6.4, w: 0.9, h: 1.5 },
  { side: 'z0', at: -3.2, y: 6.6, w: 1.0, h: 1.7 },
  { side: 'x1', at: BZ, y: 7.75, w: 1.3, h: 1.75, beam: true },
];

export const SHELL = {
  openings: WIN.map(({ side, at, y, w, h }) => ({ side, at, y, w, h })),
  shafts: WIN.filter((o) => o.side === 'x0').map((o) => ({ x: -7 + 0.25, y: o.y + o.h - 0.1, z: o.at, len: o.y > 3 ? 7.5 : 2.6, w: 0.42, d: o.w * 0.4, dir: SUN, color: '#d8dce4', power: o.y > 3 ? 0.75 : 0.9 })),
};

const C = {
  oak: 0x6a4e34, oakDark: 0x4a3626, brass: [0.72, 0.62, 0.6], copper: [1.0, 0.58, 1.1], lead: [0.42, 0.62, 1.9],
  iron: 0x8a8278, coal: 0x161412, ash: 0x8a8680, glass: [1.6, 1.68, 1.8],
};

/** Strips of a wall `len` long about `mid`, H tall, round rectangular holes: [[a, b, y0, y1], ...]. */
function strips(len, mid, H, holes) {
  const out = [], add = (a, b, y0, y1) => { if (b - a > 0.02 && y1 - y0 > 0.02) out.push([a, b, y0, y1]); };
  const hs = holes.map((o) => [o.at - o.w / 2, o.at + o.w / 2, o.y, o.y + o.h]).sort((p, q) => p[0] - q[0]);
  let a = mid - len / 2;
  for (const [h0, h1, y0, y1] of hs) { add(a, h0, 0, H); add(h0, h1, 0, y0); add(h0, h1, y1, H); a = h1; }
  add(a, mid + len / 2, 0, H);
  return out;
}

export function dressRoom(scene, room, quality = 'high') {
  const low = quality === 'low';
  const r = chance(1712);
  const { x0, x1, z0, z1, height: H } = room.size;
  const setting = room.solids[0];
  const mats = roomMaterials(['brick', 'timber', 'iron', 'metal', 'coal', 'earth', 'ember', 'glow', 'water', 'clay', 'rock'], {
    water: { color: 0x2a2a26, foam: 0xd0d0c8, speed: 0.15, scale: 2, rough: 0.12 },
    extra: { metal: { roughness: 1.4, metalness: 0.6 } },
  });
  const d = createDresser(mats);
  // (the injection pipe and its cock, the eduction pipe and the snifting valve are a mesh of their own,
  // so that a mission can take them: `takePipes`, at the foot of dressRoom)
  const pipeD = createDresser(mats);
  const lumps = [];
  const sooty = (x, y, z) => 1 - 0.6 * THREE.MathUtils.smoothstep(y, 2.5, 9) - 0.3 * Math.max(0, 1 - Math.hypot(x - setting.x, z - setting.z) / 4) * (1 - THREE.MathUtils.smoothstep(y, 2.5, 6));

  // ── Smoke-black brick: a skin over the shell's walls (sooted higher up and round the boiler) with
  // the windows' reveals left open, and the bob wall built out thick behind the east wall.
  {
    const mz = (z0 + z1) / 2, side = (s) => WIN.filter((o) => o.side === s);
    for (const [p, q, y0, y1] of strips(z1 - z0, mz, H, side('x0'))) d.add('brick', boxGeo(q - p, y1 - y0, 0.02, d.tile('brick'), [Math.ceil(q - p), Math.ceil(y1 - y0), 1]), { x: x0 + 0.01, y: (y0 + y1) / 2, z: (p + q) / 2, ry: Math.PI / 2 }, { paint: sooty });
    for (const [p, q, y0, y1] of strips(z1 - z0, mz, H, side('x1'))) d.add('brick', boxGeo(q - p, y1 - y0, 0.02, d.tile('brick'), [Math.ceil(q - p), Math.ceil(y1 - y0), 1]), { x: x1 - 0.01, y: (y0 + y1) / 2, z: (p + q) / 2, ry: Math.PI / 2 }, { paint: sooty });
    for (const [p, q, y0, y1] of strips(x1 - x0, 0, H, side('z0'))) d.add('brick', boxGeo(q - p, y1 - y0, 0.02, d.tile('brick'), [Math.ceil(q - p), Math.ceil(y1 - y0), 1]), { x: (p + q) / 2, y: (y0 + y1) / 2, z: z0 + 0.01 }, { paint: sooty });
    // the bob wall's extra thickness outside the east wall, round its window and the beam's opening
    const bd = 1.5, bx = x1 + 0.4 + bd / 2;
    for (const [p, q, y0, y1] of strips(z1 - z0 + 0.8, mz, H, side('x1'))) d.box('brick', bd, y1 - y0, q - p, bx, y0, (p + q) / 2);
    const o = WIN.find((q) => q.beam);
    d.box('timber', 1.9, 0.3, o.w + 0.6, x1 + 0.95, o.y + o.h, o.at, { color: C.oakDark });
    d.box('rock', 1.3, 0.35, o.w + 0.2, BEAM.pivotX, o.y - 0.35, o.at, { color: 0x9a9488 });
    // grey daylight beyond it, and beyond the far gable's window (a room standing in its world sees
    // the world itself through them instead)
    if (!room.world) {
      d.box('glow', 0.05, 6, 6, x1 + 7, 6.2, o.at, { color: lin(0xc8ccd2, 2.0) });
      const g = WIN.find((q) => q.side === 'z0');
      d.box('glow', 3, 3, 0.05, g.at, g.y - 0.5, z0 - 1.2, { color: lin(0xc8ccd2, 1.8) });
    }
  }

  // ── Windows: crown glass in small panes, lead cames, stone sills and a timber lintel inside.
  for (const o of WIN.filter((q) => !q.beam)) {
    if (o.side === 'z0') {
      const zg = z0 - 0.22;
      d.add('glow', new THREE.PlaneGeometry(o.w, o.h), { x: o.at, y: o.y + o.h / 2, z: zg }, { color: C.glass });
      for (let k = 1; k < 4; k++) d.box('iron', o.w, 0.02, 0.025, o.at, o.y + (k * o.h) / 4, zg + 0.01, { color: 0x3a3836 });
      for (let k = 1; k < 3; k++) d.box('iron', 0.02, o.h, 0.025, o.at - o.w / 2 + (k * o.w) / 3, o.y, zg + 0.01, { color: 0x3a3836 });
      d.box('rock', o.w + 0.24, 0.08, 0.5, o.at, o.y - 0.08, z0 - 0.17, { color: 0x8a8478 });
      continue;
    }
    const xIn = o.side === 'x0' ? x0 : x1, s = o.side === 'x0' ? -1 : 1, xg = xIn + s * 0.22;
    d.add('glow', new THREE.PlaneGeometry(o.w, o.h), { x: xg, y: o.y + o.h / 2, z: o.at, ry: Math.PI / 2 * -s }, { color: C.glass });
    for (let k = 1; k < 4; k++) d.box('iron', 0.025, 0.02, o.w, xg - s * 0.01, o.y + (k * o.h) / 4, o.at, { color: 0x3a3836 });
    for (let k = 1; k < 3; k++) d.box('iron', 0.025, o.h, 0.02, xg - s * 0.01, o.y, o.at - o.w / 2 + (k * o.w) / 3, { color: 0x3a3836 });
    d.box('rock', 0.5, 0.08, o.w + 0.24, xIn + s * 0.17, o.y - 0.08, o.at, { color: 0x8a8478 });
    d.box('timber', 0.46, 0.16, o.w + 0.4, xIn + s * 0.19, o.y + o.h, o.at, { color: C.oakDark });
  }

  // ── The boiler: its brick setting over the room's block, the fire door glaring, the ash pit, the
  // haystack boiler of copper with its lead dome, the flue up the corner, the steam pipe across.
  {
    const sx = setting.x, sz = setting.z - 0.15, sw = setting.w + 0.06, sd = setting.d + 0.06, sh = setting.h + 0.02, front = setting.z + sd / 2;
    d.box('brick', sw, sh, sd, sx, 0, setting.z, { segs: [3, 3, 2], paint: (x, y) => 0.55 + 0.3 * (1 - y / sh) });
    d.box('rock', sw + 0.1, 0.12, sd + 0.1, sx, sh, setting.z, { color: 0x6a6660 });
    // the fire door: an iron frame, the open door swung aside, the fire within
    d.box('iron', 0.8, 0.66, 0.06, sx, 0.48, front + 0.01, { color: 0x3a3430 });
    d.add('ember', fxBy(new THREE.PlaneGeometry(0.62, 0.48, 6, 4), (x, y) => 0.95 - Math.abs(y) * 0.5 - Math.abs(x) * 0.3), { x: sx, y: 0.81, z: front + 0.045 }, { color: [1.1, 1, 1] });
    d.block('iron', 0.62, 0.5, 0.04, { x: sx + 0.68, y: 0.81, z: front + 0.32, ry: -1.25 }, { color: C.iron });
    d.box('iron', 0.08, 0.6, 0.06, sx + 0.38, 0.51, front + 0.04, { color: 0x2a2826 });
    // the ash pit below, dimly lit
    d.add('ember', fxBy(new THREE.PlaneGeometry(0.62, 0.22, 4, 2), () => 0.32), { x: sx, y: 0.2, z: front + 0.03 }, { color: [0.6, 0.5, 0.5] });
    d.box('iron', 0.76, 0.06, 0.08, sx, 0.33, front + 0.02, { color: 0x2a2826 });
    // the boiler: copper shell, lead dome, the manhole and the safety valve on top
    const by = sh + 0.12;
    d.add('metal', latheGeo([[0.0, 0], [0.74, 0], [0.79, 0.25], [0.81, 0.55], [0.78, 0.85]], 28, 0.6), { x: sx, y: by, z: sz }, { color: C.copper, paint: (x, y) => 0.55 + 0.25 * Math.min(1, (y - by) / 0.8) });
    d.add('metal', latheGeo([[0.78, 0], [0.71, 0.22], [0.54, 0.42], [0.28, 0.56], [0, 0.6]], 28, 0.6), { x: sx, y: by + 0.85, z: sz }, { color: C.lead });
    for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; d.add('iron', new THREE.SphereGeometry(0.018, 5, 4), { x: sx + Math.cos(a) * 0.81, y: by + 0.55, z: sz + Math.sin(a) * 0.81 }, { color: 0x4a4440 }); }
    d.post('metal', 0.14, 0.12, sx - 0.4, by + 1.2, sz + 0.05, { color: C.lead });
    d.post('metal', 0.04, 0.3, sx + 0.45, by + 1.1, sz - 0.1, { color: C.brass });
    d.rod('iron', [sx + 0.45, by + 1.4, sz - 0.1], [sx + 0.9, by + 1.42, sz - 0.1], 0.015, { color: C.iron });
    d.add('iron', new THREE.SphereGeometry(0.07, 10, 8), { x: sx + 0.9, y: by + 1.42, z: sz - 0.1 }, { color: 0x3a3430 });
    // the steam pipe from the dome across to the cylinder's bottom
    d.add('metal', tubeGeo([[sx, by + 1.42, sz + 0.1], [sx + 0.3, CYL.bed + 0.15, sz + 0.4], [CYL.x - 1.0, CYL.bed + 0.15, CYL.z - 0.3], [CYL.x - 0.3, CYL.bed + 0.05, CYL.z - 0.05]], 0.075, 10, 0.4, 24), {}, { color: C.copper });
    // the flue up the back corner and out through the roof
    d.box('brick', 0.7, H - sh + 0.5, 0.65, sx + 1.25, sh, z0 + 0.33, { paint: (x, y) => 0.45 + 0.2 * (1 - y / H) });
  }

  // ── The cylinder on its masonry bed, the working floor round its top, the water on its piston.
  {
    d.box('brick', 1.3, CYL.bed - 0.12, 1.3, CYL.x, 0, CYL.z, { segs: [2, 4, 2], paint: (x, y) => 0.6 + 0.25 * (y / CYL.bed) });
    d.box('rock', 1.4, 0.12, 1.4, CYL.x, CYL.bed - 0.12, CYL.z, { color: 0x8a8478 });
    const top = CYL.bed + CYL.len;
    d.add('metal', latheGeo([[0, 0], [0.42, 0], [0.42, 0.07], [CYL.r, 0.07], [CYL.r, CYL.len - 0.08], [0.42, CYL.len - 0.08], [0.42, CYL.len], [0.27, CYL.len], [0.27, CYL.len - 0.03]], 30, 0.6), { x: CYL.x, y: CYL.bed, z: CYL.z }, { color: C.brass, paint: (x, y) => 0.7 + 0.3 * Math.sin(y * 3.1) ** 2 });
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; for (const y of [CYL.bed + 0.035, top - 0.04]) d.add('iron', cylGeo(0.022, 0.022, 0.1, 6, 1), { x: CYL.x + Math.cos(a) * 0.39, y, z: CYL.z + Math.sin(a) * 0.39 }, { color: 0x3a3430 }); }
    d.add('water', new THREE.CircleGeometry(0.265, 24).rotateX(-Math.PI / 2), { x: CYL.x, y: top - 0.18, z: CYL.z }, { color: 0xffffff, fx: 0.05 });
    // the working floor: oak boards on joists from the bob wall to a post, a hole for the cylinder
    const fx0 = CYL.x - 1.6, fz0 = z0, fz1 = CYL.z + 1.3;
    const s = new THREE.Shape().moveTo(fx0, -fz1).lineTo(x1, -fz1).lineTo(x1, -fz0).lineTo(fx0, -fz0).lineTo(fx0, -fz1);
    s.holes.push(new THREE.Path().absarc(CYL.x, -CYL.z, 0.46, 0, Math.PI * 2, true));
    d.add('timber', slabGeo(s, 0.07, 2.4), { y: FLOOR_Y }, { color: 0x8a6a4a });
    for (let x = fx0 + 0.4; x < x1; x += 0.7) if (Math.abs(x - CYL.x) > 0.5) d.box('timber', 0.16, 0.24, fz1 - fz0, x, FLOOR_Y - 0.24, (fz0 + fz1) / 2, { color: C.oakDark });
    d.box('timber', x1 - fx0, 0.3, 0.24, (fx0 + x1) / 2, FLOOR_Y - 0.3, fz1 - 0.12, { color: C.oakDark });
    d.box('timber', 0.24, 0.3, fz1 - fz0, fx0 + 0.12, FLOOR_Y - 0.3, (fz0 + fz1) / 2, { color: C.oakDark });
    d.box('timber', 0.24, FLOOR_Y - 0.3, 0.24, fx0 + 0.12, 0, fz1 - 0.12, { color: C.oakDark });
    for (let x = fx0 + 0.06; x < x1; x += 1.1) d.box('timber', 0.08, 1.0, 0.08, x, FLOOR_Y + 0.07, fz1 - 0.06, { color: C.oak });
    for (let z = fz1 - 0.06; z > fz0; z -= 1.1) d.box('timber', 0.08, 1.0, 0.08, fx0 + 0.06, FLOOR_Y + 0.07, z, { color: C.oak });
    d.box('timber', x1 - fx0, 0.08, 0.1, (fx0 + x1) / 2, FLOOR_Y + 1.0, fz1 - 0.06, { color: C.oak });
    d.box('timber', 0.1, 0.08, fz1 - fz0, fx0 + 0.06, FLOOR_Y + 1.0, (fz0 + fz1) / 2, { color: C.oak });
    // a ladder up to its front edge
    const lx = fx0 + 0.9, lza = fz1 + 1.2, lzb = fz1 - 0.02;
    for (const k of [-0.22, 0.22]) d.beam('timber', [lx + k, 0, lza], [lx + k, FLOOR_Y + 0.9, lzb], 0.06, 0.08, { color: C.oak });
    for (let i = 1; i < 20; i++) { const t = i / 20, z = lza + (lzb - lza) * t; d.rod('timber', [lx - 0.22, t * (FLOOR_Y + 0.9), z], [lx + 0.22, t * (FLOOR_Y + 0.9), z], 0.02, { color: 0x8a6a46 }); }
  }

  // ── The great beam on the bob wall, its arch heads and chains; the plug tree. (In its world the
  // engine works: the world's art draws them moving, render/worlds/steam.js workingBeam.)
  if (!room.world) {
    const { y, pivotX, half, w } = BEAM;
    d.beam('timber', [pivotX - half - 0.15, y, BZ], [pivotX + half + 0.15, y, BZ], w, w, { color: C.oak, segs: [8, 1, 1] });
    for (const k of [-1.6, -0.5, 0.5]) d.box('iron', 0.08, w + 0.03, w + 0.03, pivotX + k, y - w / 2 - 0.015, BZ, { color: 0x3a3430 });
    d.cyl('iron', 0.09, 0.09, w + 0.5, { x: pivotX, y, z: BZ, rx: Math.PI / 2 }, { color: 0x3a3430 });
    for (const s of [-1, 1]) {
      // an arch head: a curved timber of radius `half` about the pivot, with struts back to the beam
      d.add('timber', new THREE.TorusGeometry(half, 0.16, 6, 16, 0.5), { x: pivotX, y, z: BZ, rz: (s < 0 ? Math.PI : 0) - 0.25 }, { color: C.oakDark });
      for (let k = 0; k < 5; k++) { const a = -0.25 + k * 0.125; d.beam('timber', [pivotX + s * half * 0.55 * Math.cos(a), y, BZ], [pivotX + s * half * Math.cos(a), y + s * Math.sin(a) * half, BZ], 0.12, 0.18, { color: C.oakDark }); }
    }
    // the piston chain from the arch head down into the open cylinder; the pump chain outside
    chain(d, [CYL.x, y, BZ], CYL.bed + CYL.len - 0.12, 0.09);
    chain(d, [pivotX + half, y, BZ], y - 3.2, 0.11);
    // the plug tree hanging from the beam beside the cylinder, its tappets and the valve handles
    const px = CYL.x + 0.62;
    d.box('timber', 0.12, y - 3.7 - w / 2, 0.12, px, 3.7, BZ, { color: C.oak });
    for (let k = 0; k < 6; k++) d.box('iron', 0.04, 0.04, 0.2, px, 4.0 + k * 0.6, BZ, { color: 0x3a3430 });
    for (const [hz, ang] of [[0.5, 0.5], [-0.45, -0.4]]) {
      d.rod('iron', [px + 0.1, 3.55, BZ + hz], [px + 0.1, 3.55 + Math.cos(ang) * 0.5, BZ + hz + Math.sin(ang) * 0.5], 0.02, { color: C.iron });
      d.add('iron', new THREE.SphereGeometry(0.04, 8, 6), { x: px + 0.1, y: 3.55 + Math.cos(ang) * 0.5, z: BZ + hz + Math.sin(ang) * 0.5 }, { color: 0x2a2826 });
    }
  }

  // ── The injection cistern high in the roof, its pipe down to the cylinder; the eduction pipe to the hot well.
  {
    const cx = CYL.x - 1.2, cy = 9.5, cz = BZ - 1.1;
    d.box('timber', 1.6, 0.9, 1.0, cx, cy, cz, { color: 0x5a4430 });
    d.box('metal', 1.62, 0.05, 1.02, cx, cy + 0.9, cz, { color: C.lead });
    for (const k of [-0.6, 0.6]) d.rod('iron', [cx + k, cy + 0.9, cz], [cx + k, H - 0.3, cz], 0.025, { color: 0x3a3430 });
    pipeD.add('metal', tubeGeo([[cx + 0.5, cy + 0.2, cz + 0.5], [cx + 1.0, cy - 0.3, cz + 0.6], [CYL.x - 0.5, 5.0, CYL.z - 0.35], [CYL.x - 0.35, CYL.bed + 0.25, CYL.z - 0.3], [CYL.x - 0.25, CYL.bed + 0.1, CYL.z - 0.2]], 0.04, 8, 0.4, 30), {}, { color: C.lead });
    pipeD.add('metal', new THREE.TorusGeometry(0.08, 0.015, 6, 12), { x: CYL.x - 0.45, y: 4.3, z: CYL.z - 0.33, ry: 1.2 }, { color: C.brass });
    // the hot well: a timber tank on the floor, warm water in it
    const hx = CYL.x + 1.2, hz = CYL.z + 2.0;
    d.box('timber', 1.2, 0.75, 0.9, hx, 0, hz, { color: 0x4a3a2a });
    d.add('water', new THREE.PlaneGeometry(1.08, 0.78).rotateX(-Math.PI / 2), { x: hx, y: 0.68, z: hz }, { color: 0xffffff, fx: 0.1 });
    pipeD.add('metal', tubeGeo([[CYL.x - 0.15, CYL.bed - 0.02, CYL.z + 0.15], [CYL.x - 0.25, CYL.bed - 0.6, CYL.z + 0.5], [hx + 0.2, 1.2, hz - 0.2], [hx + 0.2, 0.8, hz - 0.2]], 0.06, 8, 0.4, 20), {}, { color: C.lead });
    // the snifting valve: a little brass clack on the cylinder's bottom
    pipeD.box('metal', 0.1, 0.1, 0.12, CYL.x + 0.38, CYL.bed + 0.02, CYL.z - 0.2, { color: C.brass });
  }

  // ── Coal heaped by the boiler, a shovel in it, coal spilled; ash raked out the other side; a barrow.
  {
    const hx = -3.3, hz = -14.5;
    d.add('earth', heapGeo(1.5, 0.85, 1.25, 5, 0.8), { x: hx, y: 0, z: hz }, { color: 0x14120f });
    heapLumps(lumps, hx, hz, 1.45, 0.85, 1.2, low ? 120 : 320, r, C.coal, { s: 1.6 });
    for (let i = 0; i < 40; i++) lumps.push({ x: -3.6 + r() * 2.6, y: 0.03, z: -13.2 + r() * 1.3, rx: r() * 3, ry: r() * 3, s: 1 + r(), color: C.coal });
    d.rod('timber', [hx + 0.8, 0.55, hz + 0.4], [hx + 1.2, 1.55, hz + 1.0], 0.02, { color: 0x6a4a30 });
    d.block('iron', 0.26, 0.02, 0.3, { x: hx + 0.65, y: 0.4, z: hz + 0.25, rx: -0.9, ry: -0.6 }, { color: 0x4a4440 });
    d.add('earth', heapGeo(0.6, 0.28, 0.5, 2, 0.8), { x: 2.2, y: 0, z: -12.85 }, { color: C.ash });
    for (let i = 0; i < 12; i++) d.add('earth', lumpGeo(0.05 + r() * 0.05, i, { sy: 0.5 }), { x: 1.7 + r() * 0.9, y: 0.02, z: -12.3 + r() * 0.4 }, { color: 0x5a5650 });
    d.rod('iron', [1.65, 0.04, -12.0], [2.5, 1.5, -13.3], 0.015, { color: 0x3a3430 });
    // a barrow
    const bx = -4.6, bz = -11.6;
    d.add('timber', latheGeo([[0, 0], [0.2, 0.02], [0.24, 0.05], [0.24, 0.08], [0, 0.09]], 16, 0.5), { x: bx + 0.55, y: 0.22, z: bz, rz: Math.PI / 2, sz: 0.4, sy: 0.4 }, { color: 0x6a4a30 });
    d.box('timber', 0.62, 0.3, 0.5, bx, 0.25, bz, { color: 0x7a5a3c });
    for (const k of [-0.2, 0.2]) d.beam('timber', [bx + 0.6, 0.24, bz + k], [bx - 0.95, 0.55, bz + k * 1.3], 0.04, 0.05, { color: 0x6a4a30 });
    heapLumps(lumps, bx, bz, 0.25, 0.15, 0.2, 20, r, C.coal, { y: 0.52, s: 1.3 });
  }

  // ── Spare iron and copper by the east wall: a cylinder casting, pipes, bars, a copper sheet.
  {
    d.add('iron', latheGeo([[0.2, 0], [0.28, 0], [0.28, 0.05], [0.22, 0.05], [0.22, 1.1], [0.28, 1.1], [0.28, 1.15], [0.2, 1.15]], 20, 1.5), { x: 6.3, y: 0.28, z: -8.3, rx: Math.PI / 2 }, { color: 0x6a6460 });
    for (let i = 0; i < 4; i++) d.add('metal', cylGeo(0.06, 0.06, 2.4, 10, 0.6, true), { x: 6.4 - i * 0.13, y: 0.06 + (i % 2) * 0.11, z: -10.2, rx: Math.PI / 2 }, { color: i % 2 ? C.lead : C.copper });
    for (let i = 0; i < 6; i++) d.box('iron', 0.05, 0.05, 2.2, 6.1 + (i % 3) * 0.07, 0.02 + Math.floor(i / 3) * 0.05, -7.6, { color: 0x5a524c });
    d.block('metal', 1.2, 0.006, 0.9, { x: 6.85, y: 0.55, z: -9.1, rz: Math.PI / 2 - 0.2 }, { color: C.copper });
  }

  // ── The lantern over the fitting bench, on its chain from the roof.
  {
    const lx = -4, ly = 3.4, lz = -5.2;
    d.post('iron', 0.11, 0.04, lx, ly - 0.2, lz, { top: 0.12, color: 0x2a2826 });
    d.add('glow', cylGeo(0.09, 0.09, 0.26, 8, 1, true), { x: lx, y: ly + 0.0, z: lz }, { color: lin(0xffc070, 3.2) });
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; d.box('iron', 0.012, 0.28, 0.012, lx + Math.cos(a) * 0.1, ly - 0.15, lz + Math.sin(a) * 0.1, { color: 0x2a2826 }); }
    d.add('iron', latheGeo([[0.13, 0], [0.04, 0.12], [0.02, 0.16]], 8, 1), { x: lx, y: ly + 0.13, z: lz }, { color: 0x2a2826 });
    d.rod('iron', [lx, ly + 0.3, lz], [lx, H - 0.3, lz], 0.008, { color: 0x2a2826 });
  }

  // The fire's glare out of the open fire door, grey daylight in at the beam's opening, and the
  // engineman's lantern over the working floor.
  const lamps = [
    { x: 0, y: 0.85, z: -12.9, color: 0xff8a40, power: 120, range: 6.5, flicker: 0.2 },
    { x: x1 - 0.7, y: 8.3, z: BZ + 0.9, color: 0xc8d0dc, power: 80, range: 8 },
    { x: CYL.x - 0.9, y: 7.5, z: BZ + 0.9, color: 0xffb466, power: 90, range: 6.5, flicker: 0.05 },
  ];
  {
    const lx = CYL.x - 0.9, ly = 7.5, lz = BZ + 0.9;
    d.post('iron', 0.09, 0.04, lx, ly - 0.17, lz, { top: 0.1, color: 0x2a2826 });
    d.add('glow', cylGeo(0.075, 0.075, 0.22, 8, 1, true), { x: lx, y: ly, z: lz }, { color: lin(0xffc070, 3.2) });
    d.add('iron', latheGeo([[0.11, 0], [0.035, 0.1], [0.02, 0.13]], 8, 1), { x: lx, y: ly + 0.11, z: lz }, { color: 0x2a2826 });
    d.rod('iron', [lx, ly + 0.24, lz], [lx, H - 0.3, lz], 0.008, { color: 0x2a2826 });
  }

  // ── Watt's workshop in the front corner: bench, vice, the model engine, shelves, tools, stove, candle.
  {
    const bx0 = x0 + 0.05, bx1 = x0 + 0.8, bzA = -3.1, bzB = -1.0, top = 0.86, bc = (bx0 + bx1) / 2, bzc = (bzA + bzB) / 2;
    d.box('timber', bx1 - bx0, 0.07, bzB - bzA, bc, top - 0.07, bzc, { color: 0x7a5a3a });
    for (const z of [bzA + 0.06, bzB - 0.06]) for (const x of [bx0 + 0.06, bx1 - 0.06]) d.box('timber', 0.07, top - 0.07, 0.07, x, 0, z, { color: 0x5a4030 });
    d.box('timber', bx1 - bx0 - 0.1, 0.03, bzB - bzA - 0.1, bc, 0.2, bzc, { color: 0x6a4a30 });
    // the vice, at the bench's front edge
    d.box('iron', 0.14, 0.16, 0.24, bx1 + 0.02, top - 0.02, bzA + 0.3, { color: 0x3a3836 });
    d.rod('iron', [bx1 + 0.1, top + 0.05, bzA + 0.3], [bx1 + 0.28, top + 0.05, bzA + 0.3], 0.012, { color: 0x3a3836 });
    // the model Newcomen engine (Glasgow), on its board
    const mx = bc + 0.05, mz = -1.75, my = top;
    d.box('timber', 0.36, 0.03, 0.6, mx, my, mz, { color: 0x8a6a46 });
    d.add('metal', latheGeo([[0, 0], [0.09, 0], [0.1, 0.06], [0.08, 0.11], [0.0, 0.13]], 16, 0.3), { x: mx, y: my + 0.03, z: mz - 0.18 }, { color: C.copper });
    d.post('metal', 0.032, 0.2, mx, my + 0.12, mz - 0.02, { color: C.brass });
    d.post('timber', 0.016, 0.42, mx, my + 0.03, mz - 0.24, { color: 0x6a4a30 });
    d.box('timber', 0.03, 0.03, 0.44, mx, my + 0.44, mz - 0.1, { color: 0x6a4a30 });
    d.rod('iron', [mx, my + 0.44, mz - 0.02], [mx, my + 0.32, mz - 0.02], 0.003, { color: 0x3a3836 });
    d.rod('iron', [mx, my + 0.44, mz + 0.12], [mx, my + 0.1, mz + 0.12], 0.003, { color: 0x3a3836 });
    d.box('metal', 0.05, 0.08, 0.05, mx, my + 0.03, mz + 0.18, { color: C.lead });
    // brass instruments and a condenser trial: a tin cistern, a small brass syringe-cylinder, a flask
    d.box('metal', 0.18, 0.14, 0.14, bc - 0.12, top, -2.45, { color: [1.0, 1.6, 4.2] });
    d.post('metal', 0.03, 0.22, bc + 0.1, top, -2.3, { color: C.brass });
    d.add('clay', latheGeo(PROFILES.waterJar(0.32), 12, 0.3), { x: bc - 0.15, y: top, z: -2.95 }, { color: 0x8a8470 });
    for (let i = 0; i < 6; i++) d.box('iron', 0.012, 0.012, 0.16 + r() * 0.08, bc + 0.12 - (i % 3) * 0.05, top + 0.006, -2.7 - Math.floor(i / 3) * 0.1, { ry: Math.PI / 2 + (r() - 0.5) * 0.5, color: 0x5a5652 });
    // the candle in its brass stick
    d.add('metal', latheGeo([[0, 0], [0.05, 0], [0.05, 0.01], [0.012, 0.03], [0.01, 0.13], [0.025, 0.14], [0, 0.145]], 12, 0.3), { x: bc + 0.15, y: top, z: -1.22 }, { color: C.brass });
    d.post('clay', 0.011, 0.1, bc + 0.15, top + 0.14, -1.22, { color: 0xe8dcc0 });
    d.add('glow', new THREE.SphereGeometry(0.01, 8, 6), { x: bc + 0.15, y: top + 0.255, z: -1.22, sy: 2.2 }, { color: lin(0xffc070, 6) });
    lamps.push({ x: bc + 0.15, y: top + 0.3, z: -1.22, color: 0xffb060, power: 22, range: 3.5, flicker: 0.12 });
    // shelves of jars and books beside the window; tools on a rack; drawings pinned up
    for (const y of [1.45, 1.9, 2.35]) {
      d.box('timber', 0.3, 0.03, 0.9, x0 + 0.17, y, -2.7, { color: 0x6a4a30 });
      for (let i = 0; i < 4; i++) pot(d, 'clay', [[0, 0], [0.05, 0], [0.055, 0.02], [0.055, 0.12], [0.035, 0.15], [0.03, 0.17], [0, 0.17]], { x: x0 + 0.16, y: y + 0.03, z: -3.05 + i * 0.12 }, { color: mixc2(0x8a7a60, 0x5a4a3a, r()) });
      for (let i = 0; i < 5; i++) d.box('timber', 0.2, 0.2 + r() * 0.06, 0.04, x0 + 0.15, y + 0.03, -2.5 + i * 0.05, { color: [0x5a2a1a, 0x2a3a2a, 0x3a2a1a, 0x6a4a2a][i % 4] });
    }
    d.box('timber', 0.04, 0.5, 0.5, x0 + 0.03, 1.0, -3.45, { color: 0x6a4a30 });
    for (let i = 0; i < 4; i++) d.box('iron', 0.02, 0.22 + (i % 3) * 0.07, 0.025, x0 + 0.06, 1.2 - (i % 3) * 0.07, -3.63 + i * 0.12, { color: 0x4a4642 });
    for (const [z, y, w, h, tilt] of [[-1.0, 2.15, 0.5, 0.36, 0.03], [-0.5, 2.0, 0.42, 0.3, -0.05], [-0.75, 2.6, 0.34, 0.46, 0.02]]) d.block('clay', 0.004, h, w, { x: x0 + 0.025, y, z, rx: tilt }, { color: 0xe8dcc0 });
    // the cast-iron stove in the corner, its pipe up the wall
    const sx = x0 + 0.45, sz = -0.5;
    for (const k of [[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]]) d.box('iron', 0.05, 0.14, 0.05, sx + k[0], 0, sz + k[1], { color: 0x2a2826 });
    d.box('iron', 0.5, 0.5, 0.4, sx, 0.14, sz, { color: 0x2a2826 });
    d.add('ember', fxBy(new THREE.PlaneGeometry(0.14, 0.08), () => 0.5), { x: sx + 0.252, y: 0.3, z: sz, ry: Math.PI / 2 }, { color: [0.8, 0.7, 0.7] });
    d.post('iron', 0.06, 2.9, sx, 0.64, sz, { color: 0x2a2826 });
    d.rod('iron', [sx, 3.54, sz], [x0 - 0.05, 3.6, sz], 0.06, { color: 0x2a2826 });
    // a stool
    d.post('timber', 0.17, 0.04, x0 + 1.25, 0.6, -1.8, { color: 0x6a4a30 });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; d.rod('timber', [x0 + 1.25 + Math.cos(a) * 0.17, 0, -1.8 + Math.sin(a) * 0.17], [x0 + 1.25 + Math.cos(a) * 0.08, 0.6, -1.8 + Math.sin(a) * 0.08], 0.02, { color: 0x6a4a30 }); }
  }

  d.inst('coal', lumpGeo(0.035, 9, { rough: 0.38 }), lumps, { name: 'coal' });
  const group = d.build('dressing-steam');
  // A handle for a mission (render/missions/steam.js): the engine's injection pipe and its cock, its
  // snifting valve and its eduction pipe taken off it (the Collectors have them), or given back.
  // Everything else stays: the cylinder, the boiler, the cistern, the hot well.
  const pipes = pipeD.build('steam-pipes');
  group.add(pipes);
  group.userData.takePipes = (on = true) => { pipes.visible = !on; };
  scene.add(group);
  return finish(group, mats, { lamps });
}

/** A chain hanging from p down to y: alternate links of iron. */
function chain(d, p, yEnd, size) {
  const n = Math.max(2, Math.floor((p[1] - yEnd) / (size * 1.6)));
  for (let i = 0; i < n; i++) d.add('iron', new THREE.TorusGeometry(size * 0.45, size * 0.12, 5, 10), { x: p[0], y: p[1] - size - i * size * 1.6, z: p[2], ry: i % 2 ? Math.PI / 2 : 0, sy: 1.5 }, { color: 0x3a3430 });
}
