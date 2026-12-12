// The eighteenth-century chemist's laboratory (docs/research/labs.md, "lab1700"): limewashed
// walls, a stone-flagged floor, the orange glow of the furnace and daylight from tall windows.
// - The heart of the room: a brick furnace built in the far corner under a brick hood and chimney,
//   its fire door hanging open on the glowing mouth, an ash pit under it, a sand bath on top with
//   a retort in it whose long neck runs down to a receiver on an iron stand. A great leather
//   bellows on a trestle beside it, a bin of charcoal, tongs, ladles and a crucible shelf on the
//   wall.
// - Shelves of stoppered bottles and jars with paper labels in ink down the west wall; earthenware
//   crocks and stoneware jugs on the floor; big green carboys and a rack of retorts and receivers
//   on the east wall; a copper still on its brick stand and copper pans on the far wall.
// - A wooden tub of water with a shelf just under the surface and jars full of water standing on
//   it upside down (Hales's and Priestley's trough), water spilt round it, and a small stone
//   trough of quicksilver on a stool beside it.
// - A burning lens on a stand in the first window, its bright point on a jar of red calx; in the
//   corner by the door the electricity: a glass globe machine turned by a crank and rubbed by a
//   leather pad, its brass conductor on silk cords, and Leyden jars coated in tin foil.
// - An iron lantern hung over the trough bench; a writing desk by the door with the day-book.
// Nothing stands on the benches or in the way to them.
import * as THREE from 'three';
import { rng } from '../paint.js';
import {
  PI, ATLAS, GLOW, createDresser, resolveMaterials, disposeDressing, candle, turned, table, stool, bookcase, bookRow,
  vessel, SHAPES, pot, lamp, lathe, faceBox, uvCylinder, TILE_M,
} from './lab-kit.js';
import { gatesOf } from '../../core/rooms.js';

const SUN = [-1, -0.6, -0.2];
const WIN = { w: 1.1, h: 2.3, y: 1.0 };
const WINDOWS = [-2.6, -5.6]; // in the east wall (z)

export const SHELL = {
  openings: WINDOWS.map((at) => ({ side: 'x1', at, ...WIN })),
  shafts: WINDOWS.map((z) => ({ x: 6.7, y: WIN.y + WIN.h / 2, z, len: 6.5, w: 0.95, d: 0.55, dir: SUN, color: '#eaeef4', power: 0.9 })),
};

export function dressRoom(scene, room, quality = 'high', { materials } = {}) {
  const M = resolveMaterials('lab1700', quality, materials, { windowLight: 1.6 });
  const d = createDresser((k) => M.get(k));
  const r = rng(1774);
  const { x0, x1, z0, z1, height: H } = room.size;
  const lamps = [];
  const furnace = room.solids[0]; // {x, z, w, d, h}
  const FX = furnace.x, FZ = furnace.z, FW = furnace.w, FD = furnace.d, FH = furnace.h;
  const front = FZ + FD / 2;

  // The world's gates through the walls (a door to the street, a door to the yard), if there is a world.
  const gates = gatesOf(room);
  const gapsOn = (side) => gates.filter((g) => g.side === side).map((g) => [g.at - g.w / 2 - 0.08, g.at + g.w / 2 + 0.08]);
  // ── A timber skirting and a rail round the limewashed walls, broken at the doors.
  d.tag('trim');
  const runs = [];
  for (const [side, a, b, at] of [['x0', z0, z1, x0], ['x1', z0, z1, x1]]) {
    let s0 = a;
    for (const [g0, g1] of gapsOn(side).sort((p, q) => p[0] - q[0])) { if (g0 > s0) runs.push([g0 - s0, at, (s0 + g0) / 2, side === 'x0' ? PI / 2 : -PI / 2]); s0 = g1; }
    if (b > s0) runs.push([b - s0, at, (s0 + b) / 2, side === 'x0' ? PI / 2 : -PI / 2]);
  }
  runs.push([x1 - x0, (x0 + x1) / 2, z0, 0], [-2.2 - x0, (x0 - 2.2) / 2, z1, PI], [x1 - 2.2, (x1 + 2.2) / 2, z1, PI]);
  for (const [len, mx, mz, ry] of runs) {
    const n = [Math.sin(ry), Math.cos(ry)];
    d.box('timber', len, 0.14, 0.03, mx + n[0] * 0.015, 0, mz + n[1] * 0.015, ry);
    d.box('timber', len, 0.08, 0.05, mx + n[0] * 0.025, 2.05, mz + n[1] * 0.025, ry);
  }
  // ── The doors: an architrave round each opening, a lintel, a worn threshold, the leaf of ledged
  // boards standing open into the room against its hinge side.
  d.tag('doors');
  for (const g of gates) {
    const wx = g.side === 'x0' ? x0 : x1, s = g.side === 'x0' ? 1 : -1, ry = s > 0 ? PI / 2 : -PI / 2;
    for (const k of [-1, 1]) d.box('timber', 0.06, g.h + 0.08, 0.12, wx + s * 0.03, 0, g.at + k * (g.w / 2 + 0.06), 0);
    d.box('timber', 0.06, 0.12, g.w + 0.24, wx + s * 0.03, g.h, g.at, 0);
    d.box('timber', 0.4, 0.14, g.w, wx - s * 0.2, g.h - 0.02, g.at, 0);
    d.box('stone', 0.42, 0.02, g.w, wx - s * 0.2, 0, g.at, 0);
    // the leaf: hinged at its jamb, swung in flat against the wall
    const hz = g.side === 'x0' ? g.at - g.w / 2 : g.at + g.w / 2, dir = g.side === 'x0' ? -1 : 1, lx = wx + s * 0.06;
    d.box('timber', 0.05, g.h - 0.06, g.w - 0.04, lx + s * 0.03, 0.02, hz + dir * (g.w / 2 - 0.02), 0);
    for (const y of [0.3, g.h / 2, g.h - 0.35]) d.box('timber', 0.03, 0.14, g.w - 0.12, lx + s * 0.07, y, hz + dir * (g.w / 2 - 0.02), 0);
    d.box('iron', 0.02, 0.05, 0.5, lx + s * 0.085, 0.5, hz + dir * 0.25, 0);
    d.box('iron', 0.02, 0.05, 0.5, lx + s * 0.085, g.h - 0.6, hz + dir * 0.25, 0);
    void ry;
  }

  // ── The east windows: tall frames of four lights, a stone sill. In the world, sashes of crown
  // glass, nine panes over nine, the street seen through them.
  d.tag('windows');
  const world = !!room.world;
  for (const zc of WINDOWS) {
    const { w, h, y } = WIN, gx = x1 + 0.26;
    if (world) {
      d.add('glass', new THREE.PlaneGeometry(w - 0.1, h - 0.1), { x: gx + 0.01, y: y + h / 2, z: zc, ry: -PI / 2 }, { color: 0xc8d4cc });
      for (const k of [1, 2]) d.box('timber', 0.05, h - 0.1, 0.03, gx - 0.01, y + 0.05, zc - w / 2 + 0.05 + (k * (w - 0.1)) / 3);
      for (const k of [1, 2, 4, 5]) d.box('timber', 0.05, 0.03, w - 0.1, gx - 0.01, y + 0.05 + (k * (h - 0.1)) / 6 - 0.015, zc);
    } else {
      for (const lz of [-1, 1]) for (const [ly, lh] of [[y + 0.04, h * 0.5 - 0.06], [y + h * 0.5 + 0.02, h * 0.5 - 0.06]]) {
        d.add('window', new THREE.PlaneGeometry(w / 2 - 0.06, lh), { x: gx, y: ly + lh / 2, z: zc + lz * w / 4, ry: -PI / 2 });
      }
    }
    d.box('timber', 0.09, 0.07, w, gx - 0.02, y, zc);
    d.box('timber', 0.09, 0.07, w, gx - 0.02, y + h - 0.07, zc);
    d.box('timber', 0.09, 0.07, w, gx - 0.02, y + h / 2 - 0.035, zc);
    for (const s of world ? [-1, 1] : [-1, 0, 1]) d.box('timber', 0.1, h, 0.07, gx - 0.02, y, zc + s * (w / 2 - 0.035));
    d.box('stone', 0.5, 0.06, w + 0.2, x1 + 0.15, y - 0.06, zc);
  }
  lamps.push(...WINDOWS.map((z) => lamp(5.6, 2.1, z, 0xd0dcea, 70, 6.5)));

  // ── The furnace: brick over the solid, a stone top, iron bands, the fire mouth glowing behind
  // its open door, the ash pit; the sand bath and retort on top; the hood and chimney above.
  d.tag('furnace');
  {
    d.box('brick', FW + 0.02, FH, FD + 0.02, FX, 0, FZ);
    d.box('stone', FW + 0.1, 0.08, FD + 0.1, FX, FH - 0.02, FZ);
    for (const y of [0.45, 1.05]) d.box('iron', FW + 0.04, 0.04, FD + 0.04, FX, y, FZ);
    // the fire mouth: an iron frame, the glow inside, the door hung open on its left hinge
    const mx = FX - 0.1, my = 0.58, mw = 0.46, mh = 0.34;
    d.add('glow', new THREE.PlaneGeometry(mw, mh), { x: mx, y: my + mh / 2, z: front + 0.012 }, { rect: GLOW.mouth, color: 0xffffff });
    d.add('glow', new THREE.PlaneGeometry(mw * 2.2, mh * 2.6), { x: mx, y: my + mh / 2, z: front + 0.03 }, { rect: GLOW.halo, color: 0x804020 });
    for (const [w, h, x, y] of [[mw + 0.12, 0.06, mx, my - 0.06], [mw + 0.12, 0.06, mx, my + mh], [0.06, mh, mx - mw / 2 - 0.03, my], [0.06, mh, mx + mw / 2 + 0.03, my]]) d.box('iron', w, h, 0.05, x, y, front + 0.02);
    const hx = mx - mw / 2 - 0.06;
    d.box('iron', mw + 0.06, mh + 0.08, 0.025, hx - 0.06, my - 0.04, front + 0.02 + (mw + 0.06) / 2, -PI / 2 - 0.25);
    d.rod('iron', [hx - 0.1, my + mh / 2, front + 0.45], [hx - 0.17, my + mh / 2, front + 0.45], 0.01);
    // the ash pit door and the embers' light under it
    d.box('iron', 0.42, 0.22, 0.03, mx, 0.1, front + 0.015);
    d.add('glow', new THREE.PlaneGeometry(0.36, 0.04), { x: mx, y: 0.345, z: front + 0.02 }, { rect: GLOW.embers, color: 0xffffff });
    // the tuyere where the bellows blow, in the side
    d.rod('iron', [FX + FW / 2, 0.6, FZ + 0.1], [FX + FW / 2 + 0.12, 0.61, FZ + 0.1], 0.04);
    // the sand bath, the retort in it, its neck down to the receiver on an iron stand
    const sx = FX - 0.35, sz = FZ - 0.05, sy = FH + 0.06;
    d.add('iron', lathe([[0.001, 0], [0.26, 0.005], [0.3, 0.1], [0.31, 0.11]], 22), { x: sx, y: sy, z: sz });
    d.add('atlas', new THREE.CircleGeometry(0.29, 22), { x: sx, y: sy + 0.085, z: sz, rx: -PI / 2 }, { rect: ATLAS.sand });
    d.add('glass', new THREE.SphereGeometry(0.11, 18, 12), { x: sx, y: sy + 0.16, z: sz }, { color: 0xd8ead8 });
    d.add('atlas', new THREE.SphereGeometry(0.095, 14, 8, 0, PI * 2, PI * 0.55, PI * 0.45), { x: sx, y: sy + 0.16, z: sz }, { rect: ATLAS.white, color: 0x6a4a6a });
    const rx = 3.62, rz = FZ + 0.05;
    const nk = [[sx - 0.05, sy + 0.25, sz], [sx - 0.2, sy + 0.32, sz + 0.02], [rx + 0.08, 1.0, rz]];
    d.rod('glass', nk[0], nk[1], 0.04, 12, { color: 0xd8ead8, r2: 0.03 });
    d.rod('glass', nk[1], nk[2], 0.03, 12, { color: 0xd8ead8, r2: 0.012 });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * PI * 2 + 0.3; d.rod('iron', [rx + Math.cos(a) * 0.17, 0, rz + Math.sin(a) * 0.17], [rx + Math.cos(a) * 0.12, 0.8, rz + Math.sin(a) * 0.12], 0.01, 5); }
    d.add('iron', new THREE.TorusGeometry(0.12, 0.01, 5, 18), { x: rx, y: 0.8, z: rz, rx: PI / 2 });
    d.add('glass', new THREE.SphereGeometry(0.14, 18, 12), { x: rx, y: 0.92, z: rz }, { color: 0xd8ead8 });
    d.add('atlas', new THREE.SphereGeometry(0.125, 14, 8, 0, PI * 2, PI * 0.7, PI * 0.3), { x: rx, y: 0.92, z: rz }, { rect: ATLAS.white, color: 0x9ab0a0 });
    // the hood: brick, from a timber lintel over the furnace up to the chimney stack
    const hy = 2.15, hb = 1.15, ht = 0.55, top = 3.35, cz = FZ - 0.1;
    d.box('timber', 2.0, 0.16, 0.14, FX, hy - 0.16, cz + 0.76);
    for (const s of [-1, 1]) d.box('timber', 0.14, 0.16, 1.5, FX + s * 0.93, hy - 0.16, cz);
    const hood = uvCylinder(ht, hb, top - hy, 4, TILE_M.brick);
    hood.rotateY(PI / 4);
    d.add('brick', hood, { x: FX, y: (hy + top) / 2, z: cz, sx: 1.25, sz: 0.95 });
    d.box('brick', ht * 1.768, H - top, ht * 1.343, FX, top, cz);
  }

  // ── The bellows on a trestle beside the furnace, its nozzle in the tuyere.
  d.tag('bellows');
  {
    const bz = FZ + 0.1, nx = 5.74;
    table(d, 'timber', 6.05, bz, 0.5, 0.42, 0.5, PI / 2, { legR: 0.024 });
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.05); shape.quadraticCurveTo(0.3, -0.24, 0.62, -0.17); shape.lineTo(0.62, 0.17); shape.quadraticCurveTo(0.3, 0.24, 0, 0.05); shape.lineTo(0, -0.05);
    for (const y of [0.52, 0.7]) {
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false });
      g.rotateX(-PI / 2);
      d.add('timber', g, { x: nx, y, z: bz });
    }
    d.add('atlas', new THREE.SphereGeometry(1, 16, 8), { x: nx + 0.36, y: 0.62, z: bz, sx: 0.28, sy: 0.08, sz: 0.19 }, { rect: ATLAS.leather, color: 0x4a3020 });
    d.rod('brass', [nx + 0.06, 0.61, bz], [FX + FW / 2 + 0.06, 0.61, FZ + 0.1], 0.025, 10, { r2: 0.016 });
    for (const y of [0.535, 0.715]) d.rod('timber', [nx + 0.6, y, bz], [nx + 0.72, y + (y > 0.6 ? 0.06 : -0.06), bz], 0.018);
  }

  // ── Charcoal, tools on the wall, a crucible shelf.
  d.tag('charcoal');
  {
    const cx = 2.75, cz = z0 + 0.32;
    d.box('timber', 0.75, 0.46, 0.5, cx, 0, cz);
    d.add('atlas', faceBox(0.7, 0.04, 0.45, [], { r: ATLAS.coal, c: 0xffffff }), { x: cx, y: 0.42, z: cz });
    for (let k = 0; k < 14; k++) d.add('atlas', new THREE.DodecahedronGeometry(0.03 + r() * 0.03, 0), { x: cx + (r() - 0.5) * 0.6, y: 0.45 + r() * 0.05, z: cz + (r() - 0.5) * 0.35, rx: r() * 3, ry: r() * 3 }, { rect: ATLAS.coal });
    d.add('iron', lathe([[0.001, 0], [0.14, 0.01], [0.17, 0.3], [0.2, 0.34]], 12), { x: 1.95, y: 0, z: z0 + 0.45 });
    // the tool rail: tongs, ladles, a poker
    const ty = 1.8, tz = z0 + 0.03;
    d.rod('iron', [1.8, ty, tz + 0.02], [3.4, ty, tz + 0.02], 0.012);
    for (const [x, kind] of [[1.95, 'tongs'], [2.25, 'ladle'], [2.55, 'poker'], [2.85, 'tongs'], [3.15, 'ladle']]) {
      if (kind === 'tongs') { d.rod('iron', [x, ty, tz + 0.04], [x - 0.06, ty - 0.75, tz + 0.05], 0.007); d.rod('iron', [x, ty, tz + 0.04], [x + 0.05, ty - 0.75, tz + 0.05], 0.007); }
      else if (kind === 'ladle') { d.rod('iron', [x, ty, tz + 0.04], [x, ty - 0.6, tz + 0.05], 0.008); d.add('iron', lathe([[0.001, 0], [0.05, 0.01], [0.06, 0.05]], 10), { x, y: ty - 0.66, z: tz + 0.09 }); }
      else d.rod('iron', [x, ty, tz + 0.04], [x, ty - 0.9, tz + 0.06], 0.01);
    }
    d.box('timber', 1.3, 0.04, 0.22, 2.6, 1.22, z0 + 0.11);
    for (const s of [-1, 1]) d.rod('iron', [2.6 + s * 0.5, 1.22, z0 + 0.02], [2.6 + s * 0.5, 1.12, z0 + 0.2], 0.01);
    for (let k = 0; k < 6; k++) pot(d, 'atlas', 2.05 + k * 0.2, 1.26, z0 + 0.11, SHAPES.crucible(0.1 + (k % 2) * 0.04, 0.045), { color: k % 3 ? 0xc89a70 : 0x8a7a6a });
  }

  // ── The west wall: shelves of stoppered bottles and jars with paper labels.
  d.tag('shelves');
  const tints = [0xd8e8d8, 0xc8dcc0, 0x8a6a2a, 0x5a7a4a, 0xd8e0e8, 0x4a5a8a, 0xb8c8a8];
  const contents = [0xd8d0c0, 0x2a5a8a, 0xc0a040, 0x6a2a1a, 0xe8e8e0, 0x3a6a2a, 0x8a3a2a, 0xe0c870, 0x1a1a1a, 0xf0f0f0, 0xa8481a];
  const fillShelf = (ry, w) => (place, y, h, k) => {
    let lx = -w / 2 + 0.06, n = 0;
    while (lx < w / 2 - 0.12) {
      const kind = r();
      const hh = Math.min(h - 0.05, 0.16 + r() * 0.16), rr = kind < 0.25 ? 0.05 + r() * 0.03 : 0.035 + r() * 0.025;
      if (lx + rr * 2 > w / 2 - 0.06) break;
      const p = place(lx + rr, 0, -0.18);
      if (kind < 0.18) pot(d, 'atlas', p.x, y, p.z, SHAPES.crock(hh, rr * 1.2), { color: [0xb06a40, 0x8a6a4a, 0xd8c8a8, 0x6a5040][Math.floor(r() * 4)] });
      else vessel(d, p.x, y, p.z, (kind < 0.45 ? SHAPES.jar : kind < 0.85 ? SHAPES.bottle : SHAPES.phial)(hh, rr), { tint: tints[Math.floor(r() * tints.length)], fill: 0.3 + r() * 0.6, contents: contents[Math.floor(r() * contents.length)], stopper: kind < 0.45 ? 0xd8c8a8 : true, labelled: r() < 0.7 ? (k * 5 + n) % 16 : -1, ry });
      lx += rr * 2 + 0.025 + r() * 0.03;
      n++;
    }
  };
  bookcase(d, r, 'timber', x0, -1.45, PI / 2, 1.7, 2.7, 0.36, 6, { fill: fillShelf(PI / 2, 1.7) });
  bookcase(d, r, 'timber', x0, -3.25, PI / 2, 1.7, 2.7, 0.36, 6, { fill: fillShelf(PI / 2, 1.7) });
  // big jars and crocks on the floor beside them
  for (const [x, z, s, c] of [[-6.05, -4.45, 1.0, 0xb06a40], [-6.1, -4.85, 0.8, 0x7a5a3a], [-5.95, -0.35, 0.9, 0xd0c0a0], [-5.6, -0.3, 0.7, 0x8a6a4a]]) {
    pot(d, 'atlas', x, 0, z, SHAPES.crock(0.5 * s, 0.17 * s), { color: c });
  }

  // ── Hales's trough: a coopered tub of water, a shelf under the surface, jars standing on it
  // upside down full of water; water spilt round it; a stone trough of quicksilver beside it.
  d.tag('trough');
  {
    const tx = -5.85, tz = -7.0, tr = 0.42, th = 0.62;
    d.add('timber', lathe([[tr * 0.92, 0], [tr, th * 0.5], [tr * 0.98, th], [tr * 0.93, th], [tr * 0.9, 0.05]], 24), { x: tx, y: 0, z: tz });
    for (const y of [0.08, th * 0.5, th - 0.07]) d.add('iron', new THREE.TorusGeometry(tr * (y > 0.3 ? 1.0 : 0.95) + 0.006, 0.012, 4, 32), { x: tx, y, z: tz, rx: PI / 2 });
    d.add('glass', new THREE.CircleGeometry(tr * 0.95, 28), { x: tx, y: th - 0.06, z: tz, rx: -PI / 2 }, { color: 0x5a7a7a });
    d.add('atlas', new THREE.CircleGeometry(tr * 0.94, 28), { x: tx, y: th - 0.2, z: tz, rx: -PI / 2 }, { rect: ATLAS.white, color: 0x2a3a38 });
    d.box('timber', 0.5, 0.03, 0.22, tx + 0.05, th - 0.13, tz - 0.06);
    for (const [dx, h] of [[-0.12, 0.2], [0.1, 0.24], [0.26, 0.16]]) {
      d.add('glass', lathe(SHAPES.jar(h, 0.055), 14), { x: tx + dx, y: th - 0.1 + h, z: tz - 0.06, rx: PI }, { color: 0xd8ead8 });
    }
    d.add('glass', new THREE.CircleGeometry(0.7, 20), { x: tx + 0.25, y: 0.004, z: tz + 0.15, rx: -PI / 2, sx: 1.2 }, { color: 0x3a4440 });
    // the quicksilver trough on a stool
    stool(d, 'timber', -5.85, -8.05, PI / 2);
    d.box('stone', 0.36, 0.1, 0.22, -5.85, 0.54, -8.05, PI / 2);
    d.add('pewter', new THREE.PlaneGeometry(0.16, 0.3), { x: -5.85, y: 0.645, z: -8.05, rx: -PI / 2 }, { color: 0xf0f0f0 });
    d.add('glass', lathe(SHAPES.jar(0.12, 0.03), 12), { x: -5.85, y: 0.62 + 0.12, z: -8.12, rx: PI }, { color: 0xd8ead8 });
  }

  // ── The far wall, west: a press cupboard, stoneware on the floor, copper pans on the wall, and
  // the copper still on its brick stand.
  d.tag('far-wall');
  {
    const px = -5.55, pz = z0;
    d.box('timber', 1.4, 2.1, 0.5, px, 0, pz + 0.25);
    d.box('timber', 1.5, 0.08, 0.56, px, 2.1, pz + 0.27);
    for (const s of [-1, 1]) { d.box('timber', 0.62, 0.86, 0.02, px + s * 0.33, 1.1, pz + 0.51); d.box('timber', 0.62, 0.86, 0.02, px + s * 0.33, 0.12, pz + 0.51); d.box('brass', 0.02, 0.06, 0.02, px + s * 0.04, 1.0, pz + 0.53); }
    for (const [x, kind] of [[-4.95, 'jug'], [-5.25, 'crock']]) pot(d, 'atlas', x, 2.18, pz + 0.27, (kind === 'jug' ? SHAPES.jug : SHAPES.crock)(0.3, 0.1), { color: 0x8a6a4a });
    vessel(d, -5.95, 2.18, pz + 0.27, SHAPES.bottle(0.4, 0.11), { tint: 0x5a7a4a, fill: 0.5, contents: 0x3a2a1a });
    for (const [x, s, c] of [[-1.9, 0.9, 0x9a7a5a], [-1.5, 1.1, 0xb06a40], [-1.12, 0.75, 0x6a5a4a], [-0.8, 0.95, 0xd0c0a0]]) {
      pot(d, 'atlas', x, 0, z0 + 0.25, (s > 1 ? SHAPES.crock : SHAPES.jug)(0.5 * s, 0.15 * s), { color: c });
    }
    for (const [x, y, rr] of [[-1.6, 2.4, 0.16], [-1.15, 2.3, 0.12], [-0.75, 2.45, 0.19]]) {
      d.add('copper', lathe([[0.001, 0], [rr * 0.85, 0.005], [rr, rr * 0.45], [rr * 1.04, rr * 0.48]], 20), { x, y, z: z0 + 0.06, rx: PI / 2 });
      d.rod('copper', [x, y + rr, z0 + 0.03], [x, y + rr + 0.22, z0 + 0.03], 0.012);
    }
    const stx = 0.75, stz = z0 + 0.42;
    d.box('brick', 0.8, 0.5, 0.7, stx, 0, stz);
    d.add('glow', new THREE.PlaneGeometry(0.22, 0.12), { x: stx, y: 0.17, z: stz + 0.352 }, { rect: GLOW.embers, color: 0xb06040 });
    d.box('iron', 0.3, 0.02, 0.02, stx, 0.25, stz + 0.36);
    d.add('copper', lathe([[0.001, 0], [0.2, 0.02], [0.27, 0.15], [0.26, 0.32], [0.16, 0.42], [0.1, 0.46]], 22), { x: stx, y: 0.5, z: stz });
    d.add('copper', lathe([[0.1, 0], [0.18, 0.06], [0.2, 0.14], [0.12, 0.25], [0.001, 0.28]], 20), { x: stx, y: 0.96, z: stz });
    d.rod('copper', [stx + 0.15, 1.1, stz], [stx + 0.88, 0.74, stz + 0.05], 0.03, 10, { r2: 0.014 });
    vessel(d, stx + 0.92, 0, stz + 0.05, SHAPES.flask(0.72, 0.17), { tint: 0xc8dcc0, fill: 0.25, contents: 0xd8d0b0 });
  }

  // ── The east wall past the windows: a rack of retorts and receivers over a row of big green
  // carboys; bell jars on a shelf above.
  d.tag('east-rack');
  {
    const ex = x1 - 0.25, zA = -9.0, zB = -6.9;
    table(d, 'timber', ex, (zA + zB) / 2, zB - zA, 0.46, 0.82, PI / 2, { legR: 0.03 });
    d.box('timber', 0.4, 0.03, zB - zA - 0.1, ex, 0.2, (zA + zB) / 2, 0);
    for (const [z, s] of [[-8.6, 1.0], [-8.0, 0.85], [-7.45, 1.0]]) vessel(d, ex, 0.23, z, SHAPES.bottle(0.52 * s, 0.17 * s), { tint: 0x4a6a3a, fill: 0.5, contents: 0x3a4a2a, stopper: 0xc8b890 });
    for (let k = 0; k < 3; k++) {
      const z = -8.75 + k * 0.38;
      d.add('glass', new THREE.SphereGeometry(0.09, 16, 10), { x: ex + 0.05, y: 0.91, z }, { color: 0xd8ead8 });
      d.rod('glass', [ex + 0.02, 0.96, z], [ex - 0.18, 0.9, z + 0.3], 0.025, 10, { color: 0xd8ead8, r2: 0.01 });
    }
    vessel(d, ex, 0.82, -7.55, SHAPES.flask(0.3, 0.1), { tint: 0xd8ead8, fill: 0.2, contents: 0xc0b8a0 });
    pot(d, 'atlas', ex + 0.02, 0.82, -7.15, SHAPES.jug(0.3, 0.1), { color: 0x8a6a4a });
    d.box('timber', 0.24, 0.035, 2.2, x1 - 0.12, 2.115, -8.0);
    for (const z of [-8.9, -7.1]) d.rod('iron', [x1, 2.1, z], [x1 - 0.2, 2.0, z], 0.01);
    for (let k = 0; k < 4; k++) vessel(d, x1 - 0.12, 2.15, -8.75 + k * 0.5, SHAPES.jar(0.3, 0.09), { tint: 0xd8e8e0, fill: 0 });
  }

  // ── The burning lens in the first window, its bright point on a jar of red calx.
  d.tag('burning-lens');
  {
    const lx = 5.75, lz = WINDOWS[0], ly = 1.55;
    for (let k = 0; k < 3; k++) { const a = (k / 3) * PI * 2 + 0.5; d.rod('timber', [lx, 1.0, lz], [lx + Math.cos(a) * 0.3, 0, lz + Math.sin(a) * 0.3], 0.025, 6); }
    d.rod('timber', [lx, 0.9, lz], [lx, ly - 0.22, lz], 0.03, 8);
    d.add('timber', new THREE.TorusGeometry(0.22, 0.02, 6, 16, PI), { x: lx, y: ly, z: lz, ry: PI / 2, rz: PI });
    d.add('brass', new THREE.TorusGeometry(0.16, 0.014, 8, 32), { x: lx, y: ly, z: lz, ry: PI / 2 });
    d.add('glass', new THREE.SphereGeometry(0.155, 24, 12), { x: lx, y: ly, z: lz, ry: PI / 2, sz: 0.12 }, { color: 0xf0f8f0 });
    d.box('timber', 0.3, 0.6, 0.3, 4.95, 0, lz);
    vessel(d, 4.95, 0.6, lz, SHAPES.jar(0.12, 0.05), { tint: 0xe0ece0, fill: 0.35, contents: 0xb02a10 });
    d.add('glow', new THREE.PlaneGeometry(0.06, 0.06), { x: 4.95, y: 0.645, z: lz, rx: -PI / 2 }, { rect: GLOW.spot, color: 0xfff0c0 });
    d.add('glow', new THREE.PlaneGeometry(0.16, 0.16), { x: 4.95, y: 0.66, z: lz, ry: PI / 4 }, { rect: GLOW.halo, color: 0x806040 });
  }

  // ── The electricity in the corner by the door: a globe machine and Leyden jars.
  d.tag('electricity');
  {
    const ex = 4.6, ez = -0.75, ty = 0.78;
    table(d, 'timber', ex, ez, 1.3, 0.6, ty, 0, { legR: 0.032 });
    for (const s of [-1, 1]) d.box('timber', 0.06, 0.5, 0.08, ex - 0.2 + s * 0.22, ty, ez - 0.1);
    d.rod('iron', [ex - 0.45, ty + 0.36, ez - 0.1], [ex + 0.05, ty + 0.36, ez - 0.1], 0.008);
    d.add('glass', new THREE.SphereGeometry(0.15, 22, 14), { x: ex - 0.2, y: ty + 0.36, z: ez - 0.1, sx: 1.05 }, { color: 0xe8f2e8 });
    d.box('atlas', 0.08, 0.1, 0.06, ex - 0.2, ty + 0.11, ez - 0.1, 0, { rect: ATLAS.leather, color: 0x6a3a20 });
    d.add('timber', new THREE.TorusGeometry(0.2, 0.025, 6, 24), { x: ex + 0.4, y: ty + 0.32, z: ez - 0.18 });
    for (let k = 0; k < 4; k++) d.rod('timber', [ex + 0.4, ty + 0.32, ez - 0.18], [ex + 0.4 + Math.cos(k * PI / 2) * 0.2, ty + 0.32 + Math.sin(k * PI / 2) * 0.2, ez - 0.18], 0.01);
    d.box('timber', 0.06, 0.32, 0.06, ex + 0.4, ty, ez - 0.12);
    d.rod('iron', [ex + 0.4, ty + 0.32, ez - 0.18], [ex + 0.4, ty + 0.32, ez - 0.3], 0.01);
    d.rod('timber', [ex + 0.4, ty + 0.32, ez - 0.3], [ex + 0.4, ty + 0.17, ez - 0.32], 0.012);
    d.rod('atlas', [ex + 0.2, ty + 0.36, ez - 0.17], [ex - 0.12, ty + 0.38, ez - 0.17], 0.003, 4, { rect: ATLAS.white, color: 0x6a5a40 });
    // the prime conductor on silk cords
    d.rod('brass', [ex - 0.7, 1.95, ez + 0.05], [ex + 0.2, 1.95, ez + 0.05], 0.04, 14);
    for (const x of [ex - 0.7, ex + 0.2]) d.add('brass', new THREE.SphereGeometry(0.055, 14, 10), { x, y: 1.95, z: ez + 0.05 });
    for (const x of [ex - 0.55, ex + 0.05]) d.rod('atlas', [x, 1.95, ez + 0.05], [x, H, ez + 0.05], 0.003, 4, { rect: ATLAS.white, color: 0xe8dcc0 });
    d.rod('brass', [ex - 0.2, 1.91, ez + 0.05], [ex - 0.2, ty + 0.52, ez - 0.05], 0.004, 4);
    for (const [dx, dz] of [[-0.5, 0.12], [-0.33, 0.16], [0.15, 0.15]]) {
      const x = ex + dx, z = ez + dz, h = 0.26, rr = 0.055;
      d.add('glass', lathe(SHAPES.jar(h, rr), 16), { x, y: ty, z }, { color: 0xe0ece0 });
      d.add('pewter', lathe([[rr * 1.01, 0], [rr * 1.01, h * 0.62]], 16), { x, y: ty + 0.005, z }, { color: 0xc8c8c0 });
      d.cyl('atlas', rr * 0.85, rr * 0.8, 0.02, x, ty + h, z, 12, { rect: ATLAS.cork, color: 0x5a3a20 });
      d.rod('brass', [x, ty + h, z], [x, ty + h + 0.14, z], 0.004, 6);
      d.add('brass', new THREE.SphereGeometry(0.018, 10, 8), { x, y: ty + h + 0.15, z });
    }
  }

  // ── The day-book on a writing desk by the door, with a candle.
  d.tag('desk');
  {
    const kx = -4.0, kz = z1 - 0.4;
    table(d, 'timber', kx, kz, 1.2, 0.6, 0.76, 0);
    d.add('atlas', faceBox(0.42, 0.02, 0.3, [null, null, { r: ATLAS.ms1, c: 0xffffff }, { r: ATLAS.leather, c: 0x3a2a1a }, null, null], { r: ATLAS.pages, c: 0xffffff }), { x: kx - 0.1, y: 0.77, z: kz - 0.02, ry: 0.15 });
    d.add('atlas', new THREE.PlaneGeometry(0.2, 0.28), { x: kx + 0.25, y: 0.762, z: kz, rx: -PI / 2, rz: 0.4 }, { rect: ATLAS.ms2 });
    turned(d, 'brass', kx + 0.42, 0.76, kz + 0.1, 0.16, 0.035, 'candlestick');
    candle(d, kx + 0.42, 0.92, kz + 0.1, 0.12, 0.011);
    lamps.push(lamp(kx + 0.42, 1.1, kz + 0.1, 0xffa850, 24, 3, { flicker: 0.15 }));
    d.add('pewter', lathe([[0.03, 0], [0.035, 0.01], [0.035, 0.03], [0.015, 0.04]], 12), { x: kx + 0.1, y: 0.76, z: kz + 0.18 }, { color: 0x6a6a64 });
    bookRow(d, r, (lx, ly, lz) => ({ x: kx - 0.55 + lx, y: ly, z: kz + 0.27 + lz }), 0, 0, 0.3, 0.76, 0.28, { gaps: 0 });
    stool(d, 'timber', kx, kz - 0.55, 0.1);
  }

  // ── The iron lantern over the trough bench, where the room's hanging lamp is.
  d.tag('lantern');
  for (const l of room.lamps.filter((q) => q.y > 2)) {
    const { x, z } = l, y = l.y - 0.14;
    d.rod('iron', [x, H, z], [x, y + 0.42, z], 0.008, 5);
    for (let k = 0; k < 4; k++) d.add('iron', new THREE.TorusGeometry(0.025, 0.006, 4, 8), { x, y: y + 0.45 + k * 0.05, z, ry: k * PI / 2 });
    d.cyl('iron', 0.11, 0.11, 0.03, x, y, z, 4, { at: { ry: PI / 4 } });
    d.add('iron', new THREE.ConeGeometry(0.13, 0.16, 4), { x, y: y + 0.36, z, ry: PI / 4 });
    for (let k = 0; k < 4; k++) { const a = (k / 4) * PI * 2 + PI / 4; d.rod('iron', [x + Math.cos(a) * 0.1, y, z + Math.sin(a) * 0.1], [x + Math.cos(a) * 0.1, y + 0.28, z + Math.sin(a) * 0.1], 0.006, 4); }
    d.add('glass', new THREE.CylinderGeometry(0.1, 0.1, 0.26, 4, 1, true), { x, y: y + 0.15, z, ry: PI / 4 }, { color: 0xd8d0b0 });
    candle(d, x, y + 0.03, z, 0.09, 0.014);
  }

  const group = d.build('dress-lab1700');
  scene.add(group);
  return {
    group, lamps, pieces: d.pieces,
    update(t) { M.tick?.(t); },
    dispose() { disposeDressing(group, M); },
  };
}
