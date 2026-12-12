// The 1660s natural philosopher's room (docs/research/labs.md, "lab1660"): a panelled chamber in
// a private house, as Boyle's lodgings on the High Street in Oxford were, not a purpose-built
// laboratory. Quiet, domestic and candle-warm; the room is about air, light and measurement.
// - Daylight from two leaded casements in the west wall falls across the floor and the air-pump
//   table; the third casement is shuttered, with a hole in the shutter. A thin sunbeam from it
//   crosses the dusty air to a glass prism on a stand, and Newton's oblong of colours lies on a
//   paper pinned to the far (east) wall. Prisms on the first window's sill.
// - A stone fireplace with a low fire under the oak mantel and an old portrait over it; tall oak
//   bookcases either side full of calf and vellum; a terrestrial and a celestial globe on stands.
// - Boyle's air pump (Hooke's design: a great glass receiver on a wooden frame, the brass cylinder
//   under it worked by a rack and handle) in the corner by the door; a Torricelli tube standing in
//   its dish of quicksilver against a paper scale, and Boyle's tall J-tube on its board over a
//   box to catch spilt quicksilver, in the other.
// - An oak side table of manuscripts, books, an inkwell and quill, Florentine thermometers and an
//   hourglass under a wall map; joint stools, an iron-bound chest.
// - A brass chandelier of six candles over the middle of the room, and an iron candlestand behind
//   each bench where the room's lamps burn. Panelling, a dado rail and a cornice round the walls.
// Nothing stands on the benches or in the way to them.
import * as THREE from 'three';
import { rng } from '../paint.js';
import {
  PI, ATLAS, GLOW, createDresser, resolveMaterials, disposeDressing, flame, candle, turned, table, stool, bookcase, bookRow,
  vessel, SHAPES, framed, lamp, lathe, faceBox, spine, uvBox, panelling,
} from './lab-kit.js';

// the afternoon sun of the world outside (docs/js/worlds/lab1660.js), low in the west-south-west
const SUN = [0.95, -0.72, -0.18];
const WIN = { w: 1.0, h: 1.75, y: 0.95 };
const WINDOWS = [-3.0, -6.0]; // the two open casements in the west wall (z)
const SHUTTERED = -8.6; // the shuttered one, with the hole
const HOLE_Y = 2.05, PRISM_X = -5.25;
// the doors the world cuts through the side walls (its gates): east to the passage, west to the garden
const DOORS = { x1: { at: -2.55, w: 1.0, h: 2.25 }, x0: { at: -4.5, w: 0.95, h: 2.25 } };

export const SHELL = {
  openings: [...WINDOWS, SHUTTERED].map((at) => ({ side: 'x0', at, ...WIN })),
  shafts: [
    ...WINDOWS.map((z) => ({ x: -6.25, y: WIN.y + WIN.h / 2, z, len: 3.3, w: 0.72, d: 0.5, dir: SUN, color: '#e6ecf4', power: 1.0 })),
    // Newton's sunbeam: a quarter-inch hole, a thread of light to the prism
    { x: -6.0, y: HOLE_Y, z: SHUTTERED, len: 0.76, w: 0.016, d: 0.016, dir: [1, -0.012, 0], color: '#fff4e0', power: 10 },
  ],
};

export function dressRoom(scene, room, quality = 'high', { materials } = {}) {
  const M = resolveMaterials('lab1660', quality, materials, { windowLight: 1.7 });
  const d = createDresser((k) => M.get(k));
  const r = rng(1661);
  const { x0, x1, z0, z1, height: H } = room.size;
  const lamps = [];

  // ── Panelling trim: a skirting, a dado rail and a cornice round the walls.
  d.tag('trim');
  const runs = [
    { a: [x0, z1], b: [x0, z0], ry: PI / 2 }, { a: [x1, z0], b: [x1, z1], ry: -PI / 2 }, { a: [x0, z0], b: [x1, z0], ry: 0 },
    { a: [x0, z1], b: [-2.2, z1], ry: PI }, { a: [2.2, z1], b: [x1, z1], ry: PI },
  ];
  const trim = (a, b, ry, list) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const n = [Math.sin(ry), Math.cos(ry)];
    for (const [h, t, y] of list) d.box('timber', len, h, t, mx + n[0] * t / 2, y, mz + n[1] * t / 2, ry);
  };
  const SKIRT = [[0.17, 0.03, 0]], CORNICE = [[0.1, 0.075, H - 0.16], [0.06, 0.11, H - 0.07]];
  for (const { a, b, ry } of runs) {
    trim(a, b, ry, CORNICE);
    // the skirting stops at a door
    const side = a[0] === b[0] ? (a[0] === x0 ? 'x0' : 'x1') : null, D = side && DOORS[side];
    if (!D) { trim(a, b, ry, SKIRT); continue; }
    const x = a[0], [za, zb] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    trim([x, za], [x, D.at - D.w / 2 - 0.1], ry, SKIRT);
    trim([x, D.at + D.w / 2 + 0.1], [x, zb], ry, SKIRT);
  }
  // the doors' linings in the thickness of the wall, and an oak architrave round the east one
  for (const [side, D] of Object.entries(DOORS)) {
    const xw = side === 'x0' ? x0 - 0.2 : x1 + 0.2, s = side === 'x0' ? -1 : 1;
    d.box('oak', 0.4, 0.04, D.w, xw, D.h - 0.04, D.at, 0);
    for (const k of [-1, 1]) d.box('oak', 0.4, D.h, 0.03, xw, 0, D.at + k * (D.w / 2 - 0.015), 0);
    if (side === 'x1') {
      for (const k of [-1, 1]) d.box('oak', 0.03, D.h + 0.1, 0.1, x1 - 0.015, 0, D.at + k * (D.w / 2 + 0.05), 0);
      d.box('oak', 0.03, 0.12, D.w + 0.2, x1 - 0.015, D.h, D.at, 0);
    }
    d.box('oak', 0.4, 0.03, D.w, xw, 0, D.at, 0);
    void s;
  }

  // Raised oak panelling on the walls, bare where the windows, the chimney and the bookcases are.
  const wpad = WIN.w / 2 + 0.6;
  panelling(d, 'oak', (l, y, n) => ({ x: x0 + n, y, z: z1 - l }), PI / 2, 0, z1 - z0, H - 0.34, [...[...WINDOWS, SHUTTERED].map((z) => [z1 - z - wpad, z1 - z + wpad]), [z1 - DOORS.x0.at - DOORS.x0.w / 2 - 0.12, z1 - DOORS.x0.at + DOORS.x0.w / 2 + 0.12]]);
  panelling(d, 'oak', (l, y, n) => ({ x: x1 - n, y, z: z0 + l }), -PI / 2, 0, z1 - z0, H - 0.34, [[DOORS.x1.at - z0 - DOORS.x1.w / 2 - 0.16, DOORS.x1.at - z0 + DOORS.x1.w / 2 + 0.16]]);
  panelling(d, 'oak', (l, y, n) => ({ x: x0 + l, y, z: z0 + n }), 0, 0, x1 - x0, H - 0.34, [[0.25, 2.95], [4.75, 7.25], [7.6, 9.9]]);
  for (const [a, b] of [[0, 4.1], [7.9, 12]]) panelling(d, 'oak', (l, y, n) => ({ x: x1 - l, y, z: z1 - n }), PI, a, b, H - 0.34, []);

  // ── The west casements: oak frames with a mullion and transom, leaded lights, deep sills,
  // the inside shutters folded back against the panelling.
  d.tag('windows');
  for (const zc of WINDOWS) {
    const { w, h, y } = WIN, gx = -6.28;
    for (const [lz, lw] of [[-w / 4 - 0.01, w / 2 - 0.04], [w / 4 + 0.01, w / 2 - 0.04]]) {
      const g = new THREE.PlaneGeometry(lw, h - 0.06);
      d.add('window', g, { x: gx, y: y + h / 2, z: zc + lz, ry: PI / 2 });
    }
    // frame, mullion and transom
    d.box('oak', 0.08, 0.07, w, gx + 0.02, y, zc, 0);
    d.box('oak', 0.08, 0.07, w, gx + 0.02, y + h - 0.07, zc, 0);
    for (const s of [-1, 0, 1]) d.box('oak', 0.09, h, s ? 0.06 : 0.075, gx + 0.02, y, zc + s * (w / 2 - 0.03), 0);
    d.box('oak', 0.09, 0.06, w, gx + 0.02, y + h * 0.66, zc, 0);
    // the sill board, and the shutters folded back on each side
    d.box('oak', 0.46, 0.045, w + 0.16, -6.17, y - 0.045, zc, 0);
    for (const s of [-1, 1]) {
      const sz = zc + s * (w / 2 + 0.27);
      d.box('timber', 0.03, h, 0.5, -5.985, y, sz, 0);
      for (const [py, ph] of [[y + 0.1, h * 0.36], [y + h * 0.52, h * 0.4]]) d.box('timber', 0.012, ph, 0.38, -5.965, py, sz, 0);
      d.box('iron', 0.012, 0.03, 0.06, -5.96, y + h / 2, sz - s * 0.2, 0);
    }
  }
  // Prisms and a phial of water on the first window's sill.
  d.tag('sill');
  for (const [dz, a] of [[-0.32, 0.2], [-0.12, -0.5], [0.2, 0.9]]) {
    const g = new THREE.CylinderGeometry(0.022, 0.022, 0.13, 3);
    d.add('glass', g, { x: -6.08, y: WIN.y + 0.02, z: WINDOWS[0] + dz, rx: PI / 2, ry: a, order: 'YXZ' }, { color: 0xeef6f0 });
  }
  vessel(d, -6.2, WIN.y + 0.005, WINDOWS[0] + 0.38, SHAPES.phial(0.12, 0.018), { fill: 0.6, contents: 0xc0d4d8, tint: 0xd8ecd8 });

  // ── The shuttered casement and Newton's corner: two closed leaves with a hole in one, the
  // beam to a prism on a tall stand, the fan of colours across the room to the oblong spectrum
  // on a paper pinned to the east wall.
  d.tag('newton');
  for (const s of [-1, 1]) {
    const sz = SHUTTERED + s * 0.25;
    d.box('timber', 0.035, WIN.h, 0.49, -6.02, WIN.y, sz, 0);
    for (const [py, ph] of [[WIN.y + 0.1, WIN.h * 0.36], [WIN.y + WIN.h * 0.52, WIN.h * 0.4]]) d.box('timber', 0.012, ph, 0.37, -5.997, py, sz, 0);
  }
  d.box('oak', 0.46, 0.045, WIN.w + 0.16, -6.17, WIN.y - 0.045, SHUTTERED, 0);
  d.box('iron', 0.02, 0.025, 0.36, -5.99, WIN.y + WIN.h * 0.48, SHUTTERED, 0);
  d.add('glow', new THREE.PlaneGeometry(0.05, 0.05), { x: -5.99, y: HOLE_Y, z: SHUTTERED, ry: PI / 2 }, { rect: GLOW.spot, color: 0xfff2dc });
  d.add('glow', new THREE.PlaneGeometry(0.16, 0.16), { x: -5.985, y: HOLE_Y, z: SHUTTERED, ry: PI / 2 }, { rect: GLOW.halo, color: 0x80786a });
  // the prism on its stand
  const PT = HOLE_Y - 0.14;
  turned(d, 'oak', PRISM_X, 0, SHUTTERED, PT, 0.055, 'column');
  d.cyl('oak', 0.12, 0.14, 0.04, PRISM_X, PT, SHUTTERED, 16);
  d.rod('brass', [PRISM_X, PT + 0.04, SHUTTERED - 0.07], [PRISM_X, HOLE_Y + 0.02, SHUTTERED - 0.07], 0.006);
  d.rod('brass', [PRISM_X, PT + 0.04, SHUTTERED + 0.07], [PRISM_X, HOLE_Y + 0.02, SHUTTERED + 0.07], 0.006);
  d.add('glass', new THREE.CylinderGeometry(0.03, 0.03, 0.15, 3), { x: PRISM_X, y: HOLE_Y - 0.01, z: SHUTTERED, rx: PI / 2, rz: 0.25 }, { color: 0xf2faf4 });
  d.add('glow', new THREE.PlaneGeometry(0.09, 0.09), { x: PRISM_X - 0.02, y: HOLE_Y - 0.01, z: SHUTTERED, ry: PI / 2 }, { rect: GLOW.halo, color: 0xfff0d8 });
  // the fan of colours, widening from the prism to the wall (violet bent most, at the top)
  {
    const ax = PRISM_X + 0.04, ay = HOLE_Y - 0.01, bx = x1 - 0.09, by = 2.38, half = 0.3;
    const g = new THREE.BufferGeometry();
    const P = [ax, ay - 0.012, 0, bx, by - half, 0, bx, by + half, 0, ax, ay - 0.012, 0, bx, by + half, 0, ax, ay + 0.012, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 0], 2));
    g.computeVertexNormals();
    d.add('glow', g, { z: SHUTTERED }, { rect: GLOW.fan, color: 0x121212 });
    // the paper on the wall and the spectrum on it
    d.add('atlas', new THREE.PlaneGeometry(0.34, 0.86), { x: x1 - 0.07, y: by, z: SHUTTERED, ry: -PI / 2, rz: 0.02 }, { rect: ATLAS.white, color: 0xe8dcc0 });
    for (const k of [0, 1]) d.add('iron', new THREE.SphereGeometry(0.008, 6, 4), { x: x1 - 0.07, y: by + (k ? 0.4 : -0.4), z: SHUTTERED });
    d.add('glow', new THREE.PlaneGeometry(0.13, half * 2 + 0.04), { x: x1 - 0.078, y: by, z: SHUTTERED, ry: -PI / 2 }, { rect: GLOW.spectrum, color: 0xffffff });
  }

  // ── The fireplace in the far wall: a panelled chimney breast, a stone surround, the oak mantel,
  // a portrait over it, an iron fireback, firedogs, logs, flames and embers.
  d.tag('fireplace');
  {
    const fz = z0, bw = 2.4, bd = 0.5, ow = 1.1, oh = 0.95;
    for (const s of [-1, 1]) d.box('panel', (bw - ow) / 2, H, bd, s * (ow / 2 + (bw - ow) / 4), 0, fz + bd / 2);
    d.box('panel', ow, H - oh, bd, 0, oh, fz + bd / 2);
    // the stone surround, a bolection moulding round the opening
    for (const s of [-1, 1]) d.box('stone', 0.18, oh + 0.18, 0.08, s * (ow / 2 + 0.09), 0, fz + bd + 0.03);
    d.box('stone', ow + 0.36, 0.18, 0.08, 0, oh, fz + bd + 0.03);
    // the mantel shelf, and the hearth stone
    d.box('oak', bw - 0.2, 0.06, 0.26, 0, 1.42, fz + bd + 0.08);
    d.box('oak', bw - 0.4, 0.08, 0.12, 0, 1.34, fz + bd + 0.03);
    d.box('stone', ow + 0.7, 0.04, 0.62, 0, 0, fz + bd + 0.25);
    d.box('stone', ow, 0.04, bd, 0, 0, fz + bd / 2);
    // the iron fireback, the soot, the firedogs and logs
    d.box('iron', ow - 0.1, oh - 0.1, 0.03, 0, 0.02, fz + 0.03);
    for (const s of [-1, 1]) d.box('iron', 0.02, oh - 0.05, bd - 0.05, s * (ow / 2 - 0.02), 0.03, fz + bd / 2);
    for (const s of [-1, 1]) {
      const x = s * 0.3;
      d.rod('iron', [x, 0.04, fz + 0.12], [x, 0.16, fz + 0.42], 0.012);
      d.rod('iron', [x, 0.16, fz + 0.42], [x, 0.36, fz + 0.46], 0.014);
      d.add('brass', new THREE.SphereGeometry(0.035, 10, 8), { x, y: 0.38, z: fz + 0.46 });
      d.rod('iron', [x - 0.08, 0.02, fz + 0.44], [x + 0.08, 0.02, fz + 0.44], 0.012);
    }
    d.rod('timber', [-0.45, 0.17, fz + 0.22], [0.42, 0.19, fz + 0.26], 0.06, 9);
    d.rod('timber', [-0.38, 0.15, fz + 0.34], [0.4, 0.13, fz + 0.3], 0.05, 9);
    d.rod('timber', [-0.1, 0.26, fz + 0.25], [0.3, 0.24, fz + 0.36], 0.045, 9);
    const emb = new THREE.PlaneGeometry(0.8, 0.34);
    d.add('glow', emb, { x: 0, y: 0.06, z: fz + 0.28, rx: -PI / 2 }, { rect: GLOW.embers, color: 0xc8a090 });
    for (const [x, ry] of [[-0.12, 0.2], [0.14, -0.25], [0, PI / 2]]) {
      const g = new THREE.PlaneGeometry(0.62, 0.44); g.translate(0, 0.22, 0);
      d.add('glow', g, { x, y: 0.12, z: fz + 0.28, ry }, { rect: GLOW.fire, color: 0xb0a098 });
    }
    lamps.push(lamp(0, 0.45, fz + 0.42, 0xff8a3a, 65, 6.5, { flicker: 0.22 }));
    // on the mantel: brass candlesticks, pewter plates on edge, a small hourglass
    for (const s of [-1, 1]) { turned(d, 'brass', s * 0.85, 1.48, fz + bd + 0.08, 0.22, 0.035, 'candlestick'); candle(d, s * 0.85, 1.7, fz + bd + 0.08, 0.14, 0.011, { lit: false }); }
    for (const s of [-1, 1]) d.add('pewter', lathe([[0.001, 0], [0.12, 0.004], [0.15, 0.02], [0.155, 0.024]], 24), { x: s * 0.45, y: 1.48 + 0.15, z: fz + bd - 0.01, rx: -PI / 2 + 0.15 }, { color: 0xb8b4aa });
    // the portrait over the mantel
    framed(d, 'oak', 0, 2.45, fz + bd, 0, 0.78, 0.92, ATLAS.picture, { border: 0.07 });
  }

  // ── Bookcases either side of the chimney.
  d.tag('bookcases');
  bookcase(d, r, 'oak', -4.4, z0, 0, 2.6, 2.8, 0.38, 6);
  bookcase(d, r, 'oak', 2.75, z0, 0, 2.2, 2.8, 0.38, 6);

  // ── The globes on their stands in the far corner.
  d.tag('globes');
  const globe = (x, z, rect, tilt) => {
    for (let k = 0; k < 4; k++) { const a = (k / 4) * PI * 2 + PI / 4; turned(d, 'oak', x + Math.cos(a) * 0.26, 0, z + Math.sin(a) * 0.26, 0.82, 0.028, 'baluster'); }
    d.add('oak', new THREE.TorusGeometry(0.31, 0.035, 6, 32), { x, y: 0.84, z, rx: PI / 2, sy: 1, sz: 0.4 });
    d.add('atlas', new THREE.RingGeometry(0.28, 0.345, 32), { x, y: 0.858, z, rx: -PI / 2 }, { rect: ATLAS.ms2, color: 0xd8ccb0 });
    for (let k = 0; k < 2; k++) d.rod('oak', [x - 0.24 * (k ? 0 : 1), 0.18, z - 0.24 * (k ? 1 : 0)], [x + 0.24 * (k ? 0 : 1), 0.18, z + 0.24 * (k ? 1 : 0)], 0.016);
    d.add('atlas', new THREE.SphereGeometry(0.25, 32, 20), { x, y: 0.86, z, rz: tilt }, { rect });
    d.add('brass', new THREE.TorusGeometry(0.265, 0.007, 6, 40), { x, y: 0.86, z, ry: 0.5, rz: 0 });
  };
  globe(4.75, -9.25, ATLAS.earth, 0.41);
  globe(5.35, -7.85, ATLAS.sky, -0.41);

  // ── The east side table: manuscripts, books, inkwell and quill, a candle, the Florentine
  // thermometers on their stand, an hourglass; a wall map over it; stools.
  d.tag('side-table');
  const TX = 5.62, TZ = -4.4, TY = 0.76;
  table(d, 'oak', TX, TZ, 2.0, 0.7, TY, PI / 2);
  stool(d, 'oak', 4.95, -3.85, 0.3); stool(d, 'oak', 5.05, -5.15, -0.2);
  // an open book, its pages bowed, and loose sheets
  for (const s of [-1, 1]) d.add('atlas', faceBox(0.2, 0.012, 0.27, [null, null, { r: s > 0 ? ATLAS.ms1 : ATLAS.ms2, c: 0xffffff }, { r: ATLAS.leather, c: 0x5a3a24 }, null, null], { r: ATLAS.pages, c: 0xffffff }), { x: TX - 0.05, y: TY + 0.012, z: TZ + 0.3 + s * 0.1, rx: s * 0.08, ry: PI / 2 });
  for (const [dx, dz, a, rect] of [[0.05, -0.15, 0.3, ATLAS.ms1], [-0.12, -0.3, -0.2, ATLAS.ms2], [0.0, -0.42, 0.9, ATLAS.ms1]]) d.add('atlas', new THREE.PlaneGeometry(0.2, 0.28), { x: TX + dx, y: TY + 0.003 + Math.abs(dz) * 0.004, z: TZ + dz, rx: -PI / 2, rz: a }, { rect });
  // a stack of books and two leaning against the wall
  let yy = TY;
  for (let k = 0; k < 4; k++) {
    const w = 0.26 - k * 0.02, t = 0.035 + r() * 0.03, cv = { r: ATLAS.leather, c: [0x6a3a2a, 0x4a3420, 0x8a6a4a, 0x3a2a1a][k] }, pg = { r: ATLAS.pages, c: 0xffffff };
    d.add('atlas', faceBox(w * 0.75, t, w, [pg, { r: spine(k * 7 + 3), c: 0xffffff }, cv, cv, pg, pg]), { x: TX + 0.08, y: yy + t / 2, z: TZ + 0.78, ry: 0.1 * (k % 2 ? 1 : -1) });
    yy += t;
  }
  bookRow(d, r, (lx, ly, lz) => ({ x: x1 - 0.32 - lz, y: ly, z: TZ - 0.95 + lx }), -PI / 2, 0, 0.3, TY, 0.3, { gaps: 0 });
  // inkwell and quill
  d.add('pewter', lathe([[0.035, 0], [0.04, 0.01], [0.04, 0.035], [0.02, 0.045], [0.012, 0.05]], 16), { x: TX - 0.12, y: TY, z: TZ - 0.02 }, { color: 0x8a8a84 });
  {
    const g = new THREE.PlaneGeometry(0.02, 0.24); g.translate(0, 0.12, 0);
    d.add('atlas', g, { x: TX - 0.12, y: TY + 0.04, z: TZ - 0.02, rz: 0.45, ry: 0.4, order: 'YXZ' }, { rect: ATLAS.white, color: 0xe8e2d4 });
  }
  // a brass candlestick with its candle lit
  turned(d, 'brass', TX + 0.12, TY, TZ - 0.62, 0.2, 0.04, 'candlestick');
  candle(d, TX + 0.12, TY + 0.2, TZ - 0.62, 0.15, 0.011);
  lamps.push(lamp(TX + 0.12, TY + 0.4, TZ - 0.62, 0xffa850, 26, 3, { flicker: 0.15 }));
  // Florentine thermometers: fine sealed glass, coloured spirit, enamel degree dots, on a stand
  d.box('oak', 0.05, 0.03, 0.34, TX + 0.12, TY, TZ - 0.25, 0);
  d.box('oak', 0.03, 0.38, 0.3, TX + 0.2, TY + 0.03, TZ - 0.25, 0);
  for (let k = 0; k < 4; k++) {
    const z = TZ - 0.38 + k * 0.085, h = 0.26 + (k % 2) * 0.06;
    d.add('glass', new THREE.SphereGeometry(0.014, 12, 8), { x: TX + 0.14, y: TY + 0.06, z }, { color: 0xf0f8f0 });
    d.rod('glass', [TX + 0.14, TY + 0.07, z], [TX + 0.14, TY + 0.07 + h, z], 0.0035, 6, { color: 0xf0f8f0 });
    d.add('atlas', new THREE.SphereGeometry(0.011, 10, 6), { x: TX + 0.14, y: TY + 0.06, z }, { rect: ATLAS.white, color: 0xa01810 });
    d.rod('atlas', [TX + 0.14, TY + 0.07, z], [TX + 0.14, TY + 0.07 + h * (0.4 + k * 0.08), z], 0.0018, 4, { rect: ATLAS.white, color: 0xa01810 });
    for (let j = 1; j < 9; j++) d.add('atlas', new THREE.SphereGeometry(0.0022, 4, 3), { x: TX + 0.136, y: TY + 0.07 + (h * j) / 9, z: z - 0.004 }, { rect: ATLAS.white, color: j % 5 ? 0xf2f2ea : 0x1a1a2a });
  }
  // an hourglass
  {
    const hx = TX - 0.17, hz = TZ + 0.48;
    for (const y of [TY, TY + 0.2]) d.cyl('oak', 0.05, 0.05, 0.015, hx, y, hz, 12);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * PI * 2; d.rod('oak', [hx + Math.cos(a) * 0.04, TY + 0.015, hz + Math.sin(a) * 0.04], [hx + Math.cos(a) * 0.04, TY + 0.2, hz + Math.sin(a) * 0.04], 0.005); }
    d.add('glass', lathe([[0.003, 0], [0.032, 0.01], [0.036, 0.04], [0.006, 0.09], [0.036, 0.14], [0.032, 0.175], [0.003, 0.185]], 14), { x: hx, y: TY + 0.015, z: hz }, { color: 0xf4f8ee });
    d.add('atlas', lathe([[0.001, 0], [0.03, 0.006], [0.026, 0.028], [0.004, 0.034]], 12), { x: hx, y: TY + 0.018, z: hz }, { rect: ATLAS.sand });
  }
  framed(d, 'oak', x1 - 0.06, 2.1, TZ, -PI / 2, 1.0, 1.0, ATLAS.chart, { border: 0.05 });

  // ── Boyle's air pump in the corner by the door: Hooke's design. A wooden frame; under its top
  // the brass cylinder (about 14 in long, 3 in across) whose plunger is worked by a toothed rack
  // and a handle; on top the great glass receiver (about 30 wine quarts) with a brass-ringed
  // mouth and cover, a stopcock below.
  d.tag('air-pump');
  // (the receiver, the cylinder and the stopcock are added last of all, at the foot of dressRoom, so
  // that they are the tail of the glass and brass meshes and a mission can take them: `takePump`)
  const pumpParts = [];
  {
    const px = 5.0, pz = -1.5, top = 1.0;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) d.box('oak', 0.065, top, 0.065, px + sx * 0.24, 0, pz + sz * 0.19);
    d.box('oak', 0.6, 0.06, 0.5, px, top, pz);
    d.box('oak', 0.56, 0.04, 0.46, px, 0.22, pz);
    for (const sz of [-1, 1]) d.box('oak', 0.48, 0.08, 0.04, px, top - 0.12, pz + sz * 0.19);
    // the cylinder, its flanges, the rack, the pinion and the handle
    pumpParts.push(() => d.cyl('brass', 0.038, 0.038, 0.36, px, top - 0.38, pz, 18));
    for (const y of [top - 0.4, top - 0.05]) pumpParts.push(() => d.cyl('brass', 0.055, 0.055, 0.025, px, y, pz, 18));
    d.box('iron', 0.026, 0.4, 0.02, px, 0.27, pz);
    for (let k = 0; k < 12; k++) d.box('iron', 0.01, 0.012, 0.022, px + 0.016, 0.3 + k * 0.03, pz);
    d.rod('iron', [px + 0.035, 0.46, pz], [px - 0.33, 0.46, pz], 0.012);
    d.add('iron', new THREE.CylinderGeometry(0.045, 0.045, 0.02, 14), { x: px + 0.03, y: 0.46, z: pz, rz: PI / 2 });
    d.rod('iron', [px - 0.3, 0.46, pz], [px - 0.3, 0.7, pz - 0.02], 0.011);
    d.rod('timber', [px - 0.3, 0.7, pz - 0.02], [px - 0.42, 0.7, pz - 0.02], 0.018);
    // the receiver, its brass mouth and cover with a little stopper, the stopcock under it
    pumpParts.push(
      () => d.cyl('brass', 0.07, 0.09, 0.03, px, top + 0.06, pz, 18),
      () => d.add('glass', new THREE.SphereGeometry(0.19, 28, 20), { x: px, y: top + 0.09 + 0.18, z: pz }, { color: 0xe4f0e4 }),
      () => d.cyl('brass', 0.062, 0.066, 0.04, px, top + 0.44, pz, 18),
      () => d.add('brass', new THREE.TorusGeometry(0.066, 0.008, 6, 20), { x: px, y: top + 0.48, z: pz, rx: PI / 2 }),
      () => d.cyl('brass', 0.07, 0.07, 0.012, px, top + 0.48, pz, 18),
      () => d.cyl('brass', 0.012, 0.018, 0.06, px, top + 0.49, pz, 10),
      () => d.rod('brass', [px - 0.035, top + 0.53, pz], [px + 0.035, top + 0.53, pz], 0.008),
      () => d.cyl('brass', 0.016, 0.016, 0.06, px, top - 0.05, pz + 0.12, 10),
      () => d.rod('brass', [px - 0.04, top - 0.02, pz + 0.12], [px + 0.04, top - 0.02, pz + 0.12], 0.007),
      // a candle inside the receiver, as in the experiments (its dish goes with the receiver; the candle is left on the frame)
      () => d.cyl('brass', 0.03, 0.03, 0.01, px, top + 0.1, pz, 12),
    );
    candle(d, px, top + 0.11, pz, 0.08, 0.008, { lit: false });
  }

  // ── The Torricelli tube and Boyle's J-tube by the near west corner.
  d.tag('tubes');
  {
    const tx = -5.72, tz = -1.45;
    table(d, 'oak', tx, tz, 0.6, 0.42, 0.72, PI / 2, { legR: 0.026 });
    // the dish of quicksilver, the yard-long tube standing in it, the column 29 to 30 inches high
    d.add('pewter', lathe([[0.001, 0], [0.08, 0.002], [0.1, 0.03], [0.105, 0.035]], 24), { x: tx - 0.06, y: 0.72, z: tz }, { color: 0xb0aca4 });
    d.add('pewter', new THREE.CircleGeometry(0.094, 24), { x: tx - 0.06, y: 0.745, z: tz, rx: -PI / 2 }, { color: 0xf0f0f0 });
    d.rod('glass', [tx - 0.06, 0.73, tz], [tx - 0.06, 0.73 + 0.914, tz], 0.009, 10, { color: 0xeef6ee });
    d.add('glass', new THREE.SphereGeometry(0.009, 8, 6), { x: tx - 0.06, y: 0.73 + 0.914, z: tz }, { color: 0xeef6ee });
    d.rod('pewter', [tx - 0.06, 0.74, tz], [tx - 0.06, 0.73 + 0.76, tz], 0.0068, 8, { color: 0xf4f4f4 });
    d.box('oak', 0.03, 1.2, 0.16, x0 + 0.075, 0.7, tz, 0);
    d.add('atlas', new THREE.PlaneGeometry(0.1, 0.55), { x: x0 + 0.092, y: 1.35, z: tz, ry: PI / 2 }, { rect: ATLAS.scale });
    for (const y of [1.1, 1.55]) d.rod('brass', [x0 + 0.09, y, tz], [tx - 0.06, y, tz], 0.004);
    // Boyle's J-tube on its tall board, standing in a box to catch spilt quicksilver
    const jz = -0.62, jx = x0 + 0.16;
    d.box('oak', 0.36, 0.22, 0.3, x0 + 0.2, 0, jz, PI / 2);
    d.box('oak', 0.025, 2.5, 0.22, x0 + 0.074, 0.22, jz, 0);
    d.rod('glass', [jx, 0.34, jz - 0.05], [jx, 2.68, jz - 0.05], 0.007, 8, { color: 0xeef6ee });
    d.rod('glass', [jx, 0.34, jz + 0.05], [jx, 0.62, jz + 0.05], 0.007, 8, { color: 0xeef6ee });
    d.add('glass', new THREE.TorusGeometry(0.05, 0.007, 6, 12, PI), { x: jx, y: 0.34, z: jz, ry: PI / 2, rz: PI }, { color: 0xeef6ee });
    d.add('pewter', new THREE.TorusGeometry(0.05, 0.005, 6, 12, PI), { x: jx, y: 0.34, z: jz, ry: PI / 2, rz: PI }, { color: 0xf4f4f4 });
    d.rod('pewter', [jx, 0.34, jz - 0.05], [jx, 0.62, jz - 0.05], 0.005, 6, { color: 0xf4f4f4 });
    d.rod('pewter', [jx, 0.34, jz + 0.05], [jx, 0.45, jz + 0.05], 0.005, 6, { color: 0xf4f4f4 });
    for (const [z, y0, h] of [[jz - 0.05, 0.4, 2.2], [jz + 0.05, 0.4, 0.22]]) d.add('atlas', new THREE.PlaneGeometry(0.035, h), { x: x0 + 0.09, y: y0 + h / 2, z: z + (z < jz ? -0.03 : 0.03), ry: PI / 2 }, { rect: ATLAS.scale });
    for (let k = 0; k < 4; k++) d.rod('iron', [x0 + 0.09, 0.8 + k * 0.6, jz - 0.05], [jx, 0.8 + k * 0.6, jz - 0.05], 0.002, 4);
  }

  // ── An iron-bound oak chest by the door, two books and a candle box on it.
  d.tag('chest');
  {
    const cx = -4.1, cz = z1 - 0.36;
    d.box('oak', 1.1, 0.5, 0.52, cx, 0, cz);
    d.box('oak', 1.14, 0.06, 0.56, cx, 0.5, cz);
    for (const s of [-1, 1]) d.box('iron', 0.04, 0.56, 0.58, cx + s * 0.42, 0.01, cz);
    d.box('iron', 0.09, 0.1, 0.01, cx, 0.38, cz - 0.265);
    bookRow(d, r, (lx, ly, lz) => ({ x: cx - 0.3 + lx, y: ly, z: cz + 0.1 + lz }), 0, 0, 0.12, 0.56, 0.3, { gaps: 0 });
  }

  // ── The candles: a brass chandelier of six lights over the room, and an iron candlestand
  // behind each bench, where the room's lamps are.
  d.tag('chandelier');
  for (const l of room.lamps) {
    if (l.y > 3) {
      const { x, z } = l, y = l.y - 0.1;
      d.rod('brass', [x, H, z], [x, y + 0.24, z], 0.008, 6);
      for (let k = 0; k < 3; k++) d.add('brass', new THREE.TorusGeometry(0.02, 0.005, 4, 10), { x, y: y + 0.3 + k * 0.035, z, ry: k * PI / 2 });
      d.add('brass', lathe([[0.001, 0], [0.04, 0.01], [0.11, 0.06], [0.12, 0.1], [0.08, 0.15], [0.03, 0.18], [0.02, 0.26], [0.03, 0.27], [0.001, 0.28]], 18), { x, y: y - 0.14, z });
      d.add('brass', new THREE.SphereGeometry(0.025, 10, 8), { x, y: y - 0.16, z });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * PI * 2, c = Math.cos(a), s = Math.sin(a);
        const p0 = [x + c * 0.1, y - 0.04, z + s * 0.1], p1 = [x + c * 0.3, y - 0.12, z + s * 0.3], p2 = [x + c * 0.4, y - 0.02, z + s * 0.4];
        d.rod('brass', p0, p1, 0.009, 6); d.rod('brass', p1, p2, 0.009, 6);
        d.cyl('brass', 0.045, 0.02, 0.025, p2[0], p2[1], p2[2], 12);
        d.cyl('brass', 0.016, 0.016, 0.03, p2[0], p2[1] + 0.025, p2[2], 8);
        candle(d, p2[0], p2[1] + 0.05, p2[2], 0.1, 0.0105);
      }
    } else {
      // an iron candlestand on three feet, its candle at the lamp's height
      const x = l.x, z = l.z - 0.24, top = l.y - 0.24;
      for (let k = 0; k < 3; k++) { const a = (k / 3) * PI * 2 + 0.4; d.rod('iron', [x, 0.12, z], [x + Math.cos(a) * 0.14, 0.01, z + Math.sin(a) * 0.14], 0.009, 5); }
      d.rod('iron', [x, 0.1, z], [x, top, z], 0.011, 6);
      for (const y of [0.42, 0.75]) d.add('iron', new THREE.SphereGeometry(0.018, 8, 6), { x, y, z });
      d.cyl('iron', 0.07, 0.05, 0.02, x, top, z, 14);
      d.cyl('iron', 0.004, 0.004, 0.03, x, top + 0.02, z, 4);
      candle(d, x, top + 0.02, z, 0.2, 0.017);
    }
  }
  // A cool fill from each casement, so the daylight lifts the room near the windows.
  for (const zc of WINDOWS) lamps.push(lamp(-5.1, 1.9, zc, 0xc8d6ea, 70, 6));

  // The pump's receiver, cylinder and stopcock, last of all: the tail of the glass and brass meshes.
  d.tag('air-pump');
  const tail = { glass: 0, brass: 0 };
  for (const add of pumpParts) { const at = d.pieces.length, geo = add(); tail[d.pieces[at].key] += geo.attributes.position.count; }

  const group = d.build('dress-lab1660');
  // A handle for a mission (render/missions/lab1660.js): the air pump's glass receiver, brass cylinder
  // and stopcock taken off its frame (the Collectors have them), or given back. They are not drawn
  // while taken; the frame, its rack and its handle stay, and so does everything else. No draw call is added.
  group.userData.pumpTail = tail;
  group.userData.takePump = (on = true) => {
    for (const key of Object.keys(tail)) {
      const g = group.getObjectByName(key)?.geometry;
      if (g) g.setDrawRange(0, on ? g.attributes.position.count - tail[key] : Infinity);
    }
  };
  scene.add(group);
  return {
    group, lamps, pieces: d.pieces,
    update(t) { M.tick?.(t); },
    dispose() { disposeDressing(group, M); },
  };
}
